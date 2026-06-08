/**
 * Settings Screen — Stitch-Accurate Light Theme
 *
 * Surface background, Ink text, Paper cards with Whisper borders.
 * VIP contacts, context override, system status.
 */

import React, { useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Switch,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppStore } from '@/src/store/appStore';
import { getAvailableSenders } from '@/src/notifications/mockFeedGenerator';
import { isModelLoaded } from '@/src/triage/tier0Model';
import {
  colors,
  typography,
  spacing,
  radius,
} from '@/constants/DesignTokens';

export default function SettingsScreen() {
  const {
    vipSenders,
    toggleVip,
    stats,
    clearFeed,
    currentContext,
    updateContext,
    digestIntervalMinutes,
    setDigestInterval,
  } = useAppStore();

  const senders = useMemo(() => getAvailableSenders(), []);
  const modelLoaded = isModelLoaded();

  const handleClearFeed = () => {
    Alert.alert('Clear Feed', 'Remove all notifications and reset stats?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: clearFeed },
    ]);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>SETTINGS</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {/* ── System Status ── */}
        <Text style={styles.sectionTitle}>SYSTEM STATUS</Text>
        <View style={styles.card}>
          <StatusRow
            label="Tier 0 Model"
            value={modelLoaded ? 'Loaded' : 'Not loaded'}
            valueColor={modelLoaded ? colors.confirmTeal : colors.error}
          />
          <StatusRow label="Total Processed" value={stats.totalProcessed.toString()} />
          <StatusRow
            label="Avg Latency"
            value={`${stats.avgLatencyMs < 1 ? '<1' : stats.avgLatencyMs.toFixed(0)}ms`}
          />
          <StatusRow
            label="Feedback Given"
            value={stats.feedbackCount.toString()}
            valueColor={colors.confirmTeal}
          />
        </View>

        {/* ── Digest Configuration ── */}
        <Text style={styles.sectionTitle}>DIGEST DELIVERY</Text>
        <View style={styles.card}>
          <Text style={styles.contextLabel}>Batch Window</Text>
          <View style={styles.contextPills}>
            {[15, 30, 60, 120].map((mins) => (
              <Pressable
                key={mins}
                onPress={() => setDigestInterval(mins)}
                style={[
                  styles.contextPill,
                  digestIntervalMinutes === mins && styles.contextPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.contextPillText,
                    digestIntervalMinutes === mins && styles.contextPillTextActive,
                  ]}
                >
                  {mins < 60 ? `${mins}M` : `${mins / 60}H`}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* ── Context Override ── */}
        <Text style={styles.sectionTitle}>CONTEXT OVERRIDE</Text>
        <View style={styles.card}>
          <View style={styles.contextRow}>
            <Text style={styles.contextLabel}>Activity</Text>
            <View style={styles.contextPills}>
              {(['still', 'walking', 'driving'] as const).map((act) => (
                <Pressable
                  key={act}
                  onPress={() => updateContext({ activity: act })}
                  style={[
                    styles.contextPill,
                    currentContext.activity === act && styles.contextPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.contextPillText,
                      currentContext.activity === act && styles.contextPillTextActive,
                    ]}
                  >
                    {act.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={[styles.contextRow, { marginTop: spacing.lg }]}>
            <Text style={styles.contextLabel}>Time Bucket</Text>
            <View style={styles.contextPills}>
              {(['morning', 'work_hours', 'evening', 'late_night'] as const).map((tb) => (
                <Pressable
                  key={tb}
                  onPress={() => updateContext({ timeBucket: tb })}
                  style={[
                    styles.contextPill,
                    currentContext.timeBucket === tb && styles.contextPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.contextPillText,
                      currentContext.timeBucket === tb && styles.contextPillTextActive,
                    ]}
                  >
                    {tb.replace('_', ' ').toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={[styles.contextRow, { marginTop: spacing.lg }]}>
            <View style={styles.meetingRow}>
              <Text style={styles.contextLabel}>In Meeting</Text>
              <Switch
                value={currentContext.inMeeting}
                onValueChange={(val) => updateContext({ inMeeting: val })}
                trackColor={{
                  false: colors.surfaceContainerHighest,
                  true: colors.signalAmber,
                }}
                thumbColor={colors.surfaceContainerLowest}
              />
            </View>
          </View>
        </View>

        {/* ── VIP Contacts ── */}
        <Text style={styles.sectionTitle}>VIP CONTACTS</Text>
        <Text style={styles.sectionSubtitle}>
          VIP senders always bypass triage → instant urgent
        </Text>
        <View style={styles.card}>
          {senders.map((sender, i) => (
            <View
              key={`${sender.name}|${sender.app}`}
              style={[
                styles.vipRow,
                i < senders.length - 1 && styles.vipRowBorder,
              ]}
            >
              <View style={styles.vipInfo}>
                <Text style={styles.vipName}>{sender.name}</Text>
                <Text style={styles.vipApp}>{sender.app}</Text>
              </View>
              <Switch
                value={vipSenders.has(sender.name)}
                onValueChange={() => toggleVip(sender.name)}
                trackColor={{
                  false: colors.surfaceContainerHighest,
                  true: colors.signalAmber,
                }}
                thumbColor={colors.surfaceContainerLowest}
              />
            </View>
          ))}
        </View>

        {/* ── Danger Zone ── */}
        <Text style={styles.sectionTitle}>DATA</Text>
        <Pressable
          onPress={handleClearFeed}
          style={({ pressed }) => [
            styles.dangerBtn,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text style={styles.dangerBtnText}>CLEAR FEED & RESET STATS</Text>
        </Pressable>

        <View style={{ height: 100 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function StatusRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.statusRow}>
      <Text style={styles.statusLabel}>{label}</Text>
      <Text style={[styles.statusValue, valueColor ? { color: valueColor } : {}]}>
        {value}
      </Text>
    </View>
  );
}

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
  title: {
    ...typography.headlineSm,
    color: colors.primary,
    letterSpacing: 2,
  },
  content: {
    paddingBottom: spacing.xxl,
  },
  sectionTitle: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  sectionSubtitle: {
    ...typography.bodyMd,
    color: colors.whisper,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: 13,
  },
  card: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.whisper30,
    padding: spacing.lg,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  statusLabel: {
    ...typography.bodyMd,
    color: colors.onSurfaceVariant,
  },
  statusValue: {
    ...typography.dataMono,
    color: colors.onSurface,
  },
  contextRow: {
    gap: spacing.sm,
  },
  contextLabel: {
    ...typography.bodyMd,
    color: colors.onSurfaceVariant,
    marginBottom: spacing.sm,
  },
  contextPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  contextPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  contextPillActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  contextPillText: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
    fontSize: 10,
  },
  contextPillTextActive: {
    color: colors.paper,
  },
  meetingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  vipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  vipRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.outlineVariant30,
  },
  vipInfo: {
    flex: 1,
  },
  vipName: {
    ...typography.bodyMd,
    color: colors.onSurface,
  },
  vipApp: {
    ...typography.dataMono,
    color: colors.onSurfaceVariant,
    marginTop: 2,
    fontSize: 11,
  },
  dangerBtn: {
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.error,
    alignItems: 'center',
  },
  dangerBtnText: {
    ...typography.labelCaps,
    color: colors.error,
  },
});
