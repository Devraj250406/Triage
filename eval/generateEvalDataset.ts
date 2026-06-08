/**
 * Evaluation Dataset Generator
 *
 * Generates diverse (context, notification) pairs for evaluation.
 *
 * Per spec §6: the agent generates candidate cases, but the USER must
 * perform the final ground-truth labeling. The `correctLabel` field
 * is left undefined — the user fills it in.
 *
 * The dataset is designed to cover:
 * - All source apps × all activities × all time buckets
 * - Edge cases (VIP senders, spam, driving+calls)
 * - Ambiguous cases that should stress-test Tier 3
 * - Balanced priority distribution (when labeled)
 */

import { Context, Notification, EvalCase, SourceApp, ActivityState, TimeBucket, Priority } from '../src/types';

// ─── Scenario Templates ─────────────────────────────────────────

interface ScenarioTemplate {
  name: string;
  context: Partial<Context>;
  notification: Partial<Notification>;
  /** Suggested label for the template author, but user must verify */
  suggestedLabel?: Priority;
  /** Why this case is interesting for evaluation */
  rationale: string;
}

let caseId = 0;
function nextId(): string {
  caseId++;
  return `eval-${caseId}`;
}

const TEMPLATES: ScenarioTemplate[] = [
  // ── Obvious urgent cases ──
  {
    name: 'Driving + incoming call',
    context: { activity: 'driving', inMeeting: false, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Calls', sender: 'Unknown number', previewText: 'Incoming call' },
    suggestedLabel: 'urgent',
    rationale: 'Safety-critical: calls while driving should always surface.',
  },
  {
    name: 'Dad repeated calls',
    context: { activity: 'still', inMeeting: false, timeBucket: 'evening' },
    notification: { sourceApp: 'Calls', sender: 'Dad', previewText: '3 missed calls in the last 4 minutes.' },
    suggestedLabel: 'urgent',
    rationale: 'Repeated calls from family = likely emergency.',
  },
  {
    name: 'Production incident Slack',
    context: { activity: 'still', inMeeting: false, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Slack', sender: 'Alex (Manager)', previewText: 'Production is down — need you on the incident call NOW.' },
    suggestedLabel: 'urgent',
    rationale: 'Urgency keywords + manager + work hours.',
  },
  {
    name: 'Bank fraud alert',
    context: { activity: 'walking', inMeeting: false, timeBucket: 'morning' },
    notification: { sourceApp: 'Messages', sender: 'Bank of America', previewText: 'Fraud alert: unusual activity detected on your account ending 4821.' },
    suggestedLabel: 'urgent',
    rationale: 'Financial security alert.',
  },
  {
    name: 'OTP code',
    context: { activity: 'still', inMeeting: false, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Messages', sender: 'Bank of America', previewText: 'Your OTP is 847291. Do not share this code.' },
    suggestedLabel: 'urgent',
    rationale: 'Time-sensitive auth code.',
  },

  // ── Obvious batch cases ──
  {
    name: 'Slack chat during meeting',
    context: { activity: 'still', inMeeting: true, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Slack', sender: 'Priya', previewText: 'can you review the PR before standup?' },
    suggestedLabel: 'batch',
    rationale: 'In meeting + non-VIP = batch by rule.',
  },
  {
    name: 'Text while driving',
    context: { activity: 'driving', inMeeting: false, timeBucket: 'evening' },
    notification: { sourceApp: 'Messages', sender: 'Sarah', previewText: 'Running 10 min late to dinner' },
    suggestedLabel: 'batch',
    rationale: 'Driving + non-call = batch for safety.',
  },
  {
    name: 'Email during work',
    context: { activity: 'still', inMeeting: false, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Email', sender: 'GitHub', previewText: 'Your PR #247 was approved' },
    suggestedLabel: 'batch',
    rationale: 'Non-urgent work notification.',
  },
  {
    name: 'Calendar reminder',
    context: { activity: 'still', inMeeting: false, timeBucket: 'morning' },
    notification: { sourceApp: 'Email', sender: 'Calendar', previewText: 'Team All-Hands in 30 min' },
    suggestedLabel: 'batch',
    rationale: '30 min is not imminent enough for urgent.',
  },

  // ── Obvious silence cases ──
  {
    name: 'Spam text',
    context: { activity: 'still', inMeeting: false, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Messages', sender: 'Unknown number', previewText: 'Congratulations! You have won a free iPhone!' },
    suggestedLabel: 'silence',
    rationale: 'Clear spam pattern.',
  },
  {
    name: 'LinkedIn late night',
    context: { activity: 'still', inMeeting: false, timeBucket: 'late_night' },
    notification: { sourceApp: 'Email', sender: 'LinkedIn', previewText: 'You appeared in 14 searches this week' },
    suggestedLabel: 'silence',
    rationale: 'Low-signal source at late night.',
  },
  {
    name: 'Promo email',
    context: { activity: 'walking', inMeeting: false, timeBucket: 'evening' },
    notification: { sourceApp: 'Email', sender: 'Amazon', previewText: 'Deal of the day: 40% off headphones' },
    suggestedLabel: 'silence',
    rationale: 'Marketing promo, no time sensitivity.',
  },
  {
    name: 'DoorDash promo late night',
    context: { activity: 'still', inMeeting: false, timeBucket: 'late_night' },
    notification: { sourceApp: 'Messages', sender: 'DoorDash', previewText: '50% off your next order — use code SAVE50' },
    suggestedLabel: 'silence',
    rationale: 'Promo at late night.',
  },

  // ── Ambiguous cases (should stress-test Tier 3) ──
  {
    name: 'Mom "call me" — not urgent',
    context: { activity: 'still', inMeeting: false, timeBucket: 'evening' },
    notification: { sourceApp: 'Messages', sender: 'Mom', previewText: 'call me when you can, nothing urgent' },
    suggestedLabel: 'batch',
    rationale: 'Says "nothing urgent" but it\'s from mom. Ambiguous intent.',
  },
  {
    name: 'Mom hospital message',
    context: { activity: 'still', inMeeting: true, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Messages', sender: 'Mom', previewText: 'Your grandmother is in the hospital.' },
    suggestedLabel: 'urgent',
    rationale: 'Family emergency overrides meeting context.',
  },
  {
    name: 'Doctor appointment reminder',
    context: { activity: 'driving', inMeeting: false, timeBucket: 'morning' },
    notification: { sourceApp: 'Messages', sender: 'Dr. Patel', previewText: 'Reminder: appointment tomorrow at 10am' },
    suggestedLabel: 'batch',
    rationale: 'Driving + reminder for tomorrow — not urgent, batch.',
  },
  {
    name: 'CI failure',
    context: { activity: 'still', inMeeting: false, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Email', sender: 'GitHub', previewText: 'CI failed on main branch' },
    suggestedLabel: 'batch',
    rationale: 'Depends on team norms — could be urgent or batch.',
  },
  {
    name: 'Package delivered while walking',
    context: { activity: 'walking', inMeeting: false, timeBucket: 'evening' },
    notification: { sourceApp: 'Email', sender: 'Amazon', previewText: 'Your package has been delivered!' },
    suggestedLabel: 'batch',
    rationale: 'Good to know but not time-critical.',
  },
  {
    name: 'Meme from friend during work',
    context: { activity: 'still', inMeeting: false, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Messages', sender: 'Sarah', previewText: 'Look at this meme 😂' },
    suggestedLabel: 'silence',
    rationale: 'Social, non-urgent, during work.',
  },
  {
    name: 'Unknown caller during meeting',
    context: { activity: 'still', inMeeting: true, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Calls', sender: 'Unknown number', previewText: 'Missed call' },
    suggestedLabel: 'batch',
    rationale: 'Unknown caller + in meeting — ambiguous.',
  },
  {
    name: 'Lab results ready',
    context: { activity: 'still', inMeeting: false, timeBucket: 'morning' },
    notification: { sourceApp: 'Messages', sender: 'Dr. Patel', previewText: 'Your lab results are ready. Please call the office.' },
    suggestedLabel: 'batch',
    rationale: 'Health info but not emergency-level urgency.',
  },
  {
    name: 'Standup reminder from manager',
    context: { activity: 'still', inMeeting: false, timeBucket: 'morning' },
    notification: { sourceApp: 'Slack', sender: 'Alex (Manager)', previewText: 'Hey, can you join the standup in 5?' },
    suggestedLabel: 'urgent',
    rationale: '5 minutes = imminent, from manager.',
  },
  {
    name: 'Transaction confirmation',
    context: { activity: 'still', inMeeting: true, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Messages', sender: 'Bank of America', previewText: 'Transaction of $2,450 at Apple Store. Reply YES to confirm.' },
    suggestedLabel: 'urgent',
    rationale: 'Requires action to confirm/deny a large transaction.',
  },
  {
    name: 'Coffee run Slack',
    context: { activity: 'still', inMeeting: false, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Slack', sender: 'Priya', previewText: 'anyone want coffee? heading to Blue Bottle' },
    suggestedLabel: 'silence',
    rationale: 'Nice but not important.',
  },
  {
    name: 'Design review starting soon',
    context: { activity: 'walking', inMeeting: false, timeBucket: 'work_hours' },
    notification: { sourceApp: 'Email', sender: 'Calendar', previewText: 'Design Review starts in 10 min' },
    suggestedLabel: 'urgent',
    rationale: '10 min + walking = user might need to head to the meeting room.',
  },
];

// ─── Generator ──────────────────────────────────────────────────

/**
 * Generate the full evaluation dataset from templates.
 *
 * Each case has:
 * - context: full Context object
 * - notification: full Notification object
 * - correctLabel: undefined (USER must label per spec §6)
 *
 * @param includeLabels - If true, includes suggestedLabel as correctLabel.
 *                        Set to true ONLY for automated testing.
 *                        In production eval, this MUST be false.
 */
export function generateEvalDataset(includeLabels: boolean = false): EvalCase[] {
  caseId = 0; // reset for deterministic IDs

  return TEMPLATES.map((template) => ({
    context: {
      activity: template.context.activity ?? 'still',
      inMeeting: template.context.inMeeting ?? false,
      meetingEndTime: null,
      timeBucket: template.context.timeBucket ?? 'work_hours',
      timestamp: new Date().toISOString(),
    },
    notification: {
      id: nextId(),
      sourceApp: template.notification.sourceApp ?? ('Messages' as SourceApp),
      sender: template.notification.sender ?? 'Unknown',
      previewText: template.notification.previewText ?? '',
      createdAt: new Date().toISOString(),
    },
    correctLabel: includeLabels ? template.suggestedLabel : undefined,
  }));
}

/**
 * Get template metadata for display in the labeling UI.
 */
export function getTemplateMetadata(): Array<{
  name: string;
  suggestedLabel?: Priority;
  rationale: string;
}> {
  return TEMPLATES.map((t) => ({
    name: t.name,
    suggestedLabel: t.suggestedLabel,
    rationale: t.rationale,
  }));
}

/**
 * Total number of evaluation cases.
 */
export function getEvalDatasetSize(): number {
  return TEMPLATES.length;
}
