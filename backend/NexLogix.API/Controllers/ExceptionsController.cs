using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NexLogix.API.Data;
using NexLogix.API.Models;
using NexLogix.API.Services;
using Microsoft.EntityFrameworkCore;

namespace NexLogix.API.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class ExceptionsController : ControllerBase
{
    private readonly NexLogixDbContext _db;
    private readonly IEmailService _emailService;
    private readonly IDriverChangeService _driverChanges;
    private readonly IConfiguration _config;
    private readonly ILogger<ExceptionsController> _logger;

    public ExceptionsController(
        NexLogixDbContext db,
        IEmailService emailService,
        IDriverChangeService driverChanges,
        IConfiguration config,
        ILogger<ExceptionsController> logger)
    {
        _db = db;
        _emailService = emailService;
        _driverChanges = driverChanges;
        _config = config;
        _logger = logger;
    }

    /// <summary>Get all delivery exceptions, optionally filtered by status.</summary>
    [HttpGet]
    public async Task<IActionResult> GetAll([FromQuery] string? status = null)
    {
        var query = _db.DeliveryExceptions
            .Include(e => e.Shipment)
                .ThenInclude(s => s.Customer)
            .Include(e => e.Shipment)
                .ThenInclude(s => s.Route)
                    .ThenInclude(r => r!.DriverUser)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(status))
            query = query.Where(e => e.Status == status);

        var exceptions = await query
            .OrderByDescending(e => e.Shipment.RiskScore)
            .ThenByDescending(e => e.ReportedAt)
            .Select(e => new
            {
                e.Id,
                e.ExceptionType,
                e.Description,
                e.Status,
                e.EvidenceFileKey,
                e.ReportedAt,
                e.ResolvedAt,
                e.ShipmentId,
                Shipment = new
                {
                    e.Shipment.Id,
                    e.Shipment.TrackingNumber,
                    e.Shipment.Status,
                    e.Shipment.ScheduledDelivery,
                    e.Shipment.OriginAddress,
                    e.Shipment.DestinationAddress,
                    e.Shipment.WeightKg,
                    e.Shipment.RiskScore,
                    e.Shipment.RiskLevel,
                    e.Shipment.RouteId,
                    RouteCode = e.Shipment.Route != null ? e.Shipment.Route.RouteCode : null,
                    DriverUserId = e.Shipment.Route != null ? e.Shipment.Route.DriverUserId : null,
                    DriverName = e.Shipment.Route != null
                        ? (e.Shipment.Route.DriverUser != null ? e.Shipment.Route.DriverUser.FullName : e.Shipment.Route.DriverName)
                        : null,
                    Customer = e.Shipment.Customer != null ? new
                    {
                        e.Shipment.Customer.Id,
                        e.Shipment.Customer.Name,
                        e.Shipment.Customer.Phone,
                        e.Shipment.Customer.Email,
                        e.Shipment.Customer.Address
                    } : null
                }
            })
            .ToListAsync();

