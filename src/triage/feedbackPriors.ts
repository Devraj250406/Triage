/**
 * Feedback Priors — Tier 2 Bayesian Learning
 *
 * Implements Beta-Bernoulli conjugate Bayesian inference for learning
 * per-sender urgency patterns from user feedback corrections.
 *
 * Each (sender, source_app) pair has a Beta(α, β) distribution:
 *   - α counts "should've been urgent" corrections
 *   - β counts "should've been batch/silence" corrections
 *   - Starts at Beta(1,1) = uniform (uninformative prior)
 *
 * The posterior mean α/(α+β) estimates P(urgent | sender).
 *
 * When confident enough (low variance, enough samples), Tier 2
 * can short-circuit the cascade. When NOT confident, it passes
 * the posterior as a soft prior to Tier 3 LLM (spec §8).
 */

import { Priority, LearnedPrior, SourceApp } from '../types';

// ─── Core Beta Distribution Functions ───────────────────────────

/**
 * Compute the posterior mean of Beta(α, β).
 * This is the expected probability of "urgent" given the evidence.
 */
export function getPosteriorMean(alpha: number, beta: number): number {
  if (alpha + beta === 0) return 0.5; // degenerate case
  return alpha / (alpha + beta);
}

/**
 * Compute the posterior variance of Beta(α, β).
 * Lower variance = more confident in the estimate.
 *
 * Var[Beta(α,β)] = αβ / ((α+β)²(α+β+1))
 */
export function getPosteriorVariance(alpha: number, beta: number): number {
  const sum = alpha + beta;
  if (sum === 0) return 0.25; // max uncertainty
  return (alpha * beta) / (sum * sum * (sum + 1));
}

/**
 * Update the prior with new evidence.
 *
 * @param alpha - Current alpha (success count)
 * @param beta - Current beta (failure count)
 * @param wasUrgent - Whether the user corrected this to "urgent"
 *                    true → increment α, false → increment β
 * @returns Updated { alpha, beta }
 */
export function updatePrior(
  alpha: number,
  beta: number,
  wasUrgent: boolean
): { alpha: number; beta: number } {
  return wasUrgent
    ? { alpha: alpha + 1, beta }
    : { alpha, beta: beta + 1 };
}

// ─── Confidence Assessment ──────────────────────────────────────

/**
 * Classify the confidence level of a posterior based on variance
 * and sample size.
 *
 * - 'high': variance < 0.01 and samples ≥ 10
 * - 'medium': variance < 0.03 and samples ≥ 5
 * - 'low': samples ≥ 3
 * - 'none': insufficient data
 */
export function assessConfidence(
  alpha: number,
  beta: number
): 'high' | 'medium' | 'low' | 'none' {
  const samples = alpha + beta - 2; // subtract initial prior (1,1)
  const variance = getPosteriorVariance(alpha, beta);

  if (samples >= 10 && variance < 0.01) return 'high';
  if (samples >= 5 && variance < 0.03) return 'medium';
  if (samples >= 3) return 'low';
  return 'none';
}

// ─── Short-Circuit Decision ─────────────────────────────────────

export interface ShortCircuitResult {
  /** The decided priority, or null if not confident enough */
  decision: Priority | null;
  /** The posterior probability of urgent */
  urgencyProbability: number;
  /** Confidence assessment */
  confidence: 'high' | 'medium' | 'low' | 'none';
  /** Whether the posterior was strong enough to short-circuit */
  shouldShortCircuit: boolean;
}

/**
 * Determine whether the Bayesian posterior is confident enough
 * to short-circuit the cascade (skip Tier 3 LLM).
 *
 * @param alpha - Beta distribution alpha
 * @param beta - Beta distribution beta
 * @param threshold - P(urgent) above this → urgent, below (1-threshold) → batch
 *                    Default 0.80
 * @param minSamples - Minimum feedback observations before short-circuiting
 *                     Default 5
 */
export function shouldShortCircuit(
  alpha: number,
  beta: number,
  threshold: number = 0.80,
  minSamples: number = 5
): ShortCircuitResult {
  const mean = getPosteriorMean(alpha, beta);
  const confidence = assessConfidence(alpha, beta);
  const samples = alpha + beta - 2;

  // Not enough data to make a call
  if (samples < minSamples || confidence === 'none') {
    return {
      decision: null,
      urgencyProbability: mean,
      confidence,
      shouldShortCircuit: false,
    };
  }

  // Strong evidence of urgency
  if (mean >= threshold) {
    return {
      decision: 'urgent',
      urgencyProbability: mean,
      confidence,
      shouldShortCircuit: true,
    };
  }

  // Strong evidence against urgency
  if (mean <= 1 - threshold) {
    return {
      decision: 'batch',
      urgencyProbability: mean,
      confidence,
      shouldShortCircuit: true,
    };
  }

  // Posterior exists but isn't decisive — pass as soft prior to Tier 3
  return {
    decision: null,
    urgencyProbability: mean,
    confidence,
    shouldShortCircuit: false,
  };
}

// ─── Tier 2 → Tier 3 Handoff ───────────────────────────────────

/**
 * Build the LearnedPrior object to pass to Tier 3 LLM when
 * Tier 2 can't short-circuit but has relevant posterior data.
 *
 * Per spec §8: "When Tier 2's Bayesian posterior exists but isn't
 * confident enough to short-circuit, it must still be passed into
 * the Tier 3 LLM prompt as a soft prior signal."
 */
export function buildLearnedPrior(
  sender: string,
  sourceApp: SourceApp,
  alpha: number,
  beta: number
): LearnedPrior | null {
  const samples = alpha + beta - 2;

  // No meaningful data yet — don't send a prior
  if (samples < 1) return null;

  return {
    sender,
    sourceApp,
    urgencyProbability: getPosteriorMean(alpha, beta),
    confidence: assessConfidence(alpha, beta),
  };
}

// ─── Thompson Sampling (exploration) ────────────────────────────

/**
 * Sample from the Beta distribution using the inverse CDF method.
 * This is used for Thompson sampling — a principled way to balance
 * exploitation (use the posterior) vs exploration (try different actions).
 *
 * Note: This is a rough approximation using the Kumaraswamy distribution
 * for simplicity in JS. For production, you'd use a proper Beta sampler.
 */
export function sampleBeta(alpha: number, beta: number): number {
  // Simple approximation: use the posterior mean + jitter based on variance
  const mean = getPosteriorMean(alpha, beta);
  const variance = getPosteriorVariance(alpha, beta);
  const stdDev = Math.sqrt(variance);

  // Box-Muller transform for normal random
  const u1 = Math.random();
  const u2 = Math.random();
  const normalRandom = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);

  // Clamp to [0, 1]
  return Math.max(0, Math.min(1, mean + normalRandom * stdDev));
}
