import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import predictions
from app.services.prediction_service import reload_model
from training.train_model import train

app = FastAPI(
    title="NexLogix ML Service",
    description="Delivery risk prediction service powered by scikit-learn.",
    version="1.0.0",
)

# Allow calls from the C# backend and Vite dev server (plus ALLOWED_ORIGINS env var)
_default_origins = [
    "http://localhost:5000",   # ASP.NET Core API
    "http://localhost:5173",   # Vite frontend dev
    "http://localhost:3000",   # Vite frontend dev (configured port)
]
_extra_origins = [
    o.strip().rstrip("/")
    for o in os.getenv("ALLOWED_ORIGINS", "").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys(_default_origins + _extra_origins)),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(predictions.router)


@app.post("/retrain", tags=["Training"], summary="Retrain risk model from live PostgreSQL records")
def retrain_model():
    """
    Pull latest shipments, routes, and exceptions from PostgreSQL, retrain risk_model.pkl,
    and hot-reload the model into memory without restarting FastAPI.
    """
    metrics = train()
    reloaded = reload_model()
    return {
        "status": "retrained",
        "model_reloaded": reloaded,
        **metrics,
    }


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok", "service": "NexLogix ML"}
