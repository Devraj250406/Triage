/**
 * Feed Screen — Triage Home / Personal Feed (Stitch-Accurate)
 *
 * Per Stitch "Triage Home - Personal Feed":
 * - Paper/Surface background (LIGHT theme)
 * - Fixed header: sensors icon + "TRIAGE" in headline-sm, query_stats action
 * - Signal Line waveform (80px, surface-container-low bg)
 * - Notification cards (urgent elevated, quiet minimal)
 * - Context bar fixed at bottom above nav
 * - No filter pills, no stats bar on this screen
 * - Demo controls are dev-only (minimal, bottom of feed)
 */

import React, { useEffect, useMemo, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  Pressable,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppStore, TriagedNotification } from '@/src/store/appStore';
import { Priority } from '@/src/types';
import SignalLine from '@/components/triage/SignalLine';
import ContextStatusBar from '@/components/triage/ContextStatusBar';
import NotificationCard from '@/components/triage/NotificationCard';
import { SensorsIcon, QueryStatsIcon } from '@/components/triage/Icons';
import {
  colors,
  typography,
  spacing,
  radius,
  layout,
} from '@/constants/DesignTokens';

export default function FeedScreen() {
  const {
    triagedNotifications,
    currentContext,
    isProcessing,
    autoStreamActive,
    stats,
    initializeModel,
    loadDemoScenario,
    updateContext,
    startAutoStream,
    stopAutoStream,
    submitFeedback,
  } = useAppStore();

  useEffect(() => {
    initializeModel();
  }, []);

  // Check if any notification is urgent (for signal line spike)
  const hasUrgent = useMemo(() => {
    return triagedNotifications.some((item) => item.decision.priority === 'urgent');
  }, [triagedNotifications]);

  const handleFeedback = useCallback(
    (notificationId: string, priority: Priority) => {
      submitFeedback(notificationId, priority);
    },
    [submitFeedback]
  );

  const renderItem = useCallback(
    ({ item, index }: { item: TriagedNotification; index: number }) => (
      <NotificationCard
        item={item}
        index={index}
        onFeedback={handleFeedback}
      />
    ),
    [handleFeedback]
  );

  const keyExtractor = useCallback(
    (item: TriagedNotification) => item.notification.id,
    []
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* Fixed Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <SensorsIcon size={24} color={colors.primary} />
          <Text style={styles.headerTitle}>TRIAGE</Text>
        </View>
        <Pressable
          style={({ pressed }) => [styles.headerAction, pressed && { opacity: 0.6 }]}
        >
          <QueryStatsIcon size={24} color={colors.primary} />
        </Pressable>
      </View>

      {/* Signal Line */}
      <SignalLine hasUrgent={hasUrgent} />

      {/* Feed */}
      <FlatList
        data={triagedNotifications}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.feedContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          // Dev controls (minimal, at top of feed)
          <View style={styles.devControls}>
            {triagedNotifications.length === 0 && (
              <Pressable
                onPress={loadDemoScenario}
                style={({ pressed }) => [
                  styles.devBtn,
                  pressed && styles.devBtnPressed,
                ]}
              >
                <Text style={styles.devBtnText}>LOAD DEMO</Text>
              </Pressable>
            )}
            <Pressable
              onPress={autoStreamActive ? stopAutoStream : () => startAutoStream()}
              style={({ pressed }) => [
                styles.devBtn,
                autoStreamActive && styles.devBtnActive,
                pressed && styles.devBtnPressed,
              ]}
            >
              <Text style={[
                styles.devBtnText,
                autoStreamActive && styles.devBtnTextActive,
              ]}>
                {autoStreamActive ? '■ STOP' : '▶ STREAM'}
              </Text>
            </Pressable>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <SensorsIcon size={48} color={colors.onSurfaceVariant} />
            <Text style={styles.emptyTitle}>No notifications</Text>
            <Text style={styles.emptySubtitle}>
              Tap LOAD DEMO or STREAM to begin triage
            </Text>
          </View>
        }
      />

      {/* Context Bar (fixed at bottom, above tab bar) */}
      <ContextStatusBar
        activity={currentContext.activity}
        inMeeting={currentContext.inMeeting}
        timeBucket={currentContext.timeBucket}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    height: layout.headerHeight,
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant30,
    backgroundColor: colors.background,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headerTitle: {
    ...typography.headlineSm,
    color: colors.primary,
    letterSpacing: 3,
  },
  headerAction: {
    padding: spacing.sm,
  },

  // Feed
  feedContent: {
    paddingTop: spacing.lg,
    paddingBottom: layout.contextBarHeight + layout.navBarHeight + 40,
  },

  // Dev controls
  devControls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  devBtn: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  devBtnActive: {
    borderColor: colors.error,
    backgroundColor: colors.errorContainer,
  },
  devBtnPressed: {
    opacity: 0.6,
  },
  devBtnText: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
    fontSize: 10,
  },
  devBtnTextActive: {
    color: colors.error,
  },

  // Empty state
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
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

