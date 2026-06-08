/**
 * Mock Feed Generator — Notifications
 *
 * Generates realistic simulated notifications across Messages, Slack,
 * Email, and Calls with varied senders, content, and urgency levels.
 *
 * Two modes:
 * 1. Local injection: returns Notification objects directly (for testing / offline)
 * 2. Supabase streaming: inserts into the notifications table so Realtime
 *    picks them up (for the live demo feed)
 *
 * The generated content is designed to exercise all tiers of the cascade:
 * - Obvious cases that Tier 0/1 should catch (spam, driving+call)
 * - Learned-pattern cases for Tier 2 (repeat senders)
 * - Genuinely ambiguous cases that should reach Tier 3
 */

import { Notification, SourceApp } from '../types';

// ─── Sender Pools ───────────────────────────────────────────────

interface MockSender {
  name: string;
  app: SourceApp;
  messages: string[];
  /** Rough urgency distribution: 'high' | 'medium' | 'low' */
  typicalUrgency: 'high' | 'medium' | 'low';
}

const SENDER_POOL: MockSender[] = [
  // ── High urgency senders ──
  {
    name: 'Dad',
    app: 'Calls',
    messages: [
      '3 missed calls in the last 4 minutes.',
      'Missed call (2 min ago)',
      'Incoming call',
    ],
    typicalUrgency: 'high',
  },
  {
    name: 'Mom',
    app: 'Messages',
    messages: [
      'Are you okay? Please call me back.',
      'Your grandmother is in the hospital.',
      'call me when you can, nothing urgent',
      'Happy birthday sweetheart! 🎂',
    ],
    typicalUrgency: 'medium',
  },
  {
    name: 'Alex (Manager)',
    app: 'Slack',
    messages: [
      'Production is down — need you on the incident call NOW.',
      'Hey, can you join the standup in 5?',
      'Great work on the PR, shipped!',
      'FYI: quarterly review moved to 3pm',
    ],
    typicalUrgency: 'medium',
  },
  {
    name: 'Sarah',
    app: 'Messages',
    messages: [
      'Running 10 min late to dinner',
      'Can you pick up milk on the way home?',
      'Look at this meme 😂',
      'Just saw your car in the parking lot!',
    ],
    typicalUrgency: 'medium',
  },

  // ── Medium urgency senders ──
  {
    name: 'Priya',
    app: 'Slack',
    messages: [
      'can you review the PR before standup?',
      'pushed the fix to staging, LGTM?',
      'anyone want coffee? heading to Blue Bottle',
      'TIL: you can use Cmd+K in Slack to jump anywhere',
    ],
    typicalUrgency: 'medium',
  },
  {
    name: 'Dr. Patel',
    app: 'Messages',
    messages: [
      'Your lab results are ready. Please call the office.',
      'Reminder: appointment tomorrow at 10am',
      'Your prescription has been refilled.',
    ],
    typicalUrgency: 'medium',
  },
  {
    name: 'Bank of America',
    app: 'Messages',
    messages: [
      'Your OTP is 847291. Do not share this code.',
      'Transaction of $2,450 at Apple Store. Reply YES to confirm.',
      'Your statement is ready to view.',
      'Fraud alert: unusual activity detected on your account ending 4821.',
    ],
    typicalUrgency: 'medium',
  },

  // ── Low urgency senders ──
  {
    name: 'LinkedIn',
    app: 'Email',
    messages: [
      'You appeared in 14 searches this week',
      '5 people viewed your profile',
      'New job alert: Senior Engineer at Google',
      'Congratulate John on his new position!',
    ],
    typicalUrgency: 'low',
  },
  {
    name: 'DoorDash',
    app: 'Messages',
    messages: [
      'Your order from Chipotle is on the way!',
      'Rate your recent order for 150 points.',
      '50% off your next order — use code SAVE50',
    ],
    typicalUrgency: 'low',
  },
  {
    name: 'Calendar',
    app: 'Email',
    messages: [
      'Design Review starts in 10 min',
      'Team All-Hands in 30 min',
      'Reminder: Dentist appointment tomorrow at 2pm',
    ],
    typicalUrgency: 'medium',
  },
  {
    name: 'Unknown number',
    app: 'Calls',
    messages: [
      'Missed call',
      'Voicemail (0:12)',
    ],
    typicalUrgency: 'low',
  },
  {
    name: 'Unknown number',
    app: 'Messages',
    messages: [
      'Hi, this is regarding your loan application...',
      'Congratulations! You have won a free iPhone...',
      'Hi is this Mike? We met at the conference',
    ],
    typicalUrgency: 'low',
  },
  {
    name: 'GitHub',
    app: 'Email',
    messages: [
      'Your PR #247 was approved',
      'CI failed on main branch',
      'Dependabot: security update available for lodash',
      'New issue: "App crashes on login"',
    ],
    typicalUrgency: 'medium',
  },
  {
    name: 'Amazon',
    app: 'Email',
    messages: [
      'Your package has been delivered!',
      'Your order has shipped — track it here',
      'Deal of the day: 40% off headphones',
    ],
    typicalUrgency: 'low',
  },
];

