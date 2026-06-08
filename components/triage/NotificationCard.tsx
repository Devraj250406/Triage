/**
 * Notification Card — Feed Item (Stitch-Accurate)
 *
 * Two variants per Stitch design:
 * - URGENT: Paper bg, 4px amber left border, ambient shadow, ink tier tag
 * - QUIET: Paper bg, 1px Whisper/30 border, no shadow, surface-variant tier tag
 *
 * Typography:
 * - Tier tag: label-caps (JetBrains Mono 11px/700, uppercase, 0.08em)
 * - Sender: headline-sm (JetBrains Mono 18px/600)
 * - Preview: body-md (Inter 15px/400)
 * - Timestamp: data-mono (JetBrains Mono 13px/400)
 */

import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  SlideInRight,
} from 'react-native-reanimated';
import {
  colors,
  typography,
  spacing,
  radius,
  shadows,
  TIER_LABELS,
  getTierTagStyle,
  isUrgentCard,
} from '../../constants/DesignTokens';
import { TriagedNotification } from '../../src/store/appStore';
import { Priority } from '../../src/types';

interface NotificationCardProps {
  item: TriagedNotification;
  index: number;
  onFeedback?: (notificationId: string, priority: Priority) => void;
}

export default function NotificationCard({
  item,
  index,
  onFeedback,
}: NotificationCardProps) {
  const { notification, decision, feedback } = item;
  const [expanded, setExpanded] = useState(false);
  const urgent = isUrgentCard(decision.priority);
  const corrected = feedback && feedback !== decision.priority;

  // Format time as absolute (HH:MM) per Stitch
  const timestamp = formatTime(notification.createdAt);

  // Tier tag styling
  const tierTag = getTierTagStyle(decision.decidedBy, urgent);
  const tierLabel = TIER_LABELS[decision.decidedBy] ?? decision.decidedBy;
  const confidenceStr = decision.confidence !== null
    ? ` (${(decision.confidence * 100).toFixed(0)}%)`
    : '';

  // Sender display: "SourceApp · Sender" per Stitch
  const senderLine = `${notification.sourceApp} · ${notification.sender}`;

  return (
    <Animated.View
      entering={SlideInRight.delay(index * 50).duration(300).easing(Easing.out(Easing.cubic))}
      style={[
        styles.container,
        urgent ? styles.urgentContainer : styles.quietContainer,
        urgent ? shadows.urgent : shadows.none,
      ]}
    >
      <Pressable
        onPress={() => setExpanded(!expanded)}
        style={styles.pressable}
      >
        {/* Metadata Row */}
        <View style={styles.metaRow}>
          <View style={[
            styles.tierTag,
            { backgroundColor: tierTag.backgroundColor },
          ]}>
            <Text style={[
              styles.tierTagText,
              { color: tierTag.textColor },
            ]}>
              {tierLabel}{confidenceStr}
            </Text>
          </View>
          <Text style={styles.timestamp}>{timestamp}</Text>
        </View>

        {/* Content */}
        <View style={styles.contentBlock}>
          {urgent ? (
            <>
              <Text style={styles.senderUrgent}>{senderLine}</Text>
              <Text
                style={styles.previewUrgent}
                numberOfLines={expanded ? undefined : 2}
              >
                {notification.previewText}
              </Text>
            </>
          ) : (
            <Text
              style={styles.previewQuiet}
              numberOfLines={expanded ? undefined : 2}
            >
              {`${notification.sourceApp} · ${notification.sender} — ${notification.previewText}`}
            </Text>
          )}
        </View>

        {/* Corrected indicator */}
        {corrected && (
          <Text style={styles.correctedText}>✓ corrected → {feedback}</Text>
        )}

        {/* Expanded reasoning */}
        {expanded && (
          <Animated.View entering={FadeIn.duration(150)} style={styles.reasoningBlock}>
            <Text style={styles.reasoningLabel}>REASONING</Text>
            <Text style={styles.reasoningText}>{decision.reasoning}</Text>
          </Animated.View>
        )}

        {/* Feedback controls (only when expanded + no prior feedback) */}
        {expanded && !feedback && onFeedback && (
          <Animated.View entering={FadeIn.delay(50).duration(150)} style={styles.feedbackRow}>
            <Text style={styles.feedbackLabel}>CORRECT TO:</Text>
            {(['urgent', 'batch', 'silence'] as Priority[])
              .filter((p) => p !== decision.priority)
              .map((p) => (
                <Pressable
                  key={p}
                  onPress={() => onFeedback(notification.id, p)}
                  style={({ pressed }) => [
                    styles.feedbackBtn,
                    pressed && styles.feedbackBtnPressed,
                  ]}
                >
                  <Text style={styles.feedbackBtnText}>
                    {p.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}

// ─── Helpers ────────────────────────────────────────────────────

function formatTime(isoString: string): string {
  const d = new Date(isoString);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ─── Styles ─────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.unit,
    overflow: 'hidden',
  },
  urgentContainer: {
    borderWidth: 1,
    borderColor: colors.whisper30,
    borderLeftWidth: 4,
    borderLeftColor: colors.signalAmber,
  },
  quietContainer: {
    borderWidth: 1,
    borderColor: colors.whisper30,
  },
  pressable: {
    padding: spacing.lg,
  },

  // Meta row
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  tierTag: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  tierTagText: {
    ...typography.labelCaps,
    fontSize: 10,
    lineHeight: 10,
  },
  timestamp: {
    ...typography.dataMono,
    color: colors.onSurfaceVariant,
  },

  // Content
  contentBlock: {
    // no extra spacing needed
  },
  senderUrgent: {
    ...typography.headlineSm,
    color: colors.primary,
    marginBottom: 4,
  },
  previewUrgent: {
    ...typography.bodyMd,
    color: colors.onSurface,
  },
  previewQuiet: {
    ...typography.bodyMd,
    fontSize: 14,
    lineHeight: 20,
    color: colors.onSurfaceVariant,
  },

  // Corrected
  correctedText: {
    ...typography.dataMono,
    color: colors.confirmTeal,
    marginTop: spacing.sm,
    fontSize: 11,
  },

  // Reasoning
  reasoningBlock: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.outlineVariant30,
  },
  reasoningLabel: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
    marginBottom: spacing.xs,
    fontSize: 10,
  },
  reasoningText: {
    ...typography.bodyMd,
    color: colors.onSurfaceVariant,
    fontStyle: 'italic',
    fontSize: 13,
  },

  // Feedback
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  feedbackLabel: {
    ...typography.labelCaps,
    color: colors.onSurfaceVariant,
    fontSize: 10,
  },
  feedbackBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  feedbackBtnPressed: {
    opacity: 0.6,
  },
  feedbackBtnText: {
    ...typography.labelCaps,
    color: colors.ink,
    fontSize: 10,
  },
});
