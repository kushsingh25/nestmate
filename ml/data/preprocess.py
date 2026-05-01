"""
preprocess.py
-------------
Loads the Kaggle Airbnb listings CSV, engineers the features needed for
the Isolation Forest fraud detection model, and saves a clean
processed_listings.csv to data/.

Also injects synthetic anomalies so we have labelled examples to
evaluate the model against (standard academic practice when no real
fraud labels exist — see project design doc, Section 10).

Run directly:
    python data/preprocess.py --input path/to/Listings.csv

Or imported by fraud_model.py:
    from data.preprocess import load_and_engineer
"""

from __future__ import annotations

import os
import ast
import argparse
import numpy as np
import pandas as pd
from datetime import datetime

HERE       = os.path.dirname(os.path.abspath(__file__))
OUTPUT_CSV = os.path.join(HERE, "processed_listings.csv")

# ── City-level median prices (USD) derived from the dataset itself ─────────────
# These are recomputed at runtime from real data; the dict below is a
# fallback used at inference time when the city isn't in the training set.
FALLBACK_MEDIAN = 125   # global median from dataset exploration

# ── Feature engineering ────────────────────────────────────────────────────────

def _parse_amenity_count(amenities_str) -> int:
    """Count amenities from JSON-array string."""
    try:
        return len(ast.literal_eval(str(amenities_str)))
    except Exception:
        return 0


def _host_age_days(host_since_str) -> float:
    """Days since host joined Airbnb (as of a fixed reference date)."""
    REFERENCE_DATE = datetime(2023, 1, 1)
    try:
        dt = datetime.strptime(str(host_since_str).strip(), "%Y-%m-%d")
        return max(0, (REFERENCE_DATE - dt).days)
    except Exception:
        return 365  # neutral fallback


def _superhost_flag(val) -> int:
    return 1 if str(val).strip().lower() == "t" else 0


def _identity_verified(val) -> int:
    return 1 if str(val).strip().lower() == "t" else 0


def _has_profile_pic(val) -> int:
    return 1 if str(val).strip().lower() == "t" else 0


def engineer_features(df: pd.DataFrame, city_medians: dict | None = None) -> pd.DataFrame:
    """
    Takes the raw Kaggle DataFrame and returns a feature DataFrame
    with one row per listing and the columns the model uses.

    Feature set (mirrors project spec Section 7.1):
      1. price_to_median_ratio   — listing price vs city median
      2. amenity_count           — proxy for description richness / effort
      3. host_age_days           — how long the host has been on the platform
      4. host_total_listings     — power hosts are less likely to be fraud
      5. is_superhost            — Airbnb-verified quality host
      6. identity_verified       — host identity confirmed
      7. has_profile_pic         — basic trust signal
      8. min_nights_flag         — minimum_nights > 365 is anomalous
      9. accommodates            — very high values (>10) flag unusual listings
    """
    out = pd.DataFrame()

    # price_to_median_ratio
    if city_medians is None:
        city_medians = df.groupby("city")["price"].median().to_dict()
    out["city_median"] = df["city"].map(city_medians).fillna(FALLBACK_MEDIAN)
    out["price_to_median_ratio"] = (df["price"] / out["city_median"]).clip(0, 20)

    # amenity_count
    out["amenity_count"] = df["amenities"].apply(_parse_amenity_count)

    # host signals
    out["host_age_days"]         = df["host_since"].apply(_host_age_days)
    out["host_total_listings"]   = df["host_total_listings_count"].fillna(1).clip(0, 500)
    out["is_superhost"]          = df["host_is_superhost"].apply(_superhost_flag)
    out["identity_verified"]     = df["host_identity_verified"].apply(_identity_verified)
    out["has_profile_pic"]       = df["host_has_profile_pic"].apply(_has_profile_pic)

    # listing anomaly signals
    out["min_nights_flag"]  = (df["minimum_nights"] > 365).astype(int)
    out["accommodates"]     = df["accommodates"].clip(1, 16)

    # carry through for reference
    out["listing_id"] = df["listing_id"].values
    out["price"]      = df["price"].values
    out["city"]       = df["city"].values

    return out.reset_index(drop=True)


# ── Synthetic anomaly injection ────────────────────────────────────────────────
# We inject labelled fraud rows so we can evaluate the model.
# These archetypes are based on known rental fraud patterns.

