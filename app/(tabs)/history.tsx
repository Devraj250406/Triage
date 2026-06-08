/**
 * History Screen — Metrics Dashboard
 *
 * Real analytics wired to store data:
 * - Hero metrics: accuracy, cost, latency
 * - Accuracy trend chart (SVG sparkline from accuracyHistory snapshots)
 * - Tier distribution bar (stacked horizontal, from resolvedByTier)
 * - Per-priority breakdown
 * - Recent decision log
 */

import React, { useMemo } from 'react';
import { StyleSheet, Text, View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { useAppStore, TriagedNotification, AccuracySnapshot } from '@/src/store/appStore';
import {
  colors,
  typography,
  spacing,
  radius,
  layout,
  TIER_LABELS,
} from '@/constants/DesignTokens';
import { HistoryIcon } from '@/components/triage/Icons';

// Gemini 2.5 Flash pricing
const COST_PER_TIER3_CALL = 0.0003;

// Tier colors for the distribution bar
const TIER_COLORS = [
  colors.onSurface,       // T0 — Ink
  colors.whisper,         // T1 — Whisper
  colors.confirmTeal,     // T2 — Teal
  colors.signalAmber,     // T3 — Amber
] as const;

const TIER_SHORT_LABELS = ['T0', 'T1', 'T2', 'T3'] as const;

export default function HistoryScreen() {
  const {
    triagedNotifications,
    stats,
    accuracyHistory,
  } = useAppStore();

  // Computed metrics
  const metrics = useMemo(() => {
    const total = stats.totalProcessed;
    const [t0, t1, t2, t3] = stats.resolvedByTier;
    const tier3Calls = t3;
    const estimatedCost = tier3Calls * COST_PER_TIER3_CALL;
    const costPerNotification = total > 0 ? estimatedCost / total : 0;

    // Accuracy: notifications without corrections / total
    const correctCount = triagedNotifications.filter(
      (item) => !item.feedback || item.feedback === item.decision.priority
    ).length;
    const accuracy = total > 0 ? correctCount / total : 0;

    // Tier percentages
    const tierPcts = stats.resolvedByTier.map((c) =>
      total > 0 ? (c / total) * 100 : 0
    );

    // Per-priority breakdown
    const priorityCounts = { urgent: 0, batch: 0, silence: 0 };
    for (const item of triagedNotifications) {
      priorityCounts[item.decision.priority]++;
    }

    // Latency stats
    const latencies = triagedNotifications.map((item) => item.decision.latencyMs);
    const sortedLat = [...latencies].sort((a, b) => a - b);
    const p50 = sortedLat.length > 0 ? sortedLat[Math.floor(sortedLat.length * 0.5)] : 0;
    const p95 = sortedLat.length > 0 ? sortedLat[Math.floor(sortedLat.length * 0.95)] : 0;

    return {
      total,
      accuracy,
      correctCount,
      estimatedCost,
      costPerNotification,
      tier3Calls,
      tierPcts,
      priorityCounts,
      avgLatency: stats.avgLatencyMs,
      p50,
      p95,
    };
  }, [triagedNotifications, stats]);

  const hasData = metrics.total > 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>HISTORY</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {hasData ? (
          <>
            {/* ── Hero Metrics ── */}
            <View style={styles.heroRow}>
              <HeroMetric
                label="ACCURACY"
                value={`${(metrics.accuracy * 100).toFixed(1)}%`}
                valueColor={metrics.accuracy >= 0.7 ? colors.confirmTeal : colors.signalAmber}
              />
              <View style={styles.heroDivider} />
              <HeroMetric
                label="COST"
                value={`$${metrics.estimatedCost.toFixed(4)}`}
              />
              <View style={styles.heroDivider} />
              <HeroMetric
                label="LATENCY"
                value={`${metrics.avgLatency < 1 ? '<1' : metrics.avgLatency.toFixed(0)}ms`}
              />
            </View>

            {/* ── Accuracy Trend ── */}
            <Text style={styles.sectionLabel}>ACCURACY TREND</Text>
            <View style={styles.card}>
              {accuracyHistory.length >= 2 ? (
                <AccuracyChart data={accuracyHistory} />
              ) : (
                <Text style={styles.chartPlaceholder}>
                  Need more data points for trend (currently {accuracyHistory.length})
                </Text>
              )}
            </View>

            {/* ── Tier Distribution ── */}
            <Text style={styles.sectionLabel}>TIER DISTRIBUTION</Text>
            <View style={styles.card}>
              <TierDistributionBar tierPcts={metrics.tierPcts} total={metrics.total} />
              <View style={styles.tierLegend}>
                {TIER_SHORT_LABELS.map((label, i) => (
                  <View key={label} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: TIER_COLORS[i] }]} />
                    <Text style={styles.legendText}>
                      {label}: {stats.resolvedByTier[i]} ({metrics.tierPcts[i].toFixed(0)}%)
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* ── Priority Breakdown ── */}
            <Text style={styles.sectionLabel}>PRIORITY BREAKDOWN</Text>
            <View style={styles.card}>
              <PriorityRow label="URGENT" count={metrics.priorityCounts.urgent} total={metrics.total} color={colors.signalAmber} />
              <PriorityRow label="BATCH" count={metrics.priorityCounts.batch} total={metrics.total} color={colors.whisper} />
              <PriorityRow label="SILENCE" count={metrics.priorityCounts.silence} total={metrics.total} color={colors.surfaceContainerHighest} />
            </View>

            {/* ── Latency Breakdown ── */}
            <Text style={styles.sectionLabel}>LATENCY PERCENTILES</Text>
            <View style={styles.card}>
              <View style={styles.latencyRow}>
                <Text style={styles.latencyLabel}>Mean</Text>
                <Text style={styles.latencyValue}>{metrics.avgLatency.toFixed(1)}ms</Text>
              </View>
              <View style={styles.latencyRow}>
                <Text style={styles.latencyLabel}>p50</Text>
                <Text style={styles.latencyValue}>{metrics.p50.toFixed(1)}ms</Text>
              </View>
              <View style={styles.latencyRow}>
                <Text style={styles.latencyLabel}>p95</Text>
                <Text style={styles.latencyValue}>{metrics.p95.toFixed(1)}ms</Text>
              </View>
            </View>

            {/* ── Cost Detail ── */}
            <Text style={styles.sectionLabel}>COST ESTIMATE</Text>
            <View style={styles.card}>
              <View style={styles.latencyRow}>
                <Text style={styles.latencyLabel}>Tier 3 Calls</Text>
                <Text style={styles.latencyValue}>{metrics.tier3Calls}</Text>
              </View>
              <View style={styles.latencyRow}>
                <Text style={styles.latencyLabel}>Total Cost</Text>
                <Text style={styles.latencyValue}>${metrics.estimatedCost.toFixed(6)}</Text>
              </View>
              <View style={styles.latencyRow}>
                <Text style={styles.latencyLabel}>Per Notification</Text>
                <Text style={styles.latencyValue}>${metrics.costPerNotification.toFixed(6)}</Text>
              </View>
            </View>

            <View style={{ height: 100 }} />
          </>
        ) : (
          <View style={styles.emptyState}>
            <HistoryIcon size={48} color={colors.onSurfaceVariant} />
            <Text style={styles.emptyTitle}>No Data Yet</Text>
            <Text style={styles.emptySubtitle}>
              Process notifications on the Home tab to see metrics here
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Sub-Components ─────────────────────────────────────────────

function HeroMetric({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.heroMetric}>
      <Text style={[styles.heroValue, valueColor ? { color: valueColor } : {}]}>
        {value}
      </Text>
      <Text style={styles.heroLabel}>{label}</Text>
    </View>
  );
}

function AccuracyChart({ data }: { data: AccuracySnapshot[] }) {
  const chartWidth = layout.screenWidth - spacing.lg * 4;
  const chartHeight = 100;
  const padX = 24;
  const padY = 12;
  const innerW = chartWidth - padX * 2;
  const innerH = chartHeight - padY * 2;

  // Build path
  const points = data.map((snap, i) => {
    const x = padX + (i / (data.length - 1)) * innerW;
    const y = padY + (1 - snap.accuracy) * innerH;
    return { x, y };
  });

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  // Grid lines at 50% and 100%
  const y50 = padY + 0.5 * innerH;
  const y100 = padY;

  return (
    <View>
      <Svg width={chartWidth} height={chartHeight}>
        {/* Grid lines */}
        <Line x1={padX} y1={y100} x2={padX + innerW} y2={y100}
          stroke={colors.outlineVariant30} strokeWidth={0.5} />
        <Line x1={padX} y1={y50} x2={padX + innerW} y2={y50}
          stroke={colors.outlineVariant30} strokeWidth={0.5} strokeDasharray="4,4" />
        <Line x1={padX} y1={padY + innerH} x2={padX + innerW} y2={padY + innerH}
          stroke={colors.outlineVariant30} strokeWidth={0.5} />

        {/* Y-axis labels */}
        <SvgText x={4} y={y100 + 4} fontSize={9} fill={colors.whisper}
          fontFamily="JetBrains Mono">100%</SvgText>
        <SvgText x={8} y={y50 + 4} fontSize={9} fill={colors.whisper}
          fontFamily="JetBrains Mono">50%</SvgText>

        {/* Line */}
        <Path d={pathD} fill="none" stroke={colors.primary}
          strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />

        {/* Data points */}
        {points.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={3} fill={colors.primary} />
        ))}
      </Svg>
    </View>
  );
}

