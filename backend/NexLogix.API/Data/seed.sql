-- NexLogix Normalized Database Schema & Demo Seed
-- Includes Hubs, Routes, Customers, Shipments, Exceptions

USE nexlogix;

-- 1. Create Hubs Table if not exists
CREATE TABLE IF NOT EXISTS Hubs (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Name VARCHAR(150) NOT NULL,
    Code VARCHAR(100) NOT NULL,
    Location VARCHAR(255) NOT NULL,
    TotalBays INT NOT NULL DEFAULT 12,
    CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Create DeliveryRoutes Table if not exists
CREATE TABLE IF NOT EXISTS DeliveryRoutes (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    RouteCode VARCHAR(50) NOT NULL,
    DriverName VARCHAR(100) NOT NULL,
    TotalStops INT NOT NULL DEFAULT 28,
    Status VARCHAR(50) NOT NULL DEFAULT 'Active',
    CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    HubId INT NOT NULL,
    CONSTRAINT FK_Routes_Hubs FOREIGN KEY (HubId) REFERENCES Hubs(Id) ON DELETE CASCADE
);

-- Ensure Shipments has HubId and RouteId columns
SET @existHubId := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = 'nexlogix' AND TABLE_NAME = 'Shipments' AND COLUMN_NAME = 'HubId');
SET @queryAddHub := IF(@existHubId = 0, 'ALTER TABLE Shipments ADD COLUMN HubId INT NULL, ADD COLUMN RouteId INT NULL, ADD CONSTRAINT FK_Shipments_Hubs FOREIGN KEY (HubId) REFERENCES Hubs(Id) ON DELETE SET NULL, ADD CONSTRAINT FK_Shipments_Routes FOREIGN KEY (RouteId) REFERENCES DeliveryRoutes(Id) ON DELETE SET NULL;', 'SELECT 1;');
PREPARE stmt FROM @queryAddHub;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Seed Users
INSERT INTO Users (FullName, Email, Phone, PasswordHash, Role, CreatedAt)
VALUES 
('Alex Mercer', 'operator@nexlogix.io', '+1 (503) 555-0100', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Operator', NOW()),
('System Admin', 'admin@nexlogix.io', '+1 (503) 555-0101', '$2a$12$8Y3Z1Uo9b6A3w1h6F4k2G.e2a1k9c8h7l6j5h4g3f2d1s0a9b8c7d', 'Admin', NOW())
ON DUPLICATE KEY UPDATE FullName = VALUES(FullName);

-- 4. Seed Hubs
INSERT INTO Hubs (Name, Code, Location, TotalBays, CreatedAt)
VALUES
('North Regional Hub - Terminal 4', 'TERM-4', 'Portland, OR', 18, NOW()),
('South Gateway Terminal 2', 'TERM-2', 'San Francisco, CA', 14, NOW()),
('East Coast Sortation Facility - Hub A', 'HUB-A', 'New York, NY', 24, NOW()),
('West Pacific Automated Logistics Depot', 'WP-DEPOT', 'Seattle, WA', 16, NOW())
ON DUPLICATE KEY UPDATE Name = VALUES(Name);

SET @h1 = (SELECT Id FROM Hubs WHERE Code = 'TERM-4' LIMIT 1);
SET @h2 = (SELECT Id FROM Hubs WHERE Code = 'TERM-2' LIMIT 1);
SET @h3 = (SELECT Id FROM Hubs WHERE Code = 'HUB-A' LIMIT 1);
SET @h4 = (SELECT Id FROM Hubs WHERE Code = 'WP-DEPOT' LIMIT 1);

-- 5. Seed Delivery Routes
INSERT INTO DeliveryRoutes (RouteCode, DriverName, TotalStops, HubId, Status, CreatedAt)
VALUES
('R-042', 'M. Vance', 28, @h1, 'Active', NOW()),
('R-018', 'K. Torres', 32, @h1, 'Active', NOW()),
('R-031', 'J. Sterling', 24, @h1, 'Active', NOW()),
('R-009', 'L. Nguyen', 36, @h1, 'Active', NOW()),
('R-026', 'R. Gomez', 22, @h1, 'Active', NOW()),
('R-204', 'C. Diaz', 30, @h2, 'Active', NOW()),
('R-212', 'S. Aoki', 26, @h2, 'Active', NOW()),
('R-501', 'D. Rossi', 34, @h3, 'Active', NOW()),
('R-512', 'T. Scott', 29, @h3, 'Active', NOW()),
('R-710', 'A. Petrov', 27, @h4, 'Active', NOW()),
('R-718', 'W. Bradley', 31, @h4, 'Active', NOW())
ON DUPLICATE KEY UPDATE DriverName = VALUES(DriverName);

SET @r042 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-042' LIMIT 1);
SET @r018 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-018' LIMIT 1);
SET @r031 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-031' LIMIT 1);
SET @r009 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-009' LIMIT 1);
SET @r026 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-026' LIMIT 1);
SET @r204 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-204' LIMIT 1);
SET @r212 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-212' LIMIT 1);
SET @r501 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-501' LIMIT 1);
SET @r710 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-710' LIMIT 1);
SET @r718 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-718' LIMIT 1);

-- 6. Seed Customers
INSERT INTO Customers (Name, Email, Phone, Address, CreatedAt)
VALUES
('Sarah Jenkins', 'sarah.j@example.com', '+1 (503) 555-0142', '1842 Oak Street, Portland, OR 97205', NOW()),
('David Chen', 'dchen@example.com', '+1 (503) 555-0189', '620 NW Everett St, Portland, OR 97209', NOW()),
('Elena Rostova', 'elena.r@example.com', '+1 (503) 555-0219', '915 SE Belmont St, Portland, OR 97214', NOW()),
('Marcus Vance', 'm.vance@example.com', '+1 (503) 555-0322', '247 NE Broadway, Portland, OR 97232', NOW()),
('Chloe Simmons', 'csimmons@example.com', '+1 (503) 555-0455', '1030 SW Jefferson St, Portland, OR 97201', NOW()),
('Brandon Lee', 'blee@example.com', '+1 (415) 555-0199', '742 Market St, San Francisco, CA 94102', NOW()),
('Sophia Patel', 'spatel@example.com', '+1 (212) 555-0188', '350 5th Ave, New York, NY 10118', NOW()),
('Carlos Mendez', 'cmendez@example.com', '+1 (206) 555-0177', '1200 4th Ave, Seattle, WA 98101', NOW())
ON DUPLICATE KEY UPDATE Name = VALUES(Name);

SET @c1 = (SELECT Id FROM Customers WHERE Name = 'Sarah Jenkins' LIMIT 1);
SET @c2 = (SELECT Id FROM Customers WHERE Name = 'David Chen' LIMIT 1);
SET @c3 = (SELECT Id FROM Customers WHERE Name = 'Elena Rostova' LIMIT 1);
SET @c4 = (SELECT Id FROM Customers WHERE Name = 'Marcus Vance' LIMIT 1);
SET @c5 = (SELECT Id FROM Customers WHERE Name = 'Chloe Simmons' LIMIT 1);
SET @c6 = (SELECT Id FROM Customers WHERE Name = 'Brandon Lee' LIMIT 1);
SET @c7 = (SELECT Id FROM Customers WHERE Name = 'Sophia Patel' LIMIT 1);
SET @c8 = (SELECT Id FROM Customers WHERE Name = 'Carlos Mendez' LIMIT 1);
SET @u1 = (SELECT Id FROM Users WHERE Email = 'operator@nexlogix.io' LIMIT 1);

-- 7. Seed Shipments with Foreign Keys to HubId and RouteId
INSERT INTO Shipments (TrackingNumber, Status, ScheduledDelivery, OriginAddress, DestinationAddress, WeightKg, RiskScore, RiskLevel, CustomerId, AssignedUserId, HubId, RouteId, CreatedAt)
VALUES
-- Terminal 4
('NLX-084291', 'At hub · delayed', DATE_ADD(NOW(), INTERVAL 28 MINUTE), 'North Regional Hub - Terminal 4 · Bay 7', '1842 Oak Street, Portland, OR 97205', 4.2, 94.0, 'Critical', @c1, @u1, @h1, @r042, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-084176', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 46 MINUTE), 'North Regional Hub - Terminal 4 · R-018', '620 NW Everett St, Portland, OR 97209', 2.1, 91.0, 'Critical', @c2, @u1, @h1, @r018, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-083958', 'At hub · delayed', DATE_ADD(NOW(), INTERVAL 72 MINUTE), 'North Regional Hub - Terminal 4 · R-031', '915 SE Belmont St, Portland, OR 97214', 8.7, 89.0, 'Critical', @c3, @u1, @h1, @r031, DATE_SUB(NOW(), INTERVAL 5 HOUR)),
('NLX-084305', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 135 MINUTE), 'North Regional Hub - Terminal 4 · R-009', '247 NE Broadway, Portland, OR 97232', 1.5, 86.0, 'Critical', @c4, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084012', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 165 MINUTE), 'North Regional Hub - Terminal 4 · R-026', '1030 SW Jefferson St, Portland, OR 97201', 3.8, 83.0, 'Critical', @c5, @u1, @h1, @r026, DATE_SUB(NOW(), INTERVAL 6 HOUR)),

-- Terminal 2
('NLX-091402', 'Line-haul delay', DATE_ADD(NOW(), INTERVAL 35 MINUTE), 'South Gateway Terminal 2 · Bay 4', '742 Market St, San Francisco, CA 94102', 6.5, 88.0, 'Critical', @c6, @u1, @h2, @r204, DATE_SUB(NOW(), INTERVAL 1 HOUR)),
('NLX-091518', 'Sorting backlog', DATE_ADD(NOW(), INTERVAL 100 MINUTE), 'South Gateway Terminal 2 · R-204', '1055 Mission St, San Francisco, CA 94103', 3.4, 79.0, 'Critical', @c6, @u1, @h2, @r204, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-091629', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 190 MINUTE), 'South Gateway Terminal 2 · R-212', '480 Castro St, San Francisco, CA 94114', 1.8, 48.0, 'Moderate', @c6, @u1, @h2, @r212, DATE_SUB(NOW(), INTERVAL 3 HOUR)),

-- Hub A
('NLX-073104', 'Severe weather hold', DATE_ADD(NOW(), INTERVAL 55 MINUTE), 'East Coast Sortation Facility - Hub A · Inbound 1', '350 5th Ave, New York, NY 10118', 12.0, 96.0, 'Critical', @c7, @u1, @h3, @r501, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-073289', 'At hub · delayed', DATE_ADD(NOW(), INTERVAL 120 MINUTE), 'East Coast Sortation Facility - Hub A · Bay 12', '158 W 23rd St, New York, NY 10011', 5.1, 82.0, 'Critical', @c7, @u1, @h3, @r501, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-073412', 'Dispatched', DATE_ADD(NOW(), INTERVAL 240 MINUTE), 'East Coast Sortation Facility - Hub A · R-501', '88 Pine St, New York, NY 10005', 2.2, 35.0, 'Stable', @c7, @u1, @h3, @r501, DATE_SUB(NOW(), INTERVAL 4 HOUR)),

-- West Pacific
('NLX-062890', 'Conveyor jam delay', DATE_ADD(NOW(), INTERVAL 15 MINUTE), 'West Pacific Automated Logistics Depot · Belt C', '1200 4th Ave, Seattle, WA 98101', 7.9, 92.0, 'Critical', @c8, @u1, @h4, @r710, DATE_SUB(NOW(), INTERVAL 1 HOUR)),
('NLX-062944', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 80 MINUTE), 'West Pacific Automated Logistics Depot · R-710', '2101 7th Ave, Seattle, WA 98121', 4.6, 74.0, 'Moderate', @c8, @u1, @h4, @r710, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-063011', 'In transit', DATE_ADD(NOW(), INTERVAL 225 MINUTE), 'West Pacific Automated Logistics Depot · R-718', '400 Broad St, Seattle, WA 98109', 3.1, 28.0, 'Stable', @c8, @u1, @h4, @r718, DATE_SUB(NOW(), INTERVAL 5 HOUR))
ON DUPLICATE KEY UPDATE 
HubId = VALUES(HubId),
RouteId = VALUES(RouteId),
OriginAddress = VALUES(OriginAddress),
Status = VALUES(Status),
RiskScore = VALUES(RiskScore),
RiskLevel = VALUES(RiskLevel);
