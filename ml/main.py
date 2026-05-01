"""
main.py — NestMate ML Microservice
-----------------------------------
FastAPI app exposing two internal endpoints:
  POST /ml/score-listing   → Isolation Forest fraud detection
  POST /ml/match-pools     → Weighted cosine + k-means pool matching

Start:
    uvicorn main:app --host 0.0.0.0 --port 8000 --reload

Or:
    python main.py
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from routers.fraud    import router as fraud_router
from routers.matching import router as matching_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Pre-load both models on startup to avoid cold-start latency."""
    print("[startup] Loading fraud detection model...")
    try:
        from models.fraud_model import _load
        _load()
        print("[startup] Fraud model ready.")
    except FileNotFoundError:
        print("[startup] WARNING: Fraud model not trained yet. "
              "Run: python train.py --input /path/to/Listings.csv")
    except Exception as e:
        print(f"[startup] WARNING: Fraud model error: {e}")

    print("[startup] Loading k-means matching model...")
    try:
        from models.match_model import _load_kmeans
        _load_kmeans()
        print("[startup] Matching model ready.")
    except Exception as e:
        print(f"[startup] WARNING: Matching model error: {e}")

    yield
    print("[shutdown] ML service shutting down.")


app = FastAPI(
    title="NestMate ML Service",
    description="Internal ML microservice: fraud detection + flatmate matching.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("BACKEND_URL", "http://localhost:5000")],
    allow_methods=["POST"],
    allow_headers=["Content-Type"],
)

app.include_router(fraud_router,    prefix="/ml", tags=["Fraud Detection"])
app.include_router(matching_router, prefix="/ml", tags=["Flatmate Matching"])


@app.get("/health", tags=["Health"])
async def health():
    return {"status": "ok", "service": "nestmate-ml"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=int(os.getenv("ML_PORT", 8000)),
        reload=True,
    )