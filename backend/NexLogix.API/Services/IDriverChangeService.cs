using NexLogix.API.Models;

namespace NexLogix.API.Services;

public record DriverChangeInput(
    string ChangeType,
    string Title,
    string Summary,
    string Severity = "Info",
    string Source = "Dispatch Queue",
    int? RouteId = null,
    int? ShipmentId = null,
    int? DriverUserId = null,
    string? PreviousValue = null,
    string? NewValue = null
);

public interface IDriverChangeService
{
    Task<DriverAssignmentChange> StageChangeAsync(DriverChangeInput input);
}
