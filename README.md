# NexLogix — Predictive Operations & Logistics Intelligence Platform

Enterprise shipment tracking and delivery risk prediction platform.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React.js + Vite + Tailwind CSS |
| Backend API | C# · ASP.NET Core Web API · Entity Framework Core |
| Database | MySQL (AWS RDS) via EF Core + Pomelo |
| ML Service | Python · FastAPI · scikit-learn |
| Cloud | AWS EC2 · RDS · S3 · CloudWatch · IAM |

---

## Project Structure

```
NexLogix/
├── frontend/          ← React.js (Vite + Tailwind)
└── backend/
    ├── NexLogix.API/  ← ASP.NET Core Web API (C#)
    └── NexLogix.ML/   ← FastAPI ML service (Python)
```

---

## Running Locally

### 1 · Frontend (React)
```bash
cd frontend
npm install
cp .env.example .env.local   # set VITE_API_BASE_URL
npm run dev                  # → http://localhost:5173
```

### 2 · Backend API (C#)
```bash
cd backend/NexLogix.API
cp appsettings.Development.example.json appsettings.Development.json
# Fill in your local DB password, JWT secret, and email credentials in appsettings.Development.json (gitignored)
# Never put personal credentials into appsettings.json
dotnet restore
dotnet ef database update    # run EF Core migrations
dotnet run                   # → http://localhost:5000
# Swagger UI → http://localhost:5000/swagger
```

### 3 · ML Service (Python)
```bash
cd backend/NexLogix.ML
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env         # set DATABASE_URL
python training/train_model.py   # train the scikit-learn model
uvicorn app.main:app --reload --port 8000
# → http://localhost:8000
# Docs → http://localhost:8000/docs
```

---

## API Overview

| Method | Route | Description |
|---|---|---|
| POST | `/api/auth/login` | Sign in, get JWT |
| POST | `/api/auth/register` | Create account |
| GET | `/api/shipments` | List shipments (paginated) |
| GET | `/api/shipments/{id}` | Single shipment |
| POST | `/api/shipments` | Create shipment |
| PATCH | `/api/shipments/{id}/status` | Update shipment status |
| GET | `/api/customers` | List customers |
| GET | `/api/exceptions` | List delivery exceptions |
| PATCH | `/api/exceptions/{id}/resolve` | Resolve an exception |
| GET | `/api/predictions/{shipmentId}` | ML risk prediction (proxied) |
| POST | `/predict/` | ML service direct endpoint |

---

## Development Milestones

- [x] **Phase 1: Dynamic Data Binding (Frontend ↔ Backend)**
  - ASP.NET Core database auto-seeding with realistic operators, customers, shipments, and delivery exceptions (`DbInitializer.cs`).
  - Frontend `DashboardPage` and `ExceptionQueueView` connected to live `/api/shipments` and `/api/exceptions` endpoints with graceful offline/local fallback.
  - Exception resolution actions wired from UI to backend API (`PATCH /api/exceptions/{id}/resolve`).
- [ ] **Phase 2: ML Pipeline & Counterfactual Route Simulator Integration**
  - Train/export scikit-learn model and connect `/api/predictions/{shipmentId}` to the FastAPI ML service.
  - Wire the Route Simulator's counterfactual re-sequence metrics (Distance: 48.2 → 41.6 km, Breach Probability: 94% → 12%) to live ML prediction calculations.
- [ ] **Phase 3: Real-Time SignalR Telemetry & Hub Telematics**
  - Implement ASP.NET Core SignalR hub (`/hubs/telemetry`) to broadcast live bottleneck updates, belt feed speeds, and exception alerts in real time.
- [ ] **Phase 4: Cloud Deployment & AWS Infrastructure**
  - Containerization with Docker Compose, AWS RDS MySQL deployment, S3 evidence file storage, and EC2/App Runner hosting.

