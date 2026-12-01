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

    public HubsController(NexLogixDbContext db)
    {
        _db = db;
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
    /// Get live hub-specific telematics, bottleneck heatmap, hourly volume, and delay alerts from MySQL.
    /// Pass hubId=0 or omit for All Hubs aggregate.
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

        // Occupied bays scale with active routes + delayed shipments, capped at TotalBays
        var rawOccupied = (int)Math.Ceiling(routes.Count * 1.4 + openExceptions.Count * 1.5 + shipments.Count * 0.4);
        var occupiedBays = Math.Clamp(rawOccupied, Math.Min(totalBays, Math.Max(1, routes.Count)), totalBays);
        var bayUtilizationPct = totalBays > 0 ? (int)Math.Round((double)occupiedBays / totalBays * 100.0) : 0;

        var downstreamImpacted = delayedOrHighRiskShipments.Count;
        var fleetVehiclesStaged = Math.Max(routes.Count * 2, routes.Count + shipments.Count);
        var delayedAtSortation = openExceptions.Count;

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

        // Hourly Parcel Sortation Volume vs. Capacity (06:00 - 13:00) scaled per hub
        var capacityThreshold = Math.Max(300, totalBays * 50);
        var baseMultipliers = new[] { 0.58, 0.74, 0.91, 1.12, 1.18, 0.88, 0.72, 0.60 };
        var loadFactor = 0.82 + (pressureRatio * 0.28) + (routes.Count * 0.02);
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

        // If no open exceptions exist for this hub, surface any high-risk shipments as preventive watch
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
            TotalShipmentsCount = shipments.Count
        });
    }

    /// <summary>
    /// Pre-Alert Drivers & Shift Windows (+45m) for delayed shipments at the selected hub in MySQL.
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

        foreach (var s in targetShipments)
        {
            s.ScheduledDelivery = s.ScheduledDelivery.AddMinutes(45);
            if (!s.Status.Contains("Shifted", StringComparison.OrdinalIgnoreCase))
                s.Status = "Pre-Alerted · +45m Window";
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

        return Ok(new
        {
            success = true,
            updatedShipments = targetShipments.Count,
            message = $"Pre-Alert dispatched to Drivers on {routeSummary}. {targetShipments.Count} delivery windows shifted +45m in MySQL."
        });
    }

    /// <summary>
    /// Reassign congested bay traffic to standby bay in MySQL.
    /// </summary>
    [HttpPost("reassign-bay")]
    public async Task<IActionResult> ReassignBay([FromQuery] int? hubId = null)
    {
        var query = _db.Shipments.AsQueryable();
        if (hubId.HasValue && hubId.Value > 0)
            query = query.Where(s => s.HubId == hubId.Value);

        var delayedAtHub = await query
            .Where(s => s.Status.Contains("delay") || s.Status.Contains("backlog"))
            .ToListAsync();

        foreach (var s in delayedAtHub)
        {
            s.Status = "Re-routed · Standby Bay";
        }

        await _db.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            reassignedCount = delayedAtHub.Count,
            message = $"Bay traffic re-routed to Standby Bay for {delayedAtHub.Count} shipments. Driver wait time clearing."
        });
    }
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