function TierDistributionBar({
  tierPcts,
  total,
}: {
  tierPcts: number[];
  total: number;
}) {
  const barWidth = layout.screenWidth - spacing.lg * 4 - spacing.lg * 2;
  const barHeight = 12;

  if (total === 0) {
    return (
      <View style={[styles.distBar, { width: barWidth, height: barHeight, backgroundColor: colors.surfaceContainerHigh }]}>
        <View style={[styles.distBarFill, { width: '100%', backgroundColor: colors.surfaceContainerHigh }]} />
      </View>
    );
  }

  let offsetX = 0;
  const segments = tierPcts.map((pct, i) => {
    const w = (pct / 100) * barWidth;
    const segment = (
      <Rect
        key={i}
        x={offsetX}
        y={0}
        width={Math.max(w, pct > 0 ? 2 : 0)}
        height={barHeight}
        fill={TIER_COLORS[i]}
        rx={i === 0 ? 2 : 0}
        ry={i === 0 ? 2 : 0}
      />
    );
    offsetX += w;
    return segment;
  });

  return (
    <View style={styles.distBarContainer}>
      <Svg width={barWidth} height={barHeight}>
        <Rect x={0} y={0} width={barWidth} height={barHeight} rx={2} fill={colors.surfaceContainerHigh} />
        {segments}
      </Svg>
    </View>
  );
}

