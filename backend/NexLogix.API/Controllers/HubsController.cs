using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NexLogix.API.Data;
using NexLogix.API.Models;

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
}
