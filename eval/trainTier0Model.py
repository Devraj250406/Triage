"""
Tier 0 Model Training — trainTier0Model.py

Trains a lightweight logistic regression on synthetic notification data
and exports the weights as JSON for on-device JS inference.

Two modes:
  1. Initial training (default): Generates synthetic labeled data, trains,
     and exports weights to src/triage/tier0Weights.json
  2. Retrain with feedback: Loads existing synthetic data + accumulated
     feedback from a JSONL file, merges (feedback weighted 2x), retrains,
     and re-exports.

Usage:
  python eval/trainTier0Model.py                         # initial
  python eval/trainTier0Model.py --feedback feedback.jsonl  # retrain

Feature vector (17 features, must match featureEncoder.ts):
  [0-3]   source_app one-hot: Messages, Slack, Email, Calls
  [4-6]   activity one-hot: still, walking, driving
  [7-10]  time_bucket one-hot: morning, work_hours, evening, late_night
  [11]    in_meeting: 0 or 1
  [12]    has_question_mark: 0 or 1
  [13]    has_exclamation: 0 or 1
  [14]    has_urgency_keywords: 0 or 1
  [15-16] message_length: short (<20 chars), long (>100 chars)

Labels: 0 = urgent, 1 = batch, 2 = silence (multinomial)
"""

import json
import argparse
import os
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.metrics import classification_report

FEATURE_COUNT = 17
LABEL_MAP = {"urgent": 0, "batch": 1, "silence": 2}
LABEL_NAMES = ["urgent", "batch", "silence"]

WEIGHTS_PATH = os.path.join(
    os.path.dirname(__file__), "..", "src", "triage", "tier0Weights.json"
)


# ─── Synthetic Data Generation ───────────────────────────────────

def generate_synthetic_dataset(n_samples: int = 2000) -> tuple:
    """Generate synthetic (features, labels) pairs with realistic distributions."""
    np.random.seed(42)
    X = []
    y = []

    for _ in range(n_samples):
        features = [0.0] * FEATURE_COUNT

        # Random source_app (weighted: more Messages/Slack than Calls)
        app_weights = [0.35, 0.30, 0.20, 0.15]  # Messages, Slack, Email, Calls
        app_idx = np.random.choice(4, p=app_weights)
        features[app_idx] = 1.0

        # Random activity
        act_weights = [0.60, 0.15, 0.25]  # still, walking, driving
        act_idx = np.random.choice(3, p=act_weights)
        features[4 + act_idx] = 1.0

        # Random time bucket
        time_weights = [0.25, 0.35, 0.25, 0.15]
        time_idx = np.random.choice(4, p=time_weights)
        features[7 + time_idx] = 1.0

        # In meeting (20% chance)
        in_meeting = 1.0 if np.random.random() < 0.20 else 0.0
        features[11] = in_meeting

        # Content features (random)
        features[12] = 1.0 if np.random.random() < 0.30 else 0.0  # question mark
        features[13] = 1.0 if np.random.random() < 0.25 else 0.0  # exclamation
        features[14] = 1.0 if np.random.random() < 0.15 else 0.0  # urgency keywords
        # Message length
        len_choice = np.random.choice(3, p=[0.25, 0.50, 0.25])
        if len_choice == 0:
            features[15] = 1.0  # short
        elif len_choice == 2:
            features[16] = 1.0  # long

        # ── Label assignment (rule-based with noise) ──
        # This simulates a "ground truth" that the model should learn.
        # The rules here intentionally overlap with but are NOT identical
        # to the Tier 1 rule engine — they're softer/noisier.

        score = 0.0  # higher = more likely urgent

        # Calls are more urgent
        if features[3] == 1.0:  # Calls
            score += 2.0

        # Driving + calls = very urgent
        if features[6] == 1.0 and features[3] == 1.0:
            score += 3.0

        # Driving + non-calls = less urgent (batch)
        if features[6] == 1.0 and features[3] == 0.0:
            score -= 1.5

        # In meeting = less urgent (batch)
        if in_meeting == 1.0:
            score -= 1.0

        # Urgency keywords boost
        if features[14] == 1.0:
            score += 2.5

        # Exclamation slight boost
        if features[13] == 1.0:
            score += 0.5

        # Late night = less urgent
        if features[10] == 1.0:
            score -= 1.0

        # Email is generally lower urgency
        if features[2] == 1.0:
            score -= 0.8

        # Short messages from Calls = more urgent
        if features[15] == 1.0 and features[3] == 1.0:
            score += 1.0

        # Long messages = lower urgency (newsletters, etc.)
        if features[16] == 1.0:
            score -= 0.5

        # Add noise
        score += np.random.normal(0, 1.0)

        # Map score to label
        if score > 2.0:
            label = 0  # urgent
        elif score > -1.0:
            label = 1  # batch
        else:
            label = 2  # silence

        X.append(features)
        y.append(label)

    return np.array(X), np.array(y)


