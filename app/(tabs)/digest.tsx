/**
 * Digest Screen — Batched Notification Delivery
 *
 * Shows batch/silence notifications grouped by time window with
 * delivery countdown. Per Stitch light theme.
 *
 * Logic:
 * - Filters triagedNotifications for priority=batch|silence
 * - Groups by source app
 * - Shows countdown to next digest delivery
 * - "Deliver Now" button to mark current batch as delivered
 */

import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  SectionList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppStore, TriagedNotification } from '@/src/store/appStore';
import {
  colors,
  typography,
  spacing,
  radius,
  layout,
  TIER_LABELS,
  getTierTagStyle,
} from '@/constants/DesignTokens';
import { DigestIcon, ScheduleIcon } from '@/components/triage/Icons';

interface DigestGroup {
  title: string;
  data: TriagedNotification[];
  count: number;
}

export default function DigestScreen() {
  const {
    triagedNotifications,
    digestIntervalMinutes,
    lastDigestDelivery,
    deliverDigest,
  } = useAppStore();

  // Countdown timer
  const [countdown, setCountdown] = useState('');

  useEffect(() => {
    const tick = () => {
      if (!lastDigestDelivery) {
        setCountdown('FIRST DELIVERY PENDING');
        return;
      }
      const lastDelivery = new Date(lastDigestDelivery).getTime();
      const nextDelivery = lastDelivery + digestIntervalMinutes * 60 * 1000;
      const remaining = nextDelivery - Date.now();

      if (remaining <= 0) {
        setCountdown('DELIVERY READY');
        return;
      }

      const mins = Math.floor(remaining / 60000);
      const secs = Math.floor((remaining % 60000) / 1000);
      setCountdown(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [lastDigestDelivery, digestIntervalMinutes]);

  // Filter for batch + silence notifications (the "digest" pile)
  // If we have a lastDigestDelivery, only show notifications AFTER that time
  const digestItems = useMemo(() => {
    return triagedNotifications.filter((item) => {
      const isBatchOrSilence =
        item.decision.priority === 'batch' || item.decision.priority === 'silence';
      if (!isBatchOrSilence) return false;

      // If delivered before, only show new ones since last delivery
      if (lastDigestDelivery) {
        const itemTime = new Date(item.notification.createdAt).getTime();
        const deliveryTime = new Date(lastDigestDelivery).getTime();
        return itemTime > deliveryTime;
      }
      return true;
    });
  }, [triagedNotifications, lastDigestDelivery]);

  // Group by source app
  const sections: DigestGroup[] = useMemo(() => {
    const groups = new Map<string, TriagedNotification[]>();
    for (const item of digestItems) {
      const app = item.notification.sourceApp;
      const key = app.charAt(0).toUpperCase() + app.slice(1);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(item);
    }
    return Array.from(groups.entries()).map(([title, data]) => ({
      title,
      data,
      count: data.length,
    }));
  }, [digestItems]);

  // Delivered items (items before last delivery)
  const deliveredCount = useMemo(() => {
    if (!lastDigestDelivery) return 0;
    const deliveryTime = new Date(lastDigestDelivery).getTime();
    return triagedNotifications.filter((item) => {
      const isBatch =
        item.decision.priority === 'batch' || item.decision.priority === 'silence';
      const itemTime = new Date(item.notification.createdAt).getTime();
      return isBatch && itemTime <= deliveryTime;
    }).length;
  }, [triagedNotifications, lastDigestDelivery]);

  const handleDeliverNow = useCallback(() => {
    deliverDigest();
  }, [deliverDigest]);

  const renderDigestItem = useCallback(
    ({ item }: { item: TriagedNotification }) => {
      const tierTag = getTierTagStyle(item.decision.decidedBy, false);
      const tierLabel = TIER_LABELS[item.decision.decidedBy] ?? item.decision.decidedBy;
      const time = formatTime(item.notification.createdAt);

      return (
        <View style={styles.digestCard}>
          <View style={styles.digestMeta}>
            <View style={[styles.tierTag, { backgroundColor: tierTag.backgroundColor }]}>
              <Text style={[styles.tierTagText, { color: tierTag.textColor }]}>
                {tierLabel}
              </Text>
            </View>
            <Text style={styles.timestamp}>{time}</Text>
          </View>
          <Text style={styles.digestPreview} numberOfLines={2}>
            {item.notification.sender} — {item.notification.previewText}
          </Text>
        </View>
      );
    },
    []
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>DIGEST</Text>
      </View>

      {/* Countdown Banner */}
      <View style={styles.countdownBanner}>
        <View style={styles.countdownLeft}>
          <ScheduleIcon size={16} color={colors.onSurfaceVariant} />
          <Text style={styles.countdownLabel}>NEXT DELIVERY</Text>
        </View>
        <Text style={styles.countdownValue}>{countdown}</Text>
      </View>

      {/* Stats Row */}
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{digestItems.length}</Text>
          <Text style={styles.statLabel}>PENDING</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{sections.length}</Text>
          <Text style={styles.statLabel}>SOURCES</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{deliveredCount}</Text>
          <Text style={styles.statLabel}>DELIVERED</Text>
        </View>
      </View>

      {/* Deliver Now */}
      {digestItems.length > 0 && (
        <Pressable
          onPress={handleDeliverNow}
          style={({ pressed }) => [
            styles.deliverBtn,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text style={styles.deliverBtnText}>
            DELIVER NOW ({digestItems.length})
          </Text>
        </Pressable>
      )}

      {/* Grouped List */}
      {sections.length > 0 ? (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.notification.id}
          renderItem={renderDigestItem}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <Text style={styles.sectionCount}>{section.count}</Text>
            </View>
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
        />
      ) : (
        <View style={styles.emptyState}>
          <DigestIcon size={48} color={colors.onSurfaceVariant} />
          <Text style={styles.emptyTitle}>Digest Empty</Text>
          <Text style={styles.emptySubtitle}>
            {lastDigestDelivery
              ? 'All batched notifications have been delivered'
              : 'Batch & silenced notifications will appear here'}
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}

function formatTime(isoString: string): string {
  const d = new Date(isoString);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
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

  // Countdown
  countdownBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceContainerLow,
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant30,
  },
  countdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  countdownLabel: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
    fontSize: 10,
  },
  countdownValue: {
    ...typography.dataMono,
    color: colors.primary,
    fontSize: 15,
  },

  // Stats
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    gap: spacing.xl,
  },
  statItem: {
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    ...typography.displayNumeral,
    color: colors.primary,
    fontSize: 28,
    lineHeight: 28,
  },
  statLabel: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
    fontSize: 9,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.outlineVariant30,
  },

  // Deliver button
  deliverBtn: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.ink,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  deliverBtnText: {
    ...typography.labelCaps,
    color: colors.paper,
    fontSize: 11,
  },

  // Sections
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  sectionTitle: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
  },
  sectionCount: {
    ...typography.dataMono,
    color: colors.whisper,
    fontSize: 11,
  },
  listContent: {
    paddingBottom: 120,
  },

  // Digest Card
  digestCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.unit,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.whisper30,
    padding: spacing.md,
  },
  digestMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  tierTag: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  tierTagText: {
    ...typography.labelCaps,
    fontSize: 9,
    lineHeight: 9,
  },
  timestamp: {
    ...typography.dataMono,
    color: colors.onSurfaceVariant,
    fontSize: 11,
  },
  digestPreview: {
    ...typography.bodyMd,
    fontSize: 14,
    lineHeight: 20,
    color: colors.onSurfaceVariant,
  },

  // Empty
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 80,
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