def inject_fraud(df_features: pd.DataFrame,
                 n_fraud: int = 2000,
                 seed: int = 42) -> pd.DataFrame:
    """
    Injects n_fraud synthetic anomaly rows into the feature DataFrame
    and adds an `is_fraud` label column (0 = normal, 1 = injected fraud).

    Four archetypes:
      1. Bait-and-switch: suspiciously cheap, very few amenities, new host
      2. Ghost listing:   high price, zero amenities, brand-new account
      3. Bulk scammer:    many listings, no superhost, not verified
      4. Location spoof:  price looks OK, all trust signals fail
    """
    rng = np.random.default_rng(seed)
    df_features = df_features.copy()
    df_features["is_fraud"] = 0

    n_each = n_fraud // 4
    fraud_rows = []

    city_medians = df_features.groupby("city")["price"].median().to_dict()
    cities = list(city_medians.keys())

    for archetype in range(1, 5):
        for _ in range(n_each):
            city = rng.choice(cities)
            median = city_medians.get(city, FALLBACK_MEDIAN)

            if archetype == 1:       # cheap bait
                row = dict(
                    price_to_median_ratio = rng.uniform(0.05, 0.25),
                    amenity_count         = int(rng.integers(0, 3)),
                    host_age_days         = int(rng.integers(0, 10)),
                    host_total_listings   = int(rng.integers(1, 3)),
                    is_superhost          = 0,
                    identity_verified     = 0,
                    has_profile_pic       = 0,
                    min_nights_flag       = 0,
                    accommodates          = int(rng.integers(1, 4)),
                )
            elif archetype == 2:     # ghost listing
                row = dict(
                    price_to_median_ratio = rng.uniform(2.5, 8.0),
                    amenity_count         = 0,
                    host_age_days         = int(rng.integers(0, 7)),
                    host_total_listings   = 1,
                    is_superhost          = 0,
                    identity_verified     = 0,
                    has_profile_pic       = 0,
                    min_nights_flag       = 1,
                    accommodates          = int(rng.integers(1, 3)),
                )
            elif archetype == 3:     # bulk scammer
                row = dict(
                    price_to_median_ratio = rng.uniform(0.3, 0.6),
                    amenity_count         = int(rng.integers(1, 5)),
                    host_age_days         = int(rng.integers(5, 30)),
                    host_total_listings   = int(rng.integers(200, 500)),
                    is_superhost          = 0,
                    identity_verified     = 0,
                    has_profile_pic       = int(rng.integers(0, 2)),
                    min_nights_flag       = 0,
                    accommodates          = int(rng.integers(2, 6)),
                )
            else:                    # all trust signals fail
                row = dict(
                    price_to_median_ratio = rng.uniform(0.4, 1.2),
                    amenity_count         = int(rng.integers(2, 8)),
                    host_age_days         = int(rng.integers(0, 20)),
                    host_total_listings   = int(rng.integers(1, 4)),
                    is_superhost          = 0,
                    identity_verified     = 0,
                    has_profile_pic       = 0,
                    min_nights_flag       = int(rng.integers(0, 2)),
                    accommodates          = int(rng.integers(1, 5)),
                )

            row.update({
                "city_median": median,
                "price":       row["price_to_median_ratio"] * median,
                "listing_id":  -1,
                "city":        city,
                "is_fraud":    1,
            })
            fraud_rows.append(row)

    fraud_df = pd.DataFrame(fraud_rows)
    combined = pd.concat([df_features, fraud_df], ignore_index=True)
    return combined.sample(frac=1, random_state=seed).reset_index(drop=True)


# ── Feature columns the model trains on ───────────────────────────────────────
MODEL_FEATURES = [
    "price_to_median_ratio",
    "amenity_count",
    "host_age_days",
    "host_total_listings",
    "is_superhost",
    "identity_verified",
    "has_profile_pic",
    "min_nights_flag",
    "accommodates",
]


# ── Main load function ─────────────────────────────────────────────────────────

def load_and_engineer(csv_path: str,
                      inject_anomalies: bool = True,
                      n_fraud: int = 2000,
                      sample_n: int | None = None) -> tuple[pd.DataFrame, dict]:
    """
    Loads the Kaggle CSV, engineers features, optionally injects fraud.

    Returns:
        (feature_df, city_medians)
        feature_df has MODEL_FEATURES + is_fraud + listing_id + city + price
        city_medians is saved into the model artifact for inference
    """
    print(f"[preprocess] Loading {csv_path} ...")
    df_raw = pd.read_csv(
        csv_path,
        encoding="latin-1",
        low_memory=False,
        usecols=[
            "listing_id", "host_id", "host_since",
            "host_total_listings_count", "host_is_superhost",
            "host_has_profile_pic", "host_identity_verified",
            "city", "latitude", "longitude",
            "amenities", "price",
            "minimum_nights", "accommodates",
        ],
    )

    # Drop rows with missing critical fields
    df_raw = df_raw.dropna(subset=["price", "city", "host_since"])
    df_raw = df_raw[df_raw["price"] > 0]

    if sample_n:
        df_raw = df_raw.sample(n=min(sample_n, len(df_raw)), random_state=42)

    print(f"[preprocess] Raw rows after cleaning: {len(df_raw):,}")

    city_medians = df_raw.groupby("city")["price"].median().to_dict()

    df_features = engineer_features(df_raw, city_medians)
    print(f"[preprocess] Features engineered: {df_features.shape}")

    if inject_anomalies:
        df_features = inject_fraud(df_features, n_fraud=n_fraud)
        fraud_count = df_features["is_fraud"].sum()
        print(f"[preprocess] After fraud injection: {len(df_features):,} rows "
              f"({fraud_count} fraud / {len(df_features)-fraud_count} normal)")
    else:
        df_features["is_fraud"] = 0

    return df_features, city_medians


# ── CLI ────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Path to Listings.csv")
    parser.add_argument("--sample", type=int, default=None,
                        help="Subsample N rows from raw data (default: all)")
    args = parser.parse_args()

    df, medians = load_and_engineer(args.input, inject_anomalies=True)
    df.to_csv(OUTPUT_CSV, index=False)
    print(f"[preprocess] Saved → {OUTPUT_CSV}")