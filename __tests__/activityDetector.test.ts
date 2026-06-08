/**
 * Activity Detector — Tests
 *
 * Covers:
 * - Haversine distance accuracy
 * - Speed computation
 * - Classification thresholds (boundary values at 1.5, 6, 15 mph)
 * - Ambiguous zone returns null
 * - Debouncer: requires N consecutive readings, holds state during ambiguous zone,
 *   doesn't flap on single outlier, resets pending on matching reading
 * - Stateful debouncer wrapper
 */

import {
  haversineDistanceMiles,
  computeSpeedMph,
  computeSpeedFromReadings,
  classifyActivity,
  createDebouncerState,
  processReading,
  createActivityDebouncer,
} from '../src/context-engine/activityDetector';

// ─── Haversine Distance ──────────────────────────────────────────

describe('haversineDistanceMiles', () => {
  it('returns 0 for identical coordinates', () => {
    expect(haversineDistanceMiles(40.7128, -74.006, 40.7128, -74.006)).toBe(0);
  });

  it('computes distance between NYC and LA approximately correctly', () => {
    // NYC (40.7128, -74.0060) to LA (34.0522, -118.2437) ≈ 2,451 miles
    const distance = haversineDistanceMiles(
      40.7128,
      -74.006,
      34.0522,
      -118.2437
    );
    expect(distance).toBeGreaterThan(2400);
    expect(distance).toBeLessThan(2500);
  });

  it('computes short distances accurately', () => {
    // Two points about 1 mile apart in Manhattan
    // 40.7580, -73.9855 (Times Square) to 40.7484, -73.9856 (Empire State)
    const distance = haversineDistanceMiles(
      40.758,
      -73.9855,
      40.7484,
      -73.9856
    );
    expect(distance).toBeGreaterThan(0.5);
    expect(distance).toBeLessThan(1.0);
  });
});

// ─── Speed Computation ───────────────────────────────────────────

describe('computeSpeedMph', () => {
  it('returns 0 when deltaMs is 0', () => {
    expect(computeSpeedMph(40.7, -74.0, 40.8, -74.0, 0)).toBe(0);
  });

  it('returns 0 when deltaMs is negative', () => {
    expect(computeSpeedMph(40.7, -74.0, 40.8, -74.0, -1000)).toBe(0);
  });

  it('returns 0 for identical coordinates', () => {
    expect(computeSpeedMph(40.7, -74.0, 40.7, -74.0, 5000)).toBe(0);
  });

  it('computes a walking-speed value correctly', () => {
    // Move ~0.05 miles in 1 minute = ~3 mph (walking)
    // 0.05 miles ≈ 80 meters ≈ 0.000724° latitude
    const lat1 = 40.7;
    const lat2 = lat1 + 0.000724;
    const speed = computeSpeedMph(lat1, -74.0, lat2, -74.0, 60000);
    expect(speed).toBeGreaterThan(2);
    expect(speed).toBeLessThan(5);
  });

  it('computes a driving-speed value correctly', () => {
    // Move ~1 mile in 1 minute = 60 mph (driving)
    // 1 mile ≈ 0.01449° latitude
    const lat1 = 40.7;
    const lat2 = lat1 + 0.01449;
    const speed = computeSpeedMph(lat1, -74.0, lat2, -74.0, 60000);
    expect(speed).toBeGreaterThan(50);
    expect(speed).toBeLessThan(70);
  });
});

describe('computeSpeedFromReadings', () => {
  it('works with GpsReading objects', () => {
    const prev = { latitude: 40.7, longitude: -74.0, timestampMs: 0 };
    const curr = { latitude: 40.7, longitude: -74.0, timestampMs: 5000 };
    expect(computeSpeedFromReadings(prev, curr)).toBe(0);
  });
});

// ─── Activity Classification ─────────────────────────────────────

