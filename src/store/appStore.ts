/**
 * UI Store — Zustand State Management
 *
 * Central state for the app UI: notification feed, context status,
 * triage decisions, and user interactions.
 */

import { create } from 'zustand';
import { Context, Notification, TriageDecision, Priority, VipContact } from '../types';
import { generateMockNotification, getDemoScenario } from '../notifications/mockFeedGenerator';
import { triageCascade, CascadeInput } from '../triage/triageCascade';
import { loadWeights, isModelLoaded } from '../triage/tier0Model';
import tier0Weights from '../triage/tier0Weights.json';

// ─── Types ──────────────────────────────────────────────────────

export interface TriagedNotification {
  notification: Notification;
  decision: TriageDecision;
  feedback?: Priority;       // User's correction (if any)
  isNew: boolean;            // For entrance animation
}

export type FeedFilter = 'all' | 'urgent' | 'batch' | 'silence';

/** Snapshot of accuracy metrics at a point in time, for the History trend chart */
export interface AccuracySnapshot {
  timestamp: string;
  totalProcessed: number;
  correctCount: number; // count where no feedback correction was made
  accuracy: number;     // correctCount / totalProcessed
  tier0Pct: number;
  tier1Pct: number;
  tier2Pct: number;
  tier3Pct: number;
}

interface AppState {
  // ── Notification feed ──
  triagedNotifications: TriagedNotification[];
  feedFilter: FeedFilter;
  isProcessing: boolean;

  // ── Context ──
  currentContext: Context;

  // ── VIP contacts ──
  vipSenders: Set<string>;

  // ── Learned priors (in-memory cache) ──
  senderPriors: Map<string, { alpha: number; beta: number }>;

  // ── Stats ──
  stats: {
    totalProcessed: number;
    resolvedByTier: [number, number, number, number]; // T0, T1, T2, T3
    avgLatencyMs: number;
    feedbackCount: number;
  };

  // ── History (accuracy trend) ──
  accuracyHistory: AccuracySnapshot[];

  // ── Digest (batch delivery) ──
  digestIntervalMinutes: number;
  lastDigestDelivery: string | null;

  // ── Demo controls ──
  autoStreamActive: boolean;
  autoStreamInterval: ReturnType<typeof setInterval> | null;

  // ── Actions ──
  initializeModel: () => void;
  ingestNotification: (notification: Notification) => Promise<void>;
  loadDemoScenario: () => Promise<void>;
  submitFeedback: (notificationId: string, correctedPriority: Priority) => void;
  setFeedFilter: (filter: FeedFilter) => void;
  updateContext: (updates: Partial<Context>) => void;
  toggleVip: (sender: string) => void;
  startAutoStream: (intervalMs?: number) => void;
  stopAutoStream: () => void;
  markAllSeen: () => void;
  clearFeed: () => void;
  deliverDigest: () => void;
  setDigestInterval: (minutes: number) => void;
}

// ─── Store ──────────────────────────────────────────────────────

