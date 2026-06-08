/**
 * Time Bucket — Tests
 *
 * Covers:
 * - Each bucket range
 * - Exact boundary times (5:00, 12:00, 17:00, 22:00)
 * - Midnight and edge-of-day behavior
 * - Helper functions (labels, ranges)
 */

import {
  getTimeBucket,
  getTimeBucketLabel,
  getTimeBucketRange,
} from '../src/context-engine/timeBucket';

// Helper: create a Date at a specific local hour and minute
const at = (hour: number, minute: number = 0): Date => {
  const date = new Date(2026, 6, 7); // July 7, 2026
  date.setHours(hour, minute, 0, 0);
  return date;
};

describe('getTimeBucket', () => {
  // ─── Morning: 5:00 – 11:59 ──────────────────────────────────

  it('classifies 5:00 AM as morning', () => {
    expect(getTimeBucket(at(5, 0))).toBe('morning');
  });

  it('classifies 8:30 AM as morning', () => {
    expect(getTimeBucket(at(8, 30))).toBe('morning');
  });

  it('classifies 11:59 AM as morning', () => {
    expect(getTimeBucket(at(11, 59))).toBe('morning');
  });

  // ─── Work Hours: 12:00 – 16:59 ──────────────────────────────

  it('classifies 12:00 PM (noon) as work_hours', () => {
    expect(getTimeBucket(at(12, 0))).toBe('work_hours');
  });

  it('classifies 2:30 PM as work_hours', () => {
    expect(getTimeBucket(at(14, 30))).toBe('work_hours');
  });

  it('classifies 4:59 PM as work_hours', () => {
    expect(getTimeBucket(at(16, 59))).toBe('work_hours');
  });

  // ─── Evening: 17:00 – 21:59 ─────────────────────────────────

  it('classifies 5:00 PM as evening', () => {
    expect(getTimeBucket(at(17, 0))).toBe('evening');
  });

  it('classifies 8:00 PM as evening', () => {
    expect(getTimeBucket(at(20, 0))).toBe('evening');
  });

  it('classifies 9:59 PM as evening', () => {
    expect(getTimeBucket(at(21, 59))).toBe('evening');
  });

  // ─── Late Night: 22:00 – 4:59 ──────────────────────────────

  it('classifies 10:00 PM as late_night', () => {
    expect(getTimeBucket(at(22, 0))).toBe('late_night');
  });

  it('classifies 11:30 PM as late_night', () => {
    expect(getTimeBucket(at(23, 30))).toBe('late_night');
  });

  it('classifies midnight (0:00) as late_night', () => {
    expect(getTimeBucket(at(0, 0))).toBe('late_night');
  });

  it('classifies 2:00 AM as late_night', () => {
    expect(getTimeBucket(at(2, 0))).toBe('late_night');
  });

  it('classifies 4:59 AM as late_night', () => {
    expect(getTimeBucket(at(4, 59))).toBe('late_night');
  });

  // ─── Exact Boundaries ──────────────────────────────────────

  it('boundary: 4:59 AM is late_night, 5:00 AM is morning', () => {
    expect(getTimeBucket(at(4, 59))).toBe('late_night');
    expect(getTimeBucket(at(5, 0))).toBe('morning');
  });

  it('boundary: 11:59 AM is morning, 12:00 PM is work_hours', () => {
    expect(getTimeBucket(at(11, 59))).toBe('morning');
    expect(getTimeBucket(at(12, 0))).toBe('work_hours');
  });

  it('boundary: 4:59 PM is work_hours, 5:00 PM is evening', () => {
    expect(getTimeBucket(at(16, 59))).toBe('work_hours');
    expect(getTimeBucket(at(17, 0))).toBe('evening');
  });

  it('boundary: 9:59 PM is evening, 10:00 PM is late_night', () => {
    expect(getTimeBucket(at(21, 59))).toBe('evening');
    expect(getTimeBucket(at(22, 0))).toBe('late_night');
  });
});

// ─── Helper Functions ────────────────────────────────────────────

describe('getTimeBucketLabel', () => {
  it('returns correct labels for each bucket', () => {
    expect(getTimeBucketLabel('morning')).toBe('MORNING');
    expect(getTimeBucketLabel('work_hours')).toBe('WORK HOURS');
    expect(getTimeBucketLabel('evening')).toBe('EVENING');
    expect(getTimeBucketLabel('late_night')).toBe('LATE NIGHT');
  });
});

describe('getTimeBucketRange', () => {
  it('returns correct ranges for each bucket', () => {
    expect(getTimeBucketRange('morning')).toBe('0500–1200');
    expect(getTimeBucketRange('work_hours')).toBe('1200–1700');
    expect(getTimeBucketRange('evening')).toBe('1700–2200');
    expect(getTimeBucketRange('late_night')).toBe('2200–0500');
  });
});
