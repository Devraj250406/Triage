/**
 * Triage — Shared Type Definitions
 *
 * All domain types used across the context engine, triage cascade,
 * notifications, feedback, and evaluation subsystems.
 */

// ─── Context Engine ───────────────────────────────────────────────

export type ActivityState = 'still' | 'walking' | 'driving';

export type TimeBucket = 'morning' | 'work_hours' | 'evening' | 'late_night';

export interface Context {
  activity: ActivityState;
  inMeeting: boolean;
  meetingEndTime: Date | null;
  timeBucket: TimeBucket;
  timestamp: string; // ISO 8601
}

export interface CalendarEvent {
  startDate: Date;
  endDate: Date;
  title?: string;
}

export interface GpsReading {
  latitude: number;
  longitude: number;
  timestampMs: number;
}

// ─── Notifications ────────────────────────────────────────────────

export type SourceApp = 'Messages' | 'Slack' | 'Email' | 'Calls';

export interface Notification {
  id: string;
  sourceApp: SourceApp;
  sender: string;
  previewText: string;
  createdAt: string; // ISO 8601
  userId?: string;
}

// ─── Triage Decisions ─────────────────────────────────────────────

export type Priority = 'urgent' | 'batch' | 'silence';

export type DecidedBy = 'tier0_model' | 'rule' | 'feedback_prior' | 'llm';

export interface TriageDecision {
  notificationId: string;
  contextSnapshot: Context;
  priority: Priority;
  decidedBy: DecidedBy;
  confidence: number | null; // populated for tier0 and feedback_prior
  reasoning: string;
  latencyMs: number;
}

// ─── Feedback ─────────────────────────────────────────────────────

export interface Feedback {
  id: string;
  decisionId: string;
  correctedPriority: Priority;
  createdAt: string; // ISO 8601
}

// ─── Learned Rules (Bayesian Priors) ──────────────────────────────

export interface LearnedRule {
  id: string;
  userId: string;
  sender: string;
  sourceApp: SourceApp;
  alpha: number; // Beta distribution success count (agrees with "urgent")
  beta: number;  // Beta distribution failure count
  lastUpdated: string; // ISO 8601
}

// ─── Evaluation ───────────────────────────────────────────────────

export interface EvalRun {
  id: string;
  runAt: string; // ISO 8601
  datasetVersion: string;
  precision: number;
  recall: number;
  f1: number;
  pctResolvedTier0: number;
  pctResolvedTier1: number;
  pctResolvedTier2: number;
  pctResolvedTier3: number;
  avgCostUsd: number;
  avgLatencyMs: number;
}

export interface EvalCase {
  context: Context;
  notification: Notification;
  correctLabel?: Priority; // left blank for user labeling per spec §6
}

// ─── VIP Contacts ─────────────────────────────────────────────────

export interface VipContact {
  id: string;
  userId: string;
  contactName: string;
}

// ─── Tier 2 → Tier 3 Handoff ─────────────────────────────────────
// When Tier 2 can't short-circuit, it passes its posterior
// to Tier 3 as a soft prior signal (per spec §8).

export interface LearnedPrior {
  sender: string;
  sourceApp: SourceApp;
  urgencyProbability: number;
  confidence: 'high' | 'medium' | 'low' | 'none'; // based on variance
}

// ─── Activity Debouncer ───────────────────────────────────────────

export interface DebouncerState {
  currentActivity: ActivityState;
  pendingActivity: ActivityState | null;
  consecutiveCount: number;
}
