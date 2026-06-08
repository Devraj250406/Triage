/**
 * Rule Engine — Tier 1 Triage
 *
 * Deterministic, context-aware rules that fire BEFORE the ML model
 * or LLM. These are the "obvious" cases where human heuristics
 * are sufficient and faster than any model.
 *
 * Design:
 * - Rules are checked in priority order (most specific first).
 * - First matching rule wins — returns { priority, reasoning, confidence }.
 * - If no rule matches, returns null → cascade falls through to Tier 2/3.
 * - Rules never call external APIs — pure function of (context, notification, vipList).
 *
 * Rule set (from spec):
 * 1. VIP + any context → urgent (always)
 * 2. Driving + Calls → urgent (safety)
 * 3. Driving + non-Calls → batch (don't distract)
 * 4. In meeting + VIP → urgent (already covered by rule 1)
 * 5. In meeting + non-VIP → batch
 * 6. Late night + low-signal → silence
 */

import { Context, Notification, Priority, TriageDecision } from '../types';

// ─── Types ──────────────────────────────────────────────────────

export interface RuleResult {
  priority: Priority;
  reasoning: string;
  confidence: number;
  ruleName: string;
}

// ─── Individual Rules ───────────────────────────────────────────
// Each rule is a pure function: (context, notification, vipList) => RuleResult | null

type RuleFunction = (
  context: Context,
  notification: Notification,
  vipSenders: Set<string>
) => RuleResult | null;

/**
 * Rule 1: VIP sender → always urgent.
 * VIP contacts bypass all context — if they message, it's always important.
 */
const vipSenderRule: RuleFunction = (_context, notification, vipSenders) => {
  if (vipSenders.has(notification.sender)) {
    return {
      priority: 'urgent',
      reasoning: `${notification.sender} is a VIP contact — always urgent.`,
      confidence: 1.0,
      ruleName: 'vip_sender',
    };
  }
  return null;
};

/**
 * Rule 2: Driving + Calls → urgent (safety-critical).
 * A phone call while driving could be an emergency. Surface immediately.
 */
const drivingCallRule: RuleFunction = (context, notification) => {
  if (context.activity === 'driving' && notification.sourceApp === 'Calls') {
    return {
      priority: 'urgent',
      reasoning:
        'Incoming call while driving — surfacing for safety (could be emergency).',
      confidence: 0.95,
      ruleName: 'driving_call',
    };
  }
  return null;
};

/**
 * Rule 3: Driving + non-Calls → batch.
 * Don't distract a driver with Slack messages or emails.
 */
const drivingNonCallRule: RuleFunction = (context, notification) => {
  if (context.activity === 'driving' && notification.sourceApp !== 'Calls') {
    return {
      priority: 'batch',
      reasoning: `${notification.sourceApp} notification while driving — batching to avoid distraction.`,
      confidence: 0.9,
      ruleName: 'driving_non_call',
    };
  }
  return null;
};

/**
 * Rule 4: In meeting + non-VIP → batch.
 * (VIP + meeting is already caught by Rule 1 above.)
 */
const meetingNonVipRule: RuleFunction = (context, notification, vipSenders) => {
  if (context.inMeeting && !vipSenders.has(notification.sender)) {
    return {
      priority: 'batch',
      reasoning: `User is in a meeting — batching ${notification.sourceApp} from ${notification.sender}.`,
      confidence: 0.85,
      ruleName: 'meeting_non_vip',
    };
  }
  return null;
};

/**
 * Rule 5: Late night + low-signal source → silence.
 * Marketing emails, LinkedIn, promo texts at 2am → silence.
 */
const LATE_NIGHT_SILENCE_SENDERS = new Set([
  'LinkedIn',
  'DoorDash',
  'Amazon',
  'Unknown number',
]);

const lateNightLowSignalRule: RuleFunction = (context, notification) => {
  if (
    context.timeBucket === 'late_night' &&
    LATE_NIGHT_SILENCE_SENDERS.has(notification.sender)
  ) {
    return {
      priority: 'silence',
      reasoning: `Late night (${context.timeBucket}) notification from ${notification.sender} — silencing low-signal source.`,
      confidence: 0.9,
      ruleName: 'late_night_low_signal',
    };
  }
  return null;
};

/**
 * Rule 6: Spam / promo pattern detection → silence.
 * Messages containing common spam patterns regardless of context.
 */
const SPAM_PATTERNS = [
  /you have won/i,
  /free iphone/i,
  /congratulations!/i,
  /claim your prize/i,
  /limited time offer/i,
  /act now/i,
];

