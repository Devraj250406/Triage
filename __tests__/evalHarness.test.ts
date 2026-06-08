/**
 * Evaluation Harness — Tests
 *
 * Covers:
 * - Precision / recall / F1 computation
 * - Edge cases (empty, single-class, perfect accuracy)
 * - Macro averaging
 * - Tier breakdown
 * - Latency percentiles
 * - Cost estimation
 * - Dataset generation
 * - Report formatting
 */

import {
  computePrecision,
  computeRecall,
  computeF1,
  computeMetrics,
  formatEvalReport,
  ConfusionEntry,
} from '../eval/evalHarness';
import {
  generateEvalDataset,
  getEvalDatasetSize,
  getTemplateMetadata,
} from '../eval/generateEvalDataset';

// ─── Precision Tests ────────────────────────────────────────────

describe('computePrecision', () => {
  it('returns 1.0 for perfect precision', () => {
    const entries: ConfusionEntry[] = [
      { actual: 'urgent', predicted: 'urgent' },
      { actual: 'urgent', predicted: 'urgent' },
      { actual: 'batch', predicted: 'batch' },
    ];
    expect(computePrecision(entries, 'urgent')).toBe(1.0);
  });

  it('returns 0.5 when half the predictions are wrong', () => {
    const entries: ConfusionEntry[] = [
      { actual: 'urgent', predicted: 'urgent' },
      { actual: 'batch', predicted: 'urgent' }, // FP
    ];
    expect(computePrecision(entries, 'urgent')).toBe(0.5);
  });

  it('returns 0 when all predictions for class are wrong', () => {
    const entries: ConfusionEntry[] = [
      { actual: 'batch', predicted: 'urgent' },
      { actual: 'silence', predicted: 'urgent' },
    ];
    expect(computePrecision(entries, 'urgent')).toBe(0);
  });

  it('returns 0 when class was never predicted', () => {
    const entries: ConfusionEntry[] = [
      { actual: 'urgent', predicted: 'batch' },
      { actual: 'batch', predicted: 'batch' },
    ];
    expect(computePrecision(entries, 'urgent')).toBe(0);
  });
});

// ─── Recall Tests ───────────────────────────────────────────────

describe('computeRecall', () => {
  it('returns 1.0 for perfect recall', () => {
    const entries: ConfusionEntry[] = [
      { actual: 'urgent', predicted: 'urgent' },
      { actual: 'urgent', predicted: 'urgent' },
      { actual: 'batch', predicted: 'silence' },
    ];
    expect(computeRecall(entries, 'urgent')).toBe(1.0);
  });

  it('returns 0.5 when half the actual cases are missed', () => {
    const entries: ConfusionEntry[] = [
      { actual: 'urgent', predicted: 'urgent' },
      { actual: 'urgent', predicted: 'batch' }, // FN
    ];
    expect(computeRecall(entries, 'urgent')).toBe(0.5);
  });

  it('returns 0 when no actual cases were predicted correctly', () => {
    const entries: ConfusionEntry[] = [
      { actual: 'urgent', predicted: 'batch' },
      { actual: 'urgent', predicted: 'silence' },
    ];
    expect(computeRecall(entries, 'urgent')).toBe(0);
  });

  it('returns 0 when class has no actual cases', () => {
    const entries: ConfusionEntry[] = [
      { actual: 'batch', predicted: 'batch' },
      { actual: 'silence', predicted: 'silence' },
    ];
    expect(computeRecall(entries, 'urgent')).toBe(0);
  });
});

// ─── F1 Tests ───────────────────────────────────────────────────

describe('computeF1', () => {
  it('returns 1.0 for perfect precision and recall', () => {
    expect(computeF1(1.0, 1.0)).toBe(1.0);
  });

  it('returns 0 when precision is 0', () => {
    expect(computeF1(0, 0.8)).toBe(0);
  });

  it('returns 0 when recall is 0', () => {
    expect(computeF1(0.9, 0)).toBe(0);
  });

  it('returns 0 when both are 0', () => {
    expect(computeF1(0, 0)).toBe(0);
  });

  it('computes harmonic mean correctly', () => {
    // precision=0.8, recall=0.6 → F1 = 2*(0.8*0.6)/(0.8+0.6) = 0.6857...
    expect(computeF1(0.8, 0.6)).toBeCloseTo(0.6857, 3);
  });

  it('F1 is lower than both when they differ', () => {
    const f1 = computeF1(0.9, 0.3);
    expect(f1).toBeLessThan(0.9);
    // F1 is actually ≤ min of both when they differ a lot
  });
});

// ─── Full Metrics Computation ───────────────────────────────────

describe('computeMetrics', () => {
  const perfectEntries: ConfusionEntry[] = [
    { actual: 'urgent', predicted: 'urgent' },
    { actual: 'urgent', predicted: 'urgent' },
    { actual: 'batch', predicted: 'batch' },
    { actual: 'batch', predicted: 'batch' },
    { actual: 'batch', predicted: 'batch' },
    { actual: 'silence', predicted: 'silence' },
  ];

  it('computes 100% accuracy for perfect predictions', () => {
    const result = computeMetrics(perfectEntries, [1, 1, 1, 1, 1, 1], [2, 2, 0, 2]);
    expect(result.accuracy).toBe(1.0);
    expect(result.correctCount).toBe(6);
  });

  it('per-class F1 is 1.0 for perfect predictions', () => {
    const result = computeMetrics(perfectEntries, [1, 1, 1, 1, 1, 1], [6, 0, 0, 0]);
    expect(result.perClass.urgent.f1).toBe(1.0);
    expect(result.perClass.batch.f1).toBe(1.0);
    expect(result.perClass.silence.f1).toBe(1.0);
  });

  it('computes macro F1 correctly', () => {
    const result = computeMetrics(perfectEntries, [1, 1, 1, 1, 1, 1], [6, 0, 0, 0]);
    expect(result.macroF1).toBe(1.0);
  });

  it('computes tier breakdown', () => {
    const result = computeMetrics(perfectEntries, [1, 1, 1, 1, 1, 1], [2, 1, 0, 3]);
    expect(result.tierBreakdown.tier0).toBe(2);
    expect(result.tierBreakdown.tier1).toBe(1);
    expect(result.tierBreakdown.tier2).toBe(0);
    expect(result.tierBreakdown.tier3).toBe(3);
  });

  it('computes tier percentages', () => {
    const result = computeMetrics(perfectEntries, [1, 1, 1, 1, 1, 1], [3, 0, 0, 3]);
    expect(result.tierPct.tier0).toBeCloseTo(50, 0);
    expect(result.tierPct.tier3).toBeCloseTo(50, 0);
  });

  it('computes latency percentiles', () => {
    const latencies = [1, 2, 3, 4, 5, 6, 7, 8, 9, 100];
    const result = computeMetrics(
      perfectEntries,
      latencies,
      [6, 0, 0, 0]
    );
    expect(result.avgLatencyMs).toBe(14.5);
    expect(result.p50LatencyMs).toBe(6); // 50th percentile
    expect(result.p95LatencyMs).toBe(100); // 95th percentile
  });

  it('computes cost estimate', () => {
    const result = computeMetrics(perfectEntries, [1, 1, 1, 1, 1, 1], [0, 0, 0, 6]);
    expect(result.totalTier3Calls).toBe(6);
    expect(result.estimatedCostUsd).toBeCloseTo(6 * 0.0003, 6);
    expect(result.costPerNotification).toBeCloseTo(0.0003, 6);
  });

  it('handles mixed predictions', () => {
    const mixed: ConfusionEntry[] = [
      { actual: 'urgent', predicted: 'urgent' },  // TP for urgent
      { actual: 'urgent', predicted: 'batch' },    // FN for urgent, FP for batch
      { actual: 'batch', predicted: 'batch' },     // TP for batch
      { actual: 'silence', predicted: 'batch' },   // FN for silence, FP for batch
    ];
    const result = computeMetrics(mixed, [1, 1, 1, 1], [2, 1, 0, 1]);

    // Urgent precision: 1/1 = 1.0 (only predicted urgent once, was correct)
    expect(result.perClass.urgent.precision).toBe(1.0);
    // Urgent recall: 1/2 = 0.5 (2 actual urgent, only 1 predicted)
    expect(result.perClass.urgent.recall).toBe(0.5);

    expect(result.accuracy).toBe(0.5); // 2/4 correct
  });

  it('handles no Tier 3 calls (zero cost)', () => {
    const result = computeMetrics(perfectEntries, [1, 1, 1, 1, 1, 1], [4, 2, 0, 0]);
    expect(result.estimatedCostUsd).toBe(0);
    expect(result.costPerNotification).toBe(0);
  });
});

