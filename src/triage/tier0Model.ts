/**
 * Tier 0 On-Device Model — JS Inference
 *
 * Loads pre-trained logistic regression weights (exported from Python)
 * and runs inference entirely in JavaScript — no ML framework needed.
 *
 * The model is a multinomial logistic regression (softmax):
 *   z_k = dot(weights[k], features) + bias[k]   for each class k
 *   P(class=k) = softmax(z)[k]
 *
 * Returns { priority, confidence } where confidence is the max softmax
 * probability. Falls through (returns null) if confidence < threshold.
 */

import { Context, Notification, Priority } from '../types';
import { encodeFeatures, FEATURE_COUNT } from './featureEncoder';

// ─── Types ──────────────────────────────────────────────────────

export interface Tier0Weights {
  featureCount: number;
  classCount: number;
  classNames: string[];       // ['urgent', 'batch', 'silence']
  weights: number[][];        // shape: [classCount, featureCount]
  biases: number[];           // shape: [classCount]
}

export interface Tier0Result {
  priority: Priority;
  confidence: number;
  probabilities: Record<Priority, number>;
}

// ─── Math Utilities ─────────────────────────────────────────────

/**
 * Compute dot product of two equal-length arrays.
 */
function dot(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

/**
 * Compute softmax over an array of logits.
 * Uses the max-subtraction trick for numerical stability.
 */
export function softmax(logits: number[]): number[] {
  const maxLogit = Math.max(...logits);
  const exps = logits.map((l) => Math.exp(l - maxLogit));
  const sumExps = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sumExps);
}

// ─── Model ──────────────────────────────────────────────────────

// Lazy-loaded weights singleton
let _weights: Tier0Weights | null = null;

/**
 * Load model weights from the pre-exported JSON.
 * Called once at startup; cached thereafter.
 */
export function loadWeights(weightsJson: Tier0Weights): void {
  // Validate dimensions
  if (weightsJson.featureCount !== FEATURE_COUNT) {
    throw new Error(
      `Weight feature count (${weightsJson.featureCount}) doesn't match ` +
      `encoder feature count (${FEATURE_COUNT})`
    );
  }

  if (weightsJson.weights.length !== weightsJson.classCount) {
    throw new Error(
      `Weight matrix has ${weightsJson.weights.length} rows but ` +
      `expected ${weightsJson.classCount} classes`
    );
  }

  for (let i = 0; i < weightsJson.weights.length; i++) {
    if (weightsJson.weights[i].length !== FEATURE_COUNT) {
      throw new Error(
        `Weight row ${i} has ${weightsJson.weights[i].length} features, ` +
        `expected ${FEATURE_COUNT}`
      );
    }
  }

  _weights = weightsJson;
}

/**
 * Check if model weights are loaded.
 */
export function isModelLoaded(): boolean {
  return _weights !== null;
}

/**
 * Run inference on a feature vector.
 *
 * @param features - Encoded feature vector from encodeFeatures()
 * @returns Tier0Result with priority, confidence, and per-class probabilities
 */
export function predict(features: number[]): Tier0Result {
  if (!_weights) {
    throw new Error('Model weights not loaded. Call loadWeights() first.');
  }

  if (features.length !== FEATURE_COUNT) {
    throw new Error(
      `Feature vector has ${features.length} elements, expected ${FEATURE_COUNT}`
    );
  }

  // Compute logits: z[k] = dot(weights[k], features) + bias[k]
  const logits = _weights.weights.map(
    (classWeights, k) => dot(classWeights, features) + _weights!.biases[k]
  );

  // Softmax to get probabilities
  const probs = softmax(logits);

  // Find the argmax
  let maxIdx = 0;
  for (let i = 1; i < probs.length; i++) {
    if (probs[i] > probs[maxIdx]) {
      maxIdx = i;
    }
  }

  const classNames = _weights.classNames as Priority[];

  return {
    priority: classNames[maxIdx],
    confidence: probs[maxIdx],
    probabilities: {
      urgent: probs[0],
      batch: probs[1],
      silence: probs[2],
    },
  };
}

/**
 * Full pipeline: encode features → run inference.
 *
 * @param context - Current user context
 * @param notification - Incoming notification
 * @returns Tier0Result, or null if model is not loaded
 */
export function tier0Predict(
  context: Context,
  notification: Notification
): Tier0Result | null {
  if (!_weights) {
    console.warn('[Tier0] Model weights not loaded — skipping tier 0.');
    return null;
  }

  const features = encodeFeatures(context, notification);
  return predict(features);
}

/**
 * Decide whether Tier 0 should resolve this notification or fall through.
 *
 * @param context - Current user context
 * @param notification - Incoming notification
 * @param confidenceThreshold - Minimum confidence to resolve (default 0.75)
 * @returns Tier0Result if confident enough, null to fall through
 */
export function tier0Decide(
  context: Context,
  notification: Notification,
  confidenceThreshold: number = 0.75
): Tier0Result | null {
  const result = tier0Predict(context, notification);

  if (!result) return null;

  if (result.confidence >= confidenceThreshold) {
    return result;
  }

  // Not confident enough — fall through to next tier
  return null;
}
