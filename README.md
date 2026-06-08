# Triage — Context-Aware Notification Intelligence

A 4-tier cascade system that triages notifications based on user context, learned patterns, and LLM reasoning.

## Architecture

```
Notification → Tier 0 (On-Device ML)     → resolved? done
                 ↓ (not confident)
               Tier 1 (Deterministic Rules) → matched? done
                 ↓ (no match)
               Tier 2 (Bayesian Priors)    → short-circuit? done
                 ↓ (posterior as soft prior)
               Tier 3 (Gemini LLM)         → always resolves
```

Each tier is progressively more expensive — the cascade short-circuits as early as possible.

## Quick Start

```bash
# Install dependencies
npm install

# Run the test suite (231 tests)
npm test

# Start the Expo dev server
npx expo start

# Train the Tier 0 model (requires Python 3.10+)
python3 -m venv eval/.venv
source eval/.venv/bin/activate
pip install scikit-learn numpy
python3 eval/trainTier0Model.py
```

## Project Structure

```
src/
├── types/index.ts              # Shared domain types
├── context-engine/             # Phase 1: Context detection
│   ├── activityDetector.ts     #   GPS → activity (still/walking/driving)
│   ├── meetingDetector.ts      #   Calendar → meeting state
│   ├── timeBucket.ts           #   Hour → time bucket
│   └── contextStore.ts         #   Zustand context state
├── notifications/              # Phase 3: Mock feed
│   └── mockFeedGenerator.ts    #   Realistic notification stream
├── triage/                     # Phases 3-6: Triage cascade
│   ├── ruleEngine.ts           #   Tier 1: Deterministic rules (6 ordered)
│   ├── featureEncoder.ts       #   Tier 0: 17-dim feature vector
│   ├── tier0Model.ts           #   Tier 0: JS logistic regression inference
│   ├── tier0Weights.json       #   Tier 0: ML-trained weights (70.5% accuracy)
│   ├── feedbackPriors.ts       #   Tier 2: Beta-Bernoulli Bayesian priors
│   ├── llmTriage.ts            #   Tier 3: Gemini structured output
│   └── triageCascade.ts        #   Cascade orchestrator (T0→T1→T2→T3)
├── privacy/                    # Phase 6: Privacy
│   └── redact.ts               #   OTP/card/SSN/phone/email stripping
├── api/                        # Phase 2: Supabase
│   ├── supabaseClient.ts       #   Typed Supabase client
│   └── database.types.ts       #   Auto-generated DB types
└── store/                      # Phase 7: UI state
    └── appStore.ts             #   Zustand store (feed, context, feedback)

eval/
├── trainTier0Model.py          # Phase 4: Model training script
├── generateEvalDataset.ts      # Phase 8: 25 curated eval scenarios
└── evalHarness.ts              # Phase 8: Precision/recall/F1 computation

components/triage/              # Phase 7: UI components
├── SignalLine.tsx              #   Animated SVG waveform (4 states)
├── NotificationCard.tsx        #   Triaged notification with feedback
├── ContextStatusBar.tsx        #   Activity/meeting/time pills
└── StatsBar.tsx                #   Tier resolution analytics

app/(tabs)/                     # Expo Router screens
├── index.tsx                   #   Feed screen (main)
└── two.tsx                     #   Settings screen

supabase/migrations/            # Phase 2: Database schema
└── 001_initial_schema.sql      #   Full PostgreSQL schema with RLS
```

## Triage Tiers

### Tier 0 — On-Device ML Model
Multinomial logistic regression trained on 2000 synthetic samples. 17-feature encoding covers source app, activity, time bucket, meeting state, and content signals. Runs in pure JS (no ML framework). Falls through if confidence < 75%.

### Tier 1 — Deterministic Rule Engine
6 ordered rules: VIP sender → urgent, driving+call → urgent, driving+non-call → batch, in meeting → batch, late night automation → silence, spam → silence. Rules have fixed priority and never learn.

### Tier 2 — Bayesian Feedback Priors
Per-(sender, source_app) Beta-Bernoulli distribution that learns from user corrections. Short-circuits when P(urgent) > 80% with enough samples (min 5). Otherwise passes the posterior as a soft prior to Tier 3.

### Tier 3 — Gemini LLM
Gemini 2.5 Flash with structured JSON output (responseSchema). Receives the full context, notification, and Tier 2 learned prior (when available). Always resolves to one of: urgent / batch / silence.

## Evaluation

The eval harness generates 25 curated scenarios spanning all priorities, source apps, activities, and time buckets. **Ground truth labels must be provided by the user** (spec §6).

```bash
# The dataset is generated with includeLabels=true for automated testing
# In production, labels come from the user
npm test -- --testPathPatterns evalHarness
```

Metrics computed: per-class precision/recall/F1, macro averages, tier resolution breakdown, latency distribution (mean/p50/p95), and cost per notification.

## Design System

Based on the "Triage Signal Intelligence" Stitch design:
- **Paper** `#E9E7E1` — warm off-white background
- **Ink** `#12141C` — near-black text / dark mode background
- **Signal Amber** `#FF8A3D` — urgent / attention / active state
- **Confirm Teal** `#2DD4A7` — success / resolved

## Environment Variables

```bash
# .env
EXPO_PUBLIC_SUPABASE_URL=your-project-url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
EXPO_PUBLIC_GEMINI_API_KEY=your-gemini-api-key  # Required for Tier 3
```

## Test Coverage

231 tests across 8 test suites:
- Context Engine: 77 tests (activity, meeting, time bucket)
- Rule Engine: 31 tests (deterministic rules, priority ordering)
- LLM Triage: 22 tests (Gemini integration, error handling)
- Tier 0 Model: 34 tests (feature encoder, softmax, predictions)
- Feedback Priors: 34 tests (Bayesian math, short-circuit, Thompson sampling)
- Eval Harness: 33 tests (precision/recall/F1, dataset generation, reporting)
