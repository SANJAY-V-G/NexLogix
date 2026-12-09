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
    private readonly Services.IDriverChangeService _driverChanges;
    private readonly ILogger<HubsController> _logger;

    public HubsController(
        NexLogixDbContext db,
        IHttpClientFactory httpFactory,
        Services.IDriverChangeService driverChanges,
        ILogger<HubsController> logger)
    {
        _db = db;
        _httpFactory = httpFactory;
        _driverChanges = driverChanges;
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
        bool IsMitigatedOrDelivered(Models.Shipment s)
        {
            var st = s.Status ?? string.Empty;
            return st.Equals("Delivered", StringComparison.OrdinalIgnoreCase)
                || st.StartsWith("Re-routed", StringComparison.OrdinalIgnoreCase)
                || st.StartsWith("Pre-Alerted", StringComparison.OrdinalIgnoreCase)
                || st.StartsWith("Optimized", StringComparison.OrdinalIgnoreCase);
        }

        bool IsHubBottleneckException(string? type) =>
            !string.IsNullOrWhiteSpace(type) &&
            (type.Contains("Hub", StringComparison.OrdinalIgnoreCase) ||
             type.Contains("Weather", StringComparison.OrdinalIgnoreCase) ||
             type.Contains("Line-haul", StringComparison.OrdinalIgnoreCase) ||
             type.Contains("ML", StringComparison.OrdinalIgnoreCase) ||
             type.Contains("Delay", StringComparison.OrdinalIgnoreCase));

        var openExceptions = shipments
            .SelectMany(s => s.Exceptions)
            .Where(e => !string.Equals(e.Status, "Resolved", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var hubOpenExceptions = openExceptions
            .Where(e => IsHubBottleneckException(e.ExceptionType))
            .ToList();

        var delayedOrHighRiskShipments = shipments
            .Where(s => !IsMitigatedOrDelivered(s) &&
                        ((s.Status ?? string.Empty).Contains("delay", StringComparison.OrdinalIgnoreCase)
                         || (s.Status ?? string.Empty).Contains("hold", StringComparison.OrdinalIgnoreCase)
                         || (s.Status ?? string.Empty).Contains("backlog", StringComparison.OrdinalIgnoreCase)
                         || s.Exceptions.Any(e =>
                             !string.Equals(e.Status, "Resolved", StringComparison.OrdinalIgnoreCase)
                             && IsHubBottleneckException(e.ExceptionType))))
            .ToList();

        // Compute hub-specific KPI metrics from live DB state (hub-stuck & hub-exception parcels)
        const int benchmarkMins = 19;
        var pressureRatio = shipments.Count > 0
            ? (double)delayedOrHighRiskShipments.Count / shipments.Count
            : 0.0;

        var avgProcessingMins = benchmarkMins + (int)Math.Round(hubOpenExceptions.Count * 3.5 + pressureRatio * 10.0);
        var slaDeltaMins = avgProcessingMins - benchmarkMins;

        var rawOccupied = (int)Math.Ceiling(routes.Count * 1.4 + hubOpenExceptions.Count * 1.5 + shipments.Count * 0.4);
        var occupiedBays = Math.Clamp(rawOccupied, Math.Min(totalBays, Math.Max(1, routes.Count)), totalBays);
        var bayUtilizationPct = totalBays > 0 ? (int)Math.Round((double)occupiedBays / totalBays * 100.0) : 0;

        var fleetVehiclesStaged = Math.Max(routes.Count * 2, routes.Count + shipments.Count);
        var delayedAtSortation = hubOpenExceptions.Count;

        // ── ML Wiring 1: Live Hub Cascading Risk & Bottleneck Drivers ─────────
        var avgWeight = shipments.Any() ? Math.Max(0.5, shipments.Average(s => s.WeightKg ?? 3.5)) : 3.5;
        var avgStops = routes.Any() ? routes.Average(r => r.TotalStops) : 26.0;
        var hubOnTimeRate = Math.Clamp(0.92 - (hubOpenExceptions.Count * 0.08) - (pressureRatio * 0.20), 0.50, 0.96);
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
            : Math.Round(Math.Clamp(pressureRatio * 85.0 + hubOpenExceptions.Count * 8.0, 12.0, 96.0), 1);
        var mlHubRiskLevel = mlHubResult?.RiskLevel
            ?? (mlHubRiskPct >= 70.0 ? "Critical" : (mlHubRiskPct >= 45.0 ? "Moderate" : "Stable"));
        var mlConfidencePct = mlHubResult != null
            ? Math.Round(mlHubResult.Confidence * 100.0, 1)
            : 65.0;
        var mlTopFactors = mlHubResult?.TopFactors ?? new List<string> { "DB congestion heuristic (ML offline)" };

        // Live Hub-to-Route Delay Feed: combine all parcels currently stuck in the scoped hub(s)
        var alerts = new List<HubAlertDto>();
        var alertedShipmentIds = new HashSet<int>();

        foreach (var ex in openExceptions
            .Where(e => e.Shipment != null &&
                        !IsMitigatedOrDelivered(e.Shipment) &&
                        (IsHubBottleneckException(e.ExceptionType) ||
                         (e.Shipment.Status ?? string.Empty).Contains("delay", StringComparison.OrdinalIgnoreCase) ||
                         (e.Shipment.Status ?? string.Empty).Contains("hold", StringComparison.OrdinalIgnoreCase) ||
                         (e.Shipment.Status ?? string.Empty).Contains("backlog", StringComparison.OrdinalIgnoreCase)))
            .OrderByDescending(e => e.Shipment?.RiskScore ?? 0))
        {
            if (ex.Shipment == null || !alertedShipmentIds.Add(ex.Shipment.Id)) continue;
            var route = routes.FirstOrDefault(r => r.Id == ex.Shipment.RouteId);
            var routeLabel = route != null ? $"Route {route.RouteCode}" : "Inbound Sortation";
            var minsAgo = Math.Max(1, (int)Math.Round((DateTime.UtcNow - ex.ReportedAt).TotalMinutes));
            var severity = (ex.Shipment.RiskScore ?? 0) >= 85 ? "Critical" : "Warning";

            alerts.Add(new HubAlertDto(
                Id: ex.Id,
                ShipmentId: ex.Shipment.Id,
                TrackingNumber: ex.Shipment.TrackingNumber,
                Severity: severity,
                Title: $"{ex.ExceptionType} ({ex.Shipment.TrackingNumber})",
                ImpactedRoutes: $"→ {routeLabel} ({route?.DriverName ?? "Assigned Driver"})",
                AffectedCountText: $"Risk {Math.Round(ex.Shipment.RiskScore ?? 85)}% · {ex.Shipment.Status}",
                RaisedAgo: minsAgo < 60 ? $"Raised {minsAgo}m ago" : $"Raised {minsAgo / 60}h ago",
                ActionType: severity == "Critical" ? "pre-alert" : "reassign"
            ));
        }

        foreach (var ship in delayedOrHighRiskShipments
            .Where(s => !alertedShipmentIds.Contains(s.Id) &&
                        ((s.Status ?? string.Empty).Contains("delay", StringComparison.OrdinalIgnoreCase) ||
                         (s.Status ?? string.Empty).Contains("hold", StringComparison.OrdinalIgnoreCase) ||
                         (s.Status ?? string.Empty).Contains("backlog", StringComparison.OrdinalIgnoreCase)))
            .OrderByDescending(s => s.RiskScore ?? 0))
        {
            alertedShipmentIds.Add(ship.Id);
            var route = routes.FirstOrDefault(r => r.Id == ship.RouteId);
            var severity = (ship.RiskScore ?? 0) >= 85 ? "Critical" : "Warning";
            alerts.Add(new HubAlertDto(
                Id: ship.Id,
                ShipmentId: ship.Id,
                TrackingNumber: ship.TrackingNumber,
                Severity: severity,
                Title: $"{ship.Status} ({ship.TrackingNumber})",
                ImpactedRoutes: $"→ Route {route?.RouteCode ?? "Standby"} ({route?.DriverName ?? "Assigned Driver"})",
                AffectedCountText: $"Risk {Math.Round(ship.RiskScore ?? 75)}% · Stuck at sortation",
                RaisedAgo: "Live telemetry",
                ActionType: severity == "Critical" ? "pre-alert" : "reassign"
            ));
        }

        // Keep KPI Downstream count aligned 1:1 with the hub-stuck parcels shown in the Delay Feed
        var downstreamImpacted = alerts.Count;

        // 4-Stage Heatmap derived from actual hub-stuck parcels & hub bottleneck exceptions
        var hasCriticalBelt = alerts.Count >= 2 || hubOpenExceptions.Count >= 2;
        var hasWarningBelt = !hasCriticalBelt && (alerts.Count == 1 || hubOpenExceptions.Count == 1);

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
                Status: (idx == 3 && (hasCriticalBelt || bayUtilizationPct >= 85)) ? "Warning" : "Optimal"
            ))
            .ToList();

        var bayAlertNote = (hasCriticalBelt || bayUtilizationPct >= 85)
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

            await _driverChanges.StageChangeAsync(new Services.DriverChangeInput(
                ChangeType: "PreAlertShift",
                Title: $"Delivery Window Shifted +45m — {s.TrackingNumber}",
                Summary: $"Hub Telematics issued a driver pre-alert and shifted the scheduled delivery window +45m for {s.TrackingNumber}.",
                Severity: "High",
                Source: "Hub Telematics",
                RouteId: s.RouteId,
                ShipmentId: s.Id,
                PreviousValue: s.ScheduledDelivery.AddMinutes(-45).ToString("HH:mm 'UTC'"),
                NewValue: s.ScheduledDelivery.ToString("HH:mm 'UTC (+45m)'")
            ));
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

        var hubShipments = await query
            .Include(s => s.Exceptions)
            .ToListAsync();

        var delayedAtHub = hubShipments
            .Where(s => s.Status.Contains("delay", StringComparison.OrdinalIgnoreCase)
                        || s.Status.Contains("backlog", StringComparison.OrdinalIgnoreCase)
                        || s.Status.Contains("hold", StringComparison.OrdinalIgnoreCase))
            .ToList();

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

            await _driverChanges.StageChangeAsync(new Services.DriverChangeInput(
                ChangeType: "BayReassign",
                Title: $"Standby Bay Re-Route — {s.TrackingNumber}",
                Summary: $"Parcel {s.TrackingNumber} moved from congested sortation lane to Standby Bay for pickup.",
                Severity: "High",
                Source: "Hub Telematics",
                RouteId: s.RouteId,
                ShipmentId: s.Id,
                PreviousValue: s.OriginAddress ?? "Primary Bay",
                NewValue: "Standby Bay · Active Load"
            ));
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

    /// <summary>
    /// Combined one-click hub bottleneck fix: pre-alerts drivers (+45m), re-routes stuck
    /// parcels to standby bay, resolves hub/transit exceptions, and re-scores via NexLogix.ML.
    /// </summary>
    [HttpPost("fix-bottleneck")]
    public async Task<IActionResult> FixHubBottleneck([FromQuery] int? hubId = null, [FromQuery] int? shipmentId = null)
    {
        var query = _db.Shipments
            .Include(s => s.Exceptions)
            .Include(s => s.Route)
            .AsQueryable();

        if (shipmentId.HasValue && shipmentId.Value > 0)
            query = query.Where(s => s.Id == shipmentId.Value);
        else if (hubId.HasValue && hubId.Value > 0)
            query = query.Where(s => s.HubId == hubId.Value);

        var hubShipments = await query.ToListAsync();

        bool IsMitigatedOrDelivered(Models.Shipment s)
        {
            var st = s.Status ?? string.Empty;
            return st.Equals("Delivered", StringComparison.OrdinalIgnoreCase)
                || st.StartsWith("Re-routed", StringComparison.OrdinalIgnoreCase)
                || st.StartsWith("Pre-Alerted", StringComparison.OrdinalIgnoreCase)
                || st.StartsWith("Optimized", StringComparison.OrdinalIgnoreCase);
        }

        bool IsHubBottleneckException(string? type) =>
            !string.IsNullOrWhiteSpace(type) &&
            (type.Contains("Hub", StringComparison.OrdinalIgnoreCase) ||
             type.Contains("Weather", StringComparison.OrdinalIgnoreCase) ||
             type.Contains("Line-haul", StringComparison.OrdinalIgnoreCase) ||
             type.Contains("ML", StringComparison.OrdinalIgnoreCase) ||
             type.Contains("Delay", StringComparison.OrdinalIgnoreCase));

        var stuckShipments = hubShipments
            .Where(s => !IsMitigatedOrDelivered(s) &&
                        (shipmentId.HasValue && shipmentId.Value > 0
                         || (s.Status ?? string.Empty).Contains("delay", StringComparison.OrdinalIgnoreCase)
                         || (s.Status ?? string.Empty).Contains("backlog", StringComparison.OrdinalIgnoreCase)
                         || (s.Status ?? string.Empty).Contains("hold", StringComparison.OrdinalIgnoreCase)
                         || s.Exceptions.Any(e =>
                             !string.Equals(e.Status, "Resolved", StringComparison.OrdinalIgnoreCase)
                             && IsHubBottleneckException(e.ExceptionType))))
            .ToList();

        var reScoredCount = 0;
        var resolvedExceptionsCount = 0;
        double? lastMlScore = null;

        foreach (var s in stuckShipments)
        {
            s.ScheduledDelivery = s.ScheduledDelivery.AddMinutes(45);
            s.Status = "Re-routed · Standby Bay (+45m)";

            foreach (var ex in s.Exceptions.Where(e =>
                         !string.Equals(e.Status, "Resolved", StringComparison.OrdinalIgnoreCase) &&
                         IsHubBottleneckException(e.ExceptionType)))
            {
                ex.Status = "Resolved";
                ex.ResolvedAt = DateTime.UtcNow;
                const string fixSuffix = "[Fixed via Hub Telematics Standby Bay & +45m Window]";
                var updatedDesc = string.IsNullOrWhiteSpace(ex.Description)
                    ? fixSuffix
                    : $"{ex.Description} | {fixSuffix}";
                ex.Description = updatedDesc.Length > 1000 ? updatedDesc[..1000] : updatedDesc;
                resolvedExceptionsCount++;
            }

            var ml = await CallMlPredictAsync(
                shipmentId: s.Id,
                weightKg: Math.Max(0.5, s.WeightKg ?? 3.5),
                distanceKm: Math.Max(30.0, (s.Route?.TotalStops ?? 24) * 10.0),
                scheduledDays: 2,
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
            else
            {
                s.RiskScore = 24.0;
                s.RiskLevel = "Stable";
            }

            await _driverChanges.StageChangeAsync(new Services.DriverChangeInput(
                ChangeType: "BayReassign",
                Title: $"Standby Bay & +45m Window — {s.TrackingNumber}",
                Summary: $"Hub Telematics cleared bottleneck for {s.TrackingNumber}: moved to Standby Bay and shifted delivery window +45m.",
                Severity: "High",
                Source: "Hub Telematics",
                RouteId: s.RouteId,
                ShipmentId: s.Id,
                PreviousValue: "Hub Delayed / Congested Bay",
                NewValue: "Re-routed · Standby Bay (+45m)"
            ));
        }

        await _db.SaveChangesAsync();

        var mlNote = reScoredCount > 0
            ? $" ML re-scored {reScoredCount} parcel(s) (latest risk: {lastMlScore}%)."
            : "";

        var summaryMessage = shipmentId.HasValue && shipmentId.Value > 0 && stuckShipments.Count == 1
            ? $"Fixed {stuckShipments[0].TrackingNumber} via Standby Bay & +45m pre-alert.{mlNote}"
            : $"Fixed {stuckShipments.Count} stuck parcel(s) via Standby Bay & +45m pre-alert.{mlNote}";

        return Ok(new
        {
            success = true,
            fixedShipments = stuckShipments.Count,
            resolvedExceptions = resolvedExceptionsCount,
            mlReScored = reScoredCount,
            message = summaryMessage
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
    int ShipmentId,
    string TrackingNumber,
    string Severity,
    string Title,
    string ImpactedRoutes,
    string AffectedCountText,
    string RaisedAgo,
    string ActionType
);
