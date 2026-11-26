using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NexLogix.API.Data;
using NexLogix.API.Models;
using Microsoft.EntityFrameworkCore;

namespace NexLogix.API.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class ExceptionsController : ControllerBase
{
    private readonly NexLogixDbContext _db;

    public ExceptionsController(NexLogixDbContext db)
    {
        _db = db;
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
}

public record ResolveExceptionDto(string? ResolutionMethod, string? CustomerNote, string? NewAddress);
public record ReassignRouteDto(string? TargetRoute);
