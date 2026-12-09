using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NexLogix.API.Data;
using NexLogix.API.Models;

namespace NexLogix.API.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class DriverController : ControllerBase
{
    private readonly NexLogixDbContext _db;

    public DriverController(NexLogixDbContext db)
    {
        _db = db;
    }

    /// <summary>
    /// Get assigned routes, ordered stops, and assigned route/shipment changes for the logged-in driver.
    /// </summary>
    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard([FromQuery] int? routeId = null)
    {
        var user = await GetCurrentUserAsync();
        if (user is null)
            return Unauthorized(new { message = "Invalid driver session." });

        var driverRoutes = await _db.Routes
            .Include(r => r.Hub)
            .Include(r => r.Shipments)
                .ThenInclude(s => s.Customer)
            .Include(r => r.Shipments)
                .ThenInclude(s => s.Exceptions)
            .Where(r => r.DriverUserId == user.Id ||
                        (r.DriverUserId == null && r.DriverName.ToLower() == user.FullName.ToLower()))
            .OrderBy(r => r.RouteCode)
            .ToListAsync();

        if (routeId.HasValue && routeId.Value > 0)
            driverRoutes = driverRoutes.Where(r => r.Id == routeId.Value).ToList();

        // Ensure any unmapped shipment whose OriginAddress references one of these route codes is linked
        if (driverRoutes.Count > 0)
        {
            var routeCodes = driverRoutes.Select(r => r.RouteCode).ToList();
            var unlinkedRouteShipments = await _db.Shipments
                .Include(s => s.Customer)
                .Include(s => s.Exceptions)
                .Where(s => s.RouteId == null && s.OriginAddress != null)
                .ToListAsync();

            var linkedAny = false;
            foreach (var ship in unlinkedRouteShipments)
            {
                var matchedRoute = driverRoutes.FirstOrDefault(r =>
                    ship.OriginAddress!.Contains(r.RouteCode, StringComparison.OrdinalIgnoreCase));
                if (matchedRoute != null)
                {
                    ship.RouteId = matchedRoute.Id;
                    ship.HubId ??= matchedRoute.HubId;
                    if (!matchedRoute.Shipments.Any(x => x.Id == ship.Id))
                        matchedRoute.Shipments.Add(ship);
                    linkedAny = true;
                }
            }
            if (linkedAny) await _db.SaveChangesAsync();
        }

        var routeIds = driverRoutes.Select(r => r.Id).ToList();
        var shipmentIds = driverRoutes
            .SelectMany(r => r.Shipments)
            .Select(s => s.Id)
            .ToList();

        var changes = await _db.DriverAssignmentChanges
            .Include(c => c.Route)
            .Include(c => c.Shipment)
            .Where(c =>
                c.DriverUserId == user.Id ||
                (c.RouteId.HasValue && routeIds.Contains(c.RouteId.Value)) ||
                (c.ShipmentId.HasValue && shipmentIds.Contains(c.ShipmentId.Value)))
            .OrderBy(c => c.IsAcknowledged)
            .ThenByDescending(c => c.CreatedAt)
            .Take(100)
            .ToListAsync();

        var changesByShipment = changes
            .Where(c => c.ShipmentId.HasValue)
            .GroupBy(c => c.ShipmentId!.Value)
            .ToDictionary(g => g.Key, g => g.ToList());

        var routeDtos = driverRoutes.Select(route =>
        {
            // Keep canonical route stop order so delivered stops stay in place on the map & manifest
            var orderedShipments = route.Shipments
                .OrderBy(s => s.ScheduledDelivery)
                .ThenBy(s => s.Id)
                .ToList();

            var completedCount = orderedShipments.Count(s =>
                string.Equals(s.Status, "Delivered", StringComparison.OrdinalIgnoreCase));
            var totalAssignedStops = orderedShipments.Count;

            var stops = orderedShipments.Select((s, index) =>
            {
                var stopChanges = changesByShipment.TryGetValue(s.Id, out var sc) ? sc : new List<DriverAssignmentChange>();
                var unreadStopChanges = stopChanges.Count(c => !c.IsAcknowledged);
                var latestChange = stopChanges.FirstOrDefault();
                var latestException = s.Exceptions
                    .OrderByDescending(e => e.ReportedAt)
                    .FirstOrDefault();

                return new
                {
                    id = s.Id,
                    stopNumber = index + 1,
                    trackingNumber = s.TrackingNumber,
                    status = s.Status,
                    isDelivered = string.Equals(s.Status, "Delivered", StringComparison.OrdinalIgnoreCase),
                    isException = string.Equals(s.Status, "Exception", StringComparison.OrdinalIgnoreCase) ||
                                  (latestException != null && !string.Equals(latestException.Status, "Resolved", StringComparison.OrdinalIgnoreCase)),
                    scheduledDelivery = s.ScheduledDelivery,
                    actualDelivery = s.ActualDelivery,
                    originAddress = s.OriginAddress,
                    destinationAddress = s.DestinationAddress,
                    weightKg = s.WeightKg,
                    riskScore = s.RiskScore,
                    riskLevel = s.RiskLevel ?? "Stable",
                    customerName = s.Customer?.Name ?? "Customer",
                    customerPhone = s.Customer?.Phone,
                    exceptionId = latestException?.Id,
                    exceptionType = latestException?.ExceptionType,
                    exceptionStatus = latestException?.Status,
                    exceptionDescription = latestException?.Description,
                    changeCount = stopChanges.Count,
                    unreadChangeCount = unreadStopChanges,
                    latestChangeTitle = latestChange?.Title,
                    latestChangeNewValue = latestChange?.NewValue,
                    latestChangeType = latestChange?.ChangeType
                };
            }).ToList();

            return new
            {
                id = route.Id,
                routeCode = route.RouteCode,
                driverName = route.DriverName,
                status = route.Status,
                plannedTotalStops = route.TotalStops,
                assignedStopsCount = totalAssignedStops,
                completedStopsCount = completedCount,
                pendingStopsCount = totalAssignedStops - completedCount,
                unreadChangesCount = changes.Count(c => c.RouteId == route.Id && !c.IsAcknowledged),
                hub = route.Hub == null ? null : new
                {
                    id = route.Hub.Id,
                    name = route.Hub.Name,
                    code = route.Hub.Code,
                    location = route.Hub.Location
                },
                stops
            };
        }).ToList();

        var changeDtos = changes.Select(c => new
        {
            id = c.Id,
            changeType = c.ChangeType,
            title = c.Title,
            summary = c.Summary,
            previousValue = c.PreviousValue,
            newValue = c.NewValue,
            severity = c.Severity,
            source = c.Source,
            isAcknowledged = c.IsAcknowledged,
            acknowledgedAt = c.AcknowledgedAt,
            createdAt = c.CreatedAt,
            routeId = c.RouteId,
            routeCode = c.Route?.RouteCode,
            shipmentId = c.ShipmentId,
            trackingNumber = c.Shipment?.TrackingNumber
        }).ToList();

        var allStops = routeDtos.SelectMany(r => r.stops).ToList();

        return Ok(new
        {
            driver = new
            {
                id = user.Id,
                fullName = user.FullName,
                email = user.Email,
                role = user.Role
            },
            summary = new
            {
                activeRoutesCount = routeDtos.Count,
                totalStops = allStops.Count,
                completedStops = allStops.Count(s => s.isDelivered),
                pendingStops = allStops.Count(s => !s.isDelivered),
                unreadChangesCount = changeDtos.Count(c => !c.isAcknowledged),
                totalChangesCount = changeDtos.Count,
                highRiskStopsCount = allStops.Count(s => !s.isDelivered && (s.riskScore ?? 0) >= 70)
            },
            routes = routeDtos,
            changes = changeDtos
        });
    }

