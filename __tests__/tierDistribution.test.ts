/**
 * Tier Distribution Audit — Run 30 random notifications and report
 * which tier catches each one.
 */

import { loadWeights, isModelLoaded } from '../src/triage/tier0Model';
import { triageCascade } from '../src/triage/triageCascade';
import { generateMockNotification } from '../src/notifications/mockFeedGenerator';
import { Context } from '../src/types';
import tier0Weights from '../src/triage/tier0Weights.json';

const ctx: Context = {
  activity: 'still',
  inMeeting: false,
  meetingEndTime: null,
  timeBucket: 'work_hours',
  timestamp: '2026-07-08T14:00:00Z',
};

describe('Tier Distribution Audit', () => {
  beforeAll(() => {
    if (!isModelLoaded()) {
      loadWeights(tier0Weights as any);
    }
  });

  it('runs 30 notifications and reports tier breakdown', async () => {
    const tiers = [0, 0, 0, 0];
    const tierNames = ['tier0_model', 'rule', 'feedback_prior', 'llm'];
    const log: string[] = [];

    for (let i = 0; i < 30; i++) {
      const n = generateMockNotification();
      const d = await triageCascade({
        context: ctx,
        notification: n,
        vipSenders: new Set(),
        senderPrior: null,
      });
      tiers[tierNames.indexOf(d.decidedBy)]++;
      log.push(
        `${String(i + 1).padStart(2)}. [${d.decidedBy.padEnd(14)}] ${d.priority.padEnd(7)} ${n.sourceApp.padEnd(8)} · ${n.sender.padEnd(16)} ${n.previewText.substring(0, 50)}`
      );
    }

    const report = [
      '',
      '=== TIER DISTRIBUTION (30 random, still/work_hours) ===',
      `  T0 (model):    ${tiers[0]} (${((tiers[0] / 30) * 100).toFixed(0)}%)`,
      `  T1 (rules):    ${tiers[1]} (${((tiers[1] / 30) * 100).toFixed(0)}%)`,
      `  T2 (bayesian): ${tiers[2]} (${((tiers[2] / 30) * 100).toFixed(0)}%)`,
      `  T3 (LLM):      ${tiers[3]} (${((tiers[3] / 30) * 100).toFixed(0)}%)`,
      '',
      '=== PER-NOTIFICATION DETAIL ===',
      ...log.map((l) => `  ${l}`),
    ].join('\n');

    console.log(report);

    // The core assertion: Tier 3 should be < 30% of all notifications
    const tier3Pct = (tiers[3] / 30) * 100;
    expect(tier3Pct).toBeLessThan(30);
    // And Tier 0+1 should handle at least 50%
    const localPct = ((tiers[0] + tiers[1]) / 30) * 100;
    expect(localPct).toBeGreaterThan(50);
  });
});
