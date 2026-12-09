using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NexLogix.API.Data;
using NexLogix.API.Models;
using NexLogix.API.Services;

namespace NexLogix.API.Controllers;

[Authorize(Roles = "Admin,Operator,Manager")]
[ApiController]
[Route("api/admin/drivers")]
public class AdminDriversController : ControllerBase
{
    private readonly NexLogixDbContext _db;
    private readonly IDriverChangeService _driverChanges;

    public AdminDriversController(NexLogixDbContext db, IDriverChangeService driverChanges)
    {
        _db = db;
        _driverChanges = driverChanges;
    }

    /// <summary>
    /// Get all fleet drivers, their assigned routes/stops/change counts, plus all routes for assignment.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var drivers = await _db.Users
            .Where(u => u.Role == "Driver")
            .OrderBy(u => u.FullName)
            .ToListAsync();

        var routes = await _db.Routes
            .Include(r => r.Hub)
            .Include(r => r.Shipments)
            .OrderBy(r => r.RouteCode)
            .ToListAsync();

        var changes = await _db.DriverAssignmentChanges
            .AsNoTracking()
            .OrderByDescending(c => c.CreatedAt)
            .ToListAsync();

        var driverDtos = drivers.Select(d =>
        {
            var assignedRoutes = routes
                .Where(r => r.DriverUserId == d.Id ||
                            (r.DriverUserId == null && r.DriverName.Equals(d.FullName, StringComparison.OrdinalIgnoreCase)))
                .ToList();

            var assignedRouteIds = assignedRoutes.Select(r => r.Id).ToHashSet();
            var driverShipments = assignedRoutes.SelectMany(r => r.Shipments).ToList();
            var driverChanges = changes
                .Where(c => c.DriverUserId == d.Id || (c.RouteId.HasValue && assignedRouteIds.Contains(c.RouteId.Value)))
                .ToList();

            return new
            {
                id = d.Id,
                fullName = d.FullName,
                email = d.Email,
                phone = d.Phone,
                role = d.Role,
                createdAt = d.CreatedAt,
                lastLoginAt = d.LastLoginAt,
                totalStops = driverShipments.Count,
                completedStops = driverShipments.Count(s => string.Equals(s.Status, "Delivered", StringComparison.OrdinalIgnoreCase)),
                pendingStops = driverShipments.Count(s => !string.Equals(s.Status, "Delivered", StringComparison.OrdinalIgnoreCase)),
                unreadChangesCount = driverChanges.Count(c => !c.IsAcknowledged),
                totalChangesCount = driverChanges.Count,
                routes = assignedRoutes.Select(r => new
                {
                    id = r.Id,
                    routeCode = r.RouteCode,
                    status = r.Status,
                    hubName = r.Hub?.Name,
                    hubCode = r.Hub?.Code,
                    assignedStopsCount = r.Shipments.Count,
                    completedStopsCount = r.Shipments.Count(s => string.Equals(s.Status, "Delivered", StringComparison.OrdinalIgnoreCase))
                }).ToList()
            };
        }).ToList();

        var routeDtos = routes.Select(r => new
        {
            id = r.Id,
            routeCode = r.RouteCode,
            driverName = r.DriverName,
            driverUserId = r.DriverUserId,
            status = r.Status,
            totalStops = r.TotalStops,
            assignedStopsCount = r.Shipments.Count,
            hubId = r.HubId,
            hubName = r.Hub?.Name,
            hubCode = r.Hub?.Code
        }).ToList();

