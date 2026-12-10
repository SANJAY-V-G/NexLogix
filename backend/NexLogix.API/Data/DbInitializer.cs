using Microsoft.EntityFrameworkCore;
using NexLogix.API.Models;

namespace NexLogix.API.Data;

public static class DbInitializer
{
    public static async Task SeedAsync(NexLogixDbContext db)
    {
        if (db.Database.ProviderName?.Contains("MySql", StringComparison.OrdinalIgnoreCase) == true)
        {
            await db.Database.EnsureCreatedAsync();
            await EnsureMySqlDriverSchemaAsync(db);
        }
        else
        {
            try
            {
                await db.Database.MigrateAsync();
            }
            catch
            {
                await db.Database.EnsureCreatedAsync();
            }
        }

        // 1. Seed Users (Operators, Admin, and Fleet Drivers for ALL routes — idempotent by email)
        var seedUsers = new List<(string FullName, string Email, string Phone, string Password, string Role)>
        {
            ("Alex Mercer", "operator@nexlogix.io", "+1 (503) 555-0100", "NexLogix@2026", "Operator"),
            ("System Admin", "admin@nexlogix.io", "+1 (503) 555-0101", "Admin@2026", "Admin"),
            ("M. Vance", "m.vance@nexlogix.io", "+1 (503) 555-0201", "Driver@2026", "Driver"),
            ("K. Torres", "k.torres@nexlogix.io", "+1 (503) 555-0202", "Driver@2026", "Driver"),
            ("J. Sterling", "j.sterling@nexlogix.io", "+1 (503) 555-0203", "Driver@2026", "Driver"),
            ("L. Nguyen", "l.nguyen@nexlogix.io", "+1 (503) 555-0204", "Driver@2026", "Driver"),
            ("R. Gomez", "r.gomez@nexlogix.io", "+1 (503) 555-0205", "Driver@2026", "Driver"),
            ("C. Diaz", "c.diaz@nexlogix.io", "+1 (415) 555-0206", "Driver@2026", "Driver"),
            ("S. Aoki", "s.aoki@nexlogix.io", "+1 (415) 555-0207", "Driver@2026", "Driver"),
            ("D. Rossi", "d.rossi@nexlogix.io", "+1 (212) 555-0208", "Driver@2026", "Driver"),
            ("T. Scott", "t.scott@nexlogix.io", "+1 (212) 555-0209", "Driver@2026", "Driver"),
            ("A. Petrov", "a.petrov@nexlogix.io", "+1 (206) 555-0210", "Driver@2026", "Driver"),
            ("W. Bradley", "w.bradley@nexlogix.io", "+1 (206) 555-0211", "Driver@2026", "Driver"),
        };

        var existingEmails = await db.Users.Select(u => u.Email).ToListAsync();
        var existingEmailSet = new HashSet<string>(existingEmails, StringComparer.OrdinalIgnoreCase);
        var newUsers = seedUsers
            .Where(u => !existingEmailSet.Contains(u.Email))
            .Select(u => new User
            {
                FullName     = u.FullName,
                Email        = u.Email,
                Phone        = u.Phone,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(u.Password, 12),
                Role         = u.Role,
                CreatedAt    = DateTime.UtcNow
            })
            .ToList();

        if (newUsers.Count > 0)
        {
            await db.Users.AddRangeAsync(newUsers);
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

        // 3b. Link Driver Users to matching DeliveryRoutes
        var driverUsers = await db.Users
            .Where(u => u.Role == "Driver")
            .ToListAsync();
        if (driverUsers.Count > 0)
        {
            var routesNeedingDriver = await db.Routes
                .Where(r => r.DriverUserId == null)
                .ToListAsync();

            var linkedAny = false;
            foreach (var route in routesNeedingDriver)
            {
                var matchedDriver = driverUsers.FirstOrDefault(d =>
                    string.Equals(d.FullName, route.DriverName, StringComparison.OrdinalIgnoreCase));
                if (matchedDriver != null)
                {
                    route.DriverUserId = matchedDriver.Id;
                    linkedAny = true;
                }
            }
            if (linkedAny) await db.SaveChangesAsync();
        }

        // 4. Seed Customers
        if (!await db.Customers.AnyAsync())
        {
            var customers = new List<Customer>
            {
                new() { Name = "Sarah Jenkins",  Email = "nexlogix486@gmail.com", Phone = "+1 (503) 555-0142", Address = "1842 Oak Street, Portland, OR 97205" },
                new() { Name = "David Chen",     Email = "nexlogix486@gmail.com", Phone = "+1 (503) 555-0189", Address = "620 NW Everett St, Portland, OR 97209" },
                new() { Name = "Elena Rostova",  Email = "nexlogix486@gmail.com", Phone = "+1 (503) 555-0219", Address = "915 SE Belmont St, Portland, OR 97214" },
                new() { Name = "Marcus Vance",   Email = "nexlogix486@gmail.com", Phone = "+1 (503) 555-0322", Address = "247 NE Broadway, Portland, OR 97232" },
                new() { Name = "Chloe Simmons",  Email = "nexlogix486@gmail.com", Phone = "+1 (503) 555-0455", Address = "1030 SW Jefferson St, Portland, OR 97201" },
                new() { Name = "Brandon Lee",    Email = "nexlogix486@gmail.com", Phone = "+1 (415) 555-0199", Address = "742 Market St, San Francisco, CA 94102" },
                new() { Name = "Sophia Patel",   Email = "nexlogix486@gmail.com", Phone = "+1 (212) 555-0188", Address = "350 5th Ave, New York, NY 10118" },
                new() { Name = "Carlos Mendez",  Email = "nexlogix486@gmail.com", Phone = "+1 (206) 555-0177", Address = "1200 4th Ave, Seattle, WA 98101" }
            };

            await db.Customers.AddRangeAsync(customers);
            await db.SaveChangesAsync();
        }
        else
        {
            var oldDemoCustomers = await db.Customers
                .Where(c => c.Email == "sanjay.adm037@gmail.com")
                .ToListAsync();
            if (oldDemoCustomers.Count > 0)
            {
                foreach (var customer in oldDemoCustomers)
                {
                    customer.Email = "nexlogix486@gmail.com";
                }
                await db.SaveChangesAsync();
            }
        }

        // 5. Seed Shipments with explicit HubId and RouteId foreign keys
        var existingShipmentsCount = await db.Shipments.CountAsync();
        var hasDelivered = await db.Shipments.AnyAsync(s => s.Status == "Delivered");
        if (existingShipmentsCount < 22 && !hasDelivered)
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
            var r512 = await db.Routes.FirstOrDefaultAsync(r => r.RouteCode == "R-512");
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
                // Terminal 4 (3 hub-stuck)
                new() { TrackingNumber = "NLX-084291", Status = "At hub · delayed", ScheduledDelivery = DateTime.UtcNow.AddMinutes(28), OriginAddress = "North Regional Hub - Terminal 4 · Bay 7", DestinationAddress = "1842 Oak Street, Portland, OR 97205", WeightKg = 4.2, RiskScore = 94.0, RiskLevel = "Critical", CustomerId = c1.Id, HubId = h1?.Id, RouteId = r042?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-084176", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(46), OriginAddress = "North Regional Hub - Terminal 4 · R-018", DestinationAddress = "620 NW Everett St, Portland, OR 97209", WeightKg = 2.1, RiskScore = 91.0, RiskLevel = "Critical", CustomerId = c2.Id, HubId = h1?.Id, RouteId = r018?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-083958", Status = "At hub · delayed", ScheduledDelivery = DateTime.UtcNow.AddHours(1).AddMinutes(12), OriginAddress = "North Regional Hub - Terminal 4 · R-031", DestinationAddress = "915 SE Belmont St, Portland, OR 97214", WeightKg = 8.7, RiskScore = 89.0, RiskLevel = "Critical", CustomerId = c3.Id, HubId = h1?.Id, RouteId = r031?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-084488", Status = "Sorting backlog", ScheduledDelivery = DateTime.UtcNow.AddMinutes(50), OriginAddress = "North Regional Hub - Terminal 4 · Belt B", DestinationAddress = "1410 SW Morrison St, Portland, OR 97205", WeightKg = 5.1, RiskScore = 86.0, RiskLevel = "Critical", CustomerId = c4.Id, HubId = h1?.Id, RouteId = r009?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-084305", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddHours(2).AddMinutes(15), OriginAddress = "North Regional Hub - Terminal 4 · R-009", DestinationAddress = "247 NE Broadway, Portland, OR 97232", WeightKg = 1.5, RiskScore = 86.0, RiskLevel = "Critical", CustomerId = c4.Id, HubId = h1?.Id, RouteId = r009?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-084012", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddHours(2).AddMinutes(45), OriginAddress = "North Regional Hub - Terminal 4 · R-026", DestinationAddress = "1030 SW Jefferson St, Portland, OR 97201", WeightKg = 3.8, RiskScore = 83.0, RiskLevel = "Critical", CustomerId = c5.Id, HubId = h1?.Id, RouteId = r026?.Id, AssignedUserId = primaryUser?.Id },

                // Terminal 2 (1 hub-stuck → Warning state)
                new() { TrackingNumber = "NLX-091402", Status = "Line-haul delay", ScheduledDelivery = DateTime.UtcNow.AddMinutes(35), OriginAddress = "South Gateway Terminal 2 · Bay 4", DestinationAddress = "742 Market St, San Francisco, CA 94102", WeightKg = 6.5, RiskScore = 88.0, RiskLevel = "Critical", CustomerId = c6.Id, HubId = h2?.Id, RouteId = r204?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-091518", Status = "In transit", ScheduledDelivery = DateTime.UtcNow.AddHours(1).AddMinutes(40), OriginAddress = "South Gateway Terminal 2 · R-204", DestinationAddress = "1055 Mission St, San Francisco, CA 94103", WeightKg = 3.4, RiskScore = 42.0, RiskLevel = "Moderate", CustomerId = c6.Id, HubId = h2?.Id, RouteId = r204?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-091629", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddHours(3).AddMinutes(10), OriginAddress = "South Gateway Terminal 2 · R-212", DestinationAddress = "480 Castro St, San Francisco, CA 94114", WeightKg = 1.8, RiskScore = 48.0, RiskLevel = "Moderate", CustomerId = c6.Id, HubId = h2?.Id, RouteId = r212?.Id, AssignedUserId = primaryUser?.Id },

                // Hub A (4 hub-stuck → Heavy backlog)
                new() { TrackingNumber = "NLX-073104", Status = "Severe weather hold", ScheduledDelivery = DateTime.UtcNow.AddMinutes(55), OriginAddress = "East Coast Sortation Facility - Hub A · Inbound 1", DestinationAddress = "350 5th Ave, New York, NY 10118", WeightKg = 12.0, RiskScore = 96.0, RiskLevel = "Critical", CustomerId = c7.Id, HubId = h3?.Id, RouteId = r501?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-073289", Status = "At hub · delayed", ScheduledDelivery = DateTime.UtcNow.AddHours(2), OriginAddress = "East Coast Sortation Facility - Hub A · Bay 12", DestinationAddress = "158 W 23rd St, New York, NY 10011", WeightKg = 5.1, RiskScore = 82.0, RiskLevel = "Critical", CustomerId = c7.Id, HubId = h3?.Id, RouteId = r501?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-073215", Status = "Conveyor jam delay", ScheduledDelivery = DateTime.UtcNow.AddMinutes(70), OriginAddress = "East Coast Sortation Facility - Hub A · Inbound 2", DestinationAddress = "75 Wall St, New York, NY 10005", WeightKg = 3.7, RiskScore = 81.0, RiskLevel = "Moderate", CustomerId = c7.Id, HubId = h3?.Id, RouteId = r501?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-073268", Status = "Sorting backlog", ScheduledDelivery = DateTime.UtcNow.AddMinutes(80), OriginAddress = "East Coast Sortation Facility - Hub A · Belt B", DestinationAddress = "11 Madison Ave, New York, NY 10010", WeightKg = 4.9, RiskScore = 78.0, RiskLevel = "Moderate", CustomerId = c7.Id, HubId = h3?.Id, RouteId = r512?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-073412", Status = "Dispatched", ScheduledDelivery = DateTime.UtcNow.AddHours(4), OriginAddress = "East Coast Sortation Facility - Hub A · R-501", DestinationAddress = "88 Pine St, New York, NY 10005", WeightKg = 2.2, RiskScore = 35.0, RiskLevel = "Stable", CustomerId = c7.Id, HubId = h3?.Id, RouteId = r501?.Id, AssignedUserId = primaryUser?.Id },

                // West Pacific
                new() { TrackingNumber = "NLX-062890", Status = "Conveyor jam delay", ScheduledDelivery = DateTime.UtcNow.AddMinutes(15), OriginAddress = "West Pacific Automated Logistics Depot · Belt C", DestinationAddress = "1200 4th Ave, Seattle, WA 98101", WeightKg = 7.9, RiskScore = 92.0, RiskLevel = "Critical", CustomerId = c8.Id, HubId = h4?.Id, RouteId = r710?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-062912", Status = "Sorting backlog", ScheduledDelivery = DateTime.UtcNow.AddMinutes(58), OriginAddress = "West Pacific Automated Logistics Depot · Belt C", DestinationAddress = "901 5th Ave, Seattle, WA 98164", WeightKg = 5.6, RiskScore = 85.0, RiskLevel = "Critical", CustomerId = c8.Id, HubId = h4?.Id, RouteId = r718?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-062944", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddHours(1).AddMinutes(20), OriginAddress = "West Pacific Automated Logistics Depot · R-710", DestinationAddress = "2101 7th Ave, Seattle, WA 98121", WeightKg = 4.6, RiskScore = 74.0, RiskLevel = "Moderate", CustomerId = c8.Id, HubId = h4?.Id, RouteId = r710?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-063011", Status = "In transit", ScheduledDelivery = DateTime.UtcNow.AddHours(3).AddMinutes(45), OriginAddress = "West Pacific Automated Logistics Depot · R-718", DestinationAddress = "400 Broad St, Seattle, WA 98109", WeightKg = 3.1, RiskScore = 28.0, RiskLevel = "Stable", CustomerId = c8.Id, HubId = h4?.Id, RouteId = r718?.Id, AssignedUserId = primaryUser?.Id },

                // Delivered Parcels across all 4 hubs (for completed-delivery visibility & analytics)
                new() { TrackingNumber = "NLX-084510", Status = "Delivered", ScheduledDelivery = DateTime.UtcNow.AddDays(-2), ActualDelivery = DateTime.UtcNow.AddDays(-2).AddMinutes(-15), OriginAddress = "North Regional Hub - Terminal 4 · R-009", DestinationAddress = "740 NW Flanders St, Portland, OR 97209", WeightKg = 3.4, RiskScore = 18.0, PredictedRiskScore = 88.0, RiskLevel = "Stable", CustomerId = c1.Id, HubId = h1?.Id, RouteId = r009?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-091740", Status = "Delivered", ScheduledDelivery = DateTime.UtcNow.AddDays(-4), ActualDelivery = DateTime.UtcNow.AddDays(-4).AddMinutes(-20), OriginAddress = "South Gateway Terminal 2 · R-212", DestinationAddress = "1055 Mission St, San Francisco, CA 94103", WeightKg = 4.6, RiskScore = 18.0, PredictedRiskScore = 91.0, RiskLevel = "Stable", CustomerId = c6.Id, HubId = h2?.Id, RouteId = r212?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-073680", Status = "Delivered", ScheduledDelivery = DateTime.UtcNow.AddDays(-6), ActualDelivery = DateTime.UtcNow.AddDays(-6).AddMinutes(-10), OriginAddress = "East Coast Sortation Facility - Hub A · R-501", DestinationAddress = "450 Lexington Ave, New York, NY 10017", WeightKg = 5.2, RiskScore = 18.0, PredictedRiskScore = 93.0, RiskLevel = "Stable", CustomerId = c7.Id, HubId = h3?.Id, RouteId = r501?.Id, AssignedUserId = primaryUser?.Id },
                new() { TrackingNumber = "NLX-063195", Status = "Delivered", ScheduledDelivery = DateTime.UtcNow.AddDays(-8), ActualDelivery = DateTime.UtcNow.AddDays(-8).AddMinutes(-12), OriginAddress = "West Pacific Automated Logistics Depot · R-718", DestinationAddress = "500 Pike St, Seattle, WA 98101", WeightKg = 2.9, RiskScore = 18.0, PredictedRiskScore = 85.0, RiskLevel = "Stable", CustomerId = c8.Id, HubId = h4?.Id, RouteId = r718?.Id, AssignedUserId = primaryUser?.Id }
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
            var sDel1 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-084510");
            var sDel2 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-091740");
            var sDel3 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-073680");
            var sDel4 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-063195");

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

            if (sDel1 != null)
                exceptionsToAdd.Add(new DeliveryException { ShipmentId = sDel1.Id, ExceptionType = "Gate Lock", Description = "Security keypad missing | [Resolved via Smart Locker Redirect]: Redirected to Central Station 24/7 Locker.", Status = "Resolved", ReportedAt = DateTime.UtcNow.AddDays(-2), ResolvedAt = DateTime.UtcNow.AddDays(-2).AddMinutes(14) });

            if (sDel2 != null)
                exceptionsToAdd.Add(new DeliveryException { ShipmentId = sDel2.Id, ExceptionType = "Customer Away", Description = "Signature required | [Resolved via Customer Self-Service Link]: Authorized digital safe-drop waiver.", Status = "Resolved", ReportedAt = DateTime.UtcNow.AddDays(-4), ResolvedAt = DateTime.UtcNow.AddDays(-4).AddMinutes(19) });

            if (sDel3 != null)
                exceptionsToAdd.Add(new DeliveryException { ShipmentId = sDel3.Id, ExceptionType = "Severe Weather", Description = "Snow corridor hold | [Resolved via Smart Locker Redirect]: Held at Metro Hub 24/7 Locker #312.", Status = "Resolved", ReportedAt = DateTime.UtcNow.AddDays(-6), ResolvedAt = DateTime.UtcNow.AddDays(-6).AddMinutes(22) });

            if (sDel4 != null)
                exceptionsToAdd.Add(new DeliveryException { ShipmentId = sDel4.Id, ExceptionType = "Hub Delay", Description = "Belt backlog | [Resolved via Dynamic Time-Window Shift]: Evening window confirmed by consignee.", Status = "Resolved", ReportedAt = DateTime.UtcNow.AddDays(-8), ResolvedAt = DateTime.UtcNow.AddDays(-8).AddMinutes(16) });

            if (exceptionsToAdd.Count > 0)
            {
                await db.DeliveryExceptions.AddRangeAsync(exceptionsToAdd);
                await db.SaveChangesAsync();
            }
        }

        // 7. Ensure all shipments with a route code in OriginAddress have RouteId mapped
        var allRoutesForBackfill = await db.Routes.ToListAsync();
        var unmappedShipments = await db.Shipments
            .Where(s => s.RouteId == null && s.OriginAddress != null)
            .ToListAsync();
        if (unmappedShipments.Count > 0 && allRoutesForBackfill.Count > 0)
        {
            var mappedAny = false;
            foreach (var ship in unmappedShipments)
            {
                var matched = allRoutesForBackfill.FirstOrDefault(r =>
                    ship.OriginAddress!.Contains(r.RouteCode, StringComparison.OrdinalIgnoreCase));
                if (matched != null)
                {
                    ship.RouteId = matched.Id;
                    ship.HubId ??= matched.HubId;
                    mappedAny = true;
                }
            }
            if (mappedAny) await db.SaveChangesAsync();
        }

        // 8. Seed Driver Shipments & Initial Assigned Route Changes (so Driver UI is rich out-of-the-box)
        await SeedDriverPortalDataAsync(db);
    }

    private static async Task EnsureMySqlDriverSchemaAsync(NexLogixDbContext db)
    {
        try
        {
            await db.Database.ExecuteSqlRawAsync(@"
                CREATE TABLE IF NOT EXISTS `DriverAssignmentChanges` (
                    `Id` INT NOT NULL AUTO_INCREMENT,
                    `ChangeType` VARCHAR(50) NOT NULL,
                    `Title` VARCHAR(160) NOT NULL,
                    `Summary` VARCHAR(1000) NOT NULL,
                    `PreviousValue` VARCHAR(300) NULL,
                    `NewValue` VARCHAR(300) NULL,
                    `Severity` VARCHAR(30) NOT NULL,
                    `Source` VARCHAR(80) NOT NULL,
                    `IsAcknowledged` TINYINT(1) NOT NULL DEFAULT 0,
                    `AcknowledgedAt` DATETIME(6) NULL,
                    `CreatedAt` DATETIME(6) NOT NULL,
                    `DriverUserId` INT NULL,
                    `RouteId` INT NULL,
                    `ShipmentId` INT NULL,
                    PRIMARY KEY (`Id`),
                    INDEX `IX_DriverAssignmentChanges_DriverUserId_IsAcknowledged_CreatedAt` (`DriverUserId`, `IsAcknowledged`, `CreatedAt`),
                    INDEX `IX_DriverAssignmentChanges_RouteId` (`RouteId`),
                    INDEX `IX_DriverAssignmentChanges_ShipmentId` (`ShipmentId`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

            var conn = db.Database.GetDbConnection();
            if (conn.State != System.Data.ConnectionState.Open)
                await conn.OpenAsync();

            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"
                SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'DeliveryRoutes'
                  AND COLUMN_NAME = 'DriverUserId';";
            var colExists = Convert.ToInt32(await cmd.ExecuteScalarAsync()) > 0;
            if (!colExists)
            {
                await db.Database.ExecuteSqlRawAsync(
                    "ALTER TABLE `DeliveryRoutes` ADD COLUMN `DriverUserId` INT NULL;");
            }
        }
        catch
        {
            // Ignore if DB already migrated or permissions restrict schema alteration
        }
    }

    private static async Task SeedDriverPortalDataAsync(NexLogixDbContext db)
    {
        var r042 = await db.Routes.Include(r => r.Hub).FirstOrDefaultAsync(r => r.RouteCode == "R-042");
        var r018 = await db.Routes.Include(r => r.Hub).FirstOrDefaultAsync(r => r.RouteCode == "R-018");
        var r031 = await db.Routes.Include(r => r.Hub).FirstOrDefaultAsync(r => r.RouteCode == "R-031");
        var r009 = await db.Routes.Include(r => r.Hub).FirstOrDefaultAsync(r => r.RouteCode == "R-009");
        var r026 = await db.Routes.Include(r => r.Hub).FirstOrDefaultAsync(r => r.RouteCode == "R-026");
        var r204 = await db.Routes.Include(r => r.Hub).FirstOrDefaultAsync(r => r.RouteCode == "R-204");
        var r212 = await db.Routes.Include(r => r.Hub).FirstOrDefaultAsync(r => r.RouteCode == "R-212");
        var r512 = await db.Routes.Include(r => r.Hub).FirstOrDefaultAsync(r => r.RouteCode == "R-512");
        var r710 = await db.Routes.Include(r => r.Hub).FirstOrDefaultAsync(r => r.RouteCode == "R-710");
        var r718 = await db.Routes.Include(r => r.Hub).FirstOrDefaultAsync(r => r.RouteCode == "R-718");
        var vance = await db.Users.FirstOrDefaultAsync(u => u.Email == "m.vance@nexlogix.io");
        var torres = await db.Users.FirstOrDefaultAsync(u => u.Email == "k.torres@nexlogix.io");

        // Ensure all routes have realistic stops visible in the Driver Console
        var c1 = await db.Customers.FirstOrDefaultAsync(c => c.Name == "Sarah Jenkins") ?? await db.Customers.FirstOrDefaultAsync();
        var c2 = await db.Customers.FirstOrDefaultAsync(c => c.Name == "David Chen") ?? c1;
        var c3 = await db.Customers.FirstOrDefaultAsync(c => c.Name == "Elena Rostova") ?? c1;
        var c4 = await db.Customers.FirstOrDefaultAsync(c => c.Name == "Marcus Vance") ?? c1;
        var c5 = await db.Customers.FirstOrDefaultAsync(c => c.Name == "Chloe Simmons") ?? c1;
        var c6 = await db.Customers.FirstOrDefaultAsync(c => c.Name == "Brandon Lee") ?? c1;
        var c7 = await db.Customers.FirstOrDefaultAsync(c => c.Name == "Sophia Patel") ?? c1;
        var c8 = await db.Customers.FirstOrDefaultAsync(c => c.Name == "Carlos Mendez") ?? c1;

        if (c1 != null)
        {
            var extraStops = new List<Shipment>();

            if (r042 != null)
            {
                extraStops.AddRange(new[]
                {
                    new Shipment { TrackingNumber = "NLX-084601", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(18), OriginAddress = "North Regional Hub - Terminal 4 · R-042", DestinationAddress = "420 NW 11th Ave, Portland, OR 97209", WeightKg = 2.6, RiskScore = 22.0, RiskLevel = "Stable", CustomerId = c1.Id, HubId = r042.HubId, RouteId = r042.Id },
                    new Shipment { TrackingNumber = "NLX-084602", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(24), OriginAddress = "North Regional Hub - Terminal 4 · R-042", DestinationAddress = "1205 NW Glisan St, Portland, OR 97209", WeightKg = 3.1, RiskScore = 34.0, RiskLevel = "Stable", CustomerId = c3!.Id, HubId = r042.HubId, RouteId = r042.Id },
                    new Shipment { TrackingNumber = "NLX-084603", Status = "Delivered", ScheduledDelivery = DateTime.UtcNow.AddMinutes(-35), ActualDelivery = DateTime.UtcNow.AddMinutes(-38), OriginAddress = "North Regional Hub - Terminal 4 · R-042", DestinationAddress = "818 NW Flanders St, Portland, OR 97209", WeightKg = 1.9, RiskScore = 12.0, PredictedRiskScore = 25.0, RiskLevel = "Stable", CustomerId = c5!.Id, HubId = r042.HubId, RouteId = r042.Id },
                    new Shipment { TrackingNumber = "NLX-084611", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(36), OriginAddress = "North Regional Hub - Terminal 4 · R-042", DestinationAddress = "2214 NW Everett St, Portland, OR 97210", WeightKg = 3.3, RiskScore = 31.0, RiskLevel = "Stable", CustomerId = c2!.Id, HubId = r042.HubId, RouteId = r042.Id },
                    new Shipment { TrackingNumber = "NLX-084612", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(48), OriginAddress = "North Regional Hub - Terminal 4 · R-042", DestinationAddress = "1604 SW Alder St, Portland, OR 97205", WeightKg = 2.4, RiskScore = 27.0, RiskLevel = "Stable", CustomerId = c4!.Id, HubId = r042.HubId, RouteId = r042.Id },
                    new Shipment { TrackingNumber = "NLX-084613", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(60), OriginAddress = "North Regional Hub - Terminal 4 · R-042", DestinationAddress = "1030 SW Jefferson St, Portland, OR 97201", WeightKg = 4.0, RiskScore = 39.0, RiskLevel = "Stable", CustomerId = c5.Id, HubId = r042.HubId, RouteId = r042.Id },
                    new Shipment { TrackingNumber = "NLX-084614", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(72), OriginAddress = "North Regional Hub - Terminal 4 · R-042", DestinationAddress = "1410 SW Morrison St, Portland, OR 97205", WeightKg = 1.8, RiskScore = 19.0, RiskLevel = "Stable", CustomerId = c1.Id, HubId = r042.HubId, RouteId = r042.Id }
                });
            }

            if (r018 != null)
            {
                extraStops.AddRange(new[]
                {
                    new Shipment { TrackingNumber = "NLX-084621", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(12), OriginAddress = "North Regional Hub - Terminal 4 · R-018", DestinationAddress = "3100 NW Front Ave, Portland, OR 97210", WeightKg = 5.2, RiskScore = 24.0, RiskLevel = "Stable", CustomerId = c2!.Id, HubId = r018.HubId, RouteId = r018.Id },
                    new Shipment { TrackingNumber = "NLX-084622", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(22), OriginAddress = "North Regional Hub - Terminal 4 · R-018", DestinationAddress = "2410 NW 26th Ave, Portland, OR 97210", WeightKg = 3.7, RiskScore = 29.0, RiskLevel = "Stable", CustomerId = c1.Id, HubId = r018.HubId, RouteId = r018.Id },
                    new Shipment { TrackingNumber = "NLX-084604", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(30), OriginAddress = "North Regional Hub - Terminal 4 · R-018", DestinationAddress = "2214 NW Nicolai St, Portland, OR 97210", WeightKg = 4.4, RiskScore = 54.0, RiskLevel = "Moderate", CustomerId = c2.Id, HubId = r018.HubId, RouteId = r018.Id },
                    new Shipment { TrackingNumber = "NLX-084623", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(38), OriginAddress = "North Regional Hub - Terminal 4 · R-018", DestinationAddress = "1850 NW Nicolai St, Portland, OR 97209", WeightKg = 2.9, RiskScore = 33.0, RiskLevel = "Stable", CustomerId = c3!.Id, HubId = r018.HubId, RouteId = r018.Id },
                    new Shipment { TrackingNumber = "NLX-084624", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(56), OriginAddress = "North Regional Hub - Terminal 4 · R-018", DestinationAddress = "1420 NW 17th Ave, Portland, OR 97209", WeightKg = 3.1, RiskScore = 28.0, RiskLevel = "Stable", CustomerId = c4!.Id, HubId = r018.HubId, RouteId = r018.Id },
                    new Shipment { TrackingNumber = "NLX-084625", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(68), OriginAddress = "North Regional Hub - Terminal 4 · R-018", DestinationAddress = "890 NW 13th Ave, Portland, OR 97209", WeightKg = 1.6, RiskScore = 21.0, RiskLevel = "Stable", CustomerId = c5!.Id, HubId = r018.HubId, RouteId = r018.Id },
                    new Shipment { TrackingNumber = "NLX-084626", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(82), OriginAddress = "North Regional Hub - Terminal 4 · R-018", DestinationAddress = "450 NW 9th Ave, Portland, OR 97209", WeightKg = 2.3, RiskScore = 18.0, RiskLevel = "Stable", CustomerId = c1.Id, HubId = r018.HubId, RouteId = r018.Id },
                    new Shipment { TrackingNumber = "NLX-084627", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(96), OriginAddress = "North Regional Hub - Terminal 4 · R-018", DestinationAddress = "120 NW Broadway, Portland, OR 97209", WeightKg = 4.8, RiskScore = 36.0, RiskLevel = "Stable", CustomerId = c2.Id, HubId = r018.HubId, RouteId = r018.Id }
                });
            }

            if (r031 != null)
            {
                extraStops.AddRange(new[]
                {
                    new Shipment { TrackingNumber = "NLX-084631", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(20), OriginAddress = "North Regional Hub - Terminal 4 · R-031", DestinationAddress = "110 SE Water Ave, Portland, OR 97214", WeightKg = 6.1, RiskScore = 25.0, RiskLevel = "Stable", CustomerId = c3!.Id, HubId = r031.HubId, RouteId = r031.Id },
                    new Shipment { TrackingNumber = "NLX-084632", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(34), OriginAddress = "North Regional Hub - Terminal 4 · R-031", DestinationAddress = "425 SE MLK Jr Blvd, Portland, OR 97214", WeightKg = 3.2, RiskScore = 29.0, RiskLevel = "Stable", CustomerId = c4!.Id, HubId = r031.HubId, RouteId = r031.Id },
                    new Shipment { TrackingNumber = "NLX-084633", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(48), OriginAddress = "North Regional Hub - Terminal 4 · R-031", DestinationAddress = "720 SE Grand Ave, Portland, OR 97214", WeightKg = 2.5, RiskScore = 22.0, RiskLevel = "Stable", CustomerId = c1.Id, HubId = r031.HubId, RouteId = r031.Id },
                    new Shipment { TrackingNumber = "NLX-084634", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(86), OriginAddress = "North Regional Hub - Terminal 4 · R-031", DestinationAddress = "1402 SE Morrison St, Portland, OR 97214", WeightKg = 4.0, RiskScore = 31.0, RiskLevel = "Stable", CustomerId = c5!.Id, HubId = r031.HubId, RouteId = r031.Id },
                    new Shipment { TrackingNumber = "NLX-084635", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(98), OriginAddress = "North Regional Hub - Terminal 4 · R-031", DestinationAddress = "1820 SE Hawthorne Blvd, Portland, OR 97214", WeightKg = 2.8, RiskScore = 19.0, RiskLevel = "Stable", CustomerId = c2!.Id, HubId = r031.HubId, RouteId = r031.Id },
                    new Shipment { TrackingNumber = "NLX-084636", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(112), OriginAddress = "North Regional Hub - Terminal 4 · R-031", DestinationAddress = "2240 SE Market St, Portland, OR 97214", WeightKg = 3.5, RiskScore = 24.0, RiskLevel = "Stable", CustomerId = c3.Id, HubId = r031.HubId, RouteId = r031.Id },
                    new Shipment { TrackingNumber = "NLX-084637", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(126), OriginAddress = "North Regional Hub - Terminal 4 · R-031", DestinationAddress = "2805 SE Division St, Portland, OR 97202", WeightKg = 2.1, RiskScore = 17.0, RiskLevel = "Stable", CustomerId = c4.Id, HubId = r031.HubId, RouteId = r031.Id }
                });
            }

            if (r009 != null)
            {
                extraStops.AddRange(new[]
                {
                    new Shipment { TrackingNumber = "NLX-084641", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(16), OriginAddress = "North Regional Hub - Terminal 4 · R-009", DestinationAddress = "800 NE Oregon St, Portland, OR 97232", WeightKg = 2.9, RiskScore = 21.0, RiskLevel = "Stable", CustomerId = c4!.Id, HubId = r009.HubId, RouteId = r009.Id },
                    new Shipment { TrackingNumber = "NLX-084642", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(28), OriginAddress = "North Regional Hub - Terminal 4 · R-009", DestinationAddress = "1220 NE Multnomah St, Portland, OR 97232", WeightKg = 3.4, RiskScore = 26.0, RiskLevel = "Stable", CustomerId = c5!.Id, HubId = r009.HubId, RouteId = r009.Id },
                    new Shipment { TrackingNumber = "NLX-084643", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(40), OriginAddress = "North Regional Hub - Terminal 4 · R-009", DestinationAddress = "1605 NE Weidler St, Portland, OR 97232", WeightKg = 1.9, RiskScore = 30.0, RiskLevel = "Stable", CustomerId = c1.Id, HubId = r009.HubId, RouteId = r009.Id },
                    new Shipment { TrackingNumber = "NLX-084644", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(75), OriginAddress = "North Regional Hub - Terminal 4 · R-009", DestinationAddress = "2910 NE Sandy Blvd, Portland, OR 97232", WeightKg = 4.2, RiskScore = 33.0, RiskLevel = "Stable", CustomerId = c2!.Id, HubId = r009.HubId, RouteId = r009.Id },
                    new Shipment { TrackingNumber = "NLX-084645", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(90), OriginAddress = "North Regional Hub - Terminal 4 · R-009", DestinationAddress = "3405 NE Fremont St, Portland, OR 97212", WeightKg = 2.7, RiskScore = 22.0, RiskLevel = "Stable", CustomerId = c3!.Id, HubId = r009.HubId, RouteId = r009.Id },
                    new Shipment { TrackingNumber = "NLX-084646", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(105), OriginAddress = "North Regional Hub - Terminal 4 · R-009", DestinationAddress = "4210 NE Prescott St, Portland, OR 97218", WeightKg = 3.8, RiskScore = 28.0, RiskLevel = "Stable", CustomerId = c4.Id, HubId = r009.HubId, RouteId = r009.Id },
                    new Shipment { TrackingNumber = "NLX-084647", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(120), OriginAddress = "North Regional Hub - Terminal 4 · R-009", DestinationAddress = "5100 NE Airport Way, Portland, OR 97218", WeightKg = 5.4, RiskScore = 35.0, RiskLevel = "Stable", CustomerId = c5.Id, HubId = r009.HubId, RouteId = r009.Id }
                });
            }

            if (r026 != null)
            {
                extraStops.AddRange(new[]
                {
                    new Shipment { TrackingNumber = "NLX-084651", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(25), OriginAddress = "North Regional Hub - Terminal 4 · R-026", DestinationAddress = "1920 NW Couch St, Portland, OR 97209", WeightKg = 2.4, RiskScore = 26.0, RiskLevel = "Stable", CustomerId = c5!.Id, HubId = r026.HubId, RouteId = r026.Id },
                    new Shipment { TrackingNumber = "NLX-084652", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(55), OriginAddress = "North Regional Hub - Terminal 4 · R-026", DestinationAddress = "735 SW St Clair Ave, Portland, OR 97205", WeightKg = 3.6, RiskScore = 32.0, RiskLevel = "Stable", CustomerId = c1.Id, HubId = r026.HubId, RouteId = r026.Id }
                });
            }

            if (r204 != null)
            {
                extraStops.Add(new Shipment { TrackingNumber = "NLX-091801", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(45), OriginAddress = "South Gateway Terminal 2 · R-204", DestinationAddress = "555 California St, San Francisco, CA 94104", WeightKg = 4.1, RiskScore = 29.0, RiskLevel = "Stable", CustomerId = c6!.Id, HubId = r204.HubId, RouteId = r204.Id });
            }

            if (r212 != null)
            {
                extraStops.Add(new Shipment { TrackingNumber = "NLX-091802", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(65), OriginAddress = "South Gateway Terminal 2 · R-212", DestinationAddress = "2100 Chestnut St, San Francisco, CA 94123", WeightKg = 2.7, RiskScore = 21.0, RiskLevel = "Stable", CustomerId = c6!.Id, HubId = r212.HubId, RouteId = r212.Id });
            }

            if (r512 != null)
            {
                extraStops.Add(new Shipment { TrackingNumber = "NLX-073801", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(50), OriginAddress = "East Coast Sortation Facility - Hub A · R-512", DestinationAddress = "210 Park Ave, New York, NY 10169", WeightKg = 4.5, RiskScore = 31.0, RiskLevel = "Stable", CustomerId = c7!.Id, HubId = r512.HubId, RouteId = r512.Id });
            }

            if (r710 != null)
            {
                extraStops.Add(new Shipment { TrackingNumber = "NLX-063301", Status = "Out for delivery", ScheduledDelivery = DateTime.UtcNow.AddMinutes(40), OriginAddress = "West Pacific Automated Logistics Depot · R-710", DestinationAddress = "1501 Western Ave, Seattle, WA 98101", WeightKg = 3.3, RiskScore = 25.0, RiskLevel = "Stable", CustomerId = c8!.Id, HubId = r710.HubId, RouteId = r710.Id });
            }

            if (r718 != null)
            {
                extraStops.Add(new Shipment { TrackingNumber = "NLX-063302", Status = "In Transit", ScheduledDelivery = DateTime.UtcNow.AddMinutes(70), OriginAddress = "West Pacific Automated Logistics Depot · R-718", DestinationAddress = "600 Pine St, Seattle, WA 98101", WeightKg = 2.2, RiskScore = 19.0, RiskLevel = "Stable", CustomerId = c8!.Id, HubId = r718.HubId, RouteId = r718.Id });
            }

            var addedAny = false;
            foreach (var stop in extraStops)
            {
                if (!await db.Shipments.AnyAsync(s => s.TrackingNumber == stop.TrackingNumber))
                {
                    db.Shipments.Add(stop);
                    addedAny = true;
                }
            }
            if (addedAny) await db.SaveChangesAsync();
        }

        if (!await db.DriverAssignmentChanges.AnyAsync())
        {
            var s084291 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-084291");
            var s084602 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-084602");
            var s084176 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-084176");
            var s083958 = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingNumber == "NLX-083958");
            var sterling = await db.Users.FirstOrDefaultAsync(u => u.Email == "j.sterling@nexlogix.io");

            var changes = new List<DriverAssignmentChange>();

            if (r042 != null)
            {
                changes.Add(new DriverAssignmentChange
                {
                    DriverUserId = vance?.Id ?? r042.DriverUserId,
                    RouteId = r042.Id,
                    ShipmentId = s084291?.Id,
                    ChangeType = "PreAlertShift",
                    Title = "Delivery Window Shifted +45m — NLX-084291",
                    Summary = "Inbound feeder truck delayed at Sortation Bay 7. Stop 04 delivery window shifted +45m; prioritize Pearl District drops first.",
                    PreviousValue = "Bay 7 · Original 10:39 window",
                    NewValue = "Standby Bay · Shifted +45m",
                    Severity = "Critical",
                    Source = "Hub Telematics",
                    IsAcknowledged = false,
                    CreatedAt = DateTime.UtcNow.AddMinutes(-14)
                });

                changes.Add(new DriverAssignmentChange
                {
                    DriverUserId = vance?.Id ?? r042.DriverUserId,
                    RouteId = r042.Id,
                    ShipmentId = s084602?.Id,
                    ChangeType = "SmartLinkUpdate",
                    Title = "Customer Gate Access PIN Added — NLX-084602",
                    Summary = "Consignee submitted Smart Link entry instructions: Gate/Access Code #4829, leave inside courtyard parcel vestibule.",
                    PreviousValue = "No gate code on manifest",
                    NewValue = "Gate/Access Code: #4829",
                    Severity = "High",
                    Source = "Customer Smart Link",
                    IsAcknowledged = false,
                    CreatedAt = DateTime.UtcNow.AddMinutes(-6)
                });

                changes.Add(new DriverAssignmentChange
                {
                    DriverUserId = vance?.Id ?? r042.DriverUserId,
                    RouteId = r042.Id,
                    ChangeType = "RouteOptimization",
                    Title = "Corridor Sequence Optimized — Route R-042",
                    Summary = "ML Route Simulator re-ordered Pearl District stops to bypass NW Everett congestion and reduce SLA breach risk.",
                    PreviousValue = "Standard morning loop (4h 20m)",
                    NewValue = "Optimized sequence (-28m)",
                    Severity = "Info",
                    Source = "Route Simulator",
                    IsAcknowledged = true,
                    AcknowledgedAt = DateTime.UtcNow.AddMinutes(-45),
                    CreatedAt = DateTime.UtcNow.AddMinutes(-52)
                });
            }

            if (r018 != null)
            {
                changes.Add(new DriverAssignmentChange
                {
                    DriverUserId = torres?.Id ?? r018.DriverUserId,
                    RouteId = r018.Id,
                    ShipmentId = s084176?.Id,
                    ChangeType = "SmartLinkUpdate",
                    Title = "Gate Lock Alert — NLX-084176",
                    Summary = "Smart Link sent to customer for 620 NW Everett St. Watch for incoming Gate PIN or Smart Locker redirect before arriving.",
                    PreviousValue = "620 NW Everett St (Locked Gate)",
                    NewValue = "Awaiting Smart Link confirmation",
                    Severity = "Critical",
                    Source = "Dispatch Queue",
                    IsAcknowledged = false,
                    CreatedAt = DateTime.UtcNow.AddMinutes(-9)
                });
            }

            if (r031 != null)
            {
                changes.Add(new DriverAssignmentChange
                {
                    DriverUserId = sterling?.Id ?? r031.DriverUserId,
                    RouteId = r031.Id,
                    ShipmentId = s083958?.Id,
                    ChangeType = "BayReassign",
                    Title = "Staged at Standby Bay — NLX-083958",
                    Summary = "Load moved from congested sortation lane to Standby Bay. Signature required after 17:30 unless Smart Link waiver arrives.",
                    PreviousValue = "Sortation Lane B",
                    NewValue = "Standby Bay · R-031",
                    Severity = "High",
                    Source = "Hub Telematics",
                    IsAcknowledged = false,
                    CreatedAt = DateTime.UtcNow.AddMinutes(-18)
                });
            }

            if (changes.Count > 0)
            {
                await db.DriverAssignmentChanges.AddRangeAsync(changes);
                await db.SaveChangesAsync();
            }
        }
    }
}
