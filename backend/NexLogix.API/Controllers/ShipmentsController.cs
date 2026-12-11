using System.Globalization;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NexLogix.API.Data;
using NexLogix.API.DTOs.Shipment;
using NexLogix.API.Services;

namespace NexLogix.API.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class ShipmentsController : ControllerBase
{
    private readonly IShipmentService _shipmentService;
    private readonly NexLogixDbContext _db;
    private readonly IDriverChangeService _driverChanges;

    public ShipmentsController(
        IShipmentService shipmentService,
        NexLogixDbContext db,
        IDriverChangeService driverChanges)
    {
        _shipmentService = shipmentService;
        _db = db;
        _driverChanges = driverChanges;
    }

    /// <summary>Get paginated list of shipments.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<ShipmentDto>), 200)]
    public async Task<IActionResult> GetAll(
        [FromQuery] int     page     = 1,
        [FromQuery] int     pageSize = 50,
        [FromQuery] string? status   = null,
        [FromQuery] string? hub      = null)
    {
        var shipments = await _shipmentService.GetShipmentsAsync(page, pageSize, status, hub);
        return Ok(shipments);
    }

    /// <summary>Get a single shipment by ID.</summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(ShipmentDto), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> GetById(int id)
    {
        try
        {
            var shipment = await _shipmentService.GetByIdAsync(id);
            return Ok(shipment);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>Create a new shipment record.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(ShipmentDto), 201)]
    public async Task<IActionResult> Create([FromBody] CreateShipmentDto dto)
    {
        var userId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "0");
        var shipment = await _shipmentService.CreateAsync(dto, userId);
        return CreatedAtAction(nameof(GetById), new { id = shipment.Id }, shipment);
    }

    /// <summary>Update shipment status.</summary>
    [HttpPatch("{id:int}/status")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateStatusDto dto)
    {
        try
        {
            await _shipmentService.UpdateStatusAsync(id, dto.Status);
            return NoContent();
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>Commit counterfactual route optimization and persist updates to MySQL.</summary>
    [HttpPost("routes/commit-dispatch")]
    [ProducesResponseType(200)]
    public async Task<IActionResult> CommitRouteDispatch([FromBody] CommitDispatchDto dto)
    {
        var rawRoute = dto.RouteName ?? "Route R-042";
        var routeCode = rawRoute.Replace("Route ", "", StringComparison.OrdinalIgnoreCase).Trim();

        var interventions = dto.InterventionsApplied ?? new List<string>();
        var hasTimeShift = interventions.Any(i => i.Contains("Shift", StringComparison.OrdinalIgnoreCase));
        var hasResolution = interventions.Any(i =>
            i.Contains("Locker", StringComparison.OrdinalIgnoreCase) ||
            i.Contains("Smart-Link", StringComparison.OrdinalIgnoreCase));

        double parsedRisk = 15.0;
        if (!string.IsNullOrWhiteSpace(dto.RiskAfter))
        {
            var cleaned = dto.RiskAfter.Replace("%", "").Trim();
            if (double.TryParse(cleaned, NumberStyles.Float, CultureInfo.InvariantCulture, out var val))
                parsedRisk = Math.Clamp(val, 0.0, 100.0);
        }

        var newRiskLevel = parsedRisk >= 70.0 ? "Critical" : (parsedRisk >= 45.0 ? "Moderate" : "Stable");

        var routeEntity = await _db.Routes
            .FirstOrDefaultAsync(r => r.RouteCode == routeCode);

        if (routeEntity != null)
            routeEntity.Status = "Optimized";

        var routeShipments = await _db.Shipments
            .Include(s => s.Route)
            .Include(s => s.Exceptions)
            .Where(s =>
                (s.Route != null && s.Route.RouteCode == routeCode) ||
                (s.OriginAddress != null && s.OriginAddress.Contains(routeCode)))
            .ToListAsync();

        var resolvedExceptionsCount = 0;
        foreach (var shipment in routeShipments)
        {
            shipment.Status = "Optimized · Dispatched";
            shipment.RiskScore = parsedRisk;
            shipment.RiskLevel = newRiskLevel;

            if (hasTimeShift)
                shipment.ScheduledDelivery = shipment.ScheduledDelivery.AddMinutes(45);

            if (hasResolution)
            {
                foreach (var ex in shipment.Exceptions.Where(e => !string.Equals(e.Status, "Resolved", StringComparison.OrdinalIgnoreCase)))
                {
                    ex.Status = "Resolved";
                    ex.ResolvedAt = DateTime.UtcNow;
                    ex.Description = string.IsNullOrWhiteSpace(ex.Description)
                        ? $"[Resolved via Route Simulator on {routeCode}]"
                        : $"{ex.Description} | [Resolved via Route Simulator on {routeCode}]";
                    resolvedExceptionsCount++;
                }
            }
        }

        var interventionSummary = interventions.Count > 0
            ? string.Join(", ", interventions)
            : "Standard optimization pass";

        await _driverChanges.StageChangeAsync(new DriverChangeInput(
            ChangeType: "RouteOptimization",
            Title: $"Route {routeCode} Dispatched & Optimized",
            Summary: $"Route Simulator committed {routeShipments.Count} stop(s) with: {interventionSummary}. New SLA breach risk: {parsedRisk:F1}%.",
            Severity: hasTimeShift ? "High" : "Info",
            Source: "Route Simulator",
            RouteId: routeEntity?.Id,
            DriverUserId: routeEntity?.DriverUserId,
            PreviousValue: $"Route {routeCode} · Unoptimized",
            NewValue: $"{dto.TimeAfter ?? "3h 52m"} · Risk {parsedRisk:F1}%"
        ));

        await _db.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = $"Committed {routeCode} in MySQL: updated {routeShipments.Count} shipment(s) and resolved {resolvedExceptionsCount} exception(s) for Driver {dto.DriverName ?? "Fleet Driver"}.",
            dispatchedAt = DateTime.UtcNow,
            route = rawRoute,
            updatedShipments = routeShipments.Count,
            resolvedExceptions = resolvedExceptionsCount,
            interventionsApplied = interventions,
            metrics = new
            {
                slaBreachRisk = $"{parsedRisk:F1}%",
                routeTime = dto.TimeAfter ?? "3h 52m",
                projectedSavings = dto.CostSavings ?? "+$23.60"
            }
        });
    }
}

public record CommitDispatchDto(
    string? RouteName,
    string? DriverName,
    List<string>? InterventionsApplied,
    string? RiskAfter,
    string? TimeAfter,
    string? CostSavings
);

public record UpdateStatusDto(string Status);
