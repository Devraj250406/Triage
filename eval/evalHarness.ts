/**
 * Evaluation Harness — Metric Computation
 *
 * Runs the triage cascade on labeled evaluation cases and computes:
 * - Per-class precision, recall, F1
 * - Macro-averaged precision, recall, F1
 * - Per-tier resolution breakdown
 * - Average cost estimate per notification
 * - Latency distribution (mean, p50, p95)
 *
 * Per spec §6: ground truth labels are provided by the USER.
 * This harness NEVER generates its own ground truth.
 */

import { Context, Notification, Priority, EvalCase, EvalRun } from '../src/types';
import { triageCascade, CascadeInput } from '../src/triage/triageCascade';

// ─── Types ──────────────────────────────────────────────────────

export interface ConfusionEntry {
  actual: Priority;
  predicted: Priority;
}

export interface ClassMetrics {
  precision: number;
  recall: number;
  f1: number;
  support: number; // count of actual labels in this class
}

export interface EvalResult {
  // Per-class metrics
  perClass: Record<Priority, ClassMetrics>;

  // Macro averages
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;

  // Tier resolution breakdown
  tierBreakdown: {
    tier0: number;
    tier1: number;
    tier2: number;
    tier3: number;
  };
  tierPct: {
    tier0: number;
    tier1: number;
    tier2: number;
    tier3: number;
  };

  // Latency
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;

  // Cost estimate (Tier 3 calls only)
  totalTier3Calls: number;
  estimatedCostUsd: number;
  costPerNotification: number;

  // Raw data
  totalCases: number;
  correctCount: number;
  accuracy: number;
  confusionMatrix: ConfusionEntry[];
}

// ─── Cost Model ─────────────────────────────────────────────────

// Gemini 2.5 Flash pricing (approximate)
const COST_PER_TIER3_CALL_USD = 0.0003; // ~300 input tokens + 50 output tokens

// ─── Metric Computation (pure functions) ────────────────────────

/**
 * Compute precision for a given class.
 * precision = TP / (TP + FP)
 */
export function computePrecision(
  entries: ConfusionEntry[],
  targetClass: Priority
): number {
  const predicted = entries.filter((e) => e.predicted === targetClass);
  if (predicted.length === 0) return 0;
  const tp = predicted.filter((e) => e.actual === targetClass).length;
  return tp / predicted.length;
}

/**
 * Compute recall for a given class.
 * recall = TP / (TP + FN)
 */
export function computeRecall(
  entries: ConfusionEntry[],
  targetClass: Priority
): number {
  const actual = entries.filter((e) => e.actual === targetClass);
  if (actual.length === 0) return 0;
  const tp = actual.filter((e) => e.predicted === targetClass).length;
  return tp / actual.length;
}

/**
 * Compute F1 score from precision and recall.
 * F1 = 2 * (precision * recall) / (precision + recall)
 */
export function computeF1(precision: number, recall: number): number {
  if (precision + recall === 0) return 0;
  return (2 * precision * recall) / (precision + recall);
}

/**
 * Compute the full confusion matrix and all derived metrics.
 */
export function computeMetrics(
  entries: ConfusionEntry[],
  latencies: number[],
  tierCounts: [number, number, number, number]
): EvalResult {
  const classes: Priority[] = ['urgent', 'batch', 'silence'];
  const total = entries.length;

  // Per-class metrics
  const perClass = {} as Record<Priority, ClassMetrics>;
  for (const cls of classes) {
    const precision = computePrecision(entries, cls);
    const recall = computeRecall(entries, cls);
    perClass[cls] = {
      precision,
      recall,
      f1: computeF1(precision, recall),
      support: entries.filter((e) => e.actual === cls).length,
    };
  }

  // Macro averages (unweighted mean across classes)
  const macroPrecision =
    classes.reduce((sum, cls) => sum + perClass[cls].precision, 0) / classes.length;
  const macroRecall =
    classes.reduce((sum, cls) => sum + perClass[cls].recall, 0) / classes.length;
  const macroF1 = computeF1(macroPrecision, macroRecall);

  // Accuracy
  const correctCount = entries.filter((e) => e.actual === e.predicted).length;

  // Tier breakdown
  const [t0, t1, t2, t3] = tierCounts;
  const tierBreakdown = { tier0: t0, tier1: t1, tier2: t2, tier3: t3 };
  const tierPct = {
    tier0: total > 0 ? (t0 / total) * 100 : 0,
    tier1: total > 0 ? (t1 / total) * 100 : 0,
    tier2: total > 0 ? (t2 / total) * 100 : 0,
    tier3: total > 0 ? (t3 / total) * 100 : 0,
  };

  // Latency
  const sortedLatencies = [...latencies].sort((a, b) => a - b);
  const avgLatencyMs =
    latencies.length > 0
      ? latencies.reduce((a, b) => a + b, 0) / latencies.length
      : 0;
  const p50LatencyMs =
    sortedLatencies.length > 0
      ? sortedLatencies[Math.floor(sortedLatencies.length * 0.5)]
      : 0;
  const p95LatencyMs =
    sortedLatencies.length > 0
      ? sortedLatencies[Math.floor(sortedLatencies.length * 0.95)]
      : 0;

  // Cost
  const totalTier3Calls = t3;
  const estimatedCostUsd = totalTier3Calls * COST_PER_TIER3_CALL_USD;
  const costPerNotification = total > 0 ? estimatedCostUsd / total : 0;

  return {
    perClass,
    macroPrecision,
    macroRecall,
    macroF1,
    tierBreakdown,
    tierPct,
    avgLatencyMs,
    p50LatencyMs,
    p95LatencyMs,
    totalTier3Calls,
    estimatedCostUsd,
    costPerNotification,
    totalCases: total,
    correctCount,
    accuracy: total > 0 ? correctCount / total : 0,
    confusionMatrix: entries,
  };
}

// ─── Eval Runner ────────────────────────────────────────────────

/**
 * Run the evaluation harness on a labeled dataset.
 *
 * @param cases - Array of eval cases WITH correctLabel set
 * @param vipSenders - Set of VIP sender names
 * @returns EvalResult with full metrics
 */
export async function runEval(
  cases: EvalCase[],
  vipSenders: Set<string> = new Set()
): Promise<EvalResult> {
  // Filter to only labeled cases
  const labeledCases = cases.filter((c) => c.correctLabel !== undefined);

  if (labeledCases.length === 0) {
    throw new Error(
      'No labeled cases found. Per spec §6, the USER must label cases before running eval.'
    );
  }

  const entries: ConfusionEntry[] = [];
  const latencies: number[] = [];
  const tierCounts: [number, number, number, number] = [0, 0, 0, 0];

  for (const evalCase of labeledCases) {
    const input: CascadeInput = {
      context: evalCase.context,
      notification: evalCase.notification,
      vipSenders,
      senderPrior: null, // Clean eval — no learned priors
    };

    const decision = await triageCascade(input);

    entries.push({
      actual: evalCase.correctLabel!,
      predicted: decision.priority,
    });

    latencies.push(decision.latencyMs);

    const tierIndex =
      decision.decidedBy === 'tier0_model' ? 0 :
      decision.decidedBy === 'rule' ? 1 :
      decision.decidedBy === 'feedback_prior' ? 2 : 3;
    tierCounts[tierIndex]++;
  }

  return computeMetrics(entries, latencies, tierCounts);
}

// ─── Report Formatter ───────────────────────────────────────────

/**
 * Format an EvalResult as a human-readable report string.
 */
export function formatEvalReport(result: EvalResult): string {
  const lines: string[] = [];

  lines.push('═══════════════════════════════════════════════');
  lines.push('  TRIAGE EVALUATION REPORT');
  lines.push('═══════════════════════════════════════════════');
  lines.push('');

  // Overview
  lines.push(`  Total cases:     ${result.totalCases}`);
  lines.push(`  Correct:         ${result.correctCount}/${result.totalCases} (${(result.accuracy * 100).toFixed(1)}%)`);
  lines.push('');

  // Per-class metrics
  lines.push('  ┌──────────┬───────────┬──────────┬─────┬─────────┐');
  lines.push('  │  Class   │ Precision │  Recall  │ F1  │ Support │');
  lines.push('  ├──────────┼───────────┼──────────┼─────┼─────────┤');
  for (const cls of ['urgent', 'batch', 'silence'] as Priority[]) {
    const m = result.perClass[cls];
    lines.push(
      `  │ ${cls.padEnd(8)} │   ${(m.precision * 100).toFixed(1).padStart(5)}%  │  ${(m.recall * 100).toFixed(1).padStart(5)}% │${(m.f1 * 100).toFixed(0).padStart(4)}%│   ${String(m.support).padStart(3)}   │`
    );
  }
  lines.push('  ├──────────┼───────────┼──────────┼─────┼─────────┤');
  lines.push(
    `  │ MACRO    │   ${(result.macroPrecision * 100).toFixed(1).padStart(5)}%  │  ${(result.macroRecall * 100).toFixed(1).padStart(5)}% │${(result.macroF1 * 100).toFixed(0).padStart(4)}%│   ${String(result.totalCases).padStart(3)}   │`
  );
  lines.push('  └──────────┴───────────┴──────────┴─────┴─────────┘');
  lines.push('');

  // Tier breakdown
  lines.push('  Tier Resolution:');
  lines.push(`    T0 (Model):    ${result.tierBreakdown.tier0} (${result.tierPct.tier0.toFixed(1)}%)`);
  lines.push(`    T1 (Rules):    ${result.tierBreakdown.tier1} (${result.tierPct.tier1.toFixed(1)}%)`);
  lines.push(`    T2 (Learned):  ${result.tierBreakdown.tier2} (${result.tierPct.tier2.toFixed(1)}%)`);
  lines.push(`    T3 (LLM):      ${result.tierBreakdown.tier3} (${result.tierPct.tier3.toFixed(1)}%)`);
  lines.push('');

  // Latency
  lines.push('  Latency:');
  lines.push(`    Mean:  ${result.avgLatencyMs.toFixed(1)}ms`);
  lines.push(`    p50:   ${result.p50LatencyMs.toFixed(1)}ms`);
  lines.push(`    p95:   ${result.p95LatencyMs.toFixed(1)}ms`);
  lines.push('');

  // Cost
  lines.push('  Cost Estimate:');
  lines.push(`    Tier 3 calls:         ${result.totalTier3Calls}`);
  lines.push(`    Total cost:           $${result.estimatedCostUsd.toFixed(4)}`);
  lines.push(`    Cost per notification: $${result.costPerNotification.toFixed(6)}`);
  lines.push('');
  lines.push('═══════════════════════════════════════════════');

  return lines.join('\n');
}
