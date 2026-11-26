USE nexlogix;

-- Seed distinct delivery exceptions for shipments
INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ShipmentId)
SELECT 'Hub Delay', 'Inbound line-haul truck arrived 45m behind schedule. Package missed sortation wave.', 'Open', NOW(), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-084291'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id AND de.ExceptionType = 'Hub Delay');

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ShipmentId)
SELECT 'Gate Lock', 'Consignee security callbox PIN missing. Driver unable to enter apartment complex.', 'Open', NOW(), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-084176'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id AND de.ExceptionType = 'Gate Lock');

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ShipmentId)
SELECT 'Customer Away', 'Direct recipient signature required. Telematics indicate consignee unavailable before 17:30.', 'Open', NOW(), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-083958'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id AND de.ExceptionType = 'Customer Away');

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ShipmentId)
SELECT 'Address Anomaly', 'Suite number missing on commercial manifest. Driver attempted drop without recipient match.', 'Open', NOW(), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-084305'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id AND de.ExceptionType = 'Address Anomaly');

INSERT INTO DeliveryExceptions (ExceptionType, Description, Status, ReportedAt, ShipmentId)
SELECT 'Line-haul Stoppage', 'Severe storm slowdown on highway corridor. Bay unloading delayed by 1 hour.', 'Open', NOW(), s.Id
FROM Shipments s WHERE s.TrackingNumber = 'NLX-073104'
AND NOT EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id AND de.ExceptionType = 'Line-haul Stoppage');

