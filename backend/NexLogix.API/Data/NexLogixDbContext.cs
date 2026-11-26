using Microsoft.EntityFrameworkCore;
using NexLogix.API.Models;

namespace NexLogix.API.Data;

public class NexLogixDbContext : DbContext
{
    public NexLogixDbContext(DbContextOptions<NexLogixDbContext> options) : base(options) { }

    public DbSet<User>              Users              { get; set; }
    public DbSet<Hub>               Hubs               { get; set; }
    public DbSet<DeliveryRoute>     Routes             { get; set; }
    public DbSet<Shipment>          Shipments          { get; set; }
    public DbSet<Customer>          Customers          { get; set; }
    public DbSet<DeliveryException> DeliveryExceptions { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Unique constraints
        modelBuilder.Entity<User>()
            .HasIndex(u => u.Email)
            .IsUnique();

        modelBuilder.Entity<Shipment>()
            .HasIndex(s => s.TrackingNumber)
            .IsUnique();

        // Hub → Routes (one-to-many)
        modelBuilder.Entity<DeliveryRoute>()
            .HasOne(r => r.Hub)
            .WithMany(h => h.Routes)
            .HasForeignKey(r => r.HubId)
            .OnDelete(DeleteBehavior.Cascade);

        // Hub → Shipments (one-to-many, optional)
        modelBuilder.Entity<Shipment>()
            .HasOne(s => s.Hub)
            .WithMany(h => h.Shipments)
            .HasForeignKey(s => s.HubId)
            .OnDelete(DeleteBehavior.SetNull);

        // Route → Shipments (one-to-many, optional)
        modelBuilder.Entity<Shipment>()
            .HasOne(s => s.Route)
            .WithMany(r => r.Shipments)
            .HasForeignKey(s => s.RouteId)
            .OnDelete(DeleteBehavior.SetNull);

        // Shipment → Customer (many-to-one)
        modelBuilder.Entity<Shipment>()
            .HasOne(s => s.Customer)
            .WithMany(c => c.Shipments)
            .HasForeignKey(s => s.CustomerId)
            .OnDelete(DeleteBehavior.Restrict);

        // Shipment → User (many-to-one, optional)
        modelBuilder.Entity<Shipment>()
            .HasOne(s => s.AssignedUser)
            .WithMany(u => u.Shipments)
            .HasForeignKey(s => s.AssignedUserId)
            .OnDelete(DeleteBehavior.SetNull);

        // DeliveryException → Shipment (many-to-one)
        modelBuilder.Entity<DeliveryException>()
            .HasOne(e => e.Shipment)
            .WithMany(s => s.Exceptions)
            .HasForeignKey(e => e.ShipmentId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
