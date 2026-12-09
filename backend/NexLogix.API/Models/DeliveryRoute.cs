using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace NexLogix.API.Models;

[Table("DeliveryRoutes")]
public class DeliveryRoute
{
    [Key]
    public int Id { get; set; }

    [Required, MaxLength(50)]
    public string RouteCode { get; set; } = string.Empty; // e.g. "R-042", "R-018", "R-031"

    [MaxLength(100)]
    public string DriverName { get; set; } = string.Empty; // e.g. "M. Vance", "K. Torres"

    public int TotalStops { get; set; } = 28;

    [MaxLength(50)]
    public string Status { get; set; } = "Active"; // Active | Completed | Delayed

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Optional link to Driver User account
    public int? DriverUserId { get; set; }
    [ForeignKey(nameof(DriverUserId))]
    public User? DriverUser { get; set; }

    // Foreign Key to Hub
    public int HubId { get; set; }
    [ForeignKey(nameof(HubId))]
    public Hub Hub { get; set; } = null!;

    // Navigation
    public ICollection<Shipment> Shipments { get; set; } = new List<Shipment>();
    public ICollection<DriverAssignmentChange> Changes { get; set; } = new List<DriverAssignmentChange>();
}
