/**
 * Triage Icons — Inline SVG Line Glyphs
 *
 * Recreated from the Material Symbols Outlined icons used in the
 * Stitch design (sensors, meeting_room, schedule, home_max, etc.)
 * as thin-stroke geometric SVGs matching the Stitch style:
 * - Stroke weight: 1.5-2px
 * - No fill (except active states)
 * - Geometric, minimal
 */

import React from 'react';
import Svg, { Path, Circle, Rect, Line, G } from 'react-native-svg';
import { colors } from '../../constants/DesignTokens';

interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  fill?: boolean;
}

const defaults = {
  size: 24,
  color: colors.onSurfaceVariant,
  strokeWidth: 1.5,
};

/**
 * Sensors — the Triage logomark (radio pulse icon)
 * Used in header and empty states
 */
export function SensorsIcon({
  size = defaults.size,
  color = colors.primary,
  strokeWidth = defaults.strokeWidth,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Center dot */}
      <Circle cx="12" cy="12" r="2" fill={color} />
      {/* Inner arc left */}
      <Path
        d="M8.5 8.5C7.3 9.7 6.5 11.3 6.5 12c0 .7.8 2.3 2 3.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        fill="none"
      />
      {/* Inner arc right */}
      <Path
        d="M15.5 8.5c1.2 1.2 2 2.8 2 3.5 0 .7-.8 2.3-2 3.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        fill="none"
      />
      {/* Outer arc left */}
      <Path
        d="M5.5 5.5C3.5 7.5 2.5 9.6 2.5 12c0 2.4 1 4.5 3 6.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        fill="none"
      />
      {/* Outer arc right */}
      <Path
        d="M18.5 5.5c2 2 3 4.1 3 6.5 0 2.4-1 4.5-3 6.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

/**
 * Home — simplified house icon
 * Used in bottom nav (HOME tab)
 */
export function HomeIcon({
  size = defaults.size,
  color = defaults.color,
  fill = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 10L12 4L20 10V19C20 19.55 19.55 20 19 20H5C4.45 20 4 19.55 4 19V10Z"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={fill ? color : 'none'}
      />
      <Path
        d="M9 20V14H15V20"
        stroke={fill ? (color === colors.primary ? colors.surface : color) : color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

/**
 * Layers — stacked cards icon
 * Used in bottom nav (DIGEST tab)
 */
export function DigestIcon({
  size = defaults.size,
  color = defaults.color,
  fill = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="4" y="8" width="16" height="12" rx="1.5"
        stroke={color}
        strokeWidth={1.5}
        fill={fill ? color : 'none'}
      />
      <Path
        d="M6 8V6C6 5.45 6.45 5 7 5H17C17.55 5 18 5.45 18 6V8"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M8 5V3.5C8 3.22 8.22 3 8.5 3H15.5C15.78 3 16 3.22 16 3.5V5"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

/**
 * History — clock with arrow icon
 * Used in bottom nav (HISTORY tab)
 */
export function HistoryIcon({
  size = defaults.size,
  color = defaults.color,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx="12" cy="12" r="9"
        stroke={color}
        strokeWidth={1.5}
        fill="none"
      />
      <Path
        d="M12 7V12L15 15"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

/**
 * Settings — gear/component icon
 * Used in bottom nav (SETTINGS tab)
 */
export function SettingsIcon({
  size = defaults.size,
  color = defaults.color,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={1.5} fill="none" />
      <Path
        d="M12 2V5M12 19V22M4.93 4.93L7.05 7.05M16.95 16.95L19.07 19.07M2 12H5M19 12H22M4.93 19.07L7.05 16.95M16.95 7.05L19.07 4.93"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

/**
 * Meeting Room — door icon
 * Used in context bar for meeting state
 */
export function MeetingIcon({
  size = 14,
  color = defaults.color,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="4" y="2" width="16" height="20" rx="1"
        stroke={color}
        strokeWidth={1.5}
        fill="none"
      />
      <Circle cx="15" cy="12" r="1.5" fill={color} />
    </Svg>
  );
}

/**
 * Schedule — clock icon
 * Used in context bar for time display
 */
export function ScheduleIcon({
  size = 14,
  color = defaults.color,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={1.5} fill="none" />
      <Path
        d="M12 6V12L16 14"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

/**
 * Biotech / Precision — crosshair icon
 * Used in context bar for precision indicator
 */
export function PrecisionIcon({
  size = 14,
  color = defaults.color,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="8" stroke={color} strokeWidth={1.5} fill="none" />
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={1.5} fill="none" />
      <Line x1="12" y1="2" x2="12" y2="5" stroke={color} strokeWidth={1.5} />
      <Line x1="12" y1="19" x2="12" y2="22" stroke={color} strokeWidth={1.5} />
      <Line x1="2" y1="12" x2="5" y2="12" stroke={color} strokeWidth={1.5} />
      <Line x1="19" y1="12" x2="22" y2="12" stroke={color} strokeWidth={1.5} />
    </Svg>
  );
}

/**
 * Still — person standing icon
 * Used in context bar for activity state
 */
export function StillIcon({
  size = 14,
  color = defaults.color,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="5" r="2.5" stroke={color} strokeWidth={1.5} fill="none" />
      <Path
        d="M12 9V16M12 16L9 22M12 16L15 22M8 12H16"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

/**
 * Driving — car icon
 * Used in context bar for driving state
 */
export function DrivingIcon({
  size = 14,
  color = defaults.color,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 17H19V12L17 6H7L5 12V17Z"
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
        fill="none"
      />
      <Circle cx="7.5" cy="17" r="1.5" fill={color} />
      <Circle cx="16.5" cy="17" r="1.5" fill={color} />
      <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth={1.5} />
    </Svg>
  );
}

/**
 * QueryStats — chart icon for header action
 */
export function QueryStatsIcon({
  size = defaults.size,
  color = defaults.color,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 17L8 12L12 16L17 9L21 13"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Path
        d="M17 9H21V13"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
