# NexLogix — Machine Learning Completion Guide (`NexLogix.ML`)

This document outlines the current state of the Python ML microservice (`backend/NexLogix.ML`) and every ML component that needs to be completed to move from heuristic/mocked scores to real, database-backed predictive intelligence.

---

## Current State Summary

Right now, the ML service has a FastAPI skeleton and a `scikit-learn` training script, **but it is not yet trained, connected to MySQL, or called during shipment workflows**:

| Component | File | Current Status |
| :--- | :--- | :--- |
| Trained Model Artifact | `backend/NexLogix.ML/app/models/risk_model.pkl` | **Missing** (only `.gitkeep` exists; service falls back to hardcoded heuristics) |
| Training Script | `backend/NexLogix.ML/training/train_model.py` | Uses **synthetic generated data** (`generate_synthetic_data`) instead of MySQL |
| `GET /predict/{shipment_id}` | `backend/NexLogix.ML/app/routers/predictions.py` | Uses **hardcoded dummy features** (`weight_kg=10.0`, `distance_km=300.0`, etc.) instead of querying MySQL |
| Feature Attribution | `backend/NexLogix.ML/app/services/prediction_service.py` | Uses **if/else threshold rules** instead of model feature importances / SHAP |
| .NET API Integration | `backend/NexLogix.API/Controllers/PredictionsController.cs` | Proxies `GET /api/predictions/{shipmentId}`, but **`ShipmentService.CreateAsync` never calls it** |
| Frontend Integration | `frontend/src/services/shipmentService.js` | `getDeliveryRiskPrediction` exists, but **no dashboard view calls it** yet |

---

## ML Parts to Complete (Step-by-Step)

### 1. Train & Generate `risk_model.pkl`
- **Where:** `backend/NexLogix.ML/training/train_model.py`
- **What is missing:** `app/models/risk_model.pkl` does not exist yet, so `prediction_service.py` always runs the heuristic `else:` branch (`confidence = 0.65`).
- **What to do:**
  1. Create a Python virtual environment in `backend/NexLogix.ML` and install `requirements.txt` (`fastapi`, `scikit-learn`, `pandas`, `sqlalchemy`, `pymysql`, etc.).
  2. Run `python training/train_model.py` to generate `app/models/risk_model.pkl`.
  3. Next, replace `generate_synthetic_data()` with a real SQLAlchemy query against your `nexlogix` MySQL database (`Shipments`, `DeliveryExceptions`, `DeliveryRoutes`, `Hubs`) so the `RandomForestClassifier` trains on actual historical outcomes (`ActualDelivery > ScheduledDelivery` or `DeliveryExceptions` present).

---

### 2. Connect `NexLogix.ML` to MySQL (`GET /predict/{shipment_id}`)
- **Where:** `backend/NexLogix.ML/app/routers/predictions.py` (line 32 `TODO`) & `backend/NexLogix.ML/.env`
- **What is missing:** Currently `predict_by_id(shipment_id)` ignores the database and passes fixed numbers (`weight_kg=10.0, distance_km=300.0, scheduled_days=3, carrier_on_time_rate=0.85`).
- **What to do:**
  1. Copy `backend/NexLogix.ML/.env.example` to `.env` and set `DATABASE_URL=mysql+pymysql://root:Sanjay@123@localhost:3306/nexlogix`.
  2. Create a `db.py` helper using `sqlalchemy` (`create_engine`) to query the `Shipments`, `DeliveryRoutes`, and `DeliveryExceptions` tables for `shipment_id`.
  3. Derive real model features from the database row:
     - `weight_kg` from `Shipments.WeightKg`
     - `scheduled_days` from `(ScheduledDelivery - CreatedAt).days`
     - `carrier_on_time_rate` from historical route/hub on-time ratio in `Shipments`
     - `is_peak_season` from `ScheduledDelivery.month` (e.g., Nov–Dec)
     - `distance_km` & `weather_risk_score` (from route/hub metadata or an external weather API)
  4. Return `404` if `shipment_id` does n
￼
￼ot exist in MySQL.

---

### 3. Align Risk Score Scale & Classification Between Python ML and .NET/React
- **Where:**
  - `backend/NexLogix.ML/app/services/prediction_service.py` (returns `risk_score` in **`0.0 – 1.0`** and `risk_level` as `Low | Medium | High`)
  - `backend/NexLogix.API/Models/Shipment.cs` & `DbInitializer.cs` (stores `RiskScore` in **`0 – 100`**, e.g. `94.0`, and `RiskLevel` as `Stable | Moderate | Critical`)