function PriorityRow({
  label,
  count,
  total,
  color,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
}) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <View style={styles.priorityRow}>
      <View style={styles.priorityLeft}>
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text style={styles.priorityLabel}>{label}</Text>
      </View>
      <Text style={styles.priorityValue}>
        {count} ({pct.toFixed(0)}%)
      </Text>
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant30,
  },
  headerTitle: {
    ...typography.headlineSm,
    color: colors.primary,
    letterSpacing: 2,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },

  // Hero
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
  },
  heroMetric: {
    alignItems: 'center',
    flex: 1,
  },
  heroValue: {
    ...typography.displayNumeral,
    color: colors.primary,
    fontSize: 24,
    lineHeight: 28,
  },
  heroLabel: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
    fontSize: 9,
    marginTop: 6,
  },
  heroDivider: {
    width: 1,
    height: 32,
    backgroundColor: colors.outlineVariant30,
  },

  // Section
  sectionLabel: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  card: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.whisper30,
    padding: spacing.lg,
  },
  chartPlaceholder: {
    ...typography.dataMono,
    color: colors.whisper,
    textAlign: 'center',
    paddingVertical: spacing.xl,
    fontSize: 12,
  },

  // Tier Distribution
  distBarContainer: {
    marginBottom: spacing.md,
  },
  distBar: {
    borderRadius: 2,
    overflow: 'hidden',
  },
  distBarFill: {
    height: '100%',
  },
  tierLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  legendText: {
    ...typography.dataMono,
    color: colors.onSurfaceVariant,
    fontSize: 11,
  },

  // Priority
  priorityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  priorityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  priorityLabel: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
    fontSize: 10,
  },
  priorityValue: {
    ...typography.dataMono,
    color: colors.onSurface,
    fontSize: 12,
  },

  // Latency / Cost
  latencyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  latencyLabel: {
    ...typography.bodyMd,
    color: colors.onSurfaceVariant,
    fontSize: 13,
  },
  latencyValue: {
    ...typography.dataMono,
    color: colors.onSurface,
  },

  // Empty
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 120,
    gap: spacing.md,
  },
  emptyTitle: {
    ...typography.headlineSm,
    color: colors.onSurfaceVariant,
    marginTop: spacing.lg,
  },
  emptySubtitle: {
    ...typography.bodyMd,
    color: colors.whisper,
    textAlign: 'center',
    paddingHorizontal: spacing.xxl,
  },
});
