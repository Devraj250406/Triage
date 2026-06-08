/**
 * Context Status Bar — Fixed Bottom Data Line (Stitch-Accurate)
 *
 * Per Stitch "Triage Home" screen:
 * - Fixed at bottom, above nav bar
 * - surface-container background with top border
 * - Data segments: CONTEXT: {state} | TIME: {time} | PRECISION: {level}
 * - SVG line icons + JetBrains Mono uppercase text
 * - Segments separated by 1px vertical dividers
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, typography, spacing, layout } from '../../constants/DesignTokens';
import { ActivityState, TimeBucket } from '../../src/types';
import { MeetingIcon, ScheduleIcon, PrecisionIcon, StillIcon, DrivingIcon } from './Icons';

interface ContextStatusBarProps {
  activity: ActivityState;
  inMeeting: boolean;
  timeBucket: TimeBucket;
}

const ACTIVITY_LABELS: Record<ActivityState, string> = {
  still: 'STILL',
  walking: 'WALKING',
  driving: 'DRIVING',
};

const TIME_LABELS: Record<TimeBucket, string> = {
  morning: 'MORNING',
  work_hours: 'WORK',
  evening: 'EVENING',
  late_night: 'NIGHT',
};

function ActivityIcon({ activity }: { activity: ActivityState }) {
  const iconColor = colors.onSurfaceVariant;
  switch (activity) {
    case 'driving':
      return <DrivingIcon size={14} color={iconColor} />;
    case 'still':
    case 'walking':
    default:
      return <StillIcon size={14} color={iconColor} />;
  }
}

export default function ContextStatusBar({
  activity,
  inMeeting,
  timeBucket,
}: ContextStatusBarProps) {
  const contextLabel = inMeeting ? 'MEETING' : ACTIVITY_LABELS[activity];
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return (
    <View style={styles.container}>
      <View style={styles.inner}>
        {/* Context segment */}
        <View style={styles.segment}>
          {inMeeting ? (
            <MeetingIcon size={14} color={colors.onSurfaceVariant} />
          ) : (
            <ActivityIcon activity={activity} />
          )}
          <Text style={styles.segmentText}>CONTEXT: {contextLabel}</Text>
        </View>

        {/* Divider */}
        <View style={styles.divider} />

        {/* Time segment */}
        <View style={styles.segment}>
          <ScheduleIcon size={14} color={colors.onSurfaceVariant} />
          <Text style={styles.segmentText}>TIME: {timeStr}</Text>
        </View>

        {/* Divider */}
        <View style={styles.divider} />

        {/* Precision segment */}
        <View style={styles.segment}>
          <PrecisionIcon size={14} color={colors.onSurfaceVariant} />
          <Text style={styles.segmentText}>PRECISION: HIGH</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: layout.navBarHeight,
    left: 0,
    right: 0,
    backgroundColor: colors.surfaceContainer,
    borderTopWidth: 1,
    borderTopColor: colors.outlineVariant30,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    zIndex: 40,
  },
  inner: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.lg,
  },
  segment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  segmentText: {
    ...typography.dataMono,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  divider: {
    width: 1,
    height: 12,
    backgroundColor: colors.outlineVariant30,
  },
});
