using Microsoft.EntityFrameworkCore;
using NexLogix.API.Models;

namespace NexLogix.API.Data;

public static class DbInitializer
{
    public static async Task SeedAsync(NexLogixDbContext db)
    {
        try
        {
            await db.Database.MigrateAsync();
        }
        catch
        {
            await db.Database.EnsureCreatedAsync();
        }

        // 1. Seed Users
        if (!await db.Users.AnyAsync())
        {
            var defaultOperator = new User
            {
                FullName     = "Alex Mercer",
                Email        = "operator@nexlogix.io",
                Phone        = "+1 (503) 555-0100",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("NexLogix@2026", 12),
                Role         = "Operator",
                CreatedAt    = DateTime.UtcNow
            };

            var adminUser = new User
            {
                FullName     = "System Admin",
                Email        = "admin@nexlogix.io",
                Phone        = "+1 (503) 555-0101",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("Admin@2026", 12),
                Role         = "Admin",
                CreatedAt    = DateTime.UtcNow
            };

            await db.Users.AddRangeAsync(defaultOperator, adminUser);
            await db.SaveChangesAsync();
        }

        // 2. Seed Hubs
        if (!await db.Hubs.AnyAsync())
        {
            var hubs = new List<Hub>
            {
                new() { Name = "North Regional Hub - Terminal 4", Code = "TERM-4", Location = "Portland, OR", TotalBays = 18 },
                new() { Name = "South Gateway Terminal 2", Code = "TERM-2", Location = "San Francisco, CA", TotalBays = 14 },
                new() { Name = "East Coast Sortation Facility - Hub A", Code = "HUB-A", Location = "New York, NY", TotalBays = 24 },
                new() { Name = "West Pacific Automated Logistics Depot", Code = "WP-DEPOT", Location = "Seattle, WA", TotalBays = 16 }
            };

            await db.Hubs.AddRangeAsync(hubs);
            await db.SaveChangesAsync();
        }

        // 3. Seed Routes
        if (!await db.Routes.AnyAsync())
        {
            var h1 = await db.Hubs.FirstOrDefaultAsync(h => h.Code == "TERM-4");
            var h2 = await db.Hubs.FirstOrDefaultAsync(h => h.Code == "TERM-2");
            var h3 = await db.Hubs.FirstOrDefaultAsync(h => h.Code == "HUB-A");
            var h4 = await db.Hubs.FirstOrDefaultAsync(h => h.Code == "WP-DEPOT");

            var routes = new List<DeliveryRoute>
            {
                // Terminal 4
                new() { RouteCode = "R-042", DriverName = "M. Vance", TotalStops = 28, HubId = h1!.Id, Status = "Active" },
                new() { RouteCode = "R-018", DriverName = "K. Torres", TotalStops = 32, HubId = h1!.Id, Status = "Active" },
                new() { RouteCode = "R-031", DriverName = "J. Sterling", TotalStops = 24, HubId = h1!.Id, Status = "Active" },
                new() { RouteCode = "R-009", DriverName = "L. Nguyen", TotalStops = 36, HubId = h1!.Id, Status = "Active" },
                new() { RouteCode = "R-026", DriverName = "R. Gomez", TotalStops = 22, HubId = h1!.Id, Status = "Active" },

                // Terminal 2
                new() { RouteCode = "R-204", DriverName = "C. Diaz", TotalStops = 30, HubId = h2!.Id, Status = "Active" },
                new() { RouteCode = "R-212", DriverName = "S. Aoki", TotalStops = 26, HubId = h2!.Id, Status = "Active" },

                // Hub A
                new() { RouteCode = "R-501", DriverName = "D. Rossi", TotalStops = 34, HubId = h3!.Id, Status = "Active" },
                new() { RouteCode = "R-512", DriverName = "T. Scott", TotalStops = 29, HubId = h3!.Id, Status = "Active" },

                // West Pacific
                new() { RouteCode = "R-710", DriverName = "A. Petrov", TotalStops = 27, HubId = h4!.Id, Status = "Active" },
                new() { RouteCode = "R-718", DriverName = "W. Bradley", TotalStops = 31, HubId = h4!.Id, Status = "Active" }
            };

            await db.Routes.AddRangeAsync(routes);
            await db.SaveChangesAsync();
        }

        // 4. Seed Customers
        if (!await db.Customers.AnyAsync())
        {
            var customers = new List<Customer>
            {
                new() { Name = "Sarah Jenkins",  Email = "sanjay.adm037@gmail.com", Phone = "+1 (503) 555-0142", Address = "1842 Oak Street, Portland, OR 97205" },
                new() { Name = "David Chen",     Email = "sanjay.adm037@gmail.com", Phone = "+1 (503) 555-0189", Address = "620 NW Everett St, Portland, OR 97209" },
                new() { Name = "Elena Rostova",  Email = "sanjay.adm037@gmail.com", Phone = "+1 (503) 555-0219", Address = "915 SE Belmont St, Portland, OR 97214" },
                new() { Name = "Marcus Vance",   Email = "sanjay.adm037@gmail.com", Phone = "+1 (503) 555-0322", Address = "247 NE Broadway, Portland, OR 97232" },
                new() { Name = "Chloe Simmons",  Email = "sanjay.adm037@gmail.com", Phone = "+1 (503) 555-0455", Address = "1030 SW Jefferson St, Portland, OR 97201" },
                new() { Name = "Brandon Lee",    Email = "sanjay.adm037@gmail.com", Phone = "+1 (415) 555-0199", Address = "742 Market St, San Francisco, CA 94102" },
                new() { Name = "Sophia Patel",   Email = "sanjay.adm037@gmail.com", Phone = "+1 (212) 555-0188", Address = "350 5th Ave, New York, NY 10118" },
                new() { Name = "Carlos Mendez",  Email = "sanjay.adm037@gmail.com", Phone = "+1 (206) 555-0177", Address = "1200 4th Ave, Seattle, WA 98101" }
            };

            await db.Customers.AddRangeAsync(customers);
            await db.SaveChangesAsync();
        }

        // 5. Seed Shipments with explicit HubId and RouteId foreign keys
        var existingShipmentsCount = await db.Shipments.CountAsync();
        if (existingShipmentsCount < 12)
        {
            var customers = await db.Customers.ToListAsync();
            var primaryUser = await db.Users.FirstOrDefaultAsync();
            var h1 = await db.Hubs.FirstOrDefaultAsync(h => h.Code == "TERM-4");
            var h2 = await db.Hubs.FirstOrDefaultAsync(h => h.Code == "TERM-2");
            var h3 = await db.Hubs.FirstOrDefaultAsync(h => h.Code == "HUB-A");
            var h4 = await db.Hubs.FirstOrDefaultAsync(h => h.Code == "WP-DEPOT");

            var r042 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-042");
            var r018 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-018");
            var r031 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-031");
            var r009 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-009");
            var r026 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-026");
            var r204 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-204");
            var r212 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-212");
            var r501 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-501");
            var r710 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-710");
            var r718 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-718");

            var c1 = customers.FirstOrDefault(c => c.Name == "Sarah Jenkins") ?? customers[0];
            var c2 = customers.FirstOrDefault(c => c.Name == "David Chen") ?? customers[1];
            var c3 = customers.FirstOrDefault(c => c.Name == "Elena Rostova") ?? customers[2];
            var c4 = customers.FirstOrDefault(c => c.Name == "Marcus Vance") ?? customers[3];
            var c5 = customers.FirstOrDefault(c => c.Name == "Chloe Simmons") ?? customers[4];
            var c6 = customers.FirstOrDefault(c => c.Name == "Brandon Lee") ?? customers[0];
            var c7 = customers.FirstOrDefault(c => c.Name == "Sophia Patel") ?? customers[1];
            var c8 = customers.FirstOrDefault(c => c.Name == "Carlos Mendez") ?? customers[2];

            var shipmentsToAdd = new List<Shipment>
            {
                // Terminal 4
                new() { TrackingNumber = "NLX-084291", Status = "At hub · delayed", ScheduledDelivery = DateTime.UtcNow.AddMinutes(28), OriginAddress = "North Regional Hub - Terminal 4 · Bay 7", DestinationAddress = "1842 Oak Street, Portland, OR 97205", WeightKg = 4.2, RiskScore = 94.0, RiskLevel = "Critical", CustomerId = c1.Id, HubId = h1?.Id, RouteId = r042?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-084176", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(46), OriginAddress = "North Regional Hub - Terminal 4 · R-018", DestinationAddress = "620 NW Everett St, Portland, OR 97209", WeightKg = 2.1, RiskScore = 91.0, RiskLevel = "Critical", CustomerId = c2.Id, HubId = h1?.Id, RouteId = r018?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-083958", Status = "At hub · delayed", ScheduledDelivery = DateTime.UtcNow.AddHours(1).AddMinutes(12), OriginAddress = "North Regional Hub - Terminal 4 · R-031", DestinationAddress = "915 SE Belmont St, Portland, OR 97214", WeightKg = 8.7, RiskScore = 89.0, RiskLevel = "Critical", CustomerId = c3.Id, HubId = h1?.Id, RouteId = r031?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-084305", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddHours(2).AddMinutes(15), OriginAddress = "North Regional Hub - Terminal 4 · R-009", DestinationAddress = "247 NE Broadway, Portland, OR 97232", WeightKg = 1.5, RiskScore = 86.0, RiskLevel = "Critical", CustomerId = c4.Id, HubId = h1?.Id, RouteId = r009?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-084012", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddHours(2).AddMinutes(45), OriginAddress = "North Regional Hub - Terminal 4 · R-026", DestinationAddress = "1030 SW Jefferson St, Portland, OR 97201", WeightKg = 3.8, RiskScore = 83.0, RiskLevel = "Critical", CustomerId = c5.Id, HubId = h1?.Id, RouteId = r026?.Id, AssignedUserId = primaryUser?.Id },

                // Terminal 2
                new() { TrackingNumber = "NLX-091402", Status = "Line-haul delay", ScheduledDelivery = DateTime.UtcNow.AddMinutes(35), OriginAddress = "South Gateway Terminal 2 · Bay 4", DestinationAddress = "742 Market St, San Francisco, CA 94102", WeightKg = 6.5, RiskScore = 88.0, RiskLevel = "Critical", CustomerId = c6.Id, HubId = h2?.Id, RouteId = r204?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-091518", Status = "Sorting backlog", ScheduledDelivery = DateTime.UtcNow.AddHours(1).AddMinutes(40), OriginAddress = "South Gateway Terminal 2 · R-204", DestinationAddress = "1055 Mission St, San Francisco, CA 94103", WeightKg = 3.4, RiskScore = 79.0, RiskLevel = "Critical", CustomerId = c6.Id, HubId = h2?.Id, RouteId = r204?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-091629", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddHours(3).AddMinutes(10), OriginAddress = "South Gateway Terminal 2 · R-212", DestinationAddress = "480 Castro St, San Francisco, CA 94114", WeightKg = 1.8, RiskScore = 48.0, RiskLevel = "Moderate", CustomerId = c6.Id, HubId = h2?.Id, RouteId = r212?.Id, AssignedUserId = primaryUser?.Id },

                // Hub A
                new() { TrackingNumber = "NLX-073104", Status = "Severe weather hold", ScheduledDelivery = DateTime.UtcNow.AddMinutes(55), OriginAddress = "East Coast Sortation Facility - Hub A · Inbound 1", DestinationAddress = "350 5th Ave, New York, NY 10118", WeightKg = 12.0, RiskScore = 96.0, RiskLevel = "Critical", CustomerId = c7.Id, HubId = h3?.Id, RouteId = r501?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-073289", Status = "At hub · delayed", ScheduledDelivery = DateTime.UtcNow.AddHours(2), OriginAddress = "East Coast Sortation Facility - Hub A · Bay 12", DestinationAddress = "158 W 23rd St, New York, NY 10011", WeightKg = 5.1, RiskScore = 82.0, RiskLevel = "Critical", CustomerId = c7.Id, HubId = h3?.Id, RouteId = r501?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-073412", Status = "Dispatched", ScheduledDelivery = DateTime.UtcNow.AddHours(4), OriginAddress = "East Coast Sortation Facility - Hub A · R-501", DestinationAddress = "88 Pine St, New York, NY 10005", WeightKg = 2.2, RiskScore = 35.0, RiskLevel = "Stable", CustomerId = c7.Id, HubId = h3?.Id, RouteId = r501?.Id, AssignedUserId = primaryUser?.Id },

                // West Pacific
                new() { TrackingNumber = "NLX-062890", Status = "Conveyor jam delay", ScheduledDelivery = DateTime.UtcNow.AddMinutes(15), OriginAddress = "West Pacific Automated Logistics Depot · Belt C", DestinationAddress = "1200 4th Ave, Seattle, WA 98101", WeightKg = 7.9, RiskScore = 92.0, RiskLevel = "Critical", CustomerId = c8.Id, HubId = h4?.Id, RouteId = r710?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-062944", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddHours(1).AddMinutes(20), OriginAddress = "West Pacific Automated Logistics Depot · R-710", DestinationAddress = "2101 7th Ave, Seattle, WA 98121", WeightKg = 4.6, RiskScore = 74.0, RiskLevel = "Moderate", CustomerId = c8.Id, HubId = h4?.Id, RouteId = r710?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-063011", Status = "In transit", ScheduledDelivery = DateTime.UtcNow.AddHours(3).AddMinutes(45), OriginAddress = "West Pacific Automated Logistics Depot · R-718", DestinationAddress = "400 Broad St, Seattle, WA 98109", WeightKg = 3.1, RiskScore = 28.0, RiskLevel = "Stable", CustomerId = c8.Id, HubId = h4?.Id, RouteId = r718?.Id, AssignedUserId = primaryUser?.Id }
            };

            foreach (var ship in shipmentsToAdd)
            {
                var existing = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == ship.TrackingNumber);
                if (existing == null)
                {
                    db.Shipments.Add(ship);
                }
                else
                {
                    existing.HubId = ship.HubId;
                    existing.RouteId = ship.RouteId;
                    existing.OriginAddress = ship.OriginAddress;
                }
            }
            await db.SaveChangesAsync();
        }