        return Ok(exceptions);
    }

    /// <summary>Report a new delivery exception.</summary>
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] DeliveryException exception)
    {
        exception.ReportedAt = DateTime.UtcNow;
        exception.Status     = "Open";
        _db.DeliveryExceptions.Add(exception);
        await _db.SaveChangesAsync();
        return CreatedAtAction(nameof(GetAll), exception);
    }

    /// <summary>Resolve an exception with optional customer resolution details and notify the route driver.</summary>
    [HttpPatch("{id:int}/resolve")]
    public async Task<IActionResult> Resolve(int id, [FromBody] ResolveExceptionDto? dto)
    {
        var exception = await _db.DeliveryExceptions
            .Include(e => e.Shipment)
                .ThenInclude(s => s.Route)
                    .ThenInclude(r => r!.DriverUser)
            .FirstOrDefaultAsync(e => e.Id == id);

        if (exception is null) return NotFound(new { message = $"Exception {id} not found." });

        exception.Status     = "Resolved";
        exception.ResolvedAt = DateTime.UtcNow;

        var resolutionMethod = dto?.ResolutionMethod ?? "Customer Smart Link Action";
        var customerNote = dto?.CustomerNote;

        if (!string.IsNullOrWhiteSpace(customerNote))
        {
            exception.Description = string.IsNullOrWhiteSpace(exception.Description)
                ? $"[Resolved via {resolutionMethod}]: {customerNote}"
                : $"{exception.Description} | [Resolved via {resolutionMethod}]: {customerNote}";
        }

        Models.DeliveryRoute? resolvedRoute = null;
        string? driverName = null;

        if (exception.Shipment != null)
        {
            resolvedRoute = await EnsureShipmentRouteAsync(exception.Shipment);
            driverName = resolvedRoute?.DriverUser?.FullName ?? resolvedRoute?.DriverName;

            var previousAddress = exception.Shipment.DestinationAddress;
            exception.Shipment.Status = "In Transit";

            // If the customer requested a locker reroute, reflect it in the destination
            if (resolutionMethod.Contains("Locker", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(dto?.NewAddress))
            {
                exception.Shipment.DestinationAddress = dto.NewAddress;
            }

            // Drop risk to stable safe zone
            exception.Shipment.RiskScore = 18.0;
            exception.Shipment.RiskLevel = "Stable";

            var isLocker = resolutionMethod.Contains("Locker", StringComparison.OrdinalIgnoreCase);
            await _driverChanges.StageChangeAsync(new DriverChangeInput(
                ChangeType: "SmartLinkUpdate",
                Title: isLocker
                    ? $"Smart Locker Redirect — {exception.Shipment.TrackingNumber}"
                    : $"{resolutionMethod} — {exception.Shipment.TrackingNumber}",
                Summary: !string.IsNullOrWhiteSpace(customerNote)
                    ? $"Customer update on Route {resolvedRoute?.RouteCode ?? "assigned"}: {customerNote}"
                    : $"Exception resolved via {resolutionMethod} on Route {resolvedRoute?.RouteCode ?? "assigned"}.",
                Severity: isLocker ? "Critical" : "High",
                Source: "Customer Smart Link",
                RouteId: resolvedRoute?.Id ?? exception.Shipment.RouteId,
                ShipmentId: exception.Shipment.Id,
                DriverUserId: resolvedRoute?.DriverUserId,
                PreviousValue: previousAddress,
                NewValue: isLocker ? (dto?.NewAddress ?? exception.Shipment.DestinationAddress) : (customerNote ?? resolutionMethod)
            ));
        }

        await _db.SaveChangesAsync();

        return Ok(new
        {
            message = driverName != null
                ? $"Exception {id} resolved via {resolutionMethod}. Driver {driverName} ({resolvedRoute?.RouteCode}) informed."
                : $"Exception {id} successfully resolved via {resolutionMethod}.",
            resolutionMethod,
            customerNote,
            routeCode = resolvedRoute?.RouteCode,
            driverName,
            exception
        });
    }

    /// <summary>Send real Smart Link notification email to the consignee via SMTP and inform the route driver.</summary>
    [HttpPost("{id:int}/send-email")]
    public async Task<IActionResult> SendEmail(int id, [FromBody] SendEmailDto? dto)
    {
        var exception = await _db.DeliveryExceptions
            .Include(e => e.Shipment)
                .ThenInclude(s => s.Customer)
            .Include(e => e.Shipment)
                .ThenInclude(s => s.Route)
                    .ThenInclude(r => r!.DriverUser)
            .FirstOrDefaultAsync(e => e.Id == id);

        if (exception is null) return NotFound(new { message = $"Exception {id} not found." });

        var s = exception.Shipment;
        var c = s?.Customer;
        var route = s != null ? await EnsureShipmentRouteAsync(s) : null;
        var driverName = route?.DriverUser?.FullName ?? route?.DriverName;

        var recipientEmail = dto?.RecipientEmail ?? c?.Email ?? "customer@example.com";
        var recipientName  = c?.Name ?? "Valued Customer";
        var trackingNumber = s?.TrackingNumber ?? $"NLX-{exception.ShipmentId}";
        var frontendBase   = (_config["Frontend:BaseUrl"] ?? "http://localhost:3000").TrimEnd('/');
        var smartLinkUrl   = dto?.SmartLinkUrl ?? $"{frontendBase}/portal/smart-link?track={trackingNumber}&token=nx_{Guid.NewGuid():N}";

        _logger.LogInformation(
            "Mail sending started for exception {ExceptionId} (tracking {TrackingNumber}) to {RecipientEmail}.",
            id, trackingNumber, recipientEmail);

        // Inform the mapped driver immediately that a Smart Link has been sent for their stop
        if (s != null)
        {
            await _driverChanges.StageChangeAsync(new DriverChangeInput(
                ChangeType: "SmartLinkSent",
                Title: $"Smart Link Sent — {trackingNumber}",
                Summary: $"Admin sent a Smart Link to {recipientName} for {trackingNumber} ({exception.ExceptionType}) on Route {route?.RouteCode ?? "assigned"}. Watch for incoming delivery instructions.",
                Severity: "High",
                Source: "Exception Queue",
                RouteId: route?.Id ?? s.RouteId,
                ShipmentId: s.Id,
                DriverUserId: route?.DriverUserId,
                PreviousValue: $"{exception.ExceptionType} (Open)",
                NewValue: "Smart Link sent · Awaiting customer response"
            ));
            await _db.SaveChangesAsync();
        }

        try
        {
            await _emailService.SendSmartLinkEmailAsync(
                recipientEmail,
                recipientName,
                trackingNumber,
                exception.ExceptionType,
                exception.Description ?? "Delivery window risk detected on corridor wave.",
                smartLinkUrl
            );

            return Ok(new
            {
                success = true,
                message = driverName != null
                    ? $"Smart Link email dispatched to {recipientEmail}. Driver {driverName} ({route?.RouteCode}) notified."
                    : $"Smart Link email successfully dispatched to {recipientEmail}.",
                recipientEmail,
                recipientName,
                trackingNumber,
                smartLinkUrl,
                routeCode = route?.RouteCode,
                driverName,
                dispatchedAt = DateTime.UtcNow
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new
            {
                success = false,
                message = $"Email Dispatch failed: {ex.Message}. Driver {driverName ?? "assigned"} was still notified of Smart Link attempt.",
                recipientEmail,
                routeCode = route?.RouteCode,
                driverName
            });
        }
    }

    /// <summary>Record Smart Link SMS/portal dispatch from Exception Queue and inform the respective route driver.</summary>
    [HttpPost("{id:int}/notify-smart-link")]
    public async Task<IActionResult> NotifySmartLinkSent(int id, [FromBody] NotifySmartLinkDto? dto)
    {
        var exception = await _db.DeliveryExceptions
            .Include(e => e.Shipment)
                .ThenInclude(s => s.Customer)
            .Include(e => e.Shipment)
                .ThenInclude(s => s.Route)
                    .ThenInclude(r => r!.DriverUser)
            .FirstOrDefaultAsync(e => e.Id == id);

        if (exception is null) return NotFound(new { message = $"Exception {id} not found." });

        var s = exception.Shipment;
        var route = s != null ? await EnsureShipmentRouteAsync(s) : null;
        var driverName = route?.DriverUser?.FullName ?? route?.DriverName;
        var channel = string.IsNullOrWhiteSpace(dto?.Channel) ? "Smart Link SMS" : dto.Channel.Trim();

        if (s != null)
        {
            await _driverChanges.StageChangeAsync(new DriverChangeInput(
                ChangeType: "SmartLinkSent",
                Title: $"Smart Link Sent — {s.TrackingNumber}",
                Summary: $"Admin sent {channel} to {s.Customer?.Name ?? "customer"} for {s.TrackingNumber} ({exception.ExceptionType}) on Route {route?.RouteCode ?? "assigned"}.",
                Severity: "High",
                Source: "Exception Queue",
                RouteId: route?.Id ?? s.RouteId,
                ShipmentId: s.Id,
                DriverUserId: route?.DriverUserId,
                PreviousValue: $"{exception.ExceptionType} (Open)",
                NewValue: $"{channel} sent · Awaiting customer response"
            ));
            await _db.SaveChangesAsync();
        }

        return Ok(new
        {
            success = true,
            trackingNumber = s?.TrackingNumber,
            routeCode = route?.RouteCode,
            driverName,
            message = driverName != null
                ? $"Smart Link dispatched and Driver {driverName} ({route?.RouteCode}) informed."
                : "Smart Link dispatched and logged for route driver."
        });
    }

    /// <summary>Reassign exception shipment to another route and inform the mapped driver.</summary>
    [HttpPatch("{id:int}/reassign")]
    public async Task<IActionResult> Reassign(int id, [FromBody] ReassignRouteDto? dto)
    {
        var exception = await _db.DeliveryExceptions
            .Include(e => e.Shipment)
                .ThenInclude(s => s.Route)
            .FirstOrDefaultAsync(e => e.Id == id);

        if (exception is null) return NotFound(new { message = $"Exception {id} not found." });

        Models.DeliveryRoute? targetRouteEntity = null;
        if (dto?.RouteId is > 0)
        {
            targetRouteEntity = await _db.Routes
                .Include(r => r.Hub)
                .Include(r => r.DriverUser)
                .FirstOrDefaultAsync(r => r.Id == dto.RouteId.Value);
        }
        else if (!string.IsNullOrWhiteSpace(dto?.TargetRoute))
        {
            var routes = await _db.Routes
                .Include(r => r.Hub)
                .Include(r => r.DriverUser)
                .ToListAsync();
            targetRouteEntity = routes.FirstOrDefault(r =>
                dto.TargetRoute.Contains(r.RouteCode, StringComparison.OrdinalIgnoreCase));
        }

        var targetRouteLabel = targetRouteEntity != null
            ? $"{targetRouteEntity.Hub?.Name ?? "Terminal"} · {targetRouteEntity.RouteCode}"
            : (dto?.TargetRoute ?? "Terminal 4 · R-099 Standby");

        var previousRouteText = exception.Shipment?.OriginAddress;
        if (exception.Shipment != null)
        {
            exception.Shipment.OriginAddress = targetRouteLabel;
            exception.Shipment.Status = "Reassigned";

            if (targetRouteEntity != null)
            {
                exception.Shipment.RouteId = targetRouteEntity.Id;
                exception.Shipment.HubId = targetRouteEntity.HubId;
            }

            var targetDriverName = targetRouteEntity?.DriverUser?.FullName ?? targetRouteEntity?.DriverName;

            await _driverChanges.StageChangeAsync(new DriverChangeInput(
                ChangeType: "ExceptionReassign",
                Title: $"Stop Assigned to Route {targetRouteEntity?.RouteCode ?? "Standby"} — {exception.Shipment.TrackingNumber}",
                Summary: $"Dispatch reassigned {exception.Shipment.TrackingNumber} ({exception.ExceptionType}) to {targetRouteLabel}{(targetDriverName != null ? $" (Driver {targetDriverName})" : "")}.",
                Severity: "High",
                Source: "Exception Queue",
                RouteId: exception.Shipment.RouteId,
                ShipmentId: exception.Shipment.Id,
                DriverUserId: targetRouteEntity?.DriverUserId,
                PreviousValue: previousRouteText,
                NewValue: targetRouteLabel
            ));
        }

        exception.Status = "Escalated";
        await _db.SaveChangesAsync();

        var driverDisplay = targetRouteEntity?.DriverUser?.FullName ?? targetRouteEntity?.DriverName;
        return Ok(new
        {
            message = driverDisplay != null
                ? $"Shipment reassigned to {targetRouteLabel} (Driver {driverDisplay} notified)."
                : $"Shipment reassigned to {targetRouteLabel}.",
            routeCode = targetRouteEntity?.RouteCode,
            driverName = driverDisplay,
            exception
        });
    }

    /// <summary>Public customer Smart Link lookup by tracking number.</summary>
    [AllowAnonymous]
    [HttpGet("portal/{trackingNumber}")]
    public async Task<IActionResult> GetPortalDetails(string trackingNumber)
    {
        var normalizedTrack = Uri.UnescapeDataString(trackingNumber).Trim();
        if (normalizedTrack.StartsWith("#NX-", StringComparison.OrdinalIgnoreCase))
            normalizedTrack = "NLX-" + normalizedTrack[4..];

        var shipment = await _db.Shipments
            .Include(s => s.Customer)
            .Include(s => s.Exceptions)
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TrackingNumber == normalizedTrack);

        if (shipment is null)
            return NotFound(new { message = $"Tracking number {normalizedTrack} not found." });

        var latestException = shipment.Exceptions
            .OrderByDescending(e => e.ReportedAt)
            .FirstOrDefault();

        return Ok(new
        {
            trackingNumber = shipment.TrackingNumber,
            shipmentStatus = shipment.Status,
            destinationAddress = shipment.DestinationAddress,
            scheduledDelivery = shipment.ScheduledDelivery,
            customerName = shipment.Customer?.Name ?? "Valued Customer",
            exceptionId = latestException?.Id,
            exceptionType = latestException?.ExceptionType ?? "Delivery Update",
            exceptionDescription = latestException?.Description ?? "Delivery requires your confirmation.",
            exceptionStatus = latestException?.Status ?? "Open",
            resolvedAt = latestException?.ResolvedAt
        });
    }

    /// <summary>Public customer Smart Link resolution submission.</summary>
    [AllowAnonymous]
    [HttpPost("portal/{trackingNumber}/resolve")]
    public async Task<IActionResult> ResolveViaPortal(string trackingNumber, [FromBody] ResolveExceptionDto dto)
    {
        var normalizedTrack = Uri.UnescapeDataString(trackingNumber).Trim();
        if (normalizedTrack.StartsWith("#NX-", StringComparison.OrdinalIgnoreCase))
            normalizedTrack = "NLX-" + normalizedTrack[4..];

        var shipment = await _db.Shipments
            .Include(s => s.Exceptions)
            .Include(s => s.Route)
                .ThenInclude(r => r!.DriverUser)
            .FirstOrDefaultAsync(s => s.TrackingNumber == normalizedTrack);

        if (shipment is null)
            return NotFound(new { message = $"Tracking number {normalizedTrack} not found." });

        var resolvedRoute = await EnsureShipmentRouteAsync(shipment);
        var driverName = resolvedRoute?.DriverUser?.FullName ?? resolvedRoute?.DriverName;

        var exception = shipment.Exceptions
            .OrderByDescending(e => e.ReportedAt)
            .FirstOrDefault();

        var resolutionMethod = string.IsNullOrWhiteSpace(dto.ResolutionMethod)
            ? "Customer Smart Link Action"
            : dto.ResolutionMethod;

        if (exception != null)
        {
            exception.Status = "Resolved";
            exception.ResolvedAt = DateTime.UtcNow;

            if (!string.IsNullOrWhiteSpace(dto.CustomerNote))
            {
                exception.Description = string.IsNullOrWhiteSpace(exception.Description)
                    ? $"[Resolved via {resolutionMethod}]: {dto.CustomerNote}"
                    : $"{exception.Description} | [Resolved via {resolutionMethod}]: {dto.CustomerNote}";
            }
        }

        var previousAddress = shipment.DestinationAddress;
        shipment.Status = "In Transit";
        if (resolutionMethod.Contains("Locker", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(dto.NewAddress))
        {
            shipment.DestinationAddress = dto.NewAddress;
        }
        shipment.RiskScore = 18.0;
        shipment.RiskLevel = "Stable";

        var isLocker = resolutionMethod.Contains("Locker", StringComparison.OrdinalIgnoreCase);
        var changeTitle = isLocker
            ? $"Smart Locker Redirect — {shipment.TrackingNumber}"
            : $"{resolutionMethod} — {shipment.TrackingNumber}";
        var changeSummary = !string.IsNullOrWhiteSpace(dto.CustomerNote)
            ? $"Customer submitted via Smart Link on Route {resolvedRoute?.RouteCode ?? "assigned"}: {dto.CustomerNote}"
            : $"Customer confirmed {resolutionMethod} via Smart Link portal.";

        await _driverChanges.StageChangeAsync(new DriverChangeInput(
            ChangeType: "SmartLinkUpdate",
            Title: changeTitle,
            Summary: changeSummary,
            Severity: isLocker ? "Critical" : "High",
            Source: "Customer Smart Link",
            RouteId: resolvedRoute?.Id ?? shipment.RouteId,
            ShipmentId: shipment.Id,
            DriverUserId: resolvedRoute?.DriverUserId,
            PreviousValue: previousAddress,
            NewValue: isLocker ? (dto.NewAddress ?? shipment.DestinationAddress) : (dto.CustomerNote ?? resolutionMethod)
        ));

        await _db.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = driverName != null
                ? $"Thank you! Parcel {trackingNumber} updated via {resolutionMethod}. Driver {driverName} ({resolvedRoute?.RouteCode}) informed."
                : $"Thank you! Parcel {trackingNumber} updated via {resolutionMethod}.",
            trackingNumber,
            resolutionMethod,
            routeCode = resolvedRoute?.RouteCode,
            driverName,
            resolvedAt = exception?.ResolvedAt ?? DateTime.UtcNow
        });
    }

    private async Task<DeliveryRoute?> EnsureShipmentRouteAsync(Shipment shipment)
    {
        if (shipment.Route != null)
            return shipment.Route;

        if (shipment.RouteId.HasValue)
        {
            var routeById = await _db.Routes
                .Include(r => r.DriverUser)
                .FirstOrDefaultAsync(r => r.Id == shipment.RouteId.Value);
            if (routeById != null)
            {
                shipment.Route = routeById;
                return routeById;
            }
        }

        if (!string.IsNullOrWhiteSpace(shipment.OriginAddress))
        {
            var routes = await _db.Routes
                .Include(r => r.DriverUser)
                .ToListAsync();
            var matched = routes.FirstOrDefault(r =>
                shipment.OriginAddress.Contains(r.RouteCode, StringComparison.OrdinalIgnoreCase));
            if (matched != null)
            {
                shipment.RouteId = matched.Id;
                shipment.HubId ??= matched.HubId;
                shipment.Route = matched;
                return matched;
            }
        }

        return null;
    }
}

public record ResolveExceptionDto(string? ResolutionMethod, string? CustomerNote, string? NewAddress);
public record SendEmailDto(string? RecipientEmail, string? SmartLinkUrl);
public record NotifySmartLinkDto(string? Channel);
public record ReassignRouteDto(string? TargetRoute, int? RouteId = null);
