/**
 * Activity Detector — Context Engine
 *
 * Pure functions for GPS-based activity detection with debounce.
 * No side effects, no device APIs — those are handled by the store layer.
 *
 * Thresholds (from spec §7.1):
 *   < 1.5 mph sustained 2+ min  → still
 *   1.5–6 mph                   → walking
 *   > 15 mph                    → driving
 *   6–15 mph                    → ambiguous, hold previous state
 *
 * Debounce: require N consecutive consistent readings before flipping state.
 */

import { ActivityState, DebouncerState, GpsReading } from '../types';

// ─── Constants ────────────────────────────────────────────────────

const EARTH_RADIUS_MILES = 3958.8;
const STILL_THRESHOLD_MPH = 1.5;
const WALKING_UPPER_MPH = 6;
const DRIVING_THRESHOLD_MPH = 15;
const DEFAULT_REQUIRED_CONSECUTIVE = 3;

// ─── Speed Computation ───────────────────────────────────────────

/**
 * Compute the Haversine distance between two GPS coordinates in miles.
 */
export function haversineDistanceMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_MILES * c;
}

/**
 * Compute speed in mph from two GPS readings.
 *
 * @param lat1 - Latitude of first reading
 * @param lon1 - Longitude of first reading
 * @param lat2 - Latitude of second reading
 * @param lon2 - Longitude of second reading
 * @param deltaMs - Time difference in milliseconds between readings
 * @returns Speed in miles per hour. Returns 0 if deltaMs <= 0.
 */
export function computeSpeedMph(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  deltaMs: number
): number {
  if (deltaMs <= 0) return 0;

  const distanceMiles = haversineDistanceMiles(lat1, lon1, lat2, lon2);
  const hours = deltaMs / (1000 * 60 * 60);

  return distanceMiles / hours;
}

/**
 * Compute speed from two GpsReading objects.
 */
export function computeSpeedFromReadings(
  prev: GpsReading,
  curr: GpsReading
): number {
  return computeSpeedMph(
    prev.latitude,
    prev.longitude,
    curr.latitude,
    curr.longitude,
    curr.timestampMs - prev.timestampMs
  );
}

// ─── Activity Classification ─────────────────────────────────────

/**
 * Classify a raw speed into an activity state.
 *
 * The 6–15 mph range is ambiguous (could be cycling, slow traffic, etc.)
 * and returns null to signal "hold previous state."
 */
export function classifyActivity(speedMph: number): ActivityState | null {
  if (speedMph < STILL_THRESHOLD_MPH) return 'still';
  if (speedMph <= WALKING_UPPER_MPH) return 'walking';
  if (speedMph >= DRIVING_THRESHOLD_MPH) return 'driving';

  // Ambiguous zone: 6–15 mph
  return null;
}

// ─── Debouncer ────────────────────────────────────────────────────

/**
 * Creates a new debouncer state with the given initial activity.
 */
export function createDebouncerState(
  initialActivity: ActivityState = 'still'
): DebouncerState {
  return {
    currentActivity: initialActivity,
    pendingActivity: null,
    consecutiveCount: 0,
  };
}

/**
 * Process a new activity reading through the debouncer.
 *
 * Rules:
 * - If the raw classification is null (ambiguous), hold current state.
 * - If the raw classification matches current state, reset pending counter.
 * - If the raw classification differs, increment consecutive counter for
 *   that pending state.
 * - Only flip to a new state once N consecutive consistent readings
 *   are reached.
 *
 * Returns a new DebouncerState (immutable).
 *
 * @param state - Current debouncer state
 * @param rawClassification - Output of classifyActivity (null = ambiguous)
 * @param requiredConsecutive - Number of consistent readings before flip (default 3)
 */
export function processReading(
  state: DebouncerState,
  rawClassification: ActivityState | null,
  requiredConsecutive: number = DEFAULT_REQUIRED_CONSECUTIVE
): DebouncerState {
  // Ambiguous reading: hold current state, don't reset pending
  if (rawClassification === null) {
    return { ...state };
  }

  // Reading matches current confirmed state: clear pending
  if (rawClassification === state.currentActivity) {
    return {
      ...state,
      pendingActivity: null,
      consecutiveCount: 0,
    };
  }

  // Reading matches a pending different state: increment counter
  if (rawClassification === state.pendingActivity) {
    const newCount = state.consecutiveCount + 1;

    if (newCount >= requiredConsecutive) {
      // Flip to new state
      return {
        currentActivity: rawClassification,
        pendingActivity: null,
        consecutiveCount: 0,
      };
    }

    return {
      ...state,
      consecutiveCount: newCount,
    };
  }

  // Reading is a new candidate entirely: start tracking it
  return {
    ...state,
    pendingActivity: rawClassification,
    consecutiveCount: 1,
  };
}

// ─── Convenience: Stateful Debouncer ──────────────────────────────

/**
 * Creates a stateful activity debouncer closure.
 * This wraps the pure functions above for ergonomic usage in the store layer.
 *
 * @param requiredConsecutive - Number of consistent readings before state flip
 * @param initialActivity - Starting activity state
 */
export function createActivityDebouncer(
  requiredConsecutive: number = DEFAULT_REQUIRED_CONSECUTIVE,
  initialActivity: ActivityState = 'still'
) {
  let state = createDebouncerState(initialActivity);

  return {
    /**
     * Feed a new speed reading and get the current debounced activity.
     */
    update(speedMph: number): ActivityState {
      const raw = classifyActivity(speedMph);
      state = processReading(state, raw, requiredConsecutive);
      return state.currentActivity;
    },

    /**
     * Get the current debounced activity without feeding a new reading.
     */
    getCurrent(): ActivityState {
      return state.currentActivity;
    },

    /**
     * Get the full internal state (for testing/debugging).
     */
    getState(): DebouncerState {
      return { ...state };
    },

    /**
     * Reset the debouncer to a specific state.
     */
    reset(activity: ActivityState = 'still'): void {
      state = createDebouncerState(activity);
    },
  };
}
