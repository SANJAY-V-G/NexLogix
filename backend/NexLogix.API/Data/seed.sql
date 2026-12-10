-- NexLogix Normalized Database Schema & Demo Seed
-- Includes Hubs, Drivers, Routes, Customers, Shipments, Exceptions, and DriverAssignmentChanges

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

-- 2. Create DeliveryRoutes Table if not exists (with DriverUserId)
CREATE TABLE IF NOT EXISTS DeliveryRoutes (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    RouteCode VARCHAR(50) NOT NULL,
    DriverName VARCHAR(100) NOT NULL,
    DriverUserId INT NULL,
    TotalStops INT NOT NULL DEFAULT 28,
    Status VARCHAR(50) NOT NULL DEFAULT 'Active',
    CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    HubId INT NOT NULL,
    CONSTRAINT FK_Routes_Hubs FOREIGN KEY (HubId) REFERENCES Hubs(Id) ON DELETE CASCADE,
    CONSTRAINT FK_Routes_DriverUsers FOREIGN KEY (DriverUserId) REFERENCES Users(Id) ON DELETE SET NULL
);

-- Ensure DeliveryRoutes has DriverUserId column on pre-existing DBs
SET @existDriverUserId := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = 'nexlogix' AND TABLE_NAME = 'DeliveryRoutes' AND COLUMN_NAME = 'DriverUserId');
SET @queryAddDriverUserId := IF(@existDriverUserId = 0, 'ALTER TABLE DeliveryRoutes ADD COLUMN DriverUserId INT NULL;', 'SELECT 1;');
PREPARE stmt FROM @queryAddDriverUserId;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Ensure Shipments has HubId and RouteId columns
SET @existHubId := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = 'nexlogix' AND TABLE_NAME = 'Shipments' AND COLUMN_NAME = 'HubId');
SET @queryAddHub := IF(@existHubId = 0, 'ALTER TABLE Shipments ADD COLUMN HubId INT NULL, ADD COLUMN RouteId INT NULL, ADD CONSTRAINT FK_Shipments_Hubs FOREIGN KEY (HubId) REFERENCES Hubs(Id) ON DELETE SET NULL, ADD CONSTRAINT FK_Shipments_Routes FOREIGN KEY (RouteId) REFERENCES DeliveryRoutes(Id) ON DELETE SET NULL;', 'SELECT 1;');
PREPARE stmt FROM @queryAddHub;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Ensure DriverAssignmentChanges table exists
CREATE TABLE IF NOT EXISTS DriverAssignmentChanges (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    ChangeType VARCHAR(50) NOT NULL,
    Title VARCHAR(160) NOT NULL,
    Summary VARCHAR(1000) NOT NULL,
    PreviousValue VARCHAR(300) NULL,
    NewValue VARCHAR(300) NULL,
    Severity VARCHAR(30) NOT NULL,
    Source VARCHAR(80) NOT NULL,
    IsAcknowledged TINYINT(1) NOT NULL DEFAULT 0,
    AcknowledgedAt DATETIME NULL,
    CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    DriverUserId INT NULL,
    RouteId INT NULL,
    ShipmentId INT NULL,
    CONSTRAINT FK_DriverChanges_Users FOREIGN KEY (DriverUserId) REFERENCES Users(Id) ON DELETE SET NULL,
    CONSTRAINT FK_DriverChanges_Routes FOREIGN KEY (RouteId) REFERENCES DeliveryRoutes(Id) ON DELETE CASCADE,
    CONSTRAINT FK_DriverChanges_Shipments FOREIGN KEY (ShipmentId) REFERENCES Shipments(Id) ON DELETE SET NULL
);

