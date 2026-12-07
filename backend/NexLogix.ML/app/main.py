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

# Allow calls from the C# backend and Vite dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5000",   # ASP.NET Core API
        "http://localhost:5173",   # Vite frontend dev
        "http://localhost:3000",   # Vite frontend dev (configured port)
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(predictions.router)


@app.post("/retrain", tags=["Training"], summary="Retrain risk model from live MySQL records")
def retrain_model():
    """
    Pull latest shipments, routes, and exceptions from MySQL, retrain risk_model.pkl,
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