// ─── Dataset Generation Tests ───────────────────────────────────

describe('generateEvalDataset', () => {
  it('generates expected number of cases', () => {
    const dataset = generateEvalDataset();
    expect(dataset.length).toBe(getEvalDatasetSize());
    expect(dataset.length).toBeGreaterThanOrEqual(20);
  });

  it('generates unlabeled cases by default', () => {
    const dataset = generateEvalDataset(false);
    expect(dataset.every((c) => c.correctLabel === undefined)).toBe(true);
  });

  it('generates labeled cases when requested', () => {
    const dataset = generateEvalDataset(true);
    expect(dataset.every((c) => c.correctLabel !== undefined)).toBe(true);
  });

  it('all cases have valid context', () => {
    const dataset = generateEvalDataset();
    for (const c of dataset) {
      expect(['still', 'walking', 'driving']).toContain(c.context.activity);
      expect(typeof c.context.inMeeting).toBe('boolean');
      expect(['morning', 'work_hours', 'evening', 'late_night']).toContain(
        c.context.timeBucket
      );
    }
  });

  it('all cases have valid notifications', () => {
    const dataset = generateEvalDataset();
    for (const c of dataset) {
      expect(c.notification.id).toBeTruthy();
      expect(c.notification.sender).toBeTruthy();
      expect(['Messages', 'Slack', 'Email', 'Calls']).toContain(
        c.notification.sourceApp
      );
    }
  });

  it('covers all three priority labels', () => {
    const dataset = generateEvalDataset(true);
    const labels = new Set(dataset.map((c) => c.correctLabel));
    expect(labels.has('urgent')).toBe(true);
    expect(labels.has('batch')).toBe(true);
    expect(labels.has('silence')).toBe(true);
  });

  it('covers all source apps', () => {
    const dataset = generateEvalDataset();
    const apps = new Set(dataset.map((c) => c.notification.sourceApp));
    expect(apps.has('Messages')).toBe(true);
    expect(apps.has('Slack')).toBe(true);
    expect(apps.has('Email')).toBe(true);
    expect(apps.has('Calls')).toBe(true);
  });

  it('has unique IDs', () => {
    const dataset = generateEvalDataset();
    const ids = dataset.map((c) => c.notification.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('getTemplateMetadata', () => {
  it('returns metadata for all templates', () => {
    const meta = getTemplateMetadata();
    expect(meta.length).toBe(getEvalDatasetSize());
    expect(meta[0].name).toBeTruthy();
    expect(meta[0].rationale).toBeTruthy();
  });
});

// ─── Report Formatting ──────────────────────────────────────────

describe('formatEvalReport', () => {
  it('produces a non-empty report string', () => {
    const entries: ConfusionEntry[] = [
      { actual: 'urgent', predicted: 'urgent' },
      { actual: 'batch', predicted: 'batch' },
      { actual: 'silence', predicted: 'silence' },
    ];
    const result = computeMetrics(entries, [1, 2, 3], [1, 1, 0, 1]);
    const report = formatEvalReport(result);

    expect(report.length).toBeGreaterThan(100);
    expect(report).toContain('TRIAGE EVALUATION REPORT');
    expect(report).toContain('urgent');
    expect(report).toContain('batch');
    expect(report).toContain('silence');
    expect(report).toContain('Tier 3');
    expect(report).toContain('Cost');
  });
});
