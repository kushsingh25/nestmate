"""
train.py
--------
One-shot setup script. Run this once after placing Listings.csv.

Steps:
  1. Preprocess + engineer features from Kaggle CSV
  2. Inject synthetic fraud anomalies (for evaluation)
  3. Train + save Isolation Forest fraud model
  4. Generate synthetic habit profiles (300 rows)
  5. Fit + save k-means clustering model for flatmate matching

Usage:
    cd nestmate/ml
    python train.py --input /path/to/Listings.csv

Optional:
    python train.py --input /path/to/Listings.csv --sample 50000
    (trains on a 50k subsample — faster, still good accuracy)
"""

import sys
import os
import argparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input",  required=True,
                        help="Path to the Kaggle Listings.csv file")
    parser.add_argument("--sample", type=int, default=None,
                        help="Subsample N rows for faster iteration (default: all ~279k)")
    args = parser.parse_args()

    if not os.path.exists(args.input):
        print(f"ERROR: File not found: {args.input}")
        sys.exit(1)

    os.makedirs("data",   exist_ok=True)
    os.makedirs("models", exist_ok=True)

    print("=" * 60)
    print("NestMate ML — Training pipeline")
    print(f"Input: {args.input}")
    if args.sample:
        print(f"Sample: {args.sample:,} rows")
    print("=" * 60)

    # Step 1 + 2 + 3: Fraud model (preprocessing happens inside)
    print("\n[1/2] Training Isolation Forest fraud detection model...")
    from models.fraud_model import train as train_fraud
    train_fraud(args.input, sample_n=args.sample)

    # Step 4 + 5: Matching model
    print("\n[2/2] Generating habit profiles + fitting k-means matching model...")
    from data.generate_profiles import generate_habit_profiles
    profiles_df = generate_habit_profiles(n=300)
    profiles_df.to_csv("data/habit_profiles.csv", index=False)
    print(f"      → data/habit_profiles.csv ({len(profiles_df)} rows)")

    from models.match_model import _build_and_save_kmeans
    _build_and_save_kmeans()

    print("\n" + "=" * 60)
    print("Training complete. Saved artifacts:")
    print("  models/fraud_model.pkl   ← Isolation Forest + scaler + city medians")
    print("  models/kmeans.pkl        ← k-means cluster model")
    print("  data/habit_profiles.csv  ← Synthetic profiles for matching demo")
    print("\nStart the service with:")
    print("  uvicorn main:app --host 0.0.0.0 --port 8000 --reload")
    print("=" * 60)


if __name__ == "__main__":
    main()