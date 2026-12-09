import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from sqlalchemy import create_engine, text

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEFAULT_DB_URL = "postgresql+psycopg2://postgres:postgres@localhost:5432/nexlogix"


def normalize_database_url(url: str) -> str:
    """Ensure Render/Heroku-style postgres:// or postgresql:// URLs use psycopg2."""
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://"):]
    return url


DATABASE_URL = normalize_database_url(os.getenv("DATABASE_URL", DEFAULT_DB_URL))

engine = create_engine(DATABASE_URL, pool_pre_ping=True)


def fetch_shipment_features(shipment_id: int) -> Optional[dict]:
    """
    Query MySQL or PostgreSQL for a shipment's real operational features (weight,
    route stops, scheduled delivery window, status/weather signals).
    Returns None if the shipment does not exist.
    """
    if engine.dialect.name == "mysql":
        query = text("""
            SELECT
                s.Id,
                s.TrackingNumber,
                COALESCE(s.WeightKg, 3.5) AS weight_kg,
                COALESCE(r.TotalStops * 12.0, 250.0) AS distance_km,
                GREATEST(1, COALESCE(TIMESTAMPDIFF(DAY, s.CreatedAt, s.ScheduledDelivery), 1)) AS scheduled_days,
                CASE
                    WHEN s.Status LIKE '%delay%' OR s.Status LIKE '%backlog%' THEN 0.72
                    WHEN s.Status LIKE '%hold%' THEN 0.65
                    ELSE 0.91
                END AS carrier_on_time_rate,
                CASE
                    WHEN MONTH(s.ScheduledDelivery) IN (11, 12) THEN 1
                    ELSE 0
                END AS is_peak_season,
                CASE
                    WHEN s.Status LIKE '%weather%' OR EXISTS (
                        SELECT 1 FROM DeliveryExceptions de
                        WHERE de.ShipmentId = s.Id
                          AND (de.ExceptionType LIKE '%Weather%' OR de.Description LIKE '%snow%')
                    ) THEN 0.85
                    ELSE 0.15
                END AS weather_risk_score
            FROM Shipments s
            LEFT JOIN DeliveryRoutes r ON s.RouteId = r.Id
            WHERE s.Id = :shipment_id
            LIMIT 1
        """)
    else:
        query = text("""
            SELECT
                s."Id",
                s."TrackingNumber",
                COALESCE(s."WeightKg", 3.5) AS weight_kg,
                COALESCE(r."TotalStops" * 12.0, 250.0) AS distance_km,
                GREATEST(
                    1,
                    COALESCE(FLOOR(EXTRACT(EPOCH FROM (s."ScheduledDelivery" - s."CreatedAt")) / 86400.0)::int, 1)
                ) AS scheduled_days,
                CASE
                    WHEN s."Status" ILIKE '%delay%' OR s."Status" ILIKE '%backlog%' THEN 0.72
                    WHEN s."Status" ILIKE '%hold%' THEN 0.65
                    ELSE 0.91
                END AS carrier_on_time_rate,
                CASE
                    WHEN EXTRACT(MONTH FROM s."ScheduledDelivery") IN (11, 12) THEN 1
                    ELSE 0
                END AS is_peak_season,
                CASE
                    WHEN s."Status" ILIKE '%weather%' OR EXISTS (
                        SELECT 1 FROM "DeliveryExceptions" de
                        WHERE de."ShipmentId" = s."Id"
                          AND (de."ExceptionType" ILIKE '%Weather%' OR de."Description" ILIKE '%snow%')
                    ) THEN 0.85
                    ELSE 0.15
                END AS weather_risk_score
            FROM "Shipments" s
            LEFT JOIN "DeliveryRoutes" r ON s."RouteId" = r."Id"
            WHERE s."Id" = :shipment_id
            LIMIT 1
        """)

    with engine.connect() as conn:
        row = conn.execute(query, {"shipment_id": shipment_id}).mappings().first()

    if row is None:
        return None

    return {
        "weight_kg": float(row["weight_kg"]),
        "distance_km": float(row["distance_km"]),
        "scheduled_days": int(row["scheduled_days"]),
        "carrier_on_time_rate": float(row["carrier_on_time_rate"]),
        "is_peak_season": bool(row["is_peak_season"]),
        "weather_risk_score": float(row["weather_risk_score"]),
    }
