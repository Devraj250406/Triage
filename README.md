<div align="center">

# ((•)) TRIAGE

### Notifications that know the difference between what can wait and what can't.

<!-- 
  ADD YOUR SCREENSHOT HERE — replace the src below with your own image link.
  Best choice: the Home screen with the Signal Line spike + the amber "Calls · Dad" card.
  If hosting on GitHub, drag-and-drop the image into a GitHub issue/PR comment box to 
  get a stable githubusercontent.com URL, then paste it here.
-->
<img src="https://i.ibb.co/7dWMGfPg/screen.png" alt="Triage app — Home screen showing the Signal Line and tiered notification feed" width="360" />

<br />

*A 4-tier decision cascade that reasons about your context, learns from your corrections, and keeps most of your notification content off the network entirely.*

[Problem](#the-problem) · [How It Works](#how-it-works) · [Architecture](#architecture) · [Quick Start](#quick-start) · [Evaluation](#evaluation) · [Design System](#design-system)

</div>

---

## The Problem

The average phone user gets 60–80 notifications a day. Every existing solution to this — iOS Focus Modes, Android Adaptive Notifications, third-party DND apps — is fundamentally the same shape: **manual, rule-based, and blind to content.** None of them read what a notification actually says. None of them learn from you specifically. None of them reason about context and content *together*, in real time.

**Triage does.** It watches what you're doing (driving, in a meeting, idle) and reads what's actually arriving (a Slack message, a missed call, a fraud alert), and decides — urgent, batch, or silence — using a cascade that gets cheaper, faster, and more private the more of it resolves without ever calling an external model.

---

## How It Works

Every incoming notification runs through four tiers, cheapest and fastest first:

```
                    ┌─────────────────────────┐
   Notification ──▶ │  TIER 0 · On-Device ML   │──▶ resolved (confident)?  ──▶ done
                    └─────────────────────────┘
                                │ not confident
                                ▼
                    ┌─────────────────────────┐
                    │  TIER 1 · Rule Engine    │──▶ matched a fixed rule?  ──▶ done
                    └─────────────────────────┘
                                │ no match
                                ▼
                    ┌─────────────────────────┐
                    │  TIER 2 · Bayesian Prior │──▶ high-confidence learned pattern? ──▶ done
                    └─────────────────────────┘
                                │ posterior passed as soft signal
                                ▼
                    ┌─────────────────────────┐
                    │  TIER 3 · Gemini LLM     │──▶ always resolves
                    └─────────────────────────┘
```

**The design bet:** calling an LLM on every notification is slow, costly, and unnecessarily exposes personal content that didn't need to leave the device. So the cascade is built to *earn* its way down — most notifications should never reach Tier 3 at all.

| Tier | What it is | Cost | Learns? |
|---|---|---|---|
| **0 — On-Device ML** | Multinomial logistic regression, 17-dim feature vector, pure JS inference | Free, instant | No (retrained offline) |
| **1 — Rule Engine** | 6 ordered deterministic rules (VIP override, driving+call, meeting suppression, etc.) | Free, instant | No, by design |
| **2 — Bayesian Priors** | Per-sender Beta-Bernoulli posterior, updated from your corrections | Free, instant | Yes — this is the feedback loop |
| **3 — Gemini LLM** | Structured JSON output via function calling, receives the Tier 2 posterior as a soft prior | Metered | Indirectly, via better priors over time |

---

## The Feedback Loop — Why This Isn't Just "an LLM Wrapper"

The one feature that makes this a real personalization system instead of a demo: corrections don't just get logged, they update a **Beta-Bernoulli posterior** per (sender, app) pair — not a naive "3 corrections = permanent rule" counter, which breaks the moment feedback is noisy or contradictory.

```
P(urgent | sender, app) = α / (α + β)
```

Each correction updates α or β. Once the posterior is both confident *and* has enough samples behind it, Tier 2 short-circuits the cascade entirely for that sender — no LLM call needed. Until then, the posterior still gets passed into the Tier 3 prompt as a soft signal, so even ambiguous cases benefit from what the system has learned about you specifically.

This is closer to how personalization actually works in most production LLM systems — retrieved priors, not fine-tuning — and it's the reason this project involves genuine ML/statistics, not just prompt engineering.

---

## Privacy by Architecture

Notification previews routinely contain OTPs, financial alerts, and personal messages. Triage treats that as sensitive by default:

- **Tiers 0–2 never see the network.** Only notifications that fall all the way through to Tier 3 have their content sent anywhere.
- **Redaction before any external call.** OTP-shaped strings, card numbers, and SSN-like patterns are stripped from `preview_text` before it's ever sent to Gemini — even at the cost of slightly degraded reasoning on those specific cases.
- **Configurable retention.** Raw preview text can be purged after N days, keeping only decision metadata for the dashboard.

---

## Architecture

```
Mobile App (Expo / React Native / TypeScript)
│
├── Context Engine ── GPS → activity · Calendar → meeting · Clock → time bucket
│                      (debounced, pure functions, fully unit tested)
│
├── Triage Cascade ── Tier 0 → Tier 1 → Tier 2 → Tier 3, latency-tracked at each hop
│
├── Feedback Loop ─── Correction UI → Beta-Bernoulli update → Supabase
│
└── UI ── Signal Line (reactive waveform) · Feed · Digest · History · Settings
                │
                ▼
      Supabase (Postgres + Realtime + Auth)
      notifications · context_log · decisions · feedback · learned_rules · eval_runs
                │
                ▼
      Gemini 2.5 Flash (structured output, Tier 3 only)
```

---

## Quick Start

```bash
# Install dependencies
npm install

# Configure environment
cp .env.example .env
# then fill in EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY,
# and EXPO_PUBLIC_GEMINI_API_KEY

# Run the test suite
npm test

# Start the app
npx expo start

# (Optional) retrain the Tier 0 model
python3 -m venv eval/.venv
source eval/.venv/bin/activate
pip install scikit-learn numpy
python3 eval/trainTier0Model.py
```

---

## Project Structure

```
src/
├── types/index.ts              # Shared domain types
├── context-engine/             # GPS/calendar/clock → live Context object
│   ├── activityDetector.ts     #   Haversine speed → still/walking/driving, debounced
│   ├── meetingDetector.ts      #   Calendar events → in-meeting boolean
│   ├── timeBucket.ts           #   Local hour → morning/work_hours/evening/late_night
│   └── contextStore.ts         #   Zustand store composing all signals
├── notifications/
│   └── mockFeedGenerator.ts    #   Realistic simulated notification stream
├── triage/                     # The cascade itself
│   ├── ruleEngine.ts           #   Tier 1 — 6 ordered deterministic rules
│   ├── featureEncoder.ts       #   Tier 0 — 17-dim feature vector
│   ├── tier0Model.ts           #   Tier 0 — pure-JS logistic regression inference
│   ├── tier0Weights.json       #   Tier 0 — trained weights
│   ├── feedbackPriors.ts       #   Tier 2 — Beta-Bernoulli posterior + Thompson sampling
│   ├── llmTriage.ts            #   Tier 3 — Gemini structured output
│   └── triageCascade.ts        #   Orchestrator: T0 → T1 → T2 → T3
├── privacy/
│   └── redact.ts               #   Strips OTP/card/SSN/phone/email before any LLM call
├── api/
│   ├── supabaseClient.ts
│   └── database.types.ts
└── store/
    └── appStore.ts

eval/
├── trainTier0Model.py          # Offline model training (scikit-learn)
├── generateEvalDataset.ts      # Curated evaluation scenarios (user-labeled ground truth)
└── evalHarness.ts              # Precision/recall/F1, tier breakdown, latency, cost

components/triage/
├── SignalLine.tsx              # Animated waveform — idle/processing/urgent/calm
├── NotificationCard.tsx        # Routine vs. urgent variants, expandable reasoning
├── ContextStatusBar.tsx        # Still / In Meeting / Driving states
└── StatsBar.tsx                # Live tier-resolution + latency + cost breakdown

app/(tabs)/
├── index.tsx                   # Home — live feed
├── digest.tsx                  # Digest — batched notifications, delivery hold
├── history.tsx                 # History — evaluation dashboard
└── settings.tsx                # Settings — VIP contacts, learned trust, overrides

supabase/migrations/
└── 001_initial_schema.sql      # notifications · context_log · decisions · feedback ·
                                 # learned_rules · eval_runs · vip_contacts, with RLS
```

---

## Evaluation

Rather than claim "it works," Triage ships with an actual evaluation harness:

- A curated dataset of labeled `(context, notification, correct_priority)` scenarios spanning all three priority classes, all four source apps, and every activity/time combination.
- **Ground truth is hand-verified, not self-labeled** — a system grading its own homework isn't a real evaluation.
- Metrics reported: per-class precision/recall/F1, macro averages, % of notifications resolved at each tier, latency distribution (mean / p50 / p95), and cost per 1,000 notifications.

```bash
npm test -- --testPathPatterns evalHarness
```

The core result this is designed to demonstrate: **most notifications should resolve at Tier 0/1, for free, instantly — Tier 3 should be the exception, not the default.**

---

## Design System

Visual language built around one idea: the product's entire job is separating signal from noise, so the UI should embody that tension rather than just describe it. Almost everything on screen is deliberately quiet — color is spent exactly once, on what's actually urgent.

| Token | Hex | Used for |
|---|---|---|
| **Ink** | `#12141C` | Active system states (modals, corrections) |
| **Paper** | `#E9E7E1` | Passive browsing surfaces |
| **Whisper** | `#6B7280` | Routine, low-priority content |
| **Signal Amber** | `#FF8A3D` | Urgent — reserved exclusively, never decorative |
| **Confirm Teal** | `#2DD4A7` | Learned / resolved states |

**Typography** pairs JetBrains Mono (system reasoning, tier badges, confidence scores — the "machine voice") with Inter (notification content, conversational copy — the "human voice"). The contrast between the two *is* the design language.

**The Signal Line** — a live waveform at the top of the feed — is the single visual expression of the product's thesis: calm and flat during routine activity, spiking sharply in amber the instant something genuinely urgent arrives, then settling back to quiet.

---

## Test Coverage

**231 tests across 8 suites**, covering every pure-function layer of the cascade:

| Suite | Tests | Covers |
|---|---|---|
| Context Engine | 77 | Activity thresholds, debounce logic, meeting detection, time buckets |
| Rule Engine | 31 | All 6 deterministic rules, priority ordering |
| Tier 0 Model | 34 | Feature encoding, softmax inference, prediction thresholds |
| Feedback Priors | 34 | Beta-Bernoulli math, short-circuit logic, Thompson sampling, cold start |
| LLM Triage | 22 | Gemini integration, structured output validation, malformed-response fallback |
| Eval Harness | 33 | Precision/recall/F1 computation, dataset generation, reporting |

---

## Known Limitations & Roadmap

Being upfront about the current state, because a project that's honest about its edges is more credible than one that pretends to be finished:

- [ ] Digest and History screens are being built out beyond their current placeholder state
- [ ] Real Android `NotificationListenerService` integration is a stretch goal, not yet implemented — the current feed is realistically simulated, since third-party notification access isn't possible on iOS at all and requires a native module on Android
- [ ] Tier 0 model accuracy is being iterated on with a larger synthetic training set
- [ ] VIP contact overrides and context-override testing tools exist for development/demo purposes

---

## Environment Variables

```bash
EXPO_PUBLIC_SUPABASE_URL=your-project-url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
EXPO_PUBLIC_GEMINI_API_KEY=your-gemini-api-key   # Tier 3 only — most notifications never need this
```

---

<div align="center">

**Built by [Devraj Singh](https://github.com/Devraj250406)** · [LinkedIn](https://linkedin.com/in/devrajsingh25)

*"Color is a scarce resource. It is spent once, on what matters."*

</div>
