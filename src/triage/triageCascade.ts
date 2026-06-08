/**
 * Triage Cascade — Orchestrator
 *
 * Routes incoming notifications through the 4-tier cascade:
 *   Tier 0: On-device logistic regression (fast, cheap)
 *   Tier 1: Deterministic rule engine (context-aware heuristics)
 *   Tier 2: Bayesian feedback priors (learned per-sender patterns)
 *   Tier 3: LLM triage via Gemini (expensive, last resort)
 *
 * Key design:
 * - Each tier either resolves the notification or passes through.
 * - Tier 2 passes its posterior to Tier 3 as a soft prior (spec §8).
 * - Latency is measured per-notification for the eval harness.
 * - The cascade is a pure function of its inputs — no side effects.
 */

import { Context, Notification, Priority, TriageDecision, DecidedBy, LearnedPrior } from '../types';
import { tier0Decide, Tier0Result } from './tier0Model';
import { evaluateRules, RuleResult } from './ruleEngine';
import { shouldShortCircuit, buildLearnedPrior, ShortCircuitResult } from './feedbackPriors';
import { callTier3LLM, Tier3Output } from './llmTriage';

// ─── Types ──────────────────────────────────────────────────────

export interface CascadeConfig {
  /** Tier 0 confidence threshold (default 0.75) */
  tier0Threshold: number;
  /** Tier 2 urgency probability threshold for short-circuit (default 0.80) */
  tier2Threshold: number;
  /** Tier 2 minimum feedback samples before short-circuit (default 5) */
  tier2MinSamples: number;
}

export interface CascadeInput {
  context: Context;
  notification: Notification;
  /** Set of VIP sender names (for Tier 1 rule engine) */
  vipSenders: Set<string>;
  /** Bayesian prior for this sender (α, β from learned_rules table) */
  senderPrior: { alpha: number; beta: number } | null;
  /** Source app for the sender prior lookup */
  senderSourceApp?: string;
}

const DEFAULT_CONFIG: CascadeConfig = {
  tier0Threshold: 0.65,
  tier2Threshold: 0.80,
  tier2MinSamples: 5,
};

// ─── Cascade ────────────────────────────────────────────────────

/**
 * Run the full 4-tier triage cascade on a notification.
 *
 * Returns a TriageDecision with the priority, which tier resolved it,
 * confidence, reasoning, and latency.
 */
export async function triageCascade(
  input: CascadeInput,
  config: CascadeConfig = DEFAULT_CONFIG
): Promise<TriageDecision> {
  const startMs = Date.now();
  const { context, notification, vipSenders, senderPrior } = input;

  // ── Tier 1: Rule engine (runs FIRST — deterministic, free, known-correct) ──
  const ruleResult = evaluateRules(context, notification, vipSenders);

  if (ruleResult) {
    return buildDecision(
      notification.id,
      context,
      ruleResult.priority,
      'rule',
      ruleResult.confidence,
      `Rule "${ruleResult.ruleName}": ${ruleResult.reasoning}`,
      startMs
    );
  }

  // ── Tier 0: On-device model (handles ambiguous cases not caught by rules) ──
  const tier0Result = tier0Decide(context, notification, config.tier0Threshold);

  if (tier0Result) {
    return buildDecision(
      notification.id,
      context,
      tier0Result.priority,
      'tier0_model',
      tier0Result.confidence,
      `Tier 0 model: ${tier0Result.priority} (confidence ${(tier0Result.confidence * 100).toFixed(1)}%). Probabilities: urgent=${(tier0Result.probabilities.urgent * 100).toFixed(1)}%, batch=${(tier0Result.probabilities.batch * 100).toFixed(1)}%, silence=${(tier0Result.probabilities.silence * 100).toFixed(1)}%`,
      startMs
    );
  }

  // ── Tier 2: Bayesian feedback priors ──
  let learnedPrior: LearnedPrior | null = null;

  if (senderPrior) {
    const { alpha, beta } = senderPrior;

    // Check if we can short-circuit
    const shortCircuit = shouldShortCircuit(
      alpha,
      beta,
      config.tier2Threshold,
      config.tier2MinSamples
    );

    if (shortCircuit.shouldShortCircuit && shortCircuit.decision) {
      return buildDecision(
        notification.id,
        context,
        shortCircuit.decision,
        'feedback_prior',
        shortCircuit.urgencyProbability,
        `Bayesian prior for ${notification.sender}/${notification.sourceApp}: P(urgent)=${(shortCircuit.urgencyProbability * 100).toFixed(1)}% (confidence: ${shortCircuit.confidence}). Alpha=${alpha}, Beta=${beta}.`,
        startMs
      );
    }

    // Not confident enough to short-circuit — build soft prior for Tier 3
    // This is the Tier 2 → Tier 3 connection (spec §8)
    learnedPrior = buildLearnedPrior(
      notification.sender,
      notification.sourceApp,
      alpha,
      beta
    );
  }

  // ── Tier 3: LLM triage ──
  const llmResult = await callTier3LLM({
    context,
    notification,
    learnedPrior, // Tier 2 posterior passed as soft prior signal
  });

  return buildDecision(
    notification.id,
    context,
    llmResult.priority,
    'llm',
    null, // LLM doesn't provide a numeric confidence
    `LLM (Gemini): ${llmResult.reasoning}${learnedPrior ? ` [with learned prior: P(urgent)=${(learnedPrior.urgencyProbability * 100).toFixed(1)}%]` : ''}`,
    startMs
  );
}

// ─── Decision Builder ───────────────────────────────────────────

function buildDecision(
  notificationId: string,
  context: Context,
  priority: Priority,
  decidedBy: DecidedBy,
  confidence: number | null,
  reasoning: string,
  startMs: number
): TriageDecision {
  return {
    notificationId,
    contextSnapshot: { ...context },
    priority,
    decidedBy,
    confidence,
    reasoning,
    latencyMs: Date.now() - startMs,
  };
}
