"""
fraud_model.py
--------------
Isolation Forest fraud detection model trained on the real Kaggle
Airbnb listings dataset.

Training:
    python models/fraud_model.py --input /path/to/Listings.csv

Inference (called by the FastAPI router):
    from models.fraud_model import score
    result = score(listing_dict)
    # → {"fraud_score": 0.72, "is_flagged": True}
"""

from __future__ import annotations

import os
import sys
import pickle
import argparse
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import classification_report, roc_auc_score, confusion_matrix

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

MODEL_PATH = os.path.join(HERE, "fraud_model.pkl")

# Contamination = approximate fraction of anomalies in training data.
# 2000 injected / ~281k total ≈ 0.007; bump slightly for natural outliers.
CONTAMINATION = 0.01
THRESHOLD     = 0.50   # fraud_score >= this → is_flagged = True

from data.preprocess import MODEL_FEATURES, load_and_engineer

# ── Indian city rent medians (INR) for NestMate inference ──────────────────────
# The Isolation Forest was trained on Airbnb USD data. For Indian listings we
# provide INR medians so the price_to_median_ratio feature remains meaningful.
INDIAN_CITY_MEDIANS = {
    "bangalore": 15000, "mumbai": 25000, "delhi": 18000, "hyderabad": 12000,
    "chennai": 13000, "pune": 12000, "kolkata": 10000, "ahmedabad": 10000,
    "jaipur": 8000, "lucknow": 8000, "chandigarh": 12000, "kochi": 10000,
    "gurgaon": 18000, "noida": 14000, "goa": 15000, "indore": 8000,
}


# ── Build a feature vector from a single listing dict (inference) ──────────────

def _build_inference_features(listing: dict,
                               city_medians: dict,
                               scaler: StandardScaler) -> np.ndarray:
    """
    Converts an Express listing payload into a scaled feature vector.
    Handles Prisma enum values, nested owner dict, and missing fields.
    """
    BHK_ACCOMMODATES = {"one_bhk": 2, "two_bhk": 4, "three_bhk": 6, "room": 1}

    city   = listing.get("city", "")
    price  = float(listing.get("rent") or listing.get("price") or 0)
    # Check Indian city medians first (case-insensitive), then training medians
    median = INDIAN_CITY_MEDIANS.get(city.lower(), city_medians.get(city, 125))

    # amenity_count — for NestMate, photos list length is the proxy
    amenities    = listing.get("amenities") or listing.get("photos") or []
    amenity_count = len(amenities) if isinstance(amenities, list) else 0

    host_age = int(listing.get("account_age_days") or 365)

    owner           = listing.get("owner") or {}
    host_total      = int(owner.get("host_total_listings_count") or
                         listing.get("host_total_listings_count") or 1)
    is_superhost    = int(owner.get("is_superhost") or
                         listing.get("is_superhost") or 0)
    identity_ver    = int(owner.get("identity_verified") or
                         listing.get("identity_verified") or 0)
    has_profile_pic = int(owner.get("has_profile_pic") or
                         listing.get("has_profile_pic") or 1)

    min_nights      = int(listing.get("minimum_nights") or 1)
    min_nights_flag = int(min_nights > 365)

    bhk_raw      = listing.get("bhkType") or listing.get("bhk_type") or "room"
    accommodates = BHK_ACCOMMODATES.get(bhk_raw, 2)

    feat = np.array([[
        price / median if median > 0 else 1.0,
        amenity_count,
        host_age,
        min(host_total, 500),
        is_superhost,
        identity_ver,
        has_profile_pic,
        min_nights_flag,
        accommodates,
    ]], dtype=float)

    return scaler.transform(feat)


def _normalise(raw_scores: np.ndarray) -> np.ndarray:
    """
    Flip IsolationForest decision_function output and min-max scale to [0,1].
    More negative raw → more anomalous → higher fraud_score after flip.
    """
    flipped = -raw_scores
    lo, hi  = flipped.min(), flipped.max()
    if hi == lo:
        return np.zeros_like(flipped)
    return (flipped - lo) / (hi - lo)