- **What is missing:** There is a scale mismatch (`0.88` vs `88.0`) and label mismatch (`High` vs `Critical`).
- **What to do:**
  - Standardize the contract (for example, multiply `risk_score * 100` in `PredictionsController.cs` or `prediction_service.py`, and map `>= 75` → `Critical`, `45–74` → `Moderate`, `< 45` → `Stable`).

---

### 4. Auto-Score New Shipments & Flag Exceptions via ML
- **Where:** `backend/NexLogix.API/Services/ShipmentService.cs` (`CreateAsync`)
- **What is missing:** When a new shipment is created via `POST /api/shipments`, `RiskScore` and `RiskLevel` stay `null`.
- **What to do:**
  - Inject `IHttpClientFactory` (`"MLService"`) into `ShipmentService`.
  - In `CreateAsync`, call `POST /predict/` on `NexLogix.ML` with the new shipment's features.
  - Save the returned `RiskScore` and `RiskLevel` into MySQL.
  - If `RiskScore >= 80`, automatically create an `Open` row in `DeliveryExceptions` so it immediately appears in the **Exception Queue** and **Hub Telematics** feed.

---

### 5. Replace Heuristic `top_factors` with Real Model Feature Attribution
- **Where:** `backend/NexLogix.ML/app/services/prediction_service.py` (lines 64–75)
- **What is missing:** Even when `risk_model.pkl` is loaded, `top_factors` is still computed by 4 hardcoded `if` statements rather than the trained Random Forest model.
- **What to do:**
  - Extract feature contributions from the `RandomForestClassifier` (e.g., using `clf.feature_importances_` weighted by standardized feature z-scores, or `shap.TreeExplainer`) so `top_factors` reflects why the model actually flagged *that* specific parcel.

--- 

### 6. Closed-Loop Retraining & Live Accuracy Feedback
- **Where:**
  - `backend/NexLogix.API/Controllers/AnalyticsController.cs` (**ML Model Feedback & Root Cause Attribution** table)
  - `backend/NexLogix.ML/training/train_model.py`
- **What is missing:** Currently, `train_model.py` is a manual one-off script, and `AnalyticsController` estimates prediction accuracy from `Shipment.RiskScore` rather than comparing predicted vs. actual delivery outcomes (`ActualDelivery <= ScheduledDelivery`).
- **What to do:**
  1. Add a `POST /retrain` endpoint (or scheduled cron job) in `NexLogix.ML` that pulls newly completed shipments (`Status == 'Delivered'` or resolved exceptions) from MySQL and updates `risk_model.pkl`.
  2. Store the model's initial `PredictedRiskScore` separately from post-intervention `RiskScore` (when an exception is resolved, `ExceptionsController.Resolve` overwrites `RiskScore = 18.0`), so `AnalyticsController` can compute true **Precision / Recall / Accuracy** against `ActualDelivery`.

---

### 7. Wire ML Predictions into the React UI
- **Where:** `frontend/src/services/shipmentService.js` (`getDeliveryRiskPrediction`) & `DashboardPage.jsx` / `RouteSimulatorView.jsx`
- **What is missing:** `getDeliveryRiskPrediction(token, shipmentId)` is already written in `shipmentService.js`, but no React component calls it.
- **What to do:**
  - In **Risk Overview** (`DashboardPage.jsx`) or the **Exception Queue** deep-review modal, add a **"Run Live ML Risk Check"** button (or auto-fetch on row click) that calls `getDeliveryRiskPrediction(token, shipmentId)` and displays the live `confidence` and `top_factors` from FastAPI.
  - In **Route Simulator** (`RouteSimulatorView.jsx`), send counterfactual feature adjustments (e.g., shifting delivery window / reducing weather or hub delay) to `POST /predict/` so the before/after risk percentages come from the real ML model instead of frontend formulas.

---

## Quick Start Checklist to Run `NexLogix.ML` Locally

```bash
cd backend/NexLogix.ML
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 1. Train initial model (creates app/models/risk_model.pkl)
python training/train_model.py

# 2. Start the FastAPI ML microservice on port 8000
uvicorn app.main:app --reload --port 8000
```

Verify it is running at `http://localhost:8000/health` and `http://localhost:8000/docs`.
