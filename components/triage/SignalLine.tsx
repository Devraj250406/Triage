/**
 * Signal Line — Event-Reactive Animated Waveform (Stitch-Accurate)
 *
 * Behavior:
 * - Default: ambient low-amplitude whisper jitter (barely visible)
 * - On urgent notification: spike to amber, high amplitude, then decay
 * - Spike triggers when hasUrgent changes from false → true
 * - After spike, decays back to calm over ~2 seconds
 *
 * Visual:
 * - Background: surface-container-low (#F6F3ED) with bottom border
 * - Base stroke: Whisper (#6B7280), thin (1.5px)
 * - Spike stroke: Signal Amber (#FF8A3D) at spike point
 * - Height: 80px
 */

import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
  withSequence,
  withDelay,
  Easing,
  cancelAnimation,
  interpolate,
} from 'react-native-reanimated';
import { colors, layout } from '../../constants/DesignTokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface SignalLineProps {
  hasUrgent?: boolean;
  width?: number;
  height?: number;
}

export default function SignalLine({
  hasUrgent = false,
  width = layout.screenWidth,
  height = layout.signalLineHeight,
}: SignalLineProps) {
  const phase = useSharedValue(0);
  const spikeIntensity = useSharedValue(0);
  const wasUrgent = useRef(false);

  // Continuous ambient phase animation
  useEffect(() => {
    cancelAnimation(phase);
    phase.value = 0;
    phase.value = withRepeat(
      withTiming(2 * Math.PI, {
        duration: 4000,
        easing: Easing.linear,
      }),
      -1,
      false
    );
    return () => cancelAnimation(phase);
  }, []);

  // Reactive spike: fire when hasUrgent transitions false → true
  useEffect(() => {
    if (hasUrgent && !wasUrgent.current) {
      // SPIKE! — ramp up fast, then decay slowly
      cancelAnimation(spikeIntensity);
      spikeIntensity.value = 0;
      spikeIntensity.value = withSequence(
        // Ramp to full intensity in 200ms
        withTiming(1.0, { duration: 200, easing: Easing.out(Easing.cubic) }),
        // Hold for 800ms
        withDelay(800,
          // Decay to residual glow over 2s
          withTiming(0.15, { duration: 2000, easing: Easing.inOut(Easing.cubic) })
        ),
      );
    } else if (!hasUrgent && wasUrgent.current) {
      // Urgent cleared — decay to zero
      cancelAnimation(spikeIntensity);
      spikeIntensity.value = withTiming(0, {
        duration: 1500,
        easing: Easing.inOut(Easing.cubic),
      });
    }
    wasUrgent.current = hasUrgent;
  }, [hasUrgent]);

  const midY = height / 2;
  const points = 80;

  const animatedProps = useAnimatedProps(() => {
    const segments: string[] = [];
    const step = width / points;

    // Spike position (correlates with where the top card is)
    const spikePos = 0.2;
    const spikeWidth = 0.06;
    const intensity = spikeIntensity.value;

    for (let i = 0; i <= points; i++) {
      const x = i * step;
      const normalizedX = i / points;

      // Base ambient jitter — very subtle when no spike
      const ambientScale = 0.015 + intensity * 0.01;
      const baseFlicker =
        (Math.sin(normalizedX * 15 * Math.PI + phase.value * 1.5) * 0.5 +
         Math.sin(normalizedX * 23 * Math.PI + phase.value * 0.7) * 0.3 +
         Math.sin(normalizedX * 37 * Math.PI + phase.value * 2.3) * 0.2) * ambientScale;

      // Spike gaussian — only when spikeIntensity > 0
      const spikeMask = intensity > 0.01
        ? Math.exp(-Math.pow(normalizedX - spikePos, 2) / (2 * Math.pow(spikeWidth, 2)))
        : 0;

      // Spike height modulated by intensity and a rapid pulse
      const pulse = 1 + 0.15 * Math.sin(phase.value * 6) * intensity;
      const spikeHeight = 0.4 * spikeMask * intensity * pulse;

      const lineY = midY - (baseFlicker + spikeHeight) * height;

      // Edge fade for organic feel
      const edgeFade = Math.sin(normalizedX * Math.PI);
      const fadedY = midY + (lineY - midY) * edgeFade;

      if (i === 0) {
        segments.push(`M ${x} ${fadedY}`);
      } else {
        segments.push(`L ${x} ${fadedY}`);
      }
    }

    return { d: segments.join(' ') };
  });

  // Interpolate stroke color between whisper (0) and amber (1) based on intensity
  const strokeOpacity = spikeIntensity.value;

  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="lineGradCalm" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.whisper} stopOpacity="0" />
            <Stop offset="0.15" stopColor={colors.whisper} stopOpacity="0.4" />
            <Stop offset="0.5" stopColor={colors.whisper} stopOpacity="0.6" />
            <Stop offset="0.85" stopColor={colors.whisper} stopOpacity="0.4" />
            <Stop offset="1" stopColor={colors.whisper} stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id="lineGradSpike" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.whisper} stopOpacity="0" />
            <Stop offset="0.1" stopColor={colors.whisper} stopOpacity="0.5" />
            <Stop offset="0.2" stopColor={colors.signalAmber} stopOpacity="1" />
            <Stop offset="0.35" stopColor={colors.signalAmber} stopOpacity="0.8" />
            <Stop offset="0.5" stopColor={colors.whisper} stopOpacity="0.5" />
            <Stop offset="1" stopColor={colors.whisper} stopOpacity="0" />
          </LinearGradient>
        </Defs>

        {/* Base calm line — always visible */}
        <AnimatedPath
          animatedProps={animatedProps}
          fill="none"
          stroke="url(#lineGradCalm)"
          strokeWidth={1.5}
          strokeLinecap="round"
        />

        {/* Spike overlay — only visible during spike (opacity driven by intensity) */}
        {hasUrgent && (
          <AnimatedPath
            animatedProps={animatedProps}
            fill="none"
            stroke="url(#lineGradSpike)"
            strokeWidth={2}
            strokeLinecap="round"
            opacity={0.8}
          />
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surfaceContainerLow,
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant30,
    overflow: 'hidden',
  },
});
