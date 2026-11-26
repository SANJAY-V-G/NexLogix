using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace NexLogix.API.Models;

[Table("Hubs")]
public class Hub
{
    [Key]
    public int Id { get; set; }

    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(100)]
    public string Code { get; set; } = string.Empty; // e.g. "TERM-4", "TERM-2", "HUB-A", "WP-DEPOT"

    [MaxLength(255)]
    public string Location { get; set; } = string.Empty;

    public int TotalBays { get; set; } = 12;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Navigation
    public ICollection<DeliveryRoute> Routes { get; set; } = new List<DeliveryRoute>();
    public ICollection<Shipment> Shipments { get; set; } = new List<Shipment>();
}
