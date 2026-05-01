"""
match_model.py
--------------
Flatmate pool matching engine.

Design (from project spec Section 7.2):
  - Weighted cosine similarity on habit vectors
  - k-means pre-clustering so scoring runs within clusters (scales better)
  - Smoking mismatch carries highest weight (0.30), sleep schedule second (0.20)

Public API:
    from models.match_model import rank_pools
    ranked = rank_pools(user_profile, pool_list)
"""

import os
import sys
import pickle
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

KMEANS_PATH = os.path.join(HERE, "kmeans.pkl")
DATA_PATH   = os.path.join(ROOT, "data", "habit_profiles.csv")

# ── Encoding maps ──────────────────────────────────────────────────────────────
# Adjacent numeric values = more compatible.
# Ordering is deliberate — e.g. "okay_with_it" sits between "no" and "yes".

FIELD_MAPS = {
    "diet":           {"veg": 0, "eggetarian": 1, "non_veg": 2},
    "smoking":        {"no": 0, "okay_with_it": 1, "yes": 2},
    "drinking":       {"no": 0, "socially": 1, "yes": 2},
    "sleep_schedule": {"early": 0, "flexible": 1, "night_owl": 2},
    "work_type":      {"office": 0, "college": 1, "wfh": 2},
    "cleanliness":    {"chill": 0, "moderate": 1, "high": 2},
    "guests":         {"never": 0, "rarely": 1, "frequently": 2},
}

# Weights must sum to 1.0
HABIT_WEIGHTS = {
    "smoking":        0.30,
    "sleep_schedule": 0.20,
    "diet":           0.15,
    "cleanliness":    0.15,
    "guests":         0.10,
    "drinking":       0.05,
    "work_type":      0.05,
}

FIELDS     = list(HABIT_WEIGHTS.keys())
N_CLUSTERS = 8


# ── Encoding helpers ───────────────────────────────────────────────────────────

def _to_snake(camel: str) -> str:
    """sleepSchedule → sleep_schedule"""
    import re
    return re.sub(r"(?<!^)(?=[A-Z])", "_", camel).lower()


def encode_profile(profile: dict) -> np.ndarray:
    """
    Converts a habit profile dict → weighted numeric vector.
    Accepts both snake_case (Prisma / CSV) and camelCase (Express) keys.
    Unknown values default to the middle of the scale (1).
    """
    vec = []
    for field in FIELDS:
        camel = "".join(
            w.capitalize() if i else w
            for i, w in enumerate(field.split("_"))
        )
        raw = profile.get(field) or profile.get(camel) or None
        encoded = FIELD_MAPS[field].get(raw, 1) if raw else 1
        vec.append(encoded * HABIT_WEIGHTS[field])
    return np.array(vec, dtype=float)


def encode_profiles_df(df: pd.DataFrame) -> np.ndarray:
    return np.array([encode_profile(row.to_dict()) for _, row in df.iterrows()])


# ── Scoring functions ──────────────────────────────────────────────────────────

def _weighted_cosine(u: np.ndarray, v: np.ndarray) -> float:
    denom = np.linalg.norm(u) * np.linalg.norm(v)
    return float(np.dot(u, v) / denom) if denom > 0 else 0.0


def habit_score(user_profile: dict, pool_aggregate: dict) -> float:
    """0–100 compatibility score between user and pool aggregate."""
    u = encode_profile(user_profile)
    p = encode_profile(pool_aggregate)
    return round(_weighted_cosine(u, p) * 100, 2)


def arrangement_score(preferred_co_renters: int, target_size: int) -> float:
    """Penalises mismatch between user's preferred group size and pool size."""
    diff = abs(preferred_co_renters - target_size)
    if diff == 0: return 100.0
    if diff == 1: return 70.0
    if diff == 2: return 40.0
    return 10.0


def final_score(h: float, a: float, habit_weight: float = 0.70) -> float:
    return round(h * habit_weight + a * (1 - habit_weight), 2)


# ── k-means clustering ─────────────────────────────────────────────────────────

def _build_and_save_kmeans():
    if not os.path.exists(DATA_PATH):
        print("[match_model] Habit profiles not found — generating...")
        from data.generate_profiles import generate_habit_profiles
        df = generate_habit_profiles()
        os.makedirs(os.path.dirname(DATA_PATH), exist_ok=True)
        df.to_csv(DATA_PATH, index=False)
    else:
        df = pd.read_csv(DATA_PATH)

    X  = encode_profiles_df(df)
    km = KMeans(n_clusters=N_CLUSTERS, random_state=42, n_init=10)
    km.fit(X)

    with open(KMEANS_PATH, "wb") as f:
        pickle.dump(km, f)
    print(f"[match_model] k-means saved → {KMEANS_PATH}")
    return km


_kmeans_cache = None


def _load_kmeans() -> KMeans:
    global _kmeans_cache
    if _kmeans_cache is None:
        if not os.path.exists(KMEANS_PATH):
            _build_and_save_kmeans()
        with open(KMEANS_PATH, "rb") as f:
            _kmeans_cache = pickle.load(f)
    return _kmeans_cache


def get_cluster(profile: dict) -> int:
    km  = _load_kmeans()
    vec = encode_profile(profile).reshape(1, -1)
    return int(km.predict(vec)[0])


# ── Public API ─────────────────────────────────────────────────────────────────

def rank_pools(user_profile: dict, pools: list) -> list:
    """
    Scores and ranks pools against the user's habit profile.

    Args:
        user_profile:  HabitProfile dict (Prisma enum values, snake or camel).
        pools:         List of pool dicts. Each must have:
                         id, targetSize, aggregate (dict of averaged habits).
                       Optional: preferredCoRenters.

    Returns:
        Same list enriched with habitScore, arrangementScore, finalScore,
        clusterMatch. Sorted descending by finalScore (best match first),
        same-cluster pools prioritised.
    """
    if not pools:
        return []

    user_cluster = get_cluster(user_profile)
    results = []

    for pool in pools:
        aggregate = pool.get("aggregate") or {}
        h  = habit_score(user_profile, aggregate)
        pref   = int(pool.get("preferredCoRenters") or pool.get("targetSize") or 2)
        target = int(pool.get("targetSize") or 2)
        a  = arrangement_score(pref, target)
        f  = final_score(h, a)

        pool_cluster  = get_cluster(aggregate) if aggregate else -1
        cluster_match = (pool_cluster == user_cluster)

        results.append({
            **pool,
            "habitScore":       h,
            "arrangementScore": a,
            "finalScore":       f,
            "clusterMatch":     cluster_match,
        })

    results.sort(key=lambda p: (not p["clusterMatch"], -p["finalScore"]))
    return results


# ── CLI ────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    _build_and_save_kmeans()
    print("[match_model] Done.")