using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NexLogix.API.Data;

namespace NexLogix.API.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class HubsController : ControllerBase
{
    private readonly NexLogixDbContext _db;
    private readonly IHttpClientFactory _httpFactory;
    private readonly ILogger<HubsController> _logger;

    public HubsController(
        NexLogixDbContext db,
        IHttpClientFactory httpFactory,
        ILogger<HubsController> logger)
    {
        _db = db;
        _httpFactory = httpFactory;
        _logger = logger;
    }

    /// <summary>Get all operational hubs with their associated routes.</summary>
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var hubs = await _db.Hubs
            .Include(h => h.Routes)
            .Select(h => new
            {
                h.Id,
                h.Name,
                h.Code,
                h.Location,
                h.TotalBays,
                Routes = h.Routes.Select(r => new
                {
                    r.Id,
                    r.RouteCode,
                    r.DriverName,
                    r.TotalStops,
                    r.Status
                })
            })
            .ToListAsync();

        return Ok(hubs);
    }

    /// <summary>Get routes for a specific hub.</summary>
    [HttpGet("{hubId:int}/routes")]
    public async Task<IActionResult> GetRoutesByHub(int hubId)
    {
        var routes = await _db.Routes
            .Where(r => r.HubId == hubId)
            .Select(r => new
            {
                r.Id,
                r.RouteCode,
                r.DriverName,
                r.TotalStops,
                r.Status,
                r.HubId
            })
            .ToListAsync();

        return Ok(routes);
    }

    /// <summary>
    /// Get live hub-specific telematics, bottleneck heatmap, ML cascading risk,
    /// ML-adjusted hourly volume, and delay alerts from MySQL.
    /// </summary>
    [HttpGet("telematics")]
    public async Task<IActionResult> GetTelematics([FromQuery] int? hubId = null)
    {
        var hubs = await _db.Hubs
            .Include(h => h.Routes)
            .Include(h => h.Shipments)
                .ThenInclude(s => s.Exceptions)
            .AsNoTracking()
            .ToListAsync();

        var scopedHubs = (hubId.HasValue && hubId.Value > 0)
            ? hubs.Where(h => h.Id == hubId.Value).ToList()
            : hubs;

        if (hubId.HasValue && hubId.Value > 0 && scopedHubs.Count == 0)
            return NotFound(new { message = $"Hub {hubId.Value} not found." });

        var scopeName = (hubId.HasValue && hubId.Value > 0)
            ? scopedHubs[0].Name
            : "View All Hubs";

        var scopeCode = (hubId.HasValue && hubId.Value > 0)
            ? scopedHubs[0].Code
            : "ALL-HUBS";

        var totalBays = scopedHubs.Sum(h => h.TotalBays);
        var routes = scopedHubs.SelectMany(h => h.Routes).ToList();
        var shipments = scopedHubs.SelectMany(h => h.Shipments).ToList();
        var openExceptions = shipments
            .SelectMany(s => s.Exceptions)
            .Where(e => !string.Equals(e.Status, "Resolved", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var delayedOrHighRiskShipments = shipments
            .Where(s => (s.RiskScore ?? 0) >= 75
                        || s.Status.Contains("delay", StringComparison.OrdinalIgnoreCase)
                        || s.Status.Contains("hold", StringComparison.OrdinalIgnoreCase)
                        || s.Status.Contains("backlog", StringComparison.OrdinalIgnoreCase)
                        || s.Exceptions.Any(e => !string.Equals(e.Status, "Resolved", StringComparison.OrdinalIgnoreCase)))
            .ToList();

        // Compute hub-specific KPI metrics from live DB state
        const int benchmarkMins = 19;
        var pressureRatio = shipments.Count > 0
            ? (double)delayedOrHighRiskShipments.Count / shipments.Count
            : 0.0;

        var avgProcessingMins = benchmarkMins + (int)Math.Round(openExceptions.Count * 3.5 + pressureRatio * 10.0);
        var slaDeltaMins = avgProcessingMins - benchmarkMins;

        var rawOccupied = (int)Math.Ceiling(routes.Count * 1.4 + openExceptions.Count * 1.5 + shipments.Count * 0.4);
        var occupiedBays = Math.Clamp(rawOccupied, Math.Min(totalBays, Math.Max(1, routes.Count)), totalBays);
        var bayUtilizationPct = totalBays > 0 ? (int)Math.Round((double)occupiedBays / totalBays * 100.0) : 0;

        var downstreamImpacted = delayedOrHighRiskShipments.Count;
        var fleetVehiclesStaged = Math.Max(routes.Count * 2, routes.Count + shipments.Count);
        var delayedAtSortation = openExceptions.Count;

        // ── ML Wiring 1: Live Hub Cascading Risk & Bottleneck Drivers ─────────
        var avgWeight = shipments.Any() ? Math.Max(0.5, shipments.Average(s => s.WeightKg ?? 3.5)) : 3.5;
        var avgStops = routes.Any() ? routes.Average(r => r.TotalStops) : 26.0;
        var hubOnTimeRate = Math.Clamp(0.92 - (openExceptions.Count * 0.08) - (pressureRatio * 0.20), 0.50, 0.96);
        var hasWeather = shipments.Any(s =>
            s.Status.Contains("weather", StringComparison.OrdinalIgnoreCase) ||
            s.Exceptions.Any(e => e.ExceptionType.Contains("Weather", StringComparison.OrdinalIgnoreCase)));
        var isPeak = shipments.Any(s => s.ScheduledDelivery.Month is 11 or 12) || DateTime.UtcNow.Month is 11 or 12;

        var mlHubResult = await CallMlPredictAsync(
            shipmentId: shipments.FirstOrDefault()?.Id ?? 0,
            weightKg: avgWeight,
            distanceKm: Math.Max(30.0, avgStops * 12.0),
            scheduledDays: 1,
            carrierOnTimeRate: hubOnTimeRate,
            isPeakSeason: isPeak,
            weatherRiskScore: hasWeather ? 0.85 : Math.Clamp(0.15 + pressureRatio * 0.25, 0.15, 0.65)
        );

        var mlPowered = mlHubResult != null;
        var mlHubRiskPct = mlHubResult != null
            ? Math.Round(mlHubResult.RiskScorePct > 0 ? mlHubResult.RiskScorePct : mlHubResult.RiskScore * 100.0, 1)
            : Math.Round(Math.Clamp(pressureRatio * 85.0 + openExceptions.Count * 8.0, 12.0, 96.0), 1);
        var mlHubRiskLevel = mlHubResult?.RiskLevel
            ?? (mlHubRiskPct >= 70.0 ? "Critical" : (mlHubRiskPct >= 45.0 ? "Moderate" : "Stable"));
        var mlConfidencePct = mlHubResult != null
            ? Math.Round(mlHubResult.Confidence * 100.0, 1)
            : 65.0;
        var mlTopFactors = mlHubResult?.TopFactors ?? new List<string> { "DB congestion heuristic (ML offline)" };

        // 4-Stage Heatmap derived from hub's open exceptions & bay utilization
        var hasCriticalBelt = openExceptions.Count >= 2 || pressureRatio >= 0.5;
        var hasWarningBelt = !hasCriticalBelt && (openExceptions.Count == 1 || pressureRatio >= 0.25);

        var sortationLanes = new[]
        {
            new SortationLaneDto(
                Name: "Belt A",
                Status: hasWarningBelt ? "Warning" : "Optimal",
                Detail: hasWarningBelt ? "Elevated parcel density" : "Normal throughput"
            ),
            new SortationLaneDto(
                Name: "Belt B",
                Status: hasCriticalBelt ? "Critical" : (hasWarningBelt ? "Warning" : "Optimal"),
                Detail: hasCriticalBelt
                    ? $"{Math.Max(25, avgProcessingMins + 15)}-min Backlog"
                    : (hasWarningBelt ? "18-min Minor Lag" : "Optimal flow")
            )
        };

        var stagingStatus = hasCriticalBelt ? "Warning" : "Optimal";
        var stagingZones = new[]
        {
            new StagingZoneDto("Zone 1", "Optimal", "Flow stable"),
            new StagingZoneDto("Zone 2", "Optimal", "Optimal"),
            new StagingZoneDto("Zone 3", stagingStatus, hasCriticalBelt ? "Delay propagating" : "Flow stable"),
            new StagingZoneDto("Zone 4", hasCriticalBelt ? "Critical" : stagingStatus, hasCriticalBelt ? "Congestion alert" : "Nominal")
        };

        var startBay = Math.Max(1, totalBays - 3);
        var dispatchBays = Enumerable.Range(startBay, Math.Min(4, totalBays))
            .Select((b, idx) => new DispatchBayDto(
                Code: $"B-{b:D2}",
                Status: (idx == 3 && bayUtilizationPct >= 75) ? "Warning" : "Optimal"
            ))
            .ToList();

        var bayAlertNote = bayUtilizationPct >= 75
            ? $"Bay {startBay + dispatchBays.Count - 1}: Driver Wait > {Math.Max(12, slaDeltaMins + 8)}m"
            : "All dispatch bays within SLA";

        // ── ML Wiring 3: ML-Adjusted Hourly Sortation Forecast ───────────────
        var capacityThreshold = Math.Max(300, totalBays * 50);
        var baseMultipliers = new[] { 0.58, 0.74, 0.91, 1.12, 1.18, 0.88, 0.72, 0.60 };
        var mlRiskBoost = (mlHubRiskPct / 100.0) * 0.22;
        var loadFactor = 0.76 + (pressureRatio * 0.20) + (routes.Count * 0.015) + mlRiskBoost;
        var hours = new[] { "06:00", "07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "13:00" };

        var hourlyData = hours.Select((hr, idx) =>
        {
            var volume = (int)Math.Round(capacityThreshold * baseMultipliers[idx] * loadFactor);
            return new HourlyVolumeDto(
                Time: hr,
                Volume: volume,
                IsPeak: volume > capacityThreshold
            );
        }).ToList();

        // Live Hub-to-Route Delay Feed built from real open exceptions + high-risk shipments
        var alerts = new List<HubAlertDto>();
        foreach (var ex in openExceptions.OrderByDescending(e => e.Shipment?.RiskScore ?? 0).Take(4))
        {
            var route = routes.FirstOrDefault(r => r.Id == ex.Shipment?.RouteId);
            var routeLabel = route != null ? $"Route {route.RouteCode}" : "Inbound Sortation";
            var minsAgo = Math.Max(1, (int)Math.Round((DateTime.UtcNow - ex.ReportedAt).TotalMinutes));
            var severity = (ex.Shipment?.RiskScore ?? 0) >= 85 ? "Critical" : "Warning";

            alerts.Add(new HubAlertDto(
                Id: ex.Id,
                Severity: severity,
                Title: $"{ex.ExceptionType} ({ex.Shipment?.TrackingNumber ?? "Parcel"})",
                ImpactedRoutes: $"→ Impacts {routeLabel} ({route?.DriverName ?? "Assigned Driver"})",
                AffectedCountText: $"Risk Score {Math.Round(ex.Shipment?.RiskScore ?? 85)}% · {ex.Description}",
                RaisedAgo: minsAgo < 60 ? $"Raised {minsAgo}m ago" : $"Raised {minsAgo / 60}h ago",
                ActionType: severity == "Critical" ? "pre-alert" : "reassign"
            ));
        }

        if (alerts.Count == 0 && delayedOrHighRiskShipments.Count > 0)
        {
            var topShip = delayedOrHighRiskShipments.OrderByDescending(s => s.RiskScore ?? 0).First();
            var route = routes.FirstOrDefault(r => r.Id == topShip.RouteId);
            alerts.Add(new HubAlertDto(
                Id: topShip.Id,
                Severity: "Warning",
                Title: $"Elevated Route Risk ({topShip.TrackingNumber})",
                ImpactedRoutes: $"→ Impacts Route {route?.RouteCode ?? "Standby"}",
                AffectedCountText: $"{delayedOrHighRiskShipments.Count} shipments monitored for SLA drift",
                RaisedAgo: "Live telemetry",
                ActionType: "reassign"
            ));
        }

        return Ok(new
        {
            HubId = hubId ?? 0,
            HubName = scopeName,
            HubCode = scopeCode,
            LastUpdatedUtc = DateTime.UtcNow,
            AvgProcessingMins = avgProcessingMins,
            BenchmarkMins = benchmarkMins,
            SlaDeltaMins = slaDeltaMins,
            OccupiedBays = occupiedBays,
            TotalBays = totalBays,
            BayUtilizationPct = bayUtilizationPct,
            DownstreamImpacted = downstreamImpacted,
            FleetVehiclesStaged = fleetVehiclesStaged,
            DelayedAtSortation = delayedAtSortation,
            InboundDoorsActive = Math.Max(2, totalBays / 4),
            SortationLanes = sortationLanes,
            StagingZones = stagingZones,
            DispatchBays = dispatchBays,
            BayAlertNote = bayAlertNote,
            CapacityThreshold = capacityThreshold,
            HourlyData = hourlyData,
            Alerts = alerts,
            TotalRoutesCount = routes.Count,
            TotalShipmentsCount = shipments.Count,
            MlPowered = mlPowered,
            MlHubRiskPct = mlHubRiskPct,
            MlHubRiskLevel = mlHubRiskLevel,
            MlConfidencePct = mlConfidencePct,
            MlTopFactors = mlTopFactors
        });
    }

    /// <summary>
    /// Pre-Alert Drivers & Shift Windows (+45m) and re-score affected shipments via NexLogix.ML.
    /// </summary>
    [HttpPost("pre-alert")]
    public async Task<IActionResult> PreAlertDrivers([FromQuery] int? hubId = null)
    {
        var query = _db.Shipments
            .Include(s => s.Exceptions)
            .Include(s => s.Route)
            .AsQueryable();

        if (hubId.HasValue && hubId.Value > 0)
            query = query.Where(s => s.HubId == hubId.Value);

        var targetShipments = await query
            .Where(s => (s.RiskScore ?? 0) >= 75
                        || s.Exceptions.Any(e => e.Status != "Resolved"))
            .ToListAsync();

        // ML Wiring 2: Re-score mitigated shipments using NexLogix.ML
        var reScoredCount = 0;
        double? lastMlScore = null;
        foreach (var s in targetShipments)
        {
            s.ScheduledDelivery = s.ScheduledDelivery.AddMinutes(45);
            if (!s.Status.Contains("Shifted", StringComparison.OrdinalIgnoreCase))
                s.Status = "Pre-Alerted · +45m Window";

            var ml = await CallMlPredictAsync(
                shipmentId: s.Id,
                weightKg: Math.Max(0.5, s.WeightKg ?? 3.5),
                distanceKm: Math.Max(30.0, (s.Route?.TotalStops ?? 24) * 10.0),
                scheduledDays: 2, // Window shifted
                carrierOnTimeRate: 0.94,
                isPeakSeason: s.ScheduledDelivery.Month is 11 or 12,
                weatherRiskScore: 0.15
            );

            if (ml != null)
            {
                var scorePct = Math.Round(ml.RiskScorePct > 0 ? ml.RiskScorePct : ml.RiskScore * 100.0, 1);
                s.RiskScore = scorePct;
                s.RiskLevel = ml.RiskLevel;
                lastMlScore = scorePct;
                reScoredCount++;
            }
        }

        await _db.SaveChangesAsync();

        var impactedRoutes = targetShipments
            .Where(s => s.Route != null)
            .Select(s => s.Route!.RouteCode)
            .Distinct()
            .ToList();

        var routeSummary = impactedRoutes.Count > 0
            ? string.Join(", ", impactedRoutes)
            : "Active Hub Routes";

        var mlNote = reScoredCount > 0
            ? $" ML re-scored {reScoredCount} parcel(s) (latest risk: {lastMlScore}%)."
            : "";

        return Ok(new
        {
            success = true,
            updatedShipments = targetShipments.Count,
            mlReScored = reScoredCount,
            message = $"Pre-Alert dispatched to Drivers on {routeSummary}. {targetShipments.Count} window(s) shifted +45m in MySQL.{mlNote}"
        });
    }

    /// <summary>
    /// Reassign congested bay traffic to standby bay and re-score affected shipments via NexLogix.ML.
    /// </summary>
    [HttpPost("reassign-bay")]
    public async Task<IActionResult> ReassignBay([FromQuery] int? hubId = null)
    {
        var query = _db.Shipments
            .Include(s => s.Route)
            .AsQueryable();

        if (hubId.HasValue && hubId.Value > 0)
            query = query.Where(s => s.HubId == hubId.Value);

        var delayedAtHub = await query
            .Where(s => s.Status.Contains("delay") || s.Status.Contains("backlog"))
            .ToListAsync();

        // ML Wiring 2: Re-score bay-reassigned shipments via NexLogix.ML
        var reScoredCount = 0;
        double? lastMlScore = null;
        foreach (var s in delayedAtHub)
        {
            s.Status = "Re-routed · Standby Bay";

            var ml = await CallMlPredictAsync(
                shipmentId: s.Id,
                weightKg: Math.Max(0.5, s.WeightKg ?? 3.5),
                distanceKm: Math.Max(30.0, (s.Route?.TotalStops ?? 24) * 10.0),
                scheduledDays: Math.Max(1, (int)Math.Ceiling((s.ScheduledDelivery - DateTime.UtcNow).TotalDays)),
                carrierOnTimeRate: 0.92,
                isPeakSeason: s.ScheduledDelivery.Month is 11 or 12,
                weatherRiskScore: 0.15
            );

            if (ml != null)
            {
                var scorePct = Math.Round(ml.RiskScorePct > 0 ? ml.RiskScorePct : ml.RiskScore * 100.0, 1);
                s.RiskScore = scorePct;
                s.RiskLevel = ml.RiskLevel;
                lastMlScore = scorePct;
                reScoredCount++;
            }
        }

        await _db.SaveChangesAsync();

        var mlNote = reScoredCount > 0
            ? $" ML re-scored {reScoredCount} parcel(s) (latest risk: {lastMlScore}%)."
            : "";

        return Ok(new
        {
            success = true,
            reassignedCount = delayedAtHub.Count,
            mlReScored = reScoredCount,
            message = $"Bay traffic re-routed to Standby Bay for {delayedAtHub.Count} shipment(s).{mlNote}"
        });
    }

    private async Task<HubMlPredictionPayload?> CallMlPredictAsync(
        int shipmentId,
        double weightKg,
        double distanceKm,
        int scheduledDays,
        double carrierOnTimeRate,
        bool isPeakSeason,
        double weatherRiskScore)
    {
        try
        {
            var client = _httpFactory.CreateClient("MLService");
            client.Timeout = TimeSpan.FromSeconds(4);

            var response = await client.PostAsJsonAsync("/predict/", new
            {
                shipment_id = shipmentId,
                weight_kg = weightKg,
                distance_km = distanceKm,
                scheduled_days = Math.Max(1, scheduledDays),
                carrier_on_time_rate = Math.Clamp(carrierOnTimeRate, 0.0, 1.0),
                is_peak_season = isPeakSeason,
                weather_risk_score = Math.Clamp(weatherRiskScore, 0.0, 1.0)
            });

            if (!response.IsSuccessStatusCode) return null;
            return await response.Content.ReadFromJsonAsync<HubMlPredictionPayload>();
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "MLService unavailable during Hub Telematics scoring; using DB fallback.");
            return null;
        }
    }
}

internal sealed class HubMlPredictionPayload
{
    [JsonPropertyName("risk_score")]
    public double RiskScore { get; set; }

    [JsonPropertyName("risk_score_pct")]
    public double RiskScorePct { get; set; }

    [JsonPropertyName("risk_level")]
    public string RiskLevel { get; set; } = "Stable";

    [JsonPropertyName("confidence")]
    public double Confidence { get; set; }

    [JsonPropertyName("top_factors")]
    public List<string> TopFactors { get; set; } = new();
}

public record SortationLaneDto(string Name, string Status, string Detail);
public record StagingZoneDto(string Zone, string Status, string Detail);
public record DispatchBayDto(string Code, string Status);
public record HourlyVolumeDto(string Time, int Volume, bool IsPeak);
public record HubAlertDto(
    int Id,
    string Severity,
    string Title,
    string ImpactedRoutes,
    string AffectedCountText,
    string RaisedAgo,
    string ActionType
);
