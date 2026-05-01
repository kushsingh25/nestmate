"""
generate_profiles.py
--------------------
Generates 300 synthetic user habit profiles for testing and
demonstrating the flatmate matching engine.

No real flatmate compatibility dataset exists, so synthetic generation
is the standard approach (documented in project spec Section 10).

Run directly:  python data/generate_profiles.py
"""

import os
import random
import pandas as pd

SEED = 42
random.seed(SEED)

OUTPUT_PATH = os.path.join(os.path.dirname(__file__), "habit_profiles.csv")

HABIT_OPTIONS = {
    "diet":           ["veg", "non_veg", "eggetarian"],
    "smoking":        ["yes", "no", "okay_with_it"],
    "drinking":       ["yes", "no", "socially"],
    "sleep_schedule": ["early", "night_owl", "flexible"],
    "work_type":      ["wfh", "office", "college"],
    "cleanliness":    ["high", "moderate", "chill"],
    "guests":         ["frequently", "rarely", "never"],
}

# Realistic skewed weights so profiles aren't uniformly random
HABIT_WEIGHTS = {
    "diet":           [0.45, 0.35, 0.20],
    "smoking":        [0.15, 0.65, 0.20],
    "drinking":       [0.20, 0.45, 0.35],
    "sleep_schedule": [0.25, 0.35, 0.40],
    "work_type":      [0.30, 0.40, 0.30],
    "cleanliness":    [0.30, 0.45, 0.25],
    "guests":         [0.20, 0.50, 0.30],
}

AREAS = [
    "Koramangala", "Indiranagar", "HSR Layout", "Whitefield",
    "Andheri", "Bandra", "Powai", "Malad",
    "Hauz Khas", "Saket", "Dwarka", "Rohini",
    "Banjara Hills", "Gachibowli", "Kondapur",
    "Kothrud", "Viman Nagar", "Kalyani Nagar",
]


def generate_habit_profiles(n: int = 300) -> pd.DataFrame:
    rows = []
    for i in range(n):
        row = {"profile_id": i + 1}
        for field, options in HABIT_OPTIONS.items():
            row[field] = random.choices(options, weights=HABIT_WEIGHTS[field])[0]
        row["budget_min"] = random.choice(range(5000, 20000, 1000))
        row["budget_max"] = row["budget_min"] + random.choice(range(5000, 25000, 2500))
        row["preferred_area"] = random.choice(AREAS)
        rows.append(row)
    return pd.DataFrame(rows)


if __name__ == "__main__":
    df = generate_habit_profiles()
    df.to_csv(OUTPUT_PATH, index=False)
    print(f"[generate_profiles] Saved {len(df)} profiles → {OUTPUT_PATH}")