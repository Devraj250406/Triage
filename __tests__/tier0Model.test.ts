/**
 * Tier 0 Model — Tests
 *
 * Covers:
 * - Feature encoder: correct vector layout, edge cases
 * - Softmax: numerical correctness and stability
 * - Model loading: validation, dimension checks
 * - Inference: predict() and tier0Decide() with mock weights
 * - Confidence threshold: fall-through behavior
 */

import {
  encodeFeatures,
  getFeatureNames,
  FEATURE_COUNT,
} from '../src/triage/featureEncoder';
import {
  softmax,
  loadWeights,
  isModelLoaded,
  predict,
  tier0Predict,
  tier0Decide,
  Tier0Weights,
} from '../src/triage/tier0Model';
import { Context, Notification } from '../src/types';

// ─── Fixtures ───────────────────────────────────────────────────

const baseContext: Context = {
  activity: 'still',
  inMeeting: false,
  meetingEndTime: null,
  timeBucket: 'work_hours',
  timestamp: '2026-07-07T14:00:00Z',
};

const baseNotification: Notification = {
  id: 'test-1',
  sourceApp: 'Messages',
  sender: 'Someone',
  previewText: 'Hello there, how are you?',
  createdAt: '2026-07-07T14:00:00Z',
};

// Mock weights that produce predictable outputs
// Weights designed so:
// - Calls (feature[3]=1) → high urgent logit
// - Email (feature[2]=1) → high silence logit
// - Everything else → batch-ish
const mockWeights: Tier0Weights = {
  featureCount: FEATURE_COUNT,
  classCount: 3,
  classNames: ['urgent', 'batch', 'silence'],
  weights: [
    // urgent weights — high for Calls (idx 3), urgency keywords (idx 14)
    [0, 0, -1, 3, 0, 0, 1, 0, 0, 0, -1, 0, 0, 0.5, 2, 0, -0.5],
    // batch weights — moderate baseline
    [0.5, 0.5, 0, 0, 0.5, 0.5, 0, 0.5, 0.5, 0.5, 0, 0.5, 0.3, 0, 0, 0, 0],
    // silence weights — high for Email (idx 2), late night (idx 10)
    [-0.5, -0.5, 2, -1, 0, 0, -1, 0, 0, 0, 2, 0, 0, -0.5, -1, 0, 0.5],
  ],
  biases: [0, 0.5, -0.5],
};

// ─── Feature Encoder Tests ──────────────────────────────────────

describe('encodeFeatures', () => {
  it('returns a vector of correct length', () => {
    const features = encodeFeatures(baseContext, baseNotification);
    expect(features.length).toBe(FEATURE_COUNT);
  });

  it('encodes Messages source app correctly', () => {
    const features = encodeFeatures(baseContext, {
      ...baseNotification,
      sourceApp: 'Messages',
    });
    expect(features[0]).toBe(1); // Messages
    expect(features[1]).toBe(0); // Slack
    expect(features[2]).toBe(0); // Email
    expect(features[3]).toBe(0); // Calls
  });

  it('encodes Calls source app correctly', () => {
    const features = encodeFeatures(baseContext, {
      ...baseNotification,
      sourceApp: 'Calls',
    });
    expect(features[0]).toBe(0);
    expect(features[3]).toBe(1); // Calls
  });

  it('encodes activity correctly', () => {
    const driving = encodeFeatures(
      { ...baseContext, activity: 'driving' },
      baseNotification
    );
    expect(driving[4]).toBe(0); // still
    expect(driving[5]).toBe(0); // walking
    expect(driving[6]).toBe(1); // driving
  });

  it('encodes time bucket correctly', () => {
    const lateNight = encodeFeatures(
      { ...baseContext, timeBucket: 'late_night' },
      baseNotification
    );
    expect(lateNight[7]).toBe(0);  // morning
    expect(lateNight[8]).toBe(0);  // work_hours
    expect(lateNight[9]).toBe(0);  // evening
    expect(lateNight[10]).toBe(1); // late_night
  });

  it('encodes in_meeting correctly', () => {
    const inMeeting = encodeFeatures(
      { ...baseContext, inMeeting: true },
      baseNotification
    );
    expect(inMeeting[11]).toBe(1);

    const notInMeeting = encodeFeatures(baseContext, baseNotification);
    expect(notInMeeting[11]).toBe(0);
  });

  it('detects question marks', () => {
    const withQ = encodeFeatures(baseContext, {
      ...baseNotification,
      previewText: 'Are you coming?',
    });
    expect(withQ[12]).toBe(1);

    const noQ = encodeFeatures(baseContext, {
      ...baseNotification,
      previewText: 'See you later',
    });
    expect(noQ[12]).toBe(0);
  });

  it('detects exclamation marks', () => {
    const withE = encodeFeatures(baseContext, {
      ...baseNotification,
      previewText: 'Help!',
    });
    expect(withE[13]).toBe(1);
  });

  it('detects urgency keywords', () => {
    const urgent = encodeFeatures(baseContext, {
      ...baseNotification,
      previewText: 'This is urgent — please respond',
    });
    expect(urgent[14]).toBe(1);

    const emergency = encodeFeatures(baseContext, {
      ...baseNotification,
      previewText: 'Emergency at the office',
    });
    expect(emergency[14]).toBe(1);

    const normal = encodeFeatures(baseContext, {
      ...baseNotification,
      previewText: 'Hey, want to grab lunch?',
    });
    expect(normal[14]).toBe(0);
  });

  it('encodes message length buckets', () => {
    const short = encodeFeatures(baseContext, {
      ...baseNotification,
      previewText: 'Hey', // 3 chars < 20
    });
    expect(short[15]).toBe(1); // short
    expect(short[16]).toBe(0); // long

    const long = encodeFeatures(baseContext, {
      ...baseNotification,
      previewText: 'A'.repeat(101), // > 100
    });
    expect(long[15]).toBe(0);
    expect(long[16]).toBe(1);

    const medium = encodeFeatures(baseContext, {
      ...baseNotification,
      previewText: 'This is a medium length message that is not too short',
    });
    expect(medium[15]).toBe(0);
    expect(medium[16]).toBe(0);
  });

  it('has exactly one source app active', () => {
    const features = encodeFeatures(baseContext, baseNotification);
    const appSum = features[0] + features[1] + features[2] + features[3];
    expect(appSum).toBe(1);
  });

  it('has exactly one activity active', () => {
    const features = encodeFeatures(baseContext, baseNotification);
    const actSum = features[4] + features[5] + features[6];
    expect(actSum).toBe(1);
  });

  it('has exactly one time bucket active', () => {
    const features = encodeFeatures(baseContext, baseNotification);
    const timeSum = features[7] + features[8] + features[9] + features[10];
    expect(timeSum).toBe(1);
  });
});

describe('getFeatureNames', () => {
  it('returns correct number of names', () => {
    expect(getFeatureNames().length).toBe(FEATURE_COUNT);
  });
});

// ─── Softmax Tests ──────────────────────────────────────────────

describe('softmax', () => {
  it('outputs sum to 1', () => {
    const probs = softmax([1, 2, 3]);
    const sum = probs.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1.0, 10);
  });

  it('highest logit gets highest probability', () => {
    const probs = softmax([1, 5, 2]);
    expect(probs[1]).toBeGreaterThan(probs[0]);
    expect(probs[1]).toBeGreaterThan(probs[2]);
  });

  it('equal logits produce equal probabilities', () => {
    const probs = softmax([2, 2, 2]);
    expect(probs[0]).toBeCloseTo(1 / 3, 10);
    expect(probs[1]).toBeCloseTo(1 / 3, 10);
    expect(probs[2]).toBeCloseTo(1 / 3, 10);
  });

  it('handles large logits without overflow', () => {
    const probs = softmax([1000, 1001, 999]);
    expect(probs.every((p) => isFinite(p))).toBe(true);
    expect(probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1.0, 10);
  });

  it('handles negative logits', () => {
    const probs = softmax([-10, -5, -1]);
    expect(probs[2]).toBeGreaterThan(probs[1]);
    expect(probs[1]).toBeGreaterThan(probs[0]);
    expect(probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1.0, 10);
  });

  it('handles single element', () => {
    const probs = softmax([42]);
    expect(probs[0]).toBeCloseTo(1.0, 10);
  });
});

// ─── Model Loading Tests ────────────────────────────────────────

describe('loadWeights', () => {
  it('loads valid weights without error', () => {
    expect(() => loadWeights(mockWeights)).not.toThrow();
    expect(isModelLoaded()).toBe(true);
  });

  it('rejects wrong feature count', () => {
    expect(() =>
      loadWeights({
        ...mockWeights,
        featureCount: 10,
      })
    ).toThrow('feature count');
  });

  it('rejects wrong number of weight rows', () => {
    expect(() =>
      loadWeights({
        ...mockWeights,
        weights: [mockWeights.weights[0]], // Only 1 row instead of 3
      })
    ).toThrow('rows');
  });

  it('rejects wrong weight row length', () => {
    expect(() =>
      loadWeights({
        ...mockWeights,
        weights: [
          mockWeights.weights[0].slice(0, 5), // Too short
          mockWeights.weights[1],
          mockWeights.weights[2],
        ],
      })
    ).toThrow('features');
  });
});

// ─── Prediction Tests ───────────────────────────────────────────

describe('predict', () => {
  beforeAll(() => {
    loadWeights(mockWeights);
  });

  it('returns a valid priority', () => {
    const features = encodeFeatures(baseContext, baseNotification);
    const result = predict(features);
    expect(['urgent', 'batch', 'silence']).toContain(result.priority);
  });

  it('confidence is between 0 and 1', () => {
    const features = encodeFeatures(baseContext, baseNotification);
    const result = predict(features);
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
  });

  it('probabilities sum to 1', () => {
    const features = encodeFeatures(baseContext, baseNotification);
    const result = predict(features);
    const sum =
      result.probabilities.urgent +
      result.probabilities.batch +
      result.probabilities.silence;
    expect(sum).toBeCloseTo(1.0, 10);
  });

  it('predicts Calls as more urgent', () => {
    const callNotif = {
      ...baseNotification,
      sourceApp: 'Calls' as const,
      previewText: 'Incoming call',
    };
    const callResult = predict(encodeFeatures(baseContext, callNotif));

    const emailNotif = {
      ...baseNotification,
      sourceApp: 'Email' as const,
      previewText: 'Your weekly digest',
    };
    const emailResult = predict(encodeFeatures(baseContext, emailNotif));

    expect(callResult.probabilities.urgent).toBeGreaterThan(
      emailResult.probabilities.urgent
    );
  });

  it('predicts urgency keywords as more urgent', () => {
    const urgentNotif = {
      ...baseNotification,
      previewText: 'EMERGENCY — production is down!',
    };
    const normalNotif = {
      ...baseNotification,
      previewText: 'Check out this article',
    };

    const urgentResult = predict(encodeFeatures(baseContext, urgentNotif));
    const normalResult = predict(encodeFeatures(baseContext, normalNotif));

    expect(urgentResult.probabilities.urgent).toBeGreaterThan(
      normalResult.probabilities.urgent
    );
  });

  it('rejects wrong-length feature vector', () => {
    expect(() => predict([1, 2, 3])).toThrow('elements');
  });
});

// ─── tier0Decide Tests ──────────────────────────────────────────

describe('tier0Decide', () => {
  beforeAll(() => {
    loadWeights(mockWeights);
  });

  it('returns result when confidence exceeds threshold', () => {
    // Calls with urgency keywords should be very confident
    const result = tier0Decide(
      baseContext,
      {
        ...baseNotification,
        sourceApp: 'Calls',
        previewText: 'Emergency!',
      },
      0.4 // Low threshold for this test
    );
    expect(result).not.toBeNull();
    expect(result!.priority).toBeDefined();
  });

  it('returns null when confidence is below threshold', () => {
    // Use a very high threshold to force fall-through
    const result = tier0Decide(
      baseContext,
      baseNotification,
      0.99 // Almost impossible to meet
    );
    expect(result).toBeNull();
  });

  it('uses default threshold of 0.75', () => {
    // Just verify it runs with default arg
    const result = tier0Decide(baseContext, baseNotification);
    // Result could be null or not depending on confidence
    if (result) {
      expect(result.confidence).toBeGreaterThanOrEqual(0.75);
    }
  });
});

// ─── tier0Predict Tests ─────────────────────────────────────────

describe('tier0Predict', () => {
  it('returns result when model is loaded', () => {
    loadWeights(mockWeights);
    const result = tier0Predict(baseContext, baseNotification);
    expect(result).not.toBeNull();
  });
});
