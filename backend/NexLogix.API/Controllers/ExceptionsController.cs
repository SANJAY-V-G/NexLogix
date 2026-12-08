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
    private readonly IConfiguration _config;
    private readonly ILogger<ExceptionsController> _logger;

    public ExceptionsController(
        NexLogixDbContext db,
        IEmailService emailService,
        IConfiguration config,
        ILogger<ExceptionsController> logger)
    {
        _db = db;
        _emailService = emailService;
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

    /// <summary>Resolve an exception with optional customer resolution details.</summary>
    [HttpPatch("{id:int}/resolve")]
    public async Task<IActionResult> Resolve(int id, [FromBody] ResolveExceptionDto? dto)
    {
        var exception = await _db.DeliveryExceptions
            .Include(e => e.Shipment)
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

        if (exception.Shipment != null)
        {
            exception.Shipment.Status = "In Transit";
            
            // If the customer requested a locker reroute, reflect it in the destination
            if (resolutionMethod.Contains("Locker", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(dto?.NewAddress))
            {
                exception.Shipment.DestinationAddress = dto.NewAddress;
            }

            // Drop risk to stable safe zone
            exception.Shipment.RiskScore = 18.0;
            exception.Shipment.RiskLevel = "Stable";
        }

        await _db.SaveChangesAsync();

        return Ok(new 
        { 
            message = $"Exception {id} successfully resolved via {resolutionMethod}.", 
            resolutionMethod,
            customerNote,
            exception 
        });
    }

    /// <summary>Send real Smart Link notification email to the consignee via Gmail SMTP.</summary>
    [HttpPost("{id:int}/send-email")]
    public async Task<IActionResult> SendEmail(int id, [FromBody] SendEmailDto? dto)
    {
        var exception = await _db.DeliveryExceptions
            .Include(e => e.Shipment)
                .ThenInclude(s => s.Customer)
            .FirstOrDefaultAsync(e => e.Id == id);

        if (exception is null) return NotFound(new { message = $"Exception {id} not found." });

        var s = exception.Shipment;
        var c = s?.Customer;

        var recipientEmail = dto?.RecipientEmail ?? c?.Email ?? "customer@example.com";
        var recipientName  = c?.Name ?? "Valued Customer";
        var trackingNumber = s?.TrackingNumber ?? $"NLX-{exception.ShipmentId}";
        var frontendBase   = (_config["Frontend:BaseUrl"] ?? "http://localhost:3000").TrimEnd('/');
        var smartLinkUrl   = dto?.SmartLinkUrl ?? $"{frontendBase}/portal/smart-link?track={trackingNumber}&token=nx_{Guid.NewGuid():N}";

        _logger.LogInformation(
            "Mail sending started for exception {ExceptionId} (tracking {TrackingNumber}) to {RecipientEmail}.",
            id, trackingNumber, recipientEmail);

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
                message = $"Smart Link email successfully dispatched to {recipientEmail}.",
                recipientEmail,
                recipientName,
                trackingNumber,
                smartLinkUrl,
                dispatchedAt = DateTime.UtcNow
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new
            {
                success = false,
                message = $"Email Dispatch failed: {ex.Message}. Check Brevo/SMTP email settings.",
                recipientEmail
            });
        }
    }

    /// <summary>Reassign exception shipment to another route.</summary>
    [HttpPatch("{id:int}/reassign")]
    public async Task<IActionResult> Reassign(int id, [FromBody] ReassignRouteDto? dto)
    {
        var exception = await _db.DeliveryExceptions
            .Include(e => e.Shipment)
            .FirstOrDefaultAsync(e => e.Id == id);

        if (exception is null) return NotFound(new { message = $"Exception {id} not found." });

        var targetRoute = dto?.TargetRoute ?? "Terminal 4 · R-099 Standby";
        if (exception.Shipment != null)
        {
            exception.Shipment.OriginAddress = targetRoute;
            exception.Shipment.Status = "Reassigned";
        }

        exception.Status = "Escalated";
        await _db.SaveChangesAsync();

        return Ok(new { message = $"Shipment reassigned to {targetRoute}.", exception });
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
            .FirstOrDefaultAsync(s => s.TrackingNumber == normalizedTrack);

        if (shipment is null)
            return NotFound(new { message = $"Tracking number {normalizedTrack} not found." });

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

        shipment.Status = "In Transit";
        if (resolutionMethod.Contains("Locker", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(dto.NewAddress))
        {
            shipment.DestinationAddress = dto.NewAddress;
        }
        shipment.RiskScore = 18.0;
        shipment.RiskLevel = "Stable";

        await _db.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = $"Thank you! Parcel {trackingNumber} updated via {resolutionMethod}.",
            trackingNumber,
            resolutionMethod,
            resolvedAt = exception?.ResolvedAt ?? DateTime.UtcNow
        });
    }
}

public record ResolveExceptionDto(string? ResolutionMethod, string? CustomerNote, string? NewAddress);
public record SendEmailDto(string? RecipientEmail, string? SmartLinkUrl);
public record ReassignRouteDto(string? TargetRoute);