export const useAppStore = create<AppState>((set, get) => ({
  // ── Initial state ──
  triagedNotifications: [],
  feedFilter: 'all',
  isProcessing: false,

  currentContext: {
    activity: 'still',
    inMeeting: false,
    meetingEndTime: null,
    timeBucket: 'work_hours',
    timestamp: new Date().toISOString(),
  },

  vipSenders: new Set<string>(),
  senderPriors: new Map(),

  stats: {
    totalProcessed: 0,
    resolvedByTier: [0, 0, 0, 0],
    avgLatencyMs: 0,
    feedbackCount: 0,
  },

  accuracyHistory: [],

  digestIntervalMinutes: 30,
  lastDigestDelivery: null,

  autoStreamActive: false,
  autoStreamInterval: null,

  // ── Actions ──

  initializeModel: () => {
    if (!isModelLoaded()) {
      try {
        loadWeights(tier0Weights as any);
      } catch (e) {
        console.warn('[Store] Failed to load Tier 0 weights:', e);
      }
    }
  },

  ingestNotification: async (notification: Notification) => {
    set({ isProcessing: true });

    const state = get();
    const input: CascadeInput = {
      context: state.currentContext,
      notification,
      vipSenders: state.vipSenders,
      senderPrior: state.senderPriors.get(`${notification.sender}|${notification.sourceApp}`) ?? null,
    };

    const decision = await triageCascade(input);

    // Update tier resolution stats
    const tierIndex =
      decision.decidedBy === 'tier0_model' ? 0 :
      decision.decidedBy === 'rule' ? 1 :
      decision.decidedBy === 'feedback_prior' ? 2 : 3;

    set((s) => {
      const newTierCounts = [...s.stats.resolvedByTier] as [number, number, number, number];
      newTierCounts[tierIndex]++;
      const totalProcessed = s.stats.totalProcessed + 1;
      const avgLatency =
        (s.stats.avgLatencyMs * s.stats.totalProcessed + decision.latencyMs) /
        totalProcessed;

      // Record accuracy snapshot (every 5 notifications)
      const updatedNotifications = [
        { notification, decision, isNew: true },
        ...s.triagedNotifications,
      ].sort((a, b) =>
        new Date(b.notification.createdAt).getTime() -
        new Date(a.notification.createdAt).getTime()
      );
      let newHistory = s.accuracyHistory;
      if (totalProcessed % 5 === 0 || totalProcessed <= 3) {
        const correctCount = updatedNotifications.filter(
          (item) => !item.feedback || item.feedback === item.decision.priority
        ).length;
        const tierTotal = newTierCounts[0] + newTierCounts[1] + newTierCounts[2] + newTierCounts[3];
        newHistory = [
          ...s.accuracyHistory,
          {
            timestamp: new Date().toISOString(),
            totalProcessed,
            correctCount,
            accuracy: totalProcessed > 0 ? correctCount / totalProcessed : 0,
            tier0Pct: tierTotal > 0 ? (newTierCounts[0] / tierTotal) * 100 : 0,
            tier1Pct: tierTotal > 0 ? (newTierCounts[1] / tierTotal) * 100 : 0,
            tier2Pct: tierTotal > 0 ? (newTierCounts[2] / tierTotal) * 100 : 0,
            tier3Pct: tierTotal > 0 ? (newTierCounts[3] / tierTotal) * 100 : 0,
          },
        ];
      }

      return {
        triagedNotifications: updatedNotifications,
        isProcessing: false,
        accuracyHistory: newHistory,
        stats: {
          ...s.stats,
          totalProcessed,
          resolvedByTier: newTierCounts,
          avgLatencyMs: avgLatency,
        },
      };
    });
  },

  loadDemoScenario: async () => {
    const state = get();
    state.initializeModel();

    const demo = getDemoScenario();
    for (const notification of demo.notifications) {
      await state.ingestNotification(notification);
    }
  },

  submitFeedback: (notificationId: string, correctedPriority: Priority) => {
    set((s) => {
      const updated = s.triagedNotifications.map((item) => {
        if (item.notification.id === notificationId) {
          // Update the sender prior
          const key = `${item.notification.sender}|${item.notification.sourceApp}`;
          const existing = s.senderPriors.get(key) ?? { alpha: 1, beta: 1 };
          const wasUrgent = correctedPriority === 'urgent';
          const newPrior = wasUrgent
            ? { alpha: existing.alpha + 1, beta: existing.beta }
            : { alpha: existing.alpha, beta: existing.beta + 1 };
          s.senderPriors.set(key, newPrior);

          return { ...item, feedback: correctedPriority };
        }
        return item;
      });

      return {
        triagedNotifications: updated,
        stats: {
          ...s.stats,
          feedbackCount: s.stats.feedbackCount + 1,
        },
      };
    });
  },

  setFeedFilter: (filter) => set({ feedFilter: filter }),

  updateContext: (updates) =>
    set((s) => ({
      currentContext: {
        ...s.currentContext,
        ...updates,
        timestamp: new Date().toISOString(),
      },
    })),

  toggleVip: (sender) =>
    set((s) => {
      const newVips = new Set(s.vipSenders);
      if (newVips.has(sender)) {
        newVips.delete(sender);
      } else {
        newVips.add(sender);
      }
      return { vipSenders: newVips };
    }),

  startAutoStream: (intervalMs = 8000) => {
    const state = get();
    if (state.autoStreamInterval) return;

    state.initializeModel();

    const interval = setInterval(() => {
      const notification = generateMockNotification();
      get().ingestNotification(notification);
    }, intervalMs);

    set({ autoStreamActive: true, autoStreamInterval: interval });
  },

  stopAutoStream: () => {
    const state = get();
    if (state.autoStreamInterval) {
      clearInterval(state.autoStreamInterval);
    }
    set({ autoStreamActive: false, autoStreamInterval: null });
  },

  markAllSeen: () =>
    set((s) => ({
      triagedNotifications: s.triagedNotifications.map((item) => ({
        ...item,
        isNew: false,
      })),
    })),

  clearFeed: () =>
    set({
      triagedNotifications: [],
      accuracyHistory: [],
      lastDigestDelivery: null,
      stats: {
        totalProcessed: 0,
        resolvedByTier: [0, 0, 0, 0],
        avgLatencyMs: 0,
        feedbackCount: 0,
      },
    }),

  deliverDigest: () =>
    set({ lastDigestDelivery: new Date().toISOString() }),

  setDigestInterval: (minutes: number) =>
    set({ digestIntervalMinutes: minutes }),
}));
