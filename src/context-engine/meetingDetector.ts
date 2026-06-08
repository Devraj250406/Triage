/**
 * Meeting Detector — Context Engine
 *
 * Pure functions for calendar-based meeting detection.
 * Uses expo-calendar event data but has no direct dependency on it —
 * accepts CalendarEvent[] as input.
 */

import { CalendarEvent } from '../types';

/**
 * Check if the current time falls within any calendar event.
 *
 * @param events - Array of calendar events to check against
 * @param now - Current date/time
 * @returns true if `now` is within any event's [startDate, endDate] range
 */
export function isInMeeting(events: CalendarEvent[], now: Date): boolean {
  const nowMs = now.getTime();

  return events.some(
    (event) =>
      nowMs >= event.startDate.getTime() && nowMs <= event.endDate.getTime()
  );
}

/**
 * Get the end time of the current meeting, if any.
 *
 * If multiple overlapping meetings contain `now`, returns the latest end time
 * (so the "In Meeting · Until HH:MM" bar shows the most conservative estimate).
 *
 * @param events - Array of calendar events
 * @param now - Current date/time
 * @returns The end time of the current/latest-ending meeting, or null if not in a meeting
 */
export function getMeetingEndTime(
  events: CalendarEvent[],
  now: Date
): Date | null {
  const nowMs = now.getTime();

  const activeEvents = events.filter(
    (event) =>
      nowMs >= event.startDate.getTime() && nowMs <= event.endDate.getTime()
  );

  if (activeEvents.length === 0) return null;

  // Return the latest end time among all active events
  const latestEnd = activeEvents.reduce((latest, event) => {
    return event.endDate.getTime() > latest.getTime() ? event.endDate : latest;
  }, activeEvents[0].endDate);

  return latestEnd;
}

/**
 * Get the title of the current meeting, if any.
 *
 * If multiple overlapping meetings, returns the one that started most recently
 * (most likely the "active" one).
 *
 * @param events - Array of calendar events
 * @param now - Current date/time
 * @returns The title of the current meeting, or null
 */
export function getCurrentMeetingTitle(
  events: CalendarEvent[],
  now: Date
): string | null {
  const nowMs = now.getTime();

  const activeEvents = events.filter(
    (event) =>
      nowMs >= event.startDate.getTime() && nowMs <= event.endDate.getTime()
  );

  if (activeEvents.length === 0) return null;

  // Return the most recently started meeting
  const mostRecent = activeEvents.reduce((recent, event) => {
    return event.startDate.getTime() > recent.startDate.getTime()
      ? event
      : recent;
  }, activeEvents[0]);

  return mostRecent.title ?? null;
}
