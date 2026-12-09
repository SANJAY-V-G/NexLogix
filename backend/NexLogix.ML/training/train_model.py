"""
train_model.py — NexLogix Delivery Risk Model Training Script

Tech stack: Python + scikit-learn (RandomForestClassifier) + SQLAlchemy + PostgreSQL

Usage:
    python training/train_model.py

The trained model is saved to app/models/risk_model.pkl.
Loads real historical records from PostgreSQL (`nexlogix` database) and augments
with synthetic baseline records only when PostgreSQL has fewer than 100 rows.
"""

from datetime import datetime, timezone
import os
import pickle
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from dotenv import load_dotenv
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sqlalchemy import create_engine, text

BASE_DIR = Path(__file__).parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))
load_dotenv(BASE_DIR / ".env")

from app.db import DEFAULT_DB_URL, normalize_database_url  # noqa: E402

MODEL_OUTPUT = BASE_DIR / "app" / "models" / "risk_model.pkl"
MODEL_OUTPUT.parent.mkdir(parents=True, exist_ok=True)


def fetch_training_data():
    """Fetch real shipments, routes, and exceptions from MySQL or PostgreSQL via SQLAlchemy."""
    db_url = normalize_database_url(os.getenv("DATABASE_URL", DEFAULT_DB_URL))
    engine = create_engine(db_url, pool_pre_ping=True)

    if engine.dialect.name == "mysql":
        query = text("""
            SELECT
                s.Id,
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
                END AS weather_risk_score,
                CASE
                    WHEN (s.ActualDelivery IS NOT NULL AND s.ActualDelivery > s.ScheduledDelivery)
                         OR s.Status LIKE '%delay%'
                         OR s.Status LIKE '%hold%'
                         OR s.Status LIKE '%backlog%'
                         OR COALESCE(s.PredictedRiskScore, s.RiskScore, 0) >= 70
                         OR EXISTS (SELECT 1 FROM DeliveryExceptions de WHERE de.ShipmentId = s.Id)
                    THEN 1
                    ELSE 0
                END AS is_late_or_failed
            FROM Shipments s
            LEFT JOIN DeliveryRoutes r ON s.RouteId = r.Id
        """)
    else:
        query = text("""
            SELECT
                s."Id",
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
                END AS weather_risk_score,
                CASE
                    WHEN (s."ActualDelivery" IS NOT NULL AND s."ActualDelivery" > s."ScheduledDelivery")
                         OR s."Status" ILIKE '%delay%'
                         OR s."Status" ILIKE '%hold%'
                         OR s."Status" ILIKE '%backlog%'
                         OR COALESCE(s."PredictedRiskScore", s."RiskScore", 0) >= 70
                         OR EXISTS (SELECT 1 FROM "DeliveryExceptions" de WHERE de."ShipmentId" = s."Id")
                    THEN 1
                    ELSE 0
                END AS is_late_or_failed
            FROM "Shipments" s
            LEFT JOIN "DeliveryRoutes" r ON s."RouteId" = r."Id"
        """)

    with engine.connect() as conn:
        df = pd.read_sql(query, conn)

    if df.empty:
        return np.empty((0, 6)), np.empty((0,), dtype=int)

    feature_cols = [
        "weight_kg",
        "distance_km",
        "scheduled_days",
        "carrier_on_time_rate",
        "is_peak_season",
        "weather_risk_score",
    ]
    X = df[feature_cols].astype(float).to_numpy()
    y = df["is_late_or_failed"].astype(int).to_numpy()
    return X, y


def generate_synthetic_data(n: int = 1000):
    """Generate synthetic baseline shipment records for cold-start bootstrapping."""
    rng = np.random.default_rng(42)

    weight_kg = rng.uniform(0.5, 100.0, n)
    distance_km = rng.uniform(10.0, 2000.0, n)
    scheduled_days = rng.integers(1, 15, n)
    carrier_on_time_rate = rng.uniform(0.5, 1.0, n)
    is_peak_season = rng.choice([0, 1], n, p=[0.7, 0.3])
    weather_risk_score = rng.uniform(0.0, 1.0, n)

    risk = (
        0.15 * (distance_km / 2000)
        + 0.20 * weather_risk_score
        + 0.20 * (1 - carrier_on_time_rate)
        + 0.15 * is_peak_season
        + 0.05 * (weight_kg / 100)
    )
    labels = (risk + rng.uniform(-0.1, 0.1, n) > 0.35).astype(int)

    X = np.column_stack([
        weight_kg,
        distance_km,
        scheduled_days,
        carrier_on_time_rate,
        is_peak_season,
        weather_risk_score,
    ])
    return X, labels


def train():
    print("── NexLogix ML: Training delivery risk model ──────────────────")

    X_real, y_real = np.empty((0, 6)), np.empty((0,), dtype=int)
    try:
        X_real, y_real = fetch_training_data()
        print(f"✓ Loaded {len(X_real)} real shipment records from PostgreSQL.")
    except Exception as exc:
        print(f"⚠ Could not connect to PostgreSQL ({exc}). Falling back to synthetic data.")

    if len(X_real) >= 100 and len(np.unique(y_real)) == 2:
        X, y = X_real, y_real
        print("✓ Training 100% on real PostgreSQL historical records.")
    else:
        X_syn, y_syn = generate_synthetic_data(n=1000)
        if len(X_real) > 0:
            # Upweight real PostgreSQL records so the model prioritizes actual DB patterns
            X = np.vstack([X_syn, np.repeat(X_real, 5, axis=0)])
            y = np.concatenate([y_syn, np.repeat(y_real, 5)])
            print(
                f"✓ Bootstrapped {len(X_real)} real PostgreSQL records (5x weighted) "
                f"+ {len(X_syn)} baseline samples for class balance."
            )
        else:
            X, y = X_syn, y_syn
            print(f"✓ Training on {len(X_syn)} baseline synthetic samples.")

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("clf", RandomForestClassifier(
            n_estimators=200,
            max_depth=8,
            class_weight="balanced",
            random_state=42,
            n_jobs=-1,
        )),
    ])

    pipeline.fit(X_train, y_train)
    y_pred = pipeline.predict(X_test)
    acc = float(accuracy_score(y_test, y_pred))

    print("\nClassification Report:")
    print(classification_report(y_test, y_pred, target_names=["On-Time", "Late/Failed"]))

    with open(MODEL_OUTPUT, "wb") as f:
        pickle.dump(pipeline, f)

    print(f"\n✓ Model saved to {MODEL_OUTPUT}")

    return {
        "accuracy": round(acc * 100.0, 2),
        "real_records": int(len(X_real)),
        "total_samples": int(len(X)),
        "model_path": str(MODEL_OUTPUT),
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
    }


if __name__ == "__main__":
    train()
