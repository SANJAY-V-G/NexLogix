using Microsoft.EntityFrameworkCore;
using NexLogix.API.Data;
using NexLogix.API.Models;

namespace NexLogix.API.Services;

public class DriverChangeService : IDriverChangeService
{
    private readonly NexLogixDbContext _db;

    public DriverChangeService(NexLogixDbContext db)
    {
        _db = db;
    }

    public async Task<DriverAssignmentChange> StageChangeAsync(DriverChangeInput input)
    {
        var resolvedDriverId = input.DriverUserId;

        if (!resolvedDriverId.HasValue && input.RouteId.HasValue)
        {
            var route = await _db.Routes
                .AsNoTracking()
                .FirstOrDefaultAsync(r => r.Id == input.RouteId.Value);

            if (route != null)
            {
                if (route.DriverUserId.HasValue)
                {
                    resolvedDriverId = route.DriverUserId;
                }
                else if (!string.IsNullOrWhiteSpace(route.DriverName))
                {
                    var matchedUser = await _db.Users
                        .AsNoTracking()
                        .FirstOrDefaultAsync(u =>
                            u.Role == "Driver" &&
                            u.FullName.ToLower() == route.DriverName.ToLower());

                    resolvedDriverId = matchedUser?.Id;
                }
            }
        }

        var change = new DriverAssignmentChange
        {
            ChangeType    = Truncate(input.ChangeType, 50) ?? "RouteOptimization",
            Title         = Truncate(input.Title, 160) ?? "Route Update",
            Summary       = Truncate(input.Summary, 1000) ?? "Dispatch updated your route.",
            PreviousValue = Truncate(input.PreviousValue, 300),
            NewValue      = Truncate(input.NewValue, 300),
            Severity      = Truncate(input.Severity, 30) ?? "Info",
            Source        = Truncate(input.Source, 80) ?? "Dispatch Queue",
            DriverUserId  = resolvedDriverId,
            RouteId       = input.RouteId,
            ShipmentId    = input.ShipmentId,
            IsAcknowledged = false,
            CreatedAt     = DateTime.UtcNow
        };

        _db.DriverAssignmentChanges.Add(change);
        return change;
    }

    private static string? Truncate(string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value)) return value;
        var trimmed = value.Trim();
        return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
    }
}