-- 3. Seed Users (Operators, Admin, and 11 Fleet Drivers)
INSERT INTO Users (FullName, Email, Phone, PasswordHash, Role, CreatedAt)
VALUES
('Alex Mercer', 'operator@nexlogix.io', '+1 (503) 555-0100', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Operator', NOW()),
('System Admin', 'admin@nexlogix.io', '+1 (503) 555-0101', '$2a$12$8Y3Z1Uo9b6A3w1h6F4k2G.e2a1k9c8h7l6j5h4g3f2d1s0a9b8c7d', 'Admin', NOW()),
('M. Vance', 'm.vance@nexlogix.io', '+1 (503) 555-0201', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW()),
('K. Torres', 'k.torres@nexlogix.io', '+1 (503) 555-0202', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW()),
('J. Sterling', 'j.sterling@nexlogix.io', '+1 (503) 555-0203', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW()),
('L. Nguyen', 'l.nguyen@nexlogix.io', '+1 (503) 555-0204', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW()),
('R. Gomez', 'r.gomez@nexlogix.io', '+1 (503) 555-0205', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW()),
('C. Diaz', 'c.diaz@nexlogix.io', '+1 (415) 555-0206', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW()),
('S. Aoki', 's.aoki@nexlogix.io', '+1 (415) 555-0207', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW()),
('D. Rossi', 'd.rossi@nexlogix.io', '+1 (212) 555-0208', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW()),
('T. Scott', 't.scott@nexlogix.io', '+1 (212) 555-0209', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW()),
('A. Petrov', 'a.petrov@nexlogix.io', '+1 (206) 555-0210', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW()),
('W. Bradley', 'w.bradley@nexlogix.io', '+1 (206) 555-0211', '$2a$12$e6mZz5vO9F8hQ4u4Kq6aUOSgHn8d7L4G6r8q0zN8p6o4u4Kq6aUOS', 'Driver', NOW())
ON DUPLICATE KEY UPDATE FullName = VALUES(FullName), Role = VALUES(Role);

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

-- 5. Seed Delivery Routes & Link to Respective Drivers
INSERT INTO DeliveryRoutes (RouteCode, DriverName, DriverUserId, TotalStops, HubId, Status, CreatedAt)
VALUES
('R-042', 'M. Vance', (SELECT Id FROM Users WHERE Email = 'm.vance@nexlogix.io' LIMIT 1), 28, @h1, 'Active', NOW()),
('R-018', 'K. Torres', (SELECT Id FROM Users WHERE Email = 'k.torres@nexlogix.io' LIMIT 1), 32, @h1, 'Active', NOW()),
('R-031', 'J. Sterling', (SELECT Id FROM Users WHERE Email = 'j.sterling@nexlogix.io' LIMIT 1), 24, @h1, 'Active', NOW()),
('R-009', 'L. Nguyen', (SELECT Id FROM Users WHERE Email = 'l.nguyen@nexlogix.io' LIMIT 1), 36, @h1, 'Active', NOW()),
('R-026', 'R. Gomez', (SELECT Id FROM Users WHERE Email = 'r.gomez@nexlogix.io' LIMIT 1), 22, @h1, 'Active', NOW()),
('R-204', 'C. Diaz', (SELECT Id FROM Users WHERE Email = 'c.diaz@nexlogix.io' LIMIT 1), 30, @h2, 'Active', NOW()),
('R-212', 'S. Aoki', (SELECT Id FROM Users WHERE Email = 's.aoki@nexlogix.io' LIMIT 1), 26, @h2, 'Active', NOW()),
('R-501', 'D. Rossi', (SELECT Id FROM Users WHERE Email = 'd.rossi@nexlogix.io' LIMIT 1), 34, @h3, 'Active', NOW()),
('R-512', 'T. Scott', (SELECT Id FROM Users WHERE Email = 't.scott@nexlogix.io' LIMIT 1), 29, @h3, 'Active', NOW()),
('R-710', 'A. Petrov', (SELECT Id FROM Users WHERE Email = 'a.petrov@nexlogix.io' LIMIT 1), 27, @h4, 'Active', NOW()),
('R-718', 'W. Bradley', (SELECT Id FROM Users WHERE Email = 'w.bradley@nexlogix.io' LIMIT 1), 31, @h4, 'Active', NOW())
ON DUPLICATE KEY UPDATE DriverName = VALUES(DriverName), DriverUserId = VALUES(DriverUserId);

SET @r042 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-042' LIMIT 1);
SET @r018 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-018' LIMIT 1);
SET @r031 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-031' LIMIT 1);
SET @r009 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-009' LIMIT 1);
SET @r026 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-026' LIMIT 1);
SET @r204 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-204' LIMIT 1);
SET @r212 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-212' LIMIT 1);
SET @r501 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-501' LIMIT 1);
SET @r512 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-512' LIMIT 1);
SET @r710 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-710' LIMIT 1);
SET @r718 = (SELECT Id FROM DeliveryRoutes WHERE RouteCode = 'R-718' LIMIT 1);

-- 6. Seed Customers
INSERT INTO Customers (Name, Email, Phone, Address, CreatedAt)
VALUES
('Sarah Jenkins', 'sanjay.adm037@gmail.com', '+1 (503) 555-0142', '1842 Oak Street, Portland, OR 97205', NOW()),
('David Chen', 'sanjay.adm037@gmail.com', '+1 (503) 555-0189', '620 NW Everett St, Portland, OR 97209', NOW()),
('Elena Rostova', 'sanjay.adm037@gmail.com', '+1 (503) 555-0219', '915 SE Belmont St, Portland, OR 97214', NOW()),
('Marcus Vance', 'sanjay.adm037@gmail.com', '+1 (503) 555-0322', '247 NE Broadway, Portland, OR 97232', NOW()),
('Chloe Simmons', 'sanjay.adm037@gmail.com', '+1 (503) 555-0455', '1030 SW Jefferson St, Portland, OR 97201', NOW()),
('Brandon Lee', 'sanjay.adm037@gmail.com', '+1 (415) 555-0199', '742 Market St, San Francisco, CA 94102', NOW()),
('Sophia Patel', 'sanjay.adm037@gmail.com', '+1 (212) 555-0188', '350 5th Ave, New York, NY 10118', NOW()),
('Carlos Mendez', 'sanjay.adm037@gmail.com', '+1 (206) 555-0177', '1200 4th Ave, Seattle, WA 98101', NOW())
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

-- 7. Seed Shipments across all 4 Hubs & Full Driver Corridor Stops
INSERT INTO Shipments (TrackingNumber, Status, ScheduledDelivery, ActualDelivery, OriginAddress, DestinationAddress, WeightKg, RiskScore, PredictedRiskScore, RiskLevel, CustomerId, AssignedUserId, HubId, RouteId, CreatedAt)
VALUES
-- Terminal 4 Core & Corridor Stops (R-042, R-018, R-031, R-009, R-026)
('NLX-084291', 'At hub · delayed', DATE_ADD(NOW(), INTERVAL 28 MINUTE), NULL, 'North Regional Hub - Terminal 4 · Bay 7', '1842 Oak Street, Portland, OR 97205', 4.2, 94.0, 94.0, 'Critical', @c1, @u1, @h1, @r042, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-084601', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 18 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-042', '420 NW 11th Ave, Portland, OR 97209', 2.6, 22.0, 22.0, 'Stable', @c1, @u1, @h1, @r042, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-084602', 'In Transit', DATE_ADD(NOW(), INTERVAL 24 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-042', '1205 NW Glisan St, Portland, OR 97209', 3.1, 34.0, 34.0, 'Stable', @c3, @u1, @h1, @r042, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-084603', 'Delivered', DATE_SUB(NOW(), INTERVAL 35 MINUTE), DATE_SUB(NOW(), INTERVAL 38 MINUTE), 'North Regional Hub - Terminal 4 · R-042', '818 NW Flanders St, Portland, OR 97209', 1.9, 12.0, 25.0, 'Stable', @c5, @u1, @h1, @r042, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-084611', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 36 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-042', '2214 NW Everett St, Portland, OR 97210', 3.3, 31.0, 31.0, 'Stable', @c2, @u1, @h1, @r042, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084612', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 48 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-042', '1604 SW Alder St, Portland, OR 97205', 2.4, 27.0, 27.0, 'Stable', @c4, @u1, @h1, @r042, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084613', 'In Transit', DATE_ADD(NOW(), INTERVAL 60 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-042', '1030 SW Jefferson St, Portland, OR 97201', 4.0, 39.0, 39.0, 'Stable', @c5, @u1, @h1, @r042, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084614', 'In Transit', DATE_ADD(NOW(), INTERVAL 72 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-042', '1410 SW Morrison St, Portland, OR 97205', 1.8, 19.0, 19.0, 'Stable', @c1, @u1, @h1, @r042, DATE_SUB(NOW(), INTERVAL 2 HOUR)),

('NLX-084621', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 12 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-018', '3100 NW Front Ave, Portland, OR 97210', 5.2, 24.0, 24.0, 'Stable', @c2, @u1, @h1, @r018, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-084622', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 22 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-018', '2410 NW 26th Ave, Portland, OR 97210', 3.7, 29.0, 29.0, 'Stable', @c1, @u1, @h1, @r018, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-084604', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 30 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-018', '2214 NW Nicolai St, Portland, OR 97210', 4.4, 54.0, 54.0, 'Moderate', @c2, @u1, @h1, @r018, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-084623', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 38 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-018', '1850 NW Nicolai St, Portland, OR 97209', 2.9, 33.0, 33.0, 'Stable', @c3, @u1, @h1, @r018, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-084176', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 46 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-018', '620 NW Everett St, Portland, OR 97209', 2.1, 91.0, 91.0, 'Critical', @c2, @u1, @h1, @r018, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-084624', 'In Transit', DATE_ADD(NOW(), INTERVAL 56 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-018', '1420 NW 17th Ave, Portland, OR 97209', 3.1, 28.0, 28.0, 'Stable', @c4, @u1, @h1, @r018, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-084625', 'In Transit', DATE_ADD(NOW(), INTERVAL 68 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-018', '890 NW 13th Ave, Portland, OR 97209', 1.6, 21.0, 21.0, 'Stable', @c5, @u1, @h1, @r018, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-084626', 'In Transit', DATE_ADD(NOW(), INTERVAL 82 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-018', '450 NW 9th Ave, Portland, OR 97209', 2.3, 18.0, 18.0, 'Stable', @c1, @u1, @h1, @r018, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-084627', 'In Transit', DATE_ADD(NOW(), INTERVAL 96 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-018', '120 NW Broadway, Portland, OR 97209', 4.8, 36.0, 36.0, 'Stable', @c2, @u1, @h1, @r018, DATE_SUB(NOW(), INTERVAL 4 HOUR)),

('NLX-084631', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 20 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-031', '110 SE Water Ave, Portland, OR 97214', 6.1, 25.0, 25.0, 'Stable', @c3, @u1, @h1, @r031, DATE_SUB(NOW(), INTERVAL 5 HOUR)),
('NLX-084632', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 34 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-031', '425 SE MLK Jr Blvd, Portland, OR 97214', 3.2, 29.0, 29.0, 'Stable', @c4, @u1, @h1, @r031, DATE_SUB(NOW(), INTERVAL 5 HOUR)),
('NLX-084633', 'In Transit', DATE_ADD(NOW(), INTERVAL 48 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-031', '720 SE Grand Ave, Portland, OR 97214', 2.5, 22.0, 22.0, 'Stable', @c1, @u1, @h1, @r031, DATE_SUB(NOW(), INTERVAL 5 HOUR)),
('NLX-083958', 'At hub · delayed', DATE_ADD(NOW(), INTERVAL 72 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-031', '915 SE Belmont St, Portland, OR 97214', 8.7, 89.0, 89.0, 'Critical', @c3, @u1, @h1, @r031, DATE_SUB(NOW(), INTERVAL 5 HOUR)),
('NLX-084634', 'In Transit', DATE_ADD(NOW(), INTERVAL 86 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-031', '1402 SE Morrison St, Portland, OR 97214', 4.0, 31.0, 31.0, 'Stable', @c5, @u1, @h1, @r031, DATE_SUB(NOW(), INTERVAL 5 HOUR)),
('NLX-084635', 'In Transit', DATE_ADD(NOW(), INTERVAL 98 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-031', '1820 SE Hawthorne Blvd, Portland, OR 97214', 2.8, 19.0, 19.0, 'Stable', @c2, @u1, @h1, @r031, DATE_SUB(NOW(), INTERVAL 5 HOUR)),
('NLX-084636', 'In Transit', DATE_ADD(NOW(), INTERVAL 112 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-031', '2240 SE Market St, Portland, OR 97214', 3.5, 24.0, 24.0, 'Stable', @c3, @u1, @h1, @r031, DATE_SUB(NOW(), INTERVAL 5 HOUR)),
('NLX-084637', 'In Transit', DATE_ADD(NOW(), INTERVAL 126 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-031', '2805 SE Division St, Portland, OR 97202', 2.1, 17.0, 17.0, 'Stable', @c4, @u1, @h1, @r031, DATE_SUB(NOW(), INTERVAL 5 HOUR)),

('NLX-084641', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 16 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-009', '800 NE Oregon St, Portland, OR 97232', 2.9, 21.0, 21.0, 'Stable', @c4, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084642', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 28 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-009', '1220 NE Multnomah St, Portland, OR 97232', 3.4, 26.0, 26.0, 'Stable', @c5, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084643', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 40 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-009', '1605 NE Weidler St, Portland, OR 97232', 1.9, 30.0, 30.0, 'Stable', @c1, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084488', 'Sorting backlog', DATE_ADD(NOW(), INTERVAL 50 MINUTE), NULL, 'North Regional Hub - Terminal 4 · Belt B', '1410 SW Morrison St, Portland, OR 97205', 5.1, 86.0, 86.0, 'Critical', @c4, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084644', 'In Transit', DATE_ADD(NOW(), INTERVAL 75 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-009', '2910 NE Sandy Blvd, Portland, OR 97232', 4.2, 33.0, 33.0, 'Stable', @c2, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084645', 'In Transit', DATE_ADD(NOW(), INTERVAL 90 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-009', '3405 NE Fremont St, Portland, OR 97212', 2.7, 22.0, 22.0, 'Stable', @c3, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084646', 'In Transit', DATE_ADD(NOW(), INTERVAL 105 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-009', '4210 NE Prescott St, Portland, OR 97218', 3.8, 28.0, 28.0, 'Stable', @c4, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084647', 'In Transit', DATE_ADD(NOW(), INTERVAL 120 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-009', '5100 NE Airport Way, Portland, OR 97218', 5.4, 35.0, 35.0, 'Stable', @c5, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-084305', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 135 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-009', '247 NE Broadway, Portland, OR 97232', 1.5, 86.0, 86.0, 'Critical', @c4, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 2 HOUR)),

('NLX-084651', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 25 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-026', '1920 NW Couch St, Portland, OR 97209', 2.4, 26.0, 26.0, 'Stable', @c5, @u1, @h1, @r026, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-084652', 'In Transit', DATE_ADD(NOW(), INTERVAL 55 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-026', '735 SW St Clair Ave, Portland, OR 97205', 3.6, 32.0, 32.0, 'Stable', @c1, @u1, @h1, @r026, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-084012', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 165 MINUTE), NULL, 'North Regional Hub - Terminal 4 · R-026', '1030 SW Jefferson St, Portland, OR 97201', 3.8, 83.0, 83.0, 'Critical', @c5, @u1, @h1, @r026, DATE_SUB(NOW(), INTERVAL 6 HOUR)),

-- Terminal 2 (R-204, R-212)
('NLX-091402', 'Line-haul delay', DATE_ADD(NOW(), INTERVAL 35 MINUTE), NULL, 'South Gateway Terminal 2 · Bay 4', '742 Market St, San Francisco, CA 94102', 6.5, 88.0, 88.0, 'Critical', @c6, @u1, @h2, @r204, DATE_SUB(NOW(), INTERVAL 1 HOUR)),
('NLX-091801', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 45 MINUTE), NULL, 'South Gateway Terminal 2 · R-204', '555 California St, San Francisco, CA 94104', 4.1, 29.0, 29.0, 'Stable', @c6, @u1, @h2, @r204, DATE_SUB(NOW(), INTERVAL 1 HOUR)),
('NLX-091518', 'In transit', DATE_ADD(NOW(), INTERVAL 100 MINUTE), NULL, 'South Gateway Terminal 2 · R-204', '1055 Mission St, San Francisco, CA 94103', 3.4, 42.0, 42.0, 'Moderate', @c6, @u1, @h2, @r204, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-091802', 'In Transit', DATE_ADD(NOW(), INTERVAL 65 MINUTE), NULL, 'South Gateway Terminal 2 · R-212', '2100 Chestnut St, San Francisco, CA 94123', 2.7, 21.0, 21.0, 'Stable', @c6, @u1, @h2, @r212, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-091629', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 190 MINUTE), NULL, 'South Gateway Terminal 2 · R-212', '480 Castro St, San Francisco, CA 94114', 1.8, 48.0, 48.0, 'Moderate', @c6, @u1, @h2, @r212, DATE_SUB(NOW(), INTERVAL 3 HOUR)),

-- Hub A (R-501, R-512)
('NLX-073104', 'Severe weather hold', DATE_ADD(NOW(), INTERVAL 55 MINUTE), NULL, 'East Coast Sortation Facility - Hub A · Inbound 1', '350 5th Ave, New York, NY 10118', 12.0, 96.0, 96.0, 'Critical', @c7, @u1, @h3, @r501, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-073289', 'At hub · delayed', DATE_ADD(NOW(), INTERVAL 120 MINUTE), NULL, 'East Coast Sortation Facility - Hub A · Bay 12', '158 W 23rd St, New York, NY 10011', 5.1, 82.0, 82.0, 'Critical', @c7, @u1, @h3, @r501, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-073215', 'Conveyor jam delay', DATE_ADD(NOW(), INTERVAL 70 MINUTE), NULL, 'East Coast Sortation Facility - Hub A · Inbound 2', '75 Wall St, New York, NY 10005', 3.7, 81.0, 81.0, 'Moderate', @c7, @u1, @h3, @r501, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-073412', 'Dispatched', DATE_ADD(NOW(), INTERVAL 240 MINUTE), NULL, 'East Coast Sortation Facility - Hub A · R-501', '88 Pine St, New York, NY 10005', 2.2, 35.0, 35.0, 'Stable', @c7, @u1, @h3, @r501, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
('NLX-073801', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 50 MINUTE), NULL, 'East Coast Sortation Facility - Hub A · R-512', '210 Park Ave, New York, NY 10169', 4.5, 31.0, 31.0, 'Stable', @c7, @u1, @h3, @r512, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-073268', 'Sorting backlog', DATE_ADD(NOW(), INTERVAL 80 MINUTE), NULL, 'East Coast Sortation Facility - Hub A · Belt B', '11 Madison Ave, New York, NY 10010', 4.9, 78.0, 78.0, 'Moderate', @c7, @u1, @h3, @r512, DATE_SUB(NOW(), INTERVAL 2 HOUR)),

-- West Pacific (R-710, R-718)
('NLX-062890', 'Conveyor jam delay', DATE_ADD(NOW(), INTERVAL 15 MINUTE), NULL, 'West Pacific Automated Logistics Depot · Belt C', '1200 4th Ave, Seattle, WA 98101', 7.9, 92.0, 92.0, 'Critical', @c8, @u1, @h4, @r710, DATE_SUB(NOW(), INTERVAL 1 HOUR)),
('NLX-063301', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 40 MINUTE), NULL, 'West Pacific Automated Logistics Depot · R-710', '1501 Western Ave, Seattle, WA 98101', 3.3, 25.0, 25.0, 'Stable', @c8, @u1, @h4, @r710, DATE_SUB(NOW(), INTERVAL 1 HOUR)),
('NLX-062944', 'Out for delivery', DATE_ADD(NOW(), INTERVAL 80 MINUTE), NULL, 'West Pacific Automated Logistics Depot · R-710', '2101 7th Ave, Seattle, WA 98121', 4.6, 74.0, 74.0, 'Moderate', @c8, @u1, @h4, @r710, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
('NLX-062912', 'Sorting backlog', DATE_ADD(NOW(), INTERVAL 58 MINUTE), NULL, 'West Pacific Automated Logistics Depot · Belt C', '901 5th Ave, Seattle, WA 98164', 5.6, 85.0, 85.0, 'Critical', @c8, @u1, @h4, @r718, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-063302', 'In Transit', DATE_ADD(NOW(), INTERVAL 70 MINUTE), NULL, 'West Pacific Automated Logistics Depot · R-718', '600 Pine St, Seattle, WA 98101', 2.2, 19.0, 19.0, 'Stable', @c8, @u1, @h4, @r718, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
('NLX-063011', 'In transit', DATE_ADD(NOW(), INTERVAL 225 MINUTE), NULL, 'West Pacific Automated Logistics Depot · R-718', '400 Broad St, Seattle, WA 98109', 3.1, 28.0, 28.0, 'Stable', @c8, @u1, @h4, @r718, DATE_SUB(NOW(), INTERVAL 5 HOUR)),

-- Delivered Parcels across all 4 hubs (for completed-delivery visibility & Analytics ROI)
('NLX-084510', 'Delivered', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY), 'North Regional Hub - Terminal 4 · R-009', '740 NW Flanders St, Portland, OR 97209', 3.4, 18.0, 88.0, 'Stable', @c1, @u1, @h1, @r009, DATE_SUB(NOW(), INTERVAL 3 DAY)),
('NLX-091740', 'Delivered', DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_SUB(NOW(), INTERVAL 4 DAY), 'South Gateway Terminal 2 · R-212', '1055 Mission St, San Francisco, CA 94103', 4.6, 18.0, 91.0, 'Stable', @c6, @u1, @h2, @r212, DATE_SUB(NOW(), INTERVAL 5 DAY)),
('NLX-073680', 'Delivered', DATE_SUB(NOW(), INTERVAL 6 DAY), DATE_SUB(NOW(), INTERVAL 6 DAY), 'East Coast Sortation Facility - Hub A · R-501', '450 Lexington Ave, New York, NY 10017', 5.2, 18.0, 93.0, 'Stable', @c7, @u1, @h3, @r501, DATE_SUB(NOW(), INTERVAL 7 DAY)),
('NLX-063195', 'Delivered', DATE_SUB(NOW(), INTERVAL 8 DAY), DATE_SUB(NOW(), INTERVAL 8 DAY), 'West Pacific Automated Logistics Depot · R-718', '500 Pike St, Seattle, WA 98101', 2.9, 18.0, 85.0, 'Stable', @c8, @u1, @h4, @r718, DATE_SUB(NOW(), INTERVAL 9 DAY))
ON DUPLICATE KEY UPDATE
HubId = VALUES(HubId),
RouteId = VALUES(RouteId),
OriginAddress = VALUES(OriginAddress),
Status = VALUES(Status),
RiskScore = VALUES(RiskScore),
PredictedRiskScore = VALUES(PredictedRiskScore),
RiskLevel = VALUES(RiskLevel);

-- 8. Seed Initial DriverAssignmentChanges
INSERT INTO DriverAssignmentChanges (ChangeType, Title, Summary, PreviousValue, NewValue, Severity, Source, IsAcknowledged, CreatedAt, DriverUserId, RouteId, ShipmentId)
SELECT 'PreAlertShift', 'Delivery Window Shifted +45m — NLX-084291',
       'Inbound feeder truck delayed at Sortation Bay 7. Stop 04 delivery window shifted +45m; prioritize Pearl District drops first.',
       'Bay 7 · Original 10:39 window', 'Standby Bay · Shifted +45m',
       'Critical', 'Hub Telematics', 0, DATE_SUB(NOW(), INTERVAL 14 MINUTE),
       (SELECT DriverUserId FROM DeliveryRoutes WHERE Id = @r042), @r042, (SELECT Id FROM Shipments WHERE TrackingNumber = 'NLX-084291' LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM DriverAssignmentChanges WHERE Title = 'Delivery Window Shifted +45m — NLX-084291');

INSERT INTO DriverAssignmentChanges (ChangeType, Title, Summary, PreviousValue, NewValue, Severity, Source, IsAcknowledged, CreatedAt, DriverUserId, RouteId, ShipmentId)
SELECT 'SmartLinkUpdate', 'Customer Gate Access PIN Added — NLX-084602',
       'Consignee submitted Smart Link entry instructions: Gate/Access Code #4829, leave inside courtyard parcel vestibule.',
       'No gate code on manifest', 'Gate/Access Code: #4829',
       'High', 'Customer Smart Link', 0, DATE_SUB(NOW(), INTERVAL 6 MINUTE),
       (SELECT DriverUserId FROM DeliveryRoutes WHERE Id = @r042), @r042, (SELECT Id FROM Shipments WHERE TrackingNumber = 'NLX-084602' LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM DriverAssignmentChanges WHERE Title = 'Customer Gate Access PIN Added — NLX-084602');