    /// <summary>Acknowledge a single route/shipment change.</summary>
    [HttpPost("changes/{changeId:int}/acknowledge")]
    public async Task<IActionResult> AcknowledgeChange(int changeId)
    {
        var user = await GetCurrentUserAsync();
        if (user is null) return Unauthorized();

        var driverRouteIds = await GetDriverRouteIdsAsync(user);
        var change = await _db.DriverAssignmentChanges
            .FirstOrDefaultAsync(c => c.Id == changeId &&
                (c.DriverUserId == user.Id || (c.RouteId.HasValue && driverRouteIds.Contains(c.RouteId.Value))));

        if (change is null)
            return NotFound(new { message = $"Assigned change {changeId} not found." });

        if (!change.IsAcknowledged)
        {
            change.IsAcknowledged = true;
            change.AcknowledgedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
        }

        return Ok(new { success = true, changeId = change.Id, acknowledgedAt = change.AcknowledgedAt });
    }

    /// <summary>Acknowledge all unread changes assigned to the logged-in driver.</summary>
    [HttpPost("changes/acknowledge-all")]
    public async Task<IActionResult> AcknowledgeAllChanges()
    {
        var user = await GetCurrentUserAsync();
        if (user is null) return Unauthorized();

        var driverRouteIds = await GetDriverRouteIdsAsync(user);
        var unreadChanges = await _db.DriverAssignmentChanges
            .Where(c => !c.IsAcknowledged &&
                (c.DriverUserId == user.Id || (c.RouteId.HasValue && driverRouteIds.Contains(c.RouteId.Value))))
            .ToListAsync();

        var now = DateTime.UtcNow;
        foreach (var change in unreadChanges)
        {
            change.IsAcknowledged = true;
            change.AcknowledgedAt = now;
        }

        await _db.SaveChangesAsync();
        return Ok(new { success = true, acknowledgedCount = unreadChanges.Count });
    }

