from fastapi import APIRouter, HTTPException
from app.db import fetch_shipment_features
from app.schemas.prediction import PredictionRequest, PredictionResponse
from app.services.prediction_service import predict_risk

router = APIRouter(prefix="/predict", tags=["Predictions"])


@router.post("/", response_model=PredictionResponse, summary="Predict delivery risk (full features)")
def predict(request: PredictionRequest):
    """
    Accept shipment features and return a delivery risk prediction.
    Called by the ASP.NET Core API which proxies results to the React frontend.
    """
    result = predict_risk(
        weight_kg=request.weight_kg,
        distance_km=request.distance_km,
        scheduled_days=request.scheduled_days,
        carrier_on_time_rate=request.carrier_on_time_rate,
        is_peak_season=request.is_peak_season,
        weather_risk_score=request.weather_risk_score,
    )
    return PredictionResponse(shipment_id=request.shipment_id, **result)


@router.get("/{shipment_id}", response_model=PredictionResponse, summary="Predict risk by shipment ID")
def predict_by_id(shipment_id: int):
    """
    Look up the shipment's real features from MySQL and run ML risk prediction.
    Called by the C# PredictionsController proxy.
    """
    features = fetch_shipment_features(shipment_id)
    if features is None:
        raise HTTPException(status_code=404, detail=f"Shipment {shipment_id} not found in database.")

    result = predict_risk(**features)
    return PredictionResponse(shipment_id=shipment_id, **result)
