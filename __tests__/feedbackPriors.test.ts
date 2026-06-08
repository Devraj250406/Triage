/**
 * Feedback Priors — Tests
 *
 * Covers:
 * - Posterior mean and variance computation
 * - Prior updates (urgent vs batch)
 * - Cold start behavior (α=1, β=1)
 * - Strong signal convergence
 * - Conflicting feedback
 * - Confidence assessment thresholds
 * - Short-circuit decision logic
 * - Tier 2 → Tier 3 learned prior handoff
 * - Thompson sampling bounds
 */

import {
  getPosteriorMean,
  getPosteriorVariance,
  updatePrior,
  assessConfidence,
  shouldShortCircuit,
  buildLearnedPrior,
  sampleBeta,
} from '../src/triage/feedbackPriors';

// ─── Posterior Mean ─────────────────────────────────────────────

describe('getPosteriorMean', () => {
  it('uniform prior (1,1) → 0.5', () => {
    expect(getPosteriorMean(1, 1)).toBeCloseTo(0.5, 10);
  });

  it('strong urgent (10,1) → ~0.91', () => {
    expect(getPosteriorMean(10, 1)).toBeCloseTo(10 / 11, 5);
  });

  it('strong batch (1,10) → ~0.09', () => {
    expect(getPosteriorMean(1, 10)).toBeCloseTo(1 / 11, 5);
  });

  it('equal evidence (5,5) → 0.5', () => {
    expect(getPosteriorMean(5, 5)).toBeCloseTo(0.5, 10);
  });

  it('handles degenerate (0,0) → 0.5', () => {
    expect(getPosteriorMean(0, 0)).toBeCloseTo(0.5, 10);
  });
});

// ─── Posterior Variance ─────────────────────────────────────────

describe('getPosteriorVariance', () => {
  it('uniform prior (1,1) has maximum variance 1/12', () => {
    expect(getPosteriorVariance(1, 1)).toBeCloseTo(1 / 12, 5);
  });

  it('more data reduces variance', () => {
    const var_small = getPosteriorVariance(2, 2);
    const var_large = getPosteriorVariance(20, 20);
    expect(var_large).toBeLessThan(var_small);
  });

  it('strong evidence has very low variance', () => {
    expect(getPosteriorVariance(50, 50)).toBeLessThan(0.005);
  });

  it('asymmetric distribution also has low variance with enough data', () => {
    // Beta(20, 2) — strongly skewed urgent
    expect(getPosteriorVariance(20, 2)).toBeLessThan(0.01);
  });

  it('handles degenerate (0,0) → 0.25', () => {
    expect(getPosteriorVariance(0, 0)).toBeCloseTo(0.25, 10);
  });
});

// ─── Update Prior ───────────────────────────────────────────────

describe('updatePrior', () => {
  it('increments alpha for urgent correction', () => {
    const result = updatePrior(1, 1, true);
    expect(result.alpha).toBe(2);
    expect(result.beta).toBe(1);
  });

  it('increments beta for batch correction', () => {
    const result = updatePrior(1, 1, false);
    expect(result.alpha).toBe(1);
    expect(result.beta).toBe(2);
  });

  it('sequential updates accumulate', () => {
    let { alpha, beta } = { alpha: 1, beta: 1 };
    // 5 urgent corrections
    for (let i = 0; i < 5; i++) {
      ({ alpha, beta } = updatePrior(alpha, beta, true));
    }
    expect(alpha).toBe(6);
    expect(beta).toBe(1);

    // 2 batch corrections
    for (let i = 0; i < 2; i++) {
      ({ alpha, beta } = updatePrior(alpha, beta, false));
    }
    expect(alpha).toBe(6);
    expect(beta).toBe(3);
  });

  it('mean moves toward 1 with consistent urgent feedback', () => {
    let { alpha, beta } = { alpha: 1, beta: 1 };
    for (let i = 0; i < 10; i++) {
      ({ alpha, beta } = updatePrior(alpha, beta, true));
    }
    expect(getPosteriorMean(alpha, beta)).toBeGreaterThan(0.9);
  });

  it('mean moves toward 0 with consistent batch feedback', () => {
    let { alpha, beta } = { alpha: 1, beta: 1 };
    for (let i = 0; i < 10; i++) {
      ({ alpha, beta } = updatePrior(alpha, beta, false));
    }
    expect(getPosteriorMean(alpha, beta)).toBeLessThan(0.1);
  });
});

// ─── Confidence Assessment ──────────────────────────────────────

describe('assessConfidence', () => {
  it('cold start (1,1) → none', () => {
    expect(assessConfidence(1, 1)).toBe('none');
  });

  it('2 samples (2,1) → none', () => {
    expect(assessConfidence(2, 1)).toBe('none');
  });

  it('5 samples with moderate variance → low or medium', () => {
    // Beta(4, 3) = 5 samples after prior, variance ~0.03
    const conf = assessConfidence(4, 3);
    expect(['low', 'medium']).toContain(conf);
  });

  it('many samples with low variance → high', () => {
    // Beta(15, 2) = 15 samples, very low variance
    const conf = assessConfidence(15, 2);
    expect(conf).toBe('high');
  });

  it('balanced large sample → high', () => {
    // Beta(13, 13) = 24 samples, variance ≈ 0.0088 < 0.01
    expect(assessConfidence(13, 13)).toBe('high');
  });
});

// ─── Short-Circuit ──────────────────────────────────────────────

describe('shouldShortCircuit', () => {
  it('cold start → no short-circuit', () => {
    const result = shouldShortCircuit(1, 1);
    expect(result.shouldShortCircuit).toBe(false);
    expect(result.decision).toBeNull();
    expect(result.confidence).toBe('none');
  });

  it('insufficient samples → no short-circuit', () => {
    // Only 2 samples (below default minSamples=5)
    const result = shouldShortCircuit(2, 2);
    expect(result.shouldShortCircuit).toBe(false);
    expect(result.decision).toBeNull();
  });

  it('strong urgent signal → short-circuit to urgent', () => {
    // Beta(12, 2): mean = 12/14 ≈ 0.857 > 0.80
    const result = shouldShortCircuit(12, 2);
    expect(result.shouldShortCircuit).toBe(true);
    expect(result.decision).toBe('urgent');
    expect(result.urgencyProbability).toBeGreaterThan(0.8);
  });

  it('strong batch signal → short-circuit to batch', () => {
    // Beta(2, 12): mean = 2/14 ≈ 0.143 < 0.20
    const result = shouldShortCircuit(2, 12);
    expect(result.shouldShortCircuit).toBe(true);
    expect(result.decision).toBe('batch');
    expect(result.urgencyProbability).toBeLessThan(0.2);
  });

  it('ambiguous data → no short-circuit, pass to Tier 3', () => {
    // Beta(6, 6): mean = 0.5, enough samples but not decisive
    const result = shouldShortCircuit(6, 6);
    expect(result.shouldShortCircuit).toBe(false);
    expect(result.decision).toBeNull();
    // Urgency probability should be around 0.5
    expect(result.urgencyProbability).toBeCloseTo(0.5, 1);
  });

  it('respects custom threshold', () => {
    // Beta(8, 4): mean = 8/12 ≈ 0.667
    // With default threshold 0.80: not enough
    const defaultResult = shouldShortCircuit(8, 4, 0.80);
    expect(defaultResult.shouldShortCircuit).toBe(false);

    // With lower threshold 0.60: enough
    const lowerResult = shouldShortCircuit(8, 4, 0.60);
    expect(lowerResult.shouldShortCircuit).toBe(true);
    expect(lowerResult.decision).toBe('urgent');
  });

  it('respects custom minSamples', () => {
    // Beta(4, 1): 3 samples, mean = 0.8
    // With default minSamples=5: not enough
    const defaultResult = shouldShortCircuit(4, 1, 0.75, 5);
    expect(defaultResult.shouldShortCircuit).toBe(false);

    // With minSamples=2: enough
    const lowerResult = shouldShortCircuit(4, 1, 0.75, 2);
    expect(lowerResult.shouldShortCircuit).toBe(true);
  });
});

// ─── Tier 2 → Tier 3 Handoff ───────────────────────────────────

describe('buildLearnedPrior', () => {
  it('returns null with no feedback data', () => {
    // α=1, β=1 means 0 actual samples (just the prior)
    expect(buildLearnedPrior('Mom', 'Messages', 1, 1)).toBeNull();
  });

  it('returns prior with some data', () => {
    const prior = buildLearnedPrior('Mom', 'Messages', 5, 2);
    expect(prior).not.toBeNull();
    expect(prior!.sender).toBe('Mom');
    expect(prior!.sourceApp).toBe('Messages');
    expect(prior!.urgencyProbability).toBeCloseTo(5 / 7, 5);
  });

  it('includes confidence assessment', () => {
    const prior = buildLearnedPrior('Alex', 'Slack', 15, 3);
    expect(prior!.confidence).toBe('high');
  });

  it('passes correct urgency probability', () => {
    const prior = buildLearnedPrior('Sarah', 'Messages', 3, 8);
    expect(prior!.urgencyProbability).toBeCloseTo(3 / 11, 5);
  });
});

// ─── Thompson Sampling ──────────────────────────────────────────

describe('sampleBeta', () => {
  it('returns values between 0 and 1', () => {
    for (let i = 0; i < 100; i++) {
      const sample = sampleBeta(5, 5);
      expect(sample).toBeGreaterThanOrEqual(0);
      expect(sample).toBeLessThanOrEqual(1);
    }
  });

  it('samples cluster around the mean', () => {
    const samples = Array.from({ length: 1000 }, () => sampleBeta(10, 2));
    const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
    // Mean of Beta(10,2) ≈ 0.833
    expect(avg).toBeGreaterThan(0.7);
    expect(avg).toBeLessThan(0.95);
  });

  it('high-confidence posterior has tighter samples', () => {
    const looseSamples = Array.from({ length: 500 }, () => sampleBeta(2, 2));
    const tightSamples = Array.from({ length: 500 }, () => sampleBeta(50, 50));

    const looseStd = Math.sqrt(
      looseSamples.reduce((s, x) => s + (x - 0.5) ** 2, 0) / 500
    );
    const tightStd = Math.sqrt(
      tightSamples.reduce((s, x) => s + (x - 0.5) ** 2, 0) / 500
    );

    expect(tightStd).toBeLessThan(looseStd);
  });
});
