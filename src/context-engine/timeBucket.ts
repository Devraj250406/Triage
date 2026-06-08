/**
 * Time Bucket — Context Engine
 *
 * Pure function for classifying the current local time into
 * a time-of-day bucket. Uses device local time, not UTC.
 *
 * Buckets (from spec §7.3):
 *   morning:     05:00 – 11:59
 *   work_hours:  12:00 – 16:59
 *   evening:     17:00 – 21:59
 *   late_night:  22:00 – 04:59
 */

import { TimeBucket } from '../types';

/**
 * Classify a Date into a time-of-day bucket using local time.
 *
 * @param date - The date to classify (uses local timezone, not UTC)
 * @returns The time bucket classification
 */
export function getTimeBucket(date: Date): TimeBucket {
  const hour = date.getHours(); // Local hour, 0-23

  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'work_hours';
  if (hour >= 17 && hour < 22) return 'evening';

  // 22–4 (wraps midnight)
  return 'late_night';
}

/**
 * Get a human-readable label for a time bucket.
 * Used in the Context Bar UI.
 */
export function getTimeBucketLabel(bucket: TimeBucket): string {
  switch (bucket) {
    case 'morning':
      return 'MORNING';
    case 'work_hours':
      return 'WORK HOURS';
    case 'evening':
      return 'EVENING';
    case 'late_night':
      return 'LATE NIGHT';
  }
}

/**
 * Get the hour range string for a time bucket.
 * Used in the History dashboard.
 */
export function getTimeBucketRange(bucket: TimeBucket): string {
  switch (bucket) {
    case 'morning':
      return '0500–1200';
    case 'work_hours':
      return '1200–1700';
    case 'evening':
      return '1700–2200';
    case 'late_night':
      return '2200–0500';
  }
}