        return Ok(new
        {
            summary = new
            {
                totalDrivers = driverDtos.Count,
                assignedRoutesCount = routeDtos.Count(r => r.driverUserId != null),
                unassignedRoutesCount = routeDtos.Count(r => r.driverUserId == null),
                totalUnreadChanges = driverDtos.Sum(d => d.unreadChangesCount)
            },
            drivers = driverDtos,
            routes = routeDtos
        });
    }

    /// <summary>Create a new Driver account from the Admin console (optionally assigning an initial route).</summary>
    [HttpPost]
    public async Task<IActionResult> CreateDriver([FromBody] CreateDriverDto dto)
    {
        var fullName = (dto.FullName ?? string.Empty).Trim();
        var email = (dto.Email ?? string.Empty).Trim().ToLowerInvariant();
        var phone = (dto.Phone ?? string.Empty).Trim();
        var password = dto.Password ?? string.Empty;

        if (fullName.Length < 2)
            return BadRequest(new { message = "Driver full name must be at least 2 characters." });
        if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
            return BadRequest(new { message = "A valid driver email address is required." });
        if (password.Length < 6)
            return BadRequest(new { message = "Initial password must be at least 6 characters." });

        if (await _db.Users.AnyAsync(u => u.Email == email))
            return Conflict(new { message = "An account with this email already exists." });

        var driver = new User
        {
            FullName = fullName,
            Email = email,
            Phone = string.IsNullOrWhiteSpace(phone) ? null : phone,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(password, workFactor: 12),
            Role = "Driver",
            CreatedAt = DateTime.UtcNow
        };

        _db.Users.Add(driver);
        await _db.SaveChangesAsync();

        if (dto.RouteId.HasValue && dto.RouteId.Value > 0)
        {
            var route = await _db.Routes.FirstOrDefaultAsync(r => r.Id == dto.RouteId.Value);
            if (route != null)
            {
                route.DriverUserId = driver.Id;
                route.DriverName = driver.FullName;

                await _driverChanges.StageChangeAsync(new DriverChangeInput(
                    ChangeType: "RouteAssignment",
                    Title: $"Route {route.RouteCode} Assigned",
                    Summary: $"Dispatch assigned Route {route.RouteCode} to your shift.",
                    Severity: "High",
                    Source: "Dispatch Queue",
                    RouteId: route.Id,
                    DriverUserId: driver.Id,
                    PreviousValue: "Unassigned",
                    NewValue: $"Route {route.RouteCode}"
                ));

                await _db.SaveChangesAsync();
            }
        }

        return CreatedAtAction(nameof(GetAll), new { id = driver.Id }, new
        {
            success = true,
            message = $"Driver {driver.FullName} created.",
            driver = new { driver.Id, driver.FullName, driver.Email, driver.Phone, driver.Role }
        });
    }

    /// <summary>Update an existing Driver's profile details.</summary>
    [HttpPut("{driverId:int}")]
    public async Task<IActionResult> UpdateDriver(int driverId, [FromBody] UpdateDriverDto dto)
    {
        var driver = await _db.Users.FirstOrDefaultAsync(u => u.Id == driverId && u.Role == "Driver");
        if (driver is null)
            return NotFound(new { message = $"Driver {driverId} not found." });

        var fullName = (dto.FullName ?? string.Empty).Trim();
        var email = (dto.Email ?? string.Empty).Trim().ToLowerInvariant();
        var phone = (dto.Phone ?? string.Empty).Trim();

        if (fullName.Length < 2)
            return BadRequest(new { message = "Driver full name must be at least 2 characters." });
        if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
            return BadRequest(new { message = "A valid email address is required." });

        if (!string.Equals(driver.Email, email, StringComparison.OrdinalIgnoreCase) &&
            await _db.Users.AnyAsync(u => u.Email == email && u.Id != driverId))
        {
            return Conflict(new { message = "Another account already uses this email." });
        }

        driver.FullName = fullName;
        driver.Email = email;
        driver.Phone = string.IsNullOrWhiteSpace(phone) ? null : phone;

        if (!string.IsNullOrWhiteSpace(dto.NewPassword))
        {
            if (dto.NewPassword.Length < 6)
                return BadRequest(new { message = "New password must be at least 6 characters." });
            driver.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.NewPassword, workFactor: 12);
        }

        // Keep DriverName synced on assigned routes
        var assignedRoutes = await _db.Routes.Where(r => r.DriverUserId == driver.Id).ToListAsync();
        foreach (var route in assignedRoutes)
        {
            route.DriverName = driver.FullName;
        }

        await _db.SaveChangesAsync();

        return Ok(new { success = true, message = $"Updated driver {driver.FullName}." });
    }

    /// <summary>Delete a Driver account (unlinking assigned routes without deleting routes/shipments).</summary>
    [HttpDelete("{driverId:int}")]
    public async Task<IActionResult> DeleteDriver(int driverId)
    {
        var driver = await _db.Users.FirstOrDefaultAsync(u => u.Id == driverId && u.Role == "Driver");
        if (driver is null)
            return NotFound(new { message = $"Driver {driverId} not found." });

        var assignedRoutes = await _db.Routes.Where(r => r.DriverUserId == driver.Id).ToListAsync();
        foreach (var route in assignedRoutes)
        {
            route.DriverUserId = null;
            route.DriverName = "Unassigned";
        }

        var driverChanges = await _db.DriverAssignmentChanges
            .Where(c => c.DriverUserId == driver.Id)
            .ToListAsync();
        foreach (var change in driverChanges)
        {
            change.DriverUserId = null;
        }

        _db.Users.Remove(driver);
        await _db.SaveChangesAsync();

        return Ok(new { success = true, message = $"Driver {driver.FullName} removed and routes unlinked." });
    }

    /// <summary>Assign a delivery route to a driver and notify them via DriverAssignmentChange.</summary>
    [HttpPost("{driverId:int}/assign-route")]
    public async Task<IActionResult> AssignRoute(int driverId, [FromBody] AssignRouteDto dto)
    {
        var driver = await _db.Users.FirstOrDefaultAsync(u => u.Id == driverId && u.Role == "Driver");
        if (driver is null)
            return NotFound(new { message = $"Driver {driverId} not found." });

        var route = await _db.Routes.FirstOrDefaultAsync(r => r.Id == dto.RouteId);
        if (route is null)
            return NotFound(new { message = $"Route {dto.RouteId} not found." });

        var previousDriver = string.IsNullOrWhiteSpace(route.DriverName) ? "Unassigned" : route.DriverName;
        route.DriverUserId = driver.Id;
        route.DriverName = driver.FullName;

        await _driverChanges.StageChangeAsync(new DriverChangeInput(
            ChangeType: "RouteAssignment",
            Title: $"Route {route.RouteCode} Assigned to You",
            Summary: $"Dispatch assigned Route {route.RouteCode} ({route.TotalStops} planned stops) to {driver.FullName}.",
            Severity: "High",
            Source: "Dispatch Queue",
            RouteId: route.Id,
            DriverUserId: driver.Id,
            PreviousValue: previousDriver,
            NewValue: $"{driver.FullName} · Route {route.RouteCode}"
        ));

        await _db.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = $"Route {route.RouteCode} assigned to {driver.FullName}."
        });
    }

    /// <summary>Unassign a route from a driver.</summary>
    [HttpDelete("{driverId:int}/routes/{routeId:int}")]
    public async Task<IActionResult> UnassignRoute(int driverId, int routeId)
    {
        var route = await _db.Routes.FirstOrDefaultAsync(r => r.Id == routeId && r.DriverUserId == driverId);
        if (route is null)
            return NotFound(new { message = "Assigned route not found for this driver." });

        route.DriverUserId = null;
        route.DriverName = "Unassigned";
        await _db.SaveChangesAsync();

        return Ok(new { success = true, message = $"Route {route.RouteCode} unassigned." });
    }

    /// <summary>Push a custom route change / instruction directly to a driver's Changes feed.</summary>
    [HttpPost("{driverId:int}/dispatch-change")]
    public async Task<IActionResult> DispatchChangeToDriver(int driverId, [FromBody] AdminDispatchChangeDto dto)
    {
        var driver = await _db.Users.FirstOrDefaultAsync(u => u.Id == driverId && u.Role == "Driver");
        if (driver is null)
            return NotFound(new { message = $"Driver {driverId} not found." });

        if (string.IsNullOrWhiteSpace(dto.Title) || string.IsNullOrWhiteSpace(dto.Summary))
            return BadRequest(new { message = "Title and summary are required." });

        var routeId = dto.RouteId;
        if (!routeId.HasValue)
        {
            routeId = await _db.Routes
                .Where(r => r.DriverUserId == driver.Id)
                .Select(r => (int?)r.Id)
                .FirstOrDefaultAsync();
        }

        await _driverChanges.StageChangeAsync(new DriverChangeInput(
            ChangeType: string.IsNullOrWhiteSpace(dto.ChangeType) ? "RouteOptimization" : dto.ChangeType.Trim(),
            Title: dto.Title.Trim(),
            Summary: dto.Summary.Trim(),
            Severity: string.IsNullOrWhiteSpace(dto.Severity) ? "High" : dto.Severity.Trim(),
            Source: "Dispatch Queue",
            RouteId: routeId,
            DriverUserId: driver.Id,
            PreviousValue: dto.PreviousValue,
            NewValue: dto.NewValue
        ));

        await _db.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = $"Route change pushed to {driver.FullName}."
        });
    }
}

public record CreateDriverDto(string FullName, string Email, string? Phone, string Password, int? RouteId = null);
public record UpdateDriverDto(string FullName, string Email, string? Phone, string? NewPassword = null);
public record AssignRouteDto(int RouteId);
public record AdminDispatchChangeDto(
    string Title,
    string Summary,
    string? ChangeType = "RouteOptimization",
    string? Severity = "High",
    int? RouteId = null,
    string? PreviousValue = null,
    string? NewValue = null
);