        // 6. Seed Distinct Delivery Exceptions (1 per flagged shipment, avoid duplicates)
        if (!await db.DeliveryExceptions.AnyAsync())
        {
            var s1 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-084291");
            var s2 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-084176");
            var s3 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-083958");
            var s4 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-084305");
            var s5 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-073104");

            var exceptionsToAdd = new List<DeliveryException>();

            if (s1 != null)
                exceptionsToAdd.Add(new DeliveryException { ShipmentId = s1.Id, ExceptionType = "Hub Delay", Description = "Inbound feeder truck arrived 45m behind schedule. Package missed original sorting wave at Sortation Bay 7.", Status = "Open", ReportedAt = DateTime.UtcNow.AddMinutes(-40) });

            if (s2 != null)
                exceptionsToAdd.Add(new DeliveryException { ShipmentId = s2.Id, ExceptionType = "Gate Lock", Description = "Consignee profile lacks security gate keypad entry PIN. Driver made contact attempt without response.", Status = "Open", ReportedAt = DateTime.UtcNow.AddMinutes(-25) });

            if (s3 != null)
                exceptionsToAdd.Add(new DeliveryException { ShipmentId = s3.Id, ExceptionType = "Customer Away", Description = "Direct signature required by shipper. Consignee profile indicates customer returns home after 17:30.", Status = "Open", ReportedAt = DateTime.UtcNow.AddMinutes(-15) });

            if (s4 != null)
                exceptionsToAdd.Add(new DeliveryException { ShipmentId = s4.Id, ExceptionType = "Address Anomaly", Description = "Suite or unit number missing from commercial manifest. Telematics flagged high risk of failed drop.", Status = "Open", ReportedAt = DateTime.UtcNow.AddMinutes(-10) });

            if (s5 != null)
                exceptionsToAdd.Add(new DeliveryException { ShipmentId = s5.Id, ExceptionType = "Severe Weather", Description = "Winter snow stoppage on I-87 inbound arterial. Sorting line delayed by 55m.", Status = "Open", ReportedAt = DateTime.UtcNow.AddMinutes(-50) });

            if (exceptionsToAdd.Count > 0)
            {
                await db.DeliveryExceptions.AddRangeAsync(exceptionsToAdd);
                await db.SaveChangesAsync();
            }
        }
    }
}