describe('classifyActivity', () => {
  // Boundary: 1.5 mph
  it('classifies 0 mph as still', () => {
    expect(classifyActivity(0)).toBe('still');
  });

  it('classifies 1.0 mph as still', () => {
    expect(classifyActivity(1.0)).toBe('still');
  });

  it('classifies 1.49 mph as still', () => {
    expect(classifyActivity(1.49)).toBe('still');
  });

  it('classifies exactly 1.5 mph as walking', () => {
    expect(classifyActivity(1.5)).toBe('walking');
  });

  // Walking range: 1.5–6 mph
  it('classifies 3 mph as walking', () => {
    expect(classifyActivity(3)).toBe('walking');
  });

  it('classifies 6 mph as walking (inclusive upper bound)', () => {
    expect(classifyActivity(6)).toBe('walking');
  });

  // Ambiguous zone: 6–15 mph (exclusive on both ends of clear ranges)
  it('classifies 6.1 mph as ambiguous (null)', () => {
    expect(classifyActivity(6.1)).toBeNull();
  });

  it('classifies 10 mph as ambiguous (null)', () => {
    expect(classifyActivity(10)).toBeNull();
  });

  it('classifies 14.9 mph as ambiguous (null)', () => {
    expect(classifyActivity(14.9)).toBeNull();
  });

  // Boundary: 15 mph
  it('classifies exactly 15 mph as driving', () => {
    expect(classifyActivity(15)).toBe('driving');
  });

  it('classifies 30 mph as driving', () => {
    expect(classifyActivity(30)).toBe('driving');
  });

  it('classifies 65 mph as driving', () => {
    expect(classifyActivity(65)).toBe('driving');
  });
});

// ─── Debouncer (Pure Functions) ──────────────────────────────────

describe('processReading (pure debouncer)', () => {
  it('starts in the initial state', () => {
    const state = createDebouncerState('still');
    expect(state.currentActivity).toBe('still');
    expect(state.pendingActivity).toBeNull();
    expect(state.consecutiveCount).toBe(0);
  });

  it('holds current state on ambiguous reading (null)', () => {
    const state = createDebouncerState('driving');
    const next = processReading(state, null);
    expect(next.currentActivity).toBe('driving');
    expect(next.pendingActivity).toBeNull();
  });

  it('clears pending when reading matches current state', () => {
    const state = {
      currentActivity: 'still' as const,
      pendingActivity: 'walking' as const,
      consecutiveCount: 2,
    };
    const next = processReading(state, 'still');
    expect(next.currentActivity).toBe('still');
    expect(next.pendingActivity).toBeNull();
    expect(next.consecutiveCount).toBe(0);
  });

  it('starts tracking a new pending state', () => {
    const state = createDebouncerState('still');
    const next = processReading(state, 'walking');
    expect(next.currentActivity).toBe('still'); // Not yet flipped
    expect(next.pendingActivity).toBe('walking');
    expect(next.consecutiveCount).toBe(1);
  });

  it('increments consecutive count for matching pending', () => {
    const state = {
      currentActivity: 'still' as const,
      pendingActivity: 'walking' as const,
      consecutiveCount: 1,
    };
    const next = processReading(state, 'walking');
    expect(next.currentActivity).toBe('still'); // Still not flipped
    expect(next.pendingActivity).toBe('walking');
    expect(next.consecutiveCount).toBe(2);
  });

  it('flips state after N=3 consecutive matching readings', () => {
    let state = createDebouncerState('still');
    state = processReading(state, 'driving'); // count = 1
    expect(state.currentActivity).toBe('still');
    state = processReading(state, 'driving'); // count = 2
    expect(state.currentActivity).toBe('still');
    state = processReading(state, 'driving'); // count = 3 → FLIP
    expect(state.currentActivity).toBe('driving');
    expect(state.pendingActivity).toBeNull();
    expect(state.consecutiveCount).toBe(0);
  });

  it('does NOT flap on a single outlier', () => {
    let state = createDebouncerState('driving');

    // One reading of 'still' — should not flip
    state = processReading(state, 'still');
    expect(state.currentActivity).toBe('driving');
    expect(state.pendingActivity).toBe('still');
    expect(state.consecutiveCount).toBe(1);

    // Next reading back to 'driving' — clears pending
    state = processReading(state, 'driving');
    expect(state.currentActivity).toBe('driving');
    expect(state.pendingActivity).toBeNull();
    expect(state.consecutiveCount).toBe(0);
  });

  it('resets pending when a different third state appears', () => {
    let state = createDebouncerState('still');

    // Pending: walking (count=2)
    state = processReading(state, 'walking');
    state = processReading(state, 'walking');
    expect(state.pendingActivity).toBe('walking');
    expect(state.consecutiveCount).toBe(2);

    // New candidate: driving — resets to tracking driving
    state = processReading(state, 'driving');
    expect(state.currentActivity).toBe('still');
    expect(state.pendingActivity).toBe('driving');
    expect(state.consecutiveCount).toBe(1);
  });

  it('holds state through ambiguous zone during driving', () => {
    // Simulates a red light: driving → ambiguous (10mph) → should stay driving
    let state = createDebouncerState('driving');

    // Ambiguous readings (null classification)
    state = processReading(state, null);
    expect(state.currentActivity).toBe('driving');
    state = processReading(state, null);
    expect(state.currentActivity).toBe('driving');
    state = processReading(state, null);
    expect(state.currentActivity).toBe('driving');
  });

  it('respects custom requiredConsecutive', () => {
    let state = createDebouncerState('still');

    // With N=2, should flip after 2 consecutive
    state = processReading(state, 'walking', 2);
    expect(state.currentActivity).toBe('still');
    state = processReading(state, 'walking', 2);
    expect(state.currentActivity).toBe('walking');
  });
});

