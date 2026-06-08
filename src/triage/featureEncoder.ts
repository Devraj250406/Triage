/**
 * Feature Encoder — Tier 0 Model
 *
 * Encodes a (Context, Notification) pair into a fixed-length numerical
 * feature vector for the on-device logistic regression model.
 *
 * Feature vector layout (17 features):
 *   [0-3]   source_app one-hot: Messages, Slack, Email, Calls
 *   [4-6]   activity one-hot: still, walking, driving
 *   [7-10]  time_bucket one-hot: morning, work_hours, evening, late_night
 *   [11]    in_meeting: 0 or 1
 *   [12]    has_question_mark: 0 or 1
 *   [13]    has_exclamation: 0 or 1
 *   [14]    has_urgency_keywords: 0 or 1
 *   [15-16] message_length: short (<20 chars), long (>100 chars)
 *           (medium is implicit when both are 0)
 *
 * This encoding must stay in sync with the Python training script.
 */

import { Context, Notification, SourceApp, ActivityState, TimeBucket } from '../types';

// ─── Constants ──────────────────────────────────────────────────

export const FEATURE_COUNT = 17;

const SOURCE_APP_INDEX: Record<SourceApp, number> = {
  Messages: 0,
  Slack: 1,
  Email: 2,
  Calls: 3,
};

const ACTIVITY_INDEX: Record<ActivityState, number> = {
  still: 4,
  walking: 5,
  driving: 6,
};

const TIME_BUCKET_INDEX: Record<TimeBucket, number> = {
  morning: 7,
  work_hours: 8,
  evening: 9,
  late_night: 10,
};

const URGENCY_KEYWORDS = [
  'urgent',
  'emergency',
  'asap',
  'now',
  'immediately',
  'critical',
  'help',
  'important',
  '911',
  'hospital',
  'accident',
  'down',        // "production is down"
  'missed call', // repeated calls
  'fraud',       // bank fraud alerts
  'alert',       // security alerts
  'suspicious',
  'unauthorized',
  'breach',
  'security',
  'verify',      // "verify your identity"
  'confirm',     // "confirm this transaction"
  'blocked',     // "your account has been blocked"
];

// ─── Encoder ────────────────────────────────────────────────────

/**
 * Encode a (Context, Notification) pair into a feature vector.
 *
 * @returns Float64Array of length FEATURE_COUNT
 */
export function encodeFeatures(
  context: Context,
  notification: Notification
): number[] {
  const features = new Array<number>(FEATURE_COUNT).fill(0);

  // Source app one-hot [0-3]
  const appIdx = SOURCE_APP_INDEX[notification.sourceApp];
  if (appIdx !== undefined) features[appIdx] = 1;

  // Activity one-hot [4-6]
  const actIdx = ACTIVITY_INDEX[context.activity];
  if (actIdx !== undefined) features[actIdx] = 1;

  // Time bucket one-hot [7-10]
  const timeIdx = TIME_BUCKET_INDEX[context.timeBucket];
  if (timeIdx !== undefined) features[timeIdx] = 1;

  // In meeting [11]
  features[11] = context.inMeeting ? 1 : 0;

  // Content features [12-16]
  const text = notification.previewText.toLowerCase();

  // Has question mark [12]
  features[12] = text.includes('?') ? 1 : 0;

  // Has exclamation [13]
  features[13] = text.includes('!') ? 1 : 0;

  // Has urgency keywords [14]
  features[14] = URGENCY_KEYWORDS.some((kw) => text.includes(kw)) ? 1 : 0;

  // Message length buckets [15-16]
  const len = notification.previewText.length;
  features[15] = len < 20 ? 1 : 0;  // short
  features[16] = len > 100 ? 1 : 0; // long

  return features;
}

/**
 * Get feature names for debugging/evaluation.
 */
export function getFeatureNames(): string[] {
  return [
    'app_messages',
    'app_slack',
    'app_email',
    'app_calls',
    'activity_still',
    'activity_walking',
    'activity_driving',
    'time_morning',
    'time_work_hours',
    'time_evening',
    'time_late_night',
    'in_meeting',
    'has_question_mark',
    'has_exclamation',
    'has_urgency_keywords',
    'msg_short',
    'msg_long',
  ];
}
