using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace NexLogix.API.Models;

[Table("DriverAssignmentChanges")]
public class DriverAssignmentChange
{
    [Key]
    public int Id { get; set; }

    /// <summary>
    /// SmartLinkUpdate | RouteOptimization | BayReassign | PreAlertShift | ExceptionReassign | DriverException
    /// </summary>
    [Required, MaxLength(50)]
    public string ChangeType { get; set; } = "RouteOptimization";

    [Required, MaxLength(160)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(1000)]
    public string Summary { get; set; } = string.Empty;

    [MaxLength(300)]
    public string? PreviousValue { get; set; }

    [MaxLength(300)]
    public string? NewValue { get; set; }

    /// <summary>Critical | High | Info</summary>
    [Required, MaxLength(30)]
    public string Severity { get; set; } = "Info";

    /// <summary>Customer Smart Link | Route Simulator | Hub Telematics | Dispatch Queue | Driver App</summary>
    [Required, MaxLength(80)]
    public string Source { get; set; } = "Dispatch Queue";

    public bool IsAcknowledged { get; set; } = false;
    public DateTime? AcknowledgedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Foreign Keys
    public int? DriverUserId { get; set; }
    [ForeignKey(nameof(DriverUserId))]
    public User? DriverUser { get; set; }

    public int? RouteId { get; set; }
    [ForeignKey(nameof(RouteId))]
    public DeliveryRoute? Route { get; set; }

    public int? ShipmentId { get; set; }
    [ForeignKey(nameof(ShipmentId))]
    public Shipment? Shipment { get; set; }
}