const spamPatternRule: RuleFunction = (_context, notification) => {
  const text = notification.previewText;
  const isSpam = SPAM_PATTERNS.some((pattern) => pattern.test(text));

  if (isSpam) {
    return {
      priority: 'silence',
      reasoning: `Notification matches spam/promo pattern — silencing.`,
      confidence: 0.95,
      ruleName: 'spam_pattern',
    };
  }
  return null;
};

/**
 * Rule 7: Promotional / marketing senders → silence.
 * Known marketing senders: LinkedIn vanity metrics, DoorDash promos, Amazon deals.
 */
const PROMO_PATTERNS = [
  /\d+ people viewed your profile/i,
  /appeared in \d+ searches/i,
  /congratulate .+ on/i,
  /new job alert/i,
  /% off/i,
  /deal of the day/i,
  /use code /i,
  /\d+ points/i,
  /rate your recent/i,
];

const promoContentRule: RuleFunction = (_context, notification) => {
  const text = notification.previewText;
  const isPromo = PROMO_PATTERNS.some((pattern) => pattern.test(text));

  if (isPromo) {
    return {
      priority: 'silence',
      reasoning: `Promotional/marketing content detected — silencing.`,
      confidence: 0.90,
      ruleName: 'promo_content',
    };
  }
  return null;
};

/**
 * Rule 8: Automated shipping/delivery/order notifications → batch.
 * These are informational and never require immediate action.
 */
const SHIPPING_PATTERNS = [
  /has been delivered/i,
  /has shipped/i,
  /order.*(shipped|delivered|on the way)/i,
  /track it here/i,
  /your package/i,
  /your order from/i,
  /out for delivery/i,
  /statement is ready/i,
  /prescription has been refilled/i,
];

const shippingRule: RuleFunction = (_context, notification) => {
  const text = notification.previewText;
  const isShipping = SHIPPING_PATTERNS.some((pattern) => pattern.test(text));

  if (isShipping) {
    return {
      priority: 'batch',
      reasoning: `Automated shipping/order/statement notification — batching (informational only).`,
      confidence: 0.90,
      ruleName: 'automated_shipping',
    };
  }
  return null;
};

/**
 * Rule 9: Bot/automated CI notifications from GitHub → batch.
 * Dependabot, CI status, PR approvals are informational.
 */
const CI_BOT_PATTERNS = [
  /dependabot/i,
  /security update available/i,
  /CI (failed|passed|succeeded)/i,
  /your PR.*was (approved|merged)/i,
  /build (failed|succeeded|passed)/i,
];

const ciBotRule: RuleFunction = (_context, notification) => {
  const text = notification.previewText;
  const isBot = CI_BOT_PATTERNS.some((pattern) => pattern.test(text));

  if (isBot) {
    return {
      priority: 'batch',
      reasoning: `Automated CI/bot notification — batching.`,
      confidence: 0.85,
      ruleName: 'ci_bot',
    };
  }
  return null;
};

// ─── Rule Engine ────────────────────────────────────────────────

/**
 * Ordered list of all rules. First match wins.
 * Most specific / highest-priority rules come first.
 */
const RULES: RuleFunction[] = [
  vipSenderRule,          // 1. VIP always urgent
  drivingCallRule,        // 2. Driving + call → urgent
  drivingNonCallRule,     // 3. Driving + non-call → batch
  meetingNonVipRule,      // 4. Meeting + non-VIP → batch
  lateNightLowSignalRule, // 5. Late night + low signal → silence
  spamPatternRule,        // 6. Spam patterns → silence
  promoContentRule,       // 7. Marketing/promo → silence
  shippingRule,           // 8. Shipping/delivery/orders → batch
  ciBotRule,              // 9. CI/bot notifications → batch
];

/**
 * Run the rule engine against a notification in context.
 *
 * @param context - Current user context (activity, meeting, time)
 * @param notification - The incoming notification
 * @param vipSenders - Set of VIP sender names (from user settings)
 * @returns RuleResult if a rule matched, or null if no rule applies
 *          (cascade should fall through to Tier 2/3)
 */
export function evaluateRules(
  context: Context,
  notification: Notification,
  vipSenders: Set<string>
): RuleResult | null {
  for (const rule of RULES) {
    const result = rule(context, notification, vipSenders);
    if (result !== null) {
      return result;
    }
  }
  return null;
}

/**
 * Get the list of rule names for debugging/dashboard purposes.
 */
export function getRuleNames(): string[] {
  return [
    'vip_sender',
    'driving_call',
    'driving_non_call',
    'meeting_non_vip',
    'late_night_low_signal',
    'spam_pattern',
    'promo_content',
    'automated_shipping',
    'ci_bot',
  ];
}
