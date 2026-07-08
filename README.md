<div align="center">
  <img src="https://drive.google.com/file/d/1H9-nSE9w-m5FGTtL83G6eLMseH817L44/view?usp=sharing" alt="Triage Hero Image" width="100%" />

  <h1>Triage</h1>
  <p><b>Context-Aware Notification Intelligence</b></p>

  <p>
    <img src="https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React Native" />
    <img src="https://img.shields.io/badge/Expo-1B1F23?style=for-the-badge&logo=expo&logoColor=white" alt="Expo" />
    <img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Gemini_AI-8E75B2?style=for-the-badge&logo=google&logoColor=white" alt="Gemini AI" />
  </p>
</div>

> **The Problem:** The average user gets 60–80 notifications a day. OS-level "Do Not Disturb" modes are binary and manual.
> 
> **The Solution:** A mobile app that merges live context (motion, calendar, time) with LLM content reasoning to instantly prioritize notifications. It features local privacy sanitization, in-memory caching for zero-latency repeats, and a transparent visual execution trace.

---

## 🧠 The 4-Tier Decision Cascade

Triage respects both performance budgets and privacy by pushing cheap, deterministic logic to the edge, and reserving LLM reasoning only for ambiguous edge cases.

```text
Notification → Tier 0 (On-Device ML)      → resolved? done
                 ↓ (not confident)
               Tier 1 (Local Rules)       → matched? done
                 ↓ (no match)
               Tier 2 (Bayesian Priors)   → short-circuit? done
                 ↓ (posterior as soft prior)
               Tier 3 (Gemini LLM)        → always resolves