# ── Training ───────────────────────────────────────────────────────────────────

def train(csv_path: str, sample_n: int | None = None):
    df, city_medians = load_and_engineer(
        csv_path,
        inject_anomalies=True,
        n_fraud=2000,
        sample_n=sample_n,
    )

    X = df[MODEL_FEATURES].values.astype(float)
    y = df["is_fraud"].values

    scaler   = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # Train on normal samples only (unsupervised anomaly detection)
    X_normal = X_scaled[y == 0]
    print(f"[fraud_model] Training on {len(X_normal):,} normal samples ...")

    model = IsolationForest(
        n_estimators=300,
        contamination=CONTAMINATION,
        max_samples="auto",
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_normal)

    # Evaluate
    raw_scores   = model.decision_function(X_scaled)
    fraud_scores = _normalise(raw_scores)
    preds        = (fraud_scores >= THRESHOLD).astype(int)

    print("\n[fraud_model] Evaluation (real data + injected fraud):")
    print(classification_report(y, preds, target_names=["normal", "fraud"]))
    print(f"Confusion matrix:\n{confusion_matrix(y, preds)}")
    try:
        print(f"ROC-AUC: {roc_auc_score(y, fraud_scores):.4f}")
    except Exception:
        pass

    artifact = {
        "model":        model,
        "scaler":       scaler,
        "city_medians": city_medians,
        "threshold":    THRESHOLD,
        "features":     MODEL_FEATURES,
    }
    with open(MODEL_PATH, "wb") as f:
        pickle.dump(artifact, f)
    print(f"\n[fraud_model] Saved → {MODEL_PATH}")
    return artifact


# ── Inference ──────────────────────────────────────────────────────────────────

_artifact = None


def _load() -> dict:
    global _artifact
    if _artifact is None:
        if not os.path.exists(MODEL_PATH):
            raise FileNotFoundError(
                f"No trained model at {MODEL_PATH}. "
                "Run: python train.py --input /path/to/Listings.csv"
            )
        with open(MODEL_PATH, "rb") as f:
            _artifact = pickle.load(f)
    return _artifact


def score(listing: dict) -> dict:
    """
    Public inference function called by the FastAPI router.

    Args:
        listing: dict from Express. Required: city, rent.
                 Optional: photos/amenities (list), account_age_days,
                 bhkType, minimum_nights, owner (nested dict).

    Returns:
        {"fraud_score": float (0.0–1.0), "is_flagged": bool}
    """
    art          = _load()
    city_medians = art["city_medians"]
    scaler       = art["scaler"]
    model        = art["model"]
    threshold    = art["threshold"]

    feat_scaled = _build_inference_features(listing, city_medians, scaler)
    raw         = model.decision_function(feat_scaled)[0]
    prediction  = model.predict(feat_scaled)[0]  # -1 = anomaly, 1 = normal

    # Normalise raw decision_function to [0, 1] fraud score.
    # Model's actual range: normal ≈ +0.13, fraud ≈ -0.08
    # We map this to: +0.15 → 0.0 (safest), -0.10 → 1.0 (most suspicious)
    # Linear mapping: fraud_score = (0.15 - raw) / 0.25, clipped to [0, 1]
    fraud_score = float(np.clip((0.15 - raw) / 0.25, 0.0, 1.0))

    # Flag if model's own anomaly detector says so, OR score is very high
    is_flagged = bool(prediction == -1 or fraud_score >= threshold)

    return {
        "fraud_score": round(fraud_score, 4),
        "is_flagged":  is_flagged,
    }


# ── CLI ────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input",  required=True, help="Path to Listings.csv")
    parser.add_argument("--sample", type=int,      default=None)
    args = parser.parse_args()
    train(args.input, sample_n=args.sample)