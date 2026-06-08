/**
 * Rule Engine — Tests
 *
 * Covers all 6 rules, priority ordering, edge cases,
 * and fall-through (null) when no rule matches.
 */

import { evaluateRules, RuleResult } from '../src/triage/ruleEngine';
import { Context, Notification } from '../src/types';

// ─── Fixtures ───────────────────────────────────────────────────

const baseContext: Context = {
  activity: 'still',
  inMeeting: false,
  meetingEndTime: null,
  timeBucket: 'work_hours',
  timestamp: '2026-07-07T14:00:00Z',
};

function ctx(overrides: Partial<Context>): Context {
  return { ...baseContext, ...overrides };
}

function notif(overrides: Partial<Notification>): Notification {
  return {
    id: 'test-1',
    sourceApp: 'Messages',
    sender: 'Someone',
    previewText: 'Hello there',
    createdAt: '2026-07-07T14:00:00Z',
    ...overrides,
  };
}

const noVips = new Set<string>();
const vipsWithDad = new Set(['Dad']);
const vipsWithMultiple = new Set(['Dad', 'Mom', 'Sarah']);

// ─── Rule 1: VIP Sender ────────────────────────────────────────

describe('Rule: VIP sender', () => {
  it('VIP sender → urgent regardless of context', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'Dad', sourceApp: 'Messages' }),
      vipsWithDad
    );
    expect(result).not.toBeNull();
    expect(result!.priority).toBe('urgent');
    expect(result!.ruleName).toBe('vip_sender');
    expect(result!.confidence).toBe(1.0);
  });

  it('VIP sender urgent even while driving + non-call', () => {
    // VIP should override the driving_non_call rule
    const result = evaluateRules(
      ctx({ activity: 'driving' }),
      notif({ sender: 'Dad', sourceApp: 'Slack' }),
      vipsWithDad
    );
    expect(result!.priority).toBe('urgent');
    expect(result!.ruleName).toBe('vip_sender');
  });

  it('VIP sender urgent even in a meeting', () => {
    const result = evaluateRules(
      ctx({ inMeeting: true }),
      notif({ sender: 'Mom' }),
      vipsWithMultiple
    );
    expect(result!.priority).toBe('urgent');
    expect(result!.ruleName).toBe('vip_sender');
  });

  it('VIP sender urgent even late at night', () => {
    const result = evaluateRules(
      ctx({ timeBucket: 'late_night' }),
      notif({ sender: 'Dad', sourceApp: 'Calls' }),
      vipsWithDad
    );
    expect(result!.priority).toBe('urgent');
    expect(result!.ruleName).toBe('vip_sender');
  });

  it('non-VIP sender does NOT trigger VIP rule', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'Random Person' }),
      vipsWithDad
    );
    // Should not match the VIP rule (might match something else or null)
    if (result) {
      expect(result.ruleName).not.toBe('vip_sender');
    }
  });
});

// ─── Rule 2: Driving + Calls ───────────────────────────────────

describe('Rule: Driving + Calls', () => {
  it('driving + call from non-VIP → urgent', () => {
    const result = evaluateRules(
      ctx({ activity: 'driving' }),
      notif({ sourceApp: 'Calls', sender: 'Unknown number' }),
      noVips
    );
    expect(result!.priority).toBe('urgent');
    expect(result!.ruleName).toBe('driving_call');
  });

  it('still + call → no rule match (falls through)', () => {
    const result = evaluateRules(
      ctx({ activity: 'still' }),
      notif({ sourceApp: 'Calls', sender: 'Unknown number' }),
      noVips
    );
    // Should NOT match driving_call, and should fall through
    expect(result).toBeNull();
  });

  it('walking + call → no driving rule match', () => {
    const result = evaluateRules(
      ctx({ activity: 'walking' }),
      notif({ sourceApp: 'Calls', sender: 'Unknown number' }),
      noVips
    );
    if (result) {
      expect(result.ruleName).not.toBe('driving_call');
    }
  });
});

// ─── Rule 3: Driving + Non-Calls ───────────────────────────────

describe('Rule: Driving + non-Calls', () => {
  it('driving + Slack → batch', () => {
    const result = evaluateRules(
      ctx({ activity: 'driving' }),
      notif({ sourceApp: 'Slack', sender: 'Priya' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('driving_non_call');
  });

  it('driving + Email → batch', () => {
    const result = evaluateRules(
      ctx({ activity: 'driving' }),
      notif({ sourceApp: 'Email', sender: 'GitHub' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('driving_non_call');
  });

  it('driving + Messages → batch', () => {
    const result = evaluateRules(
      ctx({ activity: 'driving' }),
      notif({ sourceApp: 'Messages', sender: 'Sarah' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('driving_non_call');
  });
});

// ─── Rule 4: In Meeting + Non-VIP ──────────────────────────────

describe('Rule: Meeting + non-VIP', () => {
  it('in meeting + non-VIP Messages → batch', () => {
    const result = evaluateRules(
      ctx({ inMeeting: true }),
      notif({ sender: 'Sarah', sourceApp: 'Messages' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('meeting_non_vip');
  });

  it('in meeting + non-VIP Slack → batch', () => {
    const result = evaluateRules(
      ctx({ inMeeting: true }),
      notif({ sender: 'Priya', sourceApp: 'Slack' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('meeting_non_vip');
  });

  it('NOT in meeting + non-VIP → no meeting rule match', () => {
    const result = evaluateRules(
      ctx({ inMeeting: false }),
      notif({ sender: 'Priya', sourceApp: 'Slack' }),
      noVips
    );
    if (result) {
      expect(result.ruleName).not.toBe('meeting_non_vip');
    }
  });
});

// ─── Rule 5: Late Night + Low Signal ───────────────────────────

describe('Rule: Late night + low signal', () => {
  it('late_night + LinkedIn → silence', () => {
    const result = evaluateRules(
      ctx({ timeBucket: 'late_night' }),
      notif({ sender: 'LinkedIn', sourceApp: 'Email' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('late_night_low_signal');
  });

  it('late_night + DoorDash → silence', () => {
    const result = evaluateRules(
      ctx({ timeBucket: 'late_night' }),
      notif({ sender: 'DoorDash', sourceApp: 'Messages' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('late_night_low_signal');
  });

  it('late_night + Unknown number → silence', () => {
    const result = evaluateRules(
      ctx({ timeBucket: 'late_night' }),
      notif({ sender: 'Unknown number', sourceApp: 'Messages' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('late_night_low_signal');
  });

  it('work_hours + LinkedIn → no late night rule match', () => {
    const result = evaluateRules(
      ctx({ timeBucket: 'work_hours' }),
      notif({ sender: 'LinkedIn', sourceApp: 'Email' }),
      noVips
    );
    if (result) {
      expect(result.ruleName).not.toBe('late_night_low_signal');
    }
  });

  it('late_night + real person → no late night rule match', () => {
    const result = evaluateRules(
      ctx({ timeBucket: 'late_night' }),
      notif({ sender: 'Mom', sourceApp: 'Messages' }),
      noVips
    );
    if (result) {
      expect(result.ruleName).not.toBe('late_night_low_signal');
    }
  });
});

// ─── Rule 6: Spam Patterns ─────────────────────────────────────

describe('Rule: Spam pattern', () => {
  it('"You have won" → silence', () => {
    const result = evaluateRules(
      baseContext,
      notif({ previewText: 'Congratulations! You have won a free iPhone!' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('spam_pattern');
  });

  it('"Claim your prize" → silence', () => {
    const result = evaluateRules(
      baseContext,
      notif({ previewText: 'Claim your prize now — limited time!' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('spam_pattern');
  });

  it('normal message → no spam rule match', () => {
    const result = evaluateRules(
      baseContext,
      notif({ previewText: 'Hey, can you review the PR?' }),
      noVips
    );
    if (result) {
      expect(result.ruleName).not.toBe('spam_pattern');
    }
  });

  it('case-insensitive spam detection', () => {
    const result = evaluateRules(
      baseContext,
      notif({ previewText: 'YOU HAVE WON A PRIZE' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('spam_pattern');
  });
});

// ─── Priority / Ordering ────────────────────────────────────────

describe('Rule priority ordering', () => {
  it('VIP overrides driving+non-call', () => {
    // Dad texting while driving: VIP should win over driving_non_call
    const result = evaluateRules(
      ctx({ activity: 'driving' }),
      notif({ sender: 'Dad', sourceApp: 'Messages' }),
      vipsWithDad
    );
    expect(result!.priority).toBe('urgent');
    expect(result!.ruleName).toBe('vip_sender');
  });

  it('VIP overrides meeting+non-VIP', () => {
    const result = evaluateRules(
      ctx({ inMeeting: true }),
      notif({ sender: 'Dad', sourceApp: 'Slack' }),
      vipsWithDad
    );
    expect(result!.priority).toBe('urgent');
    expect(result!.ruleName).toBe('vip_sender');
  });

  it('driving+call overrides driving+non-call for calls', () => {
    const result = evaluateRules(
      ctx({ activity: 'driving' }),
      notif({ sourceApp: 'Calls', sender: 'Unknown number' }),
      noVips
    );
    expect(result!.priority).toBe('urgent');
    expect(result!.ruleName).toBe('driving_call');
  });

  it('driving rule fires before meeting rule when both apply', () => {
    // Driving AND in meeting: driving_non_call should fire first
    const result = evaluateRules(
      ctx({ activity: 'driving', inMeeting: true }),
      notif({ sourceApp: 'Slack', sender: 'Priya' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('driving_non_call');
  });
});

// ─── Fall-Through ───────────────────────────────────────────────

describe('Fall-through (no rule match)', () => {
  it('returns null for ambiguous notification during work hours', () => {
    const result = evaluateRules(
      baseContext,
      notif({
        sender: 'Mom',
        sourceApp: 'Messages',
        previewText: 'call me when you can, nothing urgent',
      }),
      noVips
    );
    expect(result).toBeNull();
  });

  it('returns null for ambiguous personal message during morning', () => {
    // A personal text with no pattern match — genuinely ambiguous
    const result = evaluateRules(
      ctx({ timeBucket: 'morning' }),
      notif({
        sender: 'Sarah',
        sourceApp: 'Messages',
        previewText: 'Hey, are you free this weekend?',
      }),
      noVips
    );
    expect(result).toBeNull();
  });

  it('returns null for walking + non-spam message', () => {
    const result = evaluateRules(
      ctx({ activity: 'walking' }),
      notif({
        sender: 'Sarah',
        sourceApp: 'Messages',
        previewText: 'Running 10 min late to dinner',
      }),
      noVips
    );
    expect(result).toBeNull();
  });
});

// ─── Rule 7: Promo Content ─────────────────────────────────────

describe('Rule: Promo content', () => {
  it('LinkedIn profile views → silence', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'LinkedIn', sourceApp: 'Email', previewText: '5 people viewed your profile' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('promo_content');
  });

  it('LinkedIn search appearances → silence', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'LinkedIn', sourceApp: 'Email', previewText: 'You appeared in 14 searches this week' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('promo_content');
  });

  it('LinkedIn congratulations → silence', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'LinkedIn', sourceApp: 'Email', previewText: 'Congratulate John on his new position!' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('promo_content');
  });

  it('DoorDash discount → silence', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'DoorDash', sourceApp: 'Messages', previewText: '50% off your next order — use code SAVE50' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('promo_content');
  });

  it('Amazon deal → silence', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'Amazon', sourceApp: 'Email', previewText: 'Deal of the day: 40% off headphones' }),
      noVips
    );
    expect(result!.priority).toBe('silence');
    expect(result!.ruleName).toBe('promo_content');
  });
});

// ─── Rule 8: Automated Shipping ────────────────────────────────

describe('Rule: Automated shipping', () => {
  it('Amazon package delivered → batch', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'Amazon', sourceApp: 'Email', previewText: 'Your package has been delivered!' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('automated_shipping');
  });

  it('Amazon order shipped → batch', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'Amazon', sourceApp: 'Email', previewText: 'Your order has shipped — track it here' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('automated_shipping');
  });

  it('DoorDash order on the way → batch', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'DoorDash', sourceApp: 'Messages', previewText: 'Your order from Chipotle is on the way!' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('automated_shipping');
  });

  it('bank statement → batch', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'Bank of America', sourceApp: 'Messages', previewText: 'Your statement is ready to view.' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('automated_shipping');
  });

  it('prescription refill → batch', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'Dr. Patel', sourceApp: 'Messages', previewText: 'Your prescription has been refilled.' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('automated_shipping');
  });
});

// ─── Rule 9: CI/Bot Notifications ──────────────────────────────

describe('Rule: CI/Bot notifications', () => {
  it('GitHub PR approved → batch', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'GitHub', sourceApp: 'Email', previewText: 'Your PR #247 was approved' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('ci_bot');
  });

  it('Dependabot update → batch', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'GitHub', sourceApp: 'Email', previewText: 'Dependabot: security update available for lodash' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('ci_bot');
  });

  it('CI failed → batch', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'GitHub', sourceApp: 'Email', previewText: 'CI failed on main branch' }),
      noVips
    );
    expect(result!.priority).toBe('batch');
    expect(result!.ruleName).toBe('ci_bot');
  });

  it('human GitHub issue → no ci_bot rule (falls through)', () => {
    const result = evaluateRules(
      baseContext,
      notif({ sender: 'GitHub', sourceApp: 'Email', previewText: 'New issue: "App crashes on login"' }),
      noVips
    );
    if (result) {
      expect(result.ruleName).not.toBe('ci_bot');
    }
  });
});

// ─── RuleResult shape ───────────────────────────────────────────

describe('RuleResult shape', () => {
  it('includes all required fields', () => {
    const result = evaluateRules(
      baseContext,
      notif({ previewText: 'You have won a free trip!' }),
      noVips
    );
    expect(result).not.toBeNull();
    expect(result).toHaveProperty('priority');
    expect(result).toHaveProperty('reasoning');
    expect(result).toHaveProperty('confidence');
    expect(result).toHaveProperty('ruleName');
    expect(typeof result!.reasoning).toBe('string');
    expect(result!.reasoning.length).toBeGreaterThan(0);
    expect(result!.confidence).toBeGreaterThanOrEqual(0);
    expect(result!.confidence).toBeLessThanOrEqual(1);
  });
});
