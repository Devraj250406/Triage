/**
 * Triage Design Tokens — Extracted from Stitch "Triage Signal Intelligence"
 *
 * Source: Stitch project designTheme.designMd + designTheme.namedColors
 *
 * Philosophy: "Paper and Ink" — Signal vs. Noise
 * - The Machine Voice (JetBrains Mono): system data, timestamps, tier labels
 * - The Human Voice (Inter): notification text, message previews
 * - Paper background on all browsing screens
 * - Ink background ONLY on modals/action sheets
 */

import { Dimensions, Platform } from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ─── Brand Colors (from Stitch designMd) ────────────────────────

export const colors = {
  // Core brand palette
  paper: '#E9E7E1',
  ink: '#12141C',
  whisper: '#6B7280',
  signalAmber: '#FF8A3D',
  confirmTeal: '#2DD4A7',

  // Surface hierarchy (from Stitch namedColors)
  surface: '#FBF9F3',
  surfaceBright: '#FBF9F3',
  surfaceDim: '#DCDAD4',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#F6F3ED',
  surfaceContainer: '#F0EEE8',
  surfaceContainerHigh: '#EAE8E2',
  surfaceContainerHighest: '#E4E2DC',
  surfaceVariant: '#E4E2DC',

  // Text / on-surface
  onSurface: '#1B1C18',
  onSurfaceVariant: '#46464B',
  onBackground: '#1B1C18',

  // Primary (Ink-based)
  primary: '#000000',
  onPrimary: '#FFFFFF',
  primaryContainer: '#191B23',
  onPrimaryContainer: '#82838E',

  // Secondary (Amber-based)
  secondary: '#9A4600',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#FE893C',
  onSecondaryContainer: '#672C00',

  // Tertiary (Teal-based)
  tertiary: '#000000',
  tertiaryContainer: '#002117',
  onTertiaryContainer: '#009674',

  // Borders / outlines
  outline: '#77767C',
  outlineVariant: '#C7C6CC',

  // Inverse
  inverseSurface: '#30312D',
  inverseOnSurface: '#F3F1EA',

  // Error
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#93000A',

  // Semantic shorthand aliases
  background: '#FBF9F3',
  textPrimary: '#1B1C18',
  textSecondary: '#46464B',

  // Computed opacity helpers
  whisper30: 'rgba(107, 114, 128, 0.3)',
  inkShadow10: 'rgba(17, 24, 39, 0.1)',
  outlineVariant30: 'rgba(199, 198, 204, 0.3)',
} as const;

// ─── Typography (from Stitch designTheme.typography) ────────────

export const fontFamilies = {
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
  monoSemiBold: 'JetBrainsMono_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
} as const;

export const typography = {
  // Display Numeral — hero data points
  displayNumeral: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: Platform.OS === 'web' ? 48 : 32, // mobile scales down per spec
    fontWeight: '500' as const,
    lineHeight: Platform.OS === 'web' ? 48 : 32,
    letterSpacing: -0.96, // -0.02em at 48px
  },

  // Headline SM — section headers, sender names
  headlineSm: {
    fontFamily: fontFamilies.monoSemiBold,
    fontSize: 18,
    fontWeight: '600' as const,
    lineHeight: 24,
  },

  // Body LG — primary notification content
  bodyLg: {
    fontFamily: fontFamilies.body,
    fontSize: 18,
    fontWeight: '400' as const,
    lineHeight: 28,
  },

  // Body MD — notification preview text
  bodyMd: {
    fontFamily: fontFamilies.body,
    fontSize: 15,
    fontWeight: '400' as const,
    lineHeight: 22,
  },

  // Label Caps — tier tags, nav labels (THE MACHINE VOICE)
  labelCaps: {
    fontFamily: fontFamilies.monoBold,
    fontSize: 11,
    fontWeight: '700' as const,
    lineHeight: 16,
    letterSpacing: 0.88, // 0.08em at 11px
    textTransform: 'uppercase' as const,
  },

  // Data Mono — timestamps, confidence scores, metadata
  dataMono: {
    fontFamily: fontFamilies.mono,
    fontSize: 13,
    fontWeight: '400' as const,
    lineHeight: 18,
  },
} as const;

// ─── Spacing (4px base unit) ────────────────────────────────────

export const spacing = {
  unit: 4,       // base unit
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,        // margin-mobile / gutter
  xl: 24,
  xxl: 32,       // margin-desktop
} as const;

// ─── Border Radius (from Stitch — very small!) ──────────────────

export const radius = {
  sm: 2,         // 0.125rem — DEFAULT, tags
  md: 4,         // 0.25rem — cards, buttons (lg in Stitch)
  lg: 8,         // 0.5rem — xl in Stitch
  full: 9999,    // pills
} as const;

// ─── Shadows (from Stitch designMd) ─────────────────────────────
// "Only urgent cards get shadow. All others use border separation."

export const shadows = {
  urgent: {
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 8,
  },
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
} as const;

// ─── Layout ─────────────────────────────────────────────────────

export const layout = {
  screenWidth: SCREEN_WIDTH,
  marginMobile: 16,
  marginDesktop: 32,
  gutter: 16,
  signalLineHeight: 80,
  headerHeight: 56,
  navBarHeight: 64,
  contextBarHeight: 36,
  containerMax: 1120,
} as const;

// ─── Animation (from Stitch: 150ms-200ms linear fades) ──────────
// "Avoid bounces, springs, or playful easing."

export const animation = {
  fast: 150,
  normal: 200,
  slow: 300,
} as const;

// ─── Tier Tag Config ────────────────────────────────────────────

export const TIER_LABELS: Record<string, string> = {
  tier0_model: 'TIER 0 · ON-DEVICE',
  rule: 'TIER 1 · RULE',
  feedback_prior: 'TIER 2 · LEARNED',
  llm: 'TIER 3 · REASONED',
};

export function getTierTagStyle(decidedBy: string, isUrgent: boolean) {
  if (isUrgent) {
    // Urgent tier tag: bg-ink text-paper
    return {
      backgroundColor: colors.ink,
      textColor: colors.paper,
    };
  }
  // Quiet tier tag: bg-surface-variant text-on-surface-variant
  return {
    backgroundColor: colors.surfaceVariant,
    textColor: colors.onSurfaceVariant,
  };
}

// ─── Priority Helpers ───────────────────────────────────────────

export type Priority = 'urgent' | 'batch' | 'silence';

export function isUrgentCard(priority: Priority): boolean {
  return priority === 'urgent';
}
