import pickle
from pathlib import Path

import numpy as np

MODEL_PATH = Path(__file__).parent.parent / "models" / "risk_model.pkl"

# Load the trained model at startup (if it exists)
_model = None


def reload_model() -> bool:
    """Reload risk_model.pkl from disk into memory (used after closed-loop retraining)."""
    global _model
    if MODEL_PATH.exists():
        with open(MODEL_PATH, "rb") as f:
            _model = pickle.load(f)
        return True
    _model = None
    return False


reload_model()

# Feature metadata aligned with training/train_model.py column order:
# (name, direction: +1 if higher increases delay risk, -1 if lower increases risk, formatter)
_FEATURE_META = [
    ("weight_kg", +1, lambda v: f"Heavy package weight ({v:.1f} kg)"),
    ("distance_km", +1, lambda v: f"Long-haul route distance ({v:.0f} km)"),
    ("scheduled_days", -1, lambda v: f"Tight delivery window ({int(v)}d)"),
    ("carrier_on_time_rate", -1, lambda v: f"Low carrier on-time rate ({v * 100:.0f}%)"),
    ("is_peak_season", +1, lambda v: "Peak shipping season" if v >= 0.5 else "Off-peak season"),
    ("weather_risk_score", +1, lambda v: f"Weather disruption risk ({v * 100:.0f}%)"),
]


def _extract_model_top_factors(features: np.ndarray, risk_score: float) -> list[str]:
    """
    Compute per-parcel feature attribution using the trained Pipeline's
    StandardScaler z-scores weighted by RandomForestClassifier.feature_importances_.
    """
    raw_vals = features[0]

    # Support both sklearn Pipeline (scaler + clf) and bare classifier
    if hasattr(_model, "named_steps"):
        scaler = _model.named_steps.get("scaler")
        clf = _model.named_steps.get("clf")
    else:
        scaler = None
        clf = _model

    if clf is None or not hasattr(clf, "feature_importances_"):
        return []

    importances = clf.feature_importances_
    z_scores = scaler.transform(features)[0] if scaler is not None else raw_vals

    scored_factors = []
    for idx, (name, direction, formatter) in enumerate(_FEATURE_META):
        # Directional risk push: positive means this feature pushes toward Late/Failed
        directional_push = float(z_scores[idx]) * direction
        weight = float(importances[idx])
        contribution = directional_push * weight

        if contribution > 0:
            scored_factors.append((contribution, weight, formatter(raw_vals[idx])))

    # For any parcel with noticeable risk (>= 20%), surface the actual drivers pushing risk up
    if risk_score >= 0.20 and scored_factors:
        scored_factors.sort(key=lambda x: x[0], reverse=True)
        return [f"{label} ({weight * 100:.0f}% model weight)" for _, weight, label in scored_factors[:3]]

    if risk_score < 0.45:
        return ["Strong carrier & route stability"]

    # If high risk but no single positive z-score, return highest weighted features
    ranked = sorted(
        [(float(importances[i]), _FEATURE_META[i][2](raw_vals[i])) for i in range(len(_FEATURE_META))],
        key=lambda x: x[0],
        reverse=True,
    )
    return [f"{label} ({w * 100:.0f}% model weight)" for w, label in ranked[:3]]


def predict_risk(
    weight_kg: float,
    distance_km: float,
    scheduled_days: int,
    carrier_on_time_rate: float,
    is_peak_season: bool,
    weather_risk_score: float,
) -> dict:
    """
    Run delivery risk inference.

    Returns a dict with risk_score, risk_score_pct, risk_level, confidence, and top_factors.
    Falls back to a heuristic rule if the model is not trained yet.
    """
    features = np.array([[
        weight_kg,
        distance_km,
        scheduled_days,
        carrier_on_time_rate,
        int(is_peak_season),
        weather_risk_score,
    ]])

    if _model is not None:
        # Real model inference
        proba = _model.predict_proba(features)[0]
        risk_score = float(proba[1])
        confidence = float(max(proba))
        top_factors = _extract_model_top_factors(features, risk_score)
    else:
        # ── Heuristic fallback (until model is trained) ─────────────────────
        risk_score = round(
            0.2
            + (0.1 if distance_km > 500 else 0.0)
            + (0.15 if is_peak_season else 0.0)
            + (0.2 * weather_risk_score)
            + (0.15 * (1 - carrier_on_time_rate))
            + (0.05 if weight_kg > 50 else 0.0),
            4,
        )
        risk_score = min(risk_score, 1.0)
        confidence = 0.65  # fixed low confidence for heuristic

        top_factors = []
        if weather_risk_score > 0.5:
            top_factors.append("High weather disruption risk")
        if carrier_on_time_rate < 0.8:
            top_factors.append("Low carrier on-time rate")
        if is_peak_season:
            top_factors.append("Peak shipping season")
        if distance_km > 500:
            top_factors.append("Long-haul route")
        if not top_factors:
            top_factors.append("Standard risk profile")

    # Classify using NexLogix dashboard terminology (Stable | Moderate | Critical)
    risk_score_pct = round(risk_score * 100.0, 1)
    if risk_score >= 0.70:
        risk_level = "Critical"
    elif risk_score >= 0.45:
        risk_level = "Moderate"
    else:
        risk_level = "Stable"

    return {
        "risk_score": risk_score,
        "risk_score_pct": risk_score_pct,
        "risk_level": risk_level,
        "confidence": confidence,
        "top_factors": top_factors,
    }
