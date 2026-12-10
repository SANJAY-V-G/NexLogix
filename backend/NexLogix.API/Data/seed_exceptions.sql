USE nexlogix;

-- Seed distinct delivery exceptions (5 Open + 4 Resolved for Analytics & ROI)
INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ShipmentId)
SELECT 'Hub Delay', 'Inbound line-haul truck arrived 45m behind schedule. Package missed sortation wave.', 'Open', DATE_SUB(NOW(), INTERVAL 40 MINUTE), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-084291'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id AND de.ExceptionType = 'Hub Delay');

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ShipmentId)
SELECT 'Gate Lock', 'Consignee security callbox PIN missing. Driver unable to enter apartment complex.', 'Open', DATE_SUB(NOW(), INTERVAL 25 MINUTE), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-084176'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id AND de.ExceptionType = 'Gate Lock');

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ShipmentId)
SELECT 'Customer Away', 'Direct recipient signature required. Telematics indicate consignee unavailable before 17:30.', 'Open', DATE_SUB(NOW(), INTERVAL 15 MINUTE), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-083958'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id AND de.ExceptionType = 'Customer Away');

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ShipmentId)
SELECT 'Address Anomaly', 'Suite number missing on commercial manifest. Driver attempted drop without recipient match.', 'Open', DATE_SUB(NOW(), INTERVAL 10 MINUTE), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-084305'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id AND de.ExceptionType = 'Address Anomaly');

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ShipmentId)
SELECT 'Severe Weather', 'Severe storm slowdown on highway corridor. Bay unloading delayed by 55m.', 'Open', DATE_SUB(NOW(), INTERVAL 50 MINUTE), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-073104'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id AND de.ExceptionType = 'Severe Weather');

-- Resolved historical exceptions for Analytics & ROI breakdown
INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ResolvedAt, ShipmentId)
SELECT 'Gate Lock', 'Security keypad missing | [Resolved via Smart Locker Redirect]: Redirected to Central Station 24/7 Locker.', 'Resolved', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 2 DAY), INTERVAL 14 MINUTE), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-084510'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id);

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ResolvedAt, ShipmentId)
SELECT 'Customer Away', 'Signature required | [Resolved via Customer Self-Service Link]: Authorized digital safe-drop waiver.', 'Resolved', DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 19 MINUTE), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-091740'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id);

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ResolvedAt, ShipmentId)
SELECT 'Severe Weather', 'Snow corridor hold | [Resolved via Smart Locker Redirect]: Held at Metro Hub 24/7 Locker #312.', 'Resolved', DATE_SUB(NOW(), INTERVAL 6 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 6 DAY), INTERVAL 22 MINUTE), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-073680'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id);

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ResolvedAt, ShipmentId)
SELECT 'Hub Delay', 'Belt backlog | [Resolved via Dynamic Time-Window Shift]: Evening window confirmed by consignee.', 'Resolved', DATE_SUB(NOW(), INTERVAL 8 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 8 DAY), INTERVAL 16 MINUTE), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-063195'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id);