// ─── Generator Functions ────────────────────────────────────────

let idCounter = 0;

/**
 * Generate a unique ID for mock notifications.
 */
function generateId(): string {
  idCounter += 1;
  return `mock-${Date.now()}-${idCounter}`;
}

/**
 * Pick a random item from an array.
 */
function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Recently generated notification keys (sender|message) to avoid duplicates.
 * Circular buffer — keeps the last 20 to ensure variety.
 */
const recentKeys: string[] = [];
const MAX_RECENT = 20;

function trackKey(key: string): void {
  recentKeys.push(key);
  if (recentKeys.length > MAX_RECENT) {
    recentKeys.shift();
  }
}

/**
 * Generate a single random mock notification.
 * Avoids duplicating recently generated sender+message combos.
 */
export function generateMockNotification(
  overrides?: Partial<Notification>
): Notification {
  let sender: MockSender;
  let message: string;
  let dedupKey: string;
  let attempts = 0;

  // Reroll until we find a combo not recently used (max 15 attempts)
  do {
    sender = pickRandom(SENDER_POOL);
    message = pickRandom(sender.messages);
    dedupKey = `${sender.name}|${sender.app}|${message}`;
    attempts++;
  } while (recentKeys.includes(dedupKey) && attempts < 15);

  trackKey(dedupKey);

  return {
    id: generateId(),
    sourceApp: sender.app,
    sender: sender.name,
    previewText: message,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Generate a batch of N mock notifications.
 */
export function generateMockBatch(count: number): Notification[] {
  return Array.from({ length: count }, () => generateMockNotification());
}

/**
 * Generate a notification from a specific sender/app combo.
 * Useful for testing specific triage paths.
 */
export function generateFromSender(
  senderName: string,
  app?: SourceApp
): Notification {
  const matching = SENDER_POOL.filter(
    (s) => s.name === senderName && (!app || s.app === app)
  );

  if (matching.length === 0) {
    // Fallback: create a generic notification
    return generateMockNotification({
      sender: senderName,
      sourceApp: app ?? 'Messages',
    });
  }

  const sender = pickRandom(matching);
  const message = pickRandom(sender.messages);

  return {
    id: generateId(),
    sourceApp: sender.app,
    sender: sender.name,
    previewText: message,
    createdAt: new Date().toISOString(),
  };
}

// ─── Curated Scenarios ──────────────────────────────────────────
// Pre-built notification sequences that exercise specific cascade paths.

export interface MockScenario {
  name: string;
  description: string;
  notifications: Notification[];
}

/**
 * Get a curated set of notifications designed to exercise all tiers.
 */
export function getDemoScenario(): MockScenario {
  const now = new Date();

  return {
    name: 'Mixed Urgency Demo',
    description:
      'A mix of urgent, batchable, and silenceable notifications across all apps.',
    notifications: [
      {
        id: generateId(),
        sourceApp: 'Calls',
        sender: 'Dad',
        previewText: '3 missed calls in the last 4 minutes.',
        createdAt: new Date(now.getTime() - 1 * 60000).toISOString(),
      },
      {
        id: generateId(),
        sourceApp: 'Slack',
        sender: 'Priya',
        previewText: 'can you review the PR before standup?',
        createdAt: new Date(now.getTime() - 6 * 60000).toISOString(),
      },
      {
        id: generateId(),
        sourceApp: 'Email',
        sender: 'Calendar',
        previewText: 'Design Review starts in 10 min',
        createdAt: new Date(now.getTime() - 29 * 60000).toISOString(),
      },
      {
        id: generateId(),
        sourceApp: 'Messages',
        sender: 'Mom',
        previewText: 'call me when you can, nothing urgent',
        createdAt: new Date(now.getTime() - 56 * 60000).toISOString(),
      },
      {
        id: generateId(),
        sourceApp: 'Messages',
        sender: 'Unknown number',
        previewText: 'Hi, this is regarding your loan application...',
        createdAt: new Date(now.getTime() - 81 * 60000).toISOString(),
      },
    ],
  };
}

// ─── Auto-Stream (interval-based for demo) ──────────────────────

/**
 * Create an auto-streaming feed that generates notifications at intervals.
 * Returns a cleanup function to stop the stream.
 *
 * @param onNotification - Callback for each new notification
 * @param intervalMs - Milliseconds between notifications (default 15s)
 */
export function createAutoStream(
  onNotification: (notification: Notification) => void,
  intervalMs: number = 15000
): { stop: () => void } {
  const timer = setInterval(() => {
    const notification = generateMockNotification();
    onNotification(notification);
  }, intervalMs);

  return {
    stop: () => clearInterval(timer),
  };
}

/**
 * Get the list of all available mock senders (for VIP selection in Settings).
 */
export function getAvailableSenders(): Array<{ name: string; app: SourceApp }> {
  const seen = new Set<string>();
  return SENDER_POOL.filter((s) => {
    const key = `${s.name}|${s.app}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map((s) => ({ name: s.name, app: s.app }));
}