    /// <summary>Update status for one of the driver's assigned routes.</summary>
    [HttpPatch("routes/{routeId:int}/status")]
    public async Task<IActionResult> UpdateRouteStatus(int routeId, [FromBody] DriverRouteStatusDto dto)
    {
        var user = await GetCurrentUserAsync();
        if (user is null) return Unauthorized();

        var route = await _db.Routes.FirstOrDefaultAsync(r =>
            r.Id == routeId &&
            (r.DriverUserId == user.Id ||
             (r.DriverUserId == null && r.DriverName.ToLower() == user.FullName.ToLower())));

        if (route is null)
            return NotFound(new { message = $"Assigned route {routeId} not found." });

        var allowed = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "Active", "In Progress", "Completed", "Delayed"
        };

        var nextStatus = string.IsNullOrWhiteSpace(dto.Status) ? "Active" : dto.Status.Trim();
        if (!allowed.Contains(nextStatus))
            return BadRequest(new { message = "Unsupported route status." });

        route.Status = nextStatus;
        await _db.SaveChangesAsync();

        return Ok(new { success = true, routeId = route.Id, status = route.Status });
    }

    /// <summary>Mark an assigned shipment stop as Delivered.</summary>
    [HttpPost("stops/{shipmentId:int}/deliver")]
    public async Task<IActionResult> MarkStopDelivered(int shipmentId, [FromBody] DeliverStopDto? dto)
    {
        var user = await GetCurrentUserAsync();
        if (user is null) return Unauthorized();

        var driverRouteIds = await GetDriverRouteIdsAsync(user);
        var shipment = await _db.Shipments
            .Include(s => s.Route)
            .Include(s => s.Exceptions)
            .FirstOrDefaultAsync(s => s.Id == shipmentId &&
                s.RouteId.HasValue && driverRouteIds.Contains(s.RouteId.Value));

        if (shipment is null)
            return NotFound(new { message = $"Stop shipment {shipmentId} not found on your routes." });

        var now = DateTime.UtcNow;
        shipment.Status = "Delivered";
        shipment.ActualDelivery = now;
        shipment.RiskScore = 10.0;
        shipment.RiskLevel = "Stable";

        foreach (var ex in shipment.Exceptions.Where(e => !string.Equals(e.Status, "Resolved", StringComparison.OrdinalIgnoreCase)))
        {
            ex.Status = "Resolved";
            ex.ResolvedAt = now;
            var note = string.IsNullOrWhiteSpace(dto?.DeliveryNote)
                ? $"[Delivered by {user.FullName}]"
                : $"[Delivered by {user.FullName}: {dto.DeliveryNote.Trim()}]";
            ex.Description = string.IsNullOrWhiteSpace(ex.Description) ? note : $"{ex.Description} | {note}";
            if (ex.Description.Length > 1000) ex.Description = ex.Description[..1000];
        }

        // Auto-acknowledge pending changes tied to this delivered stop
        var stopChanges = await _db.DriverAssignmentChanges
            .Where(c => c.ShipmentId == shipment.Id && !c.IsAcknowledged)
            .ToListAsync();
        foreach (var ch in stopChanges)
        {
            ch.IsAcknowledged = true;
            ch.AcknowledgedAt = now;
        }

        await _db.SaveChangesAsync();

        // Mark route Completed if all shipments on it are now delivered
        if (shipment.RouteId.HasValue)
        {
            var hasRemaining = await _db.Shipments
                .AnyAsync(s => s.RouteId == shipment.RouteId.Value && s.Status != "Delivered");
            if (!hasRemaining && shipment.Route != null)
            {
                shipment.Route.Status = "Completed";
                await _db.SaveChangesAsync();
            }
        }

        return Ok(new
        {
            success = true,
            message = $"Stop {shipment.TrackingNumber} marked Delivered.",
            shipmentId = shipment.Id,
            trackingNumber = shipment.TrackingNumber,
            actualDelivery = now
        });
    }

    /// <summary>Report a live field exception on an assigned stop (surfaces in Operator Exception Queue).</summary>
    [HttpPost("stops/{shipmentId:int}/report-exception")]
    public async Task<IActionResult> ReportStopException(int shipmentId, [FromBody] ReportDriverExceptionDto dto)
    {
        var user = await GetCurrentUserAsync();
        if (user is null) return Unauthorized();

        if (string.IsNullOrWhiteSpace(dto.ExceptionType))
            return BadRequest(new { message = "ExceptionType is required." });

        var driverRouteIds = await GetDriverRouteIdsAsync(user);
        var shipment = await _db.Shipments
            .Include(s => s.Route)
            .FirstOrDefaultAsync(s => s.Id == shipmentId &&
                s.RouteId.HasValue && driverRouteIds.Contains(s.RouteId.Value));

        if (shipment is null)
            return NotFound(new { message = $"Stop shipment {shipmentId} not found on your routes." });

        var now = DateTime.UtcNow;
        var description = string.IsNullOrWhiteSpace(dto.Description)
            ? $"Reported by Driver {user.FullName} on route {shipment.Route?.RouteCode ?? "assigned"}."
            : $"[Driver {user.FullName}]: {dto.Description.Trim()}";

        var exception = new DeliveryException
        {
            ShipmentId = shipment.Id,
            ExceptionType = dto.ExceptionType.Trim(),
            Description = description.Length > 1000 ? description[..1000] : description,
            Status = "Open",
            ReportedAt = now
        };

        _db.DeliveryExceptions.Add(exception);

        shipment.Status = "Exception";
        shipment.RiskScore = Math.Max(shipment.RiskScore ?? 0, 88.0);
        shipment.RiskLevel = "Critical";

        _db.DriverAssignmentChanges.Add(new DriverAssignmentChange
        {
            ChangeType = "DriverException",
            Title = $"Field Exception Reported — {shipment.TrackingNumber}",
            Summary = $"{dto.ExceptionType.Trim()}: {description}",
            PreviousValue = "Out for delivery",
            NewValue = $"Exception ({dto.ExceptionType.Trim()})",
            Severity = "Critical",
            Source = "Driver App",
            DriverUserId = user.Id,
            RouteId = shipment.RouteId,
            ShipmentId = shipment.Id,
            IsAcknowledged = true,
            AcknowledgedAt = now,
            CreatedAt = now
        });

        await _db.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = $"Exception reported for {shipment.TrackingNumber} and escalated to Dispatch Queue.",
            exceptionId = exception.Id,
            shipmentId = shipment.Id
        });
    }

    private async Task<User?> GetCurrentUserAsync()
    {
        var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);

        if (!int.TryParse(idClaim, out var userId))
            return null;

        return await _db.Users.FirstOrDefaultAsync(u => u.Id == userId);
    }

    private async Task<List<int>> GetDriverRouteIdsAsync(User user)
    {
        return await _db.Routes
            .Where(r => r.DriverUserId == user.Id ||
                        (r.DriverUserId == null && r.DriverName.ToLower() == user.FullName.ToLower()))
            .Select(r => r.Id)
            .ToListAsync();
    }
}

public record DriverRouteStatusDto(string Status);
public record DeliverStopDto(string? DeliveryNote);
public record ReportDriverExceptionDto(string ExceptionType, string? Description);