// ─── Stateful Debouncer Wrapper ──────────────────────────────────

describe('createActivityDebouncer (stateful wrapper)', () => {
  it('starts with the specified initial activity', () => {
    const deb = createActivityDebouncer(3, 'walking');
    expect(deb.getCurrent()).toBe('walking');
  });

  it('detects transition from still to driving after N readings', () => {
    const deb = createActivityDebouncer(3, 'still');

    expect(deb.update(20)).toBe('still'); // 1st driving reading
    expect(deb.update(25)).toBe('still'); // 2nd
    expect(deb.update(30)).toBe('driving'); // 3rd → flip
    expect(deb.getCurrent()).toBe('driving');
  });

  it('stays stable through ambiguous zone', () => {
    const deb = createActivityDebouncer(3, 'driving');

    // 10 mph — ambiguous, should hold 'driving'
    expect(deb.update(10)).toBe('driving');
    expect(deb.update(8)).toBe('driving');
    expect(deb.update(12)).toBe('driving');
  });

  it('exposes internal state for debugging', () => {
    const deb = createActivityDebouncer(3, 'still');
    deb.update(3); // walking → pending

    const state = deb.getState();
    expect(state.currentActivity).toBe('still');
    expect(state.pendingActivity).toBe('walking');
    expect(state.consecutiveCount).toBe(1);
  });

  it('can be reset', () => {
    const deb = createActivityDebouncer(3, 'driving');
    deb.reset('still');
    expect(deb.getCurrent()).toBe('still');
    expect(deb.getState().pendingActivity).toBeNull();
  });

  it('handles realistic GPS noise scenario', () => {
    const deb = createActivityDebouncer(3, 'still');

    // User starts walking
    deb.update(3); // walking
    deb.update(2.5); // walking
    deb.update(3.5); // walking → flip
    expect(deb.getCurrent()).toBe('walking');

    // GPS jitter: one still reading, then back to walking
    deb.update(0.5); // still — starts pending
    expect(deb.getCurrent()).toBe('walking');
    deb.update(3); // walking — clears pending
    expect(deb.getCurrent()).toBe('walking');

    // User gets in car
    deb.update(20);
    deb.update(35);
    deb.update(40); // 3 driving readings → flip
    expect(deb.getCurrent()).toBe('driving');

    // Red light
    deb.update(0); // still — single outlier, should hold driving
    expect(deb.getCurrent()).toBe('driving');
    deb.update(10); // ambiguous — hold
    expect(deb.getCurrent()).toBe('driving');
    deb.update(45); // back to driving — clears pending
    expect(deb.getCurrent()).toBe('driving');
  });
});