# ─── Training ────────────────────────────────────────────────────

def train_model(X, y):
    """Train a multinomial logistic regression and return the model."""
    model = LogisticRegression(
        solver="lbfgs",
        max_iter=1000,
        C=1.0,  # regularization
        random_state=42,
    )
    model.fit(X, y)
    return model


def evaluate_model(model, X, y):
    """Print cross-validation scores and classification report."""
    scores = cross_val_score(model, X, y, cv=5, scoring="accuracy")
    print(f"\nCross-validation accuracy: {scores.mean():.3f} (+/- {scores.std():.3f})")
    print(f"Per-fold: {[f'{s:.3f}' for s in scores]}")

    y_pred = model.predict(X)
    print(f"\nClassification Report (on training set):")
    print(classification_report(y, y_pred, target_names=LABEL_NAMES))


def export_weights(model, output_path: str):
    """Export model weights as JSON for JS inference."""
    weights = {
        "featureCount": FEATURE_COUNT,
        "classCount": len(LABEL_NAMES),
        "classNames": LABEL_NAMES,
        # coef_ shape: (n_classes, n_features)
        "weights": model.coef_.tolist(),
        # intercept_ shape: (n_classes,)
        "biases": model.intercept_.tolist(),
        "metadata": {
            "trainingSamples": int(model.n_iter_[0]) if hasattr(model, "n_iter_") else 0,
            "solver": "lbfgs",
            "regularization": model.C,
        },
    }

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w") as f:
        json.dump(weights, f, indent=2)

    print(f"\nWeights exported to: {output_path}")
    print(f"  Features: {FEATURE_COUNT}")
    print(f"  Classes: {LABEL_NAMES}")
    print(f"  Weight matrix shape: {model.coef_.shape}")


# ─── Feedback Merge ──────────────────────────────────────────────

def load_feedback(feedback_path: str) -> tuple:
    """Load feedback data from JSONL file.

    Expected format per line:
    {"features": [0, 1, 0, ...], "label": "urgent"}
    """
    X_fb = []
    y_fb = []

    with open(feedback_path, "r") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            record = json.loads(line)
            X_fb.append(record["features"])
            y_fb.append(LABEL_MAP[record["label"]])

    return np.array(X_fb), np.array(y_fb)


# ─── Main ────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="Train Tier 0 on-device model")
    parser.add_argument(
        "--feedback",
        type=str,
        default=None,
        help="Path to feedback JSONL file for retraining",
    )
    parser.add_argument(
        "--output",
        type=str,
        default=WEIGHTS_PATH,
        help="Output path for weights JSON",
    )
    parser.add_argument(
        "--samples",
        type=int,
        default=2000,
        help="Number of synthetic training samples",
    )
    args = parser.parse_args()

    print("=" * 60)
    print("Tier 0 Model Training")
    print("=" * 60)

    # Generate synthetic data
    print(f"\nGenerating {args.samples} synthetic training samples...")
    X_syn, y_syn = generate_synthetic_dataset(args.samples)
    print(f"  Label distribution: {dict(zip(LABEL_NAMES, [int((y_syn == i).sum()) for i in range(3)]))}")

    X_train, y_train = X_syn, y_syn

    # Merge feedback if provided
    if args.feedback and os.path.exists(args.feedback):
        print(f"\nLoading feedback data from: {args.feedback}")
        X_fb, y_fb = load_feedback(args.feedback)
        print(f"  Feedback samples: {len(X_fb)}")

        # Duplicate feedback samples (2x weight)
        X_fb_weighted = np.vstack([X_fb, X_fb])
        y_fb_weighted = np.concatenate([y_fb, y_fb])

        X_train = np.vstack([X_syn, X_fb_weighted])
        y_train = np.concatenate([y_syn, y_fb_weighted])
        print(f"  Total training samples: {len(X_train)} (synthetic + 2x feedback)")

    # Train
    print("\nTraining multinomial logistic regression...")
    model = train_model(X_train, y_train)

    # Evaluate
    evaluate_model(model, X_train, y_train)

    # Export
    export_weights(model, args.output)

    print("\n" + "=" * 60)
    print("Done. Weights are ready for on-device inference.")
    print("=" * 60)


if __name__ == "__main__":
    main()
