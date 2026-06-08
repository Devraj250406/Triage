/**
 * Stats Dashboard — Triage Analytics
 *
 * Shows real-time triage performance metrics:
 * - Total processed count
 * - Per-tier resolution breakdown (T0/T1/T2/T3)
 * - Average latency
 * - Feedback count
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { colors, typography, spacing, radius, shadows } from '../../constants/DesignTokens';

interface StatsBarProps {
  totalProcessed: number;
  resolvedByTier: [number, number, number, number];
  avgLatencyMs: number;
  feedbackCount: number;
}

const TIER_COLORS = [
  colors.confirmTeal,     // T0
  colors.batch,           // T1
  '#C084FC',              // T2 (purple)
  colors.signalAmber,     // T3
];

const TIER_LABELS = ['T0', 'T1', 'T2', 'T3'];

export default function StatsBar({
  totalProcessed,
  resolvedByTier,
  avgLatencyMs,
  feedbackCount,
}: StatsBarProps) {
  if (totalProcessed === 0) return null;

  return (
    <Animated.View
      entering={FadeInDown.duration(400)}
      style={[styles.container, shadows.card]}
    >
      {/* Tier distribution bar */}
      <View style={styles.distributionBar}>
        {resolvedByTier.map((count, i) => {
          const pct = totalProcessed > 0 ? (count / totalProcessed) * 100 : 0;
          if (pct === 0) return null;
          return (
            <View
              key={i}
              style={[
                styles.distributionSegment,
                {
                  flex: pct,
                  backgroundColor: TIER_COLORS[i],
                },
                i === 0 && styles.distributionFirst,
                i === resolvedByTier.length - 1 && styles.distributionLast,
              ]}
            />
          );
        })}
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{totalProcessed}</Text>
          <Text style={styles.statLabel}>PROCESSED</Text>
        </View>

        {resolvedByTier.map((count, i) => (
          <View key={i} style={styles.stat}>
            <Text style={[styles.statValue, { color: TIER_COLORS[i] }]}>
              {totalProcessed > 0
                ? `${((count / totalProcessed) * 100).toFixed(0)}%`
                : '0%'}
            </Text>
            <Text style={styles.statLabel}>{TIER_LABELS[i]}</Text>
          </View>
        ))}

        <View style={styles.stat}>
          <Text style={styles.statValue}>
            {avgLatencyMs < 1 ? '<1' : avgLatencyMs.toFixed(0)}
          </Text>
          <Text style={styles.statLabel}>AVG MS</Text>
        </View>

        <View style={styles.stat}>
          <Text style={[styles.statValue, { color: colors.confirmTeal }]}>
            {feedbackCount}
          </Text>
          <Text style={styles.statLabel}>FIXES</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surfaceDark,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  distributionBar: {
    flexDirection: 'row',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: spacing.md,
    backgroundColor: colors.surfaceElevated,
  },
  distributionSegment: {
    height: '100%',
  },
  distributionFirst: {
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },
  distributionLast: {
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  stat: {
    alignItems: 'center',
  },
  statValue: {
    ...typography.headlineMedium,
    color: colors.textPrimary,
    fontSize: 15,
  },
  statLabel: {
    ...typography.labelSmall,
    color: colors.textMuted,
    fontSize: 9,
    marginTop: 2,
  },
});
