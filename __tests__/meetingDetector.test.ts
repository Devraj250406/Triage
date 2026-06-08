/**
 * Meeting Detector — Tests
 *
 * Covers:
 * - Inside meeting window → true
 * - Outside meeting window → false
 * - Between two meetings → false
 * - Overlapping meetings → true, latest end time
 * - Empty events list → false
 * - Meeting title retrieval (most recently started)
 * - Exact boundary times (start and end)
 */

import {
  isInMeeting,
  getMeetingEndTime,
  getCurrentMeetingTitle,
} from '../src/context-engine/meetingDetector';
import { CalendarEvent } from '../src/types';

// Helper to create dates easily
const d = (hour: number, minute: number = 0) => {
  const date = new Date(2026, 6, 7); // July 7, 2026
  date.setHours(hour, minute, 0, 0);
  return date;
};

const singleMeeting: CalendarEvent[] = [
  { startDate: d(9, 0), endDate: d(10, 0), title: 'Standup' },
];

const twoMeetings: CalendarEvent[] = [
  { startDate: d(9, 0), endDate: d(10, 0), title: 'Standup' },
  { startDate: d(14, 0), endDate: d(15, 30), title: 'Design Review' },
];

const overlappingMeetings: CalendarEvent[] = [
  { startDate: d(9, 0), endDate: d(10, 30), title: 'Team Sync' },
  { startDate: d(10, 0), endDate: d(11, 0), title: '1:1 with Manager' },
];

// ─── isInMeeting ─────────────────────────────────────────────────

describe('isInMeeting', () => {
  it('returns false for empty events list', () => {
    expect(isInMeeting([], d(9, 30))).toBe(false);
  });

  it('returns true when inside a meeting window', () => {
    expect(isInMeeting(singleMeeting, d(9, 30))).toBe(true);
  });

  it('returns false when before the meeting', () => {
    expect(isInMeeting(singleMeeting, d(8, 59))).toBe(false);
  });

  it('returns false when after the meeting', () => {
    expect(isInMeeting(singleMeeting, d(10, 1))).toBe(false);
  });

  it('returns true at exact start time', () => {
    expect(isInMeeting(singleMeeting, d(9, 0))).toBe(true);
  });

  it('returns true at exact end time', () => {
    expect(isInMeeting(singleMeeting, d(10, 0))).toBe(true);
  });

  it('returns false between two non-overlapping meetings', () => {
    expect(isInMeeting(twoMeetings, d(12, 0))).toBe(false);
  });

  it('returns true during second meeting', () => {
    expect(isInMeeting(twoMeetings, d(14, 30))).toBe(true);
  });

  it('returns true during overlapping meetings', () => {
    expect(isInMeeting(overlappingMeetings, d(10, 15))).toBe(true);
  });

  it('handles events without titles', () => {
    const noTitle: CalendarEvent[] = [
      { startDate: d(9, 0), endDate: d(10, 0) },
    ];
    expect(isInMeeting(noTitle, d(9, 30))).toBe(true);
  });
});

// ─── getMeetingEndTime ───────────────────────────────────────────

describe('getMeetingEndTime', () => {
  it('returns null for empty events list', () => {
    expect(getMeetingEndTime([], d(9, 30))).toBeNull();
  });

  it('returns null when not in any meeting', () => {
    expect(getMeetingEndTime(singleMeeting, d(8, 0))).toBeNull();
  });

  it('returns the end time of the current meeting', () => {
    const endTime = getMeetingEndTime(singleMeeting, d(9, 30));
    expect(endTime).toEqual(d(10, 0));
  });

  it('returns the LATEST end time among overlapping meetings', () => {
    // At 10:15, both meetings are active:
    // Team Sync ends at 10:30, 1:1 ends at 11:00
    const endTime = getMeetingEndTime(overlappingMeetings, d(10, 15));
    expect(endTime).toEqual(d(11, 0));
  });

  it('returns correct end time for second meeting', () => {
    const endTime = getMeetingEndTime(twoMeetings, d(14, 30));
    expect(endTime).toEqual(d(15, 30));
  });
});

// ─── getCurrentMeetingTitle ──────────────────────────────────────

describe('getCurrentMeetingTitle', () => {
  it('returns null when not in any meeting', () => {
    expect(getCurrentMeetingTitle(singleMeeting, d(8, 0))).toBeNull();
  });

  it('returns null for empty events list', () => {
    expect(getCurrentMeetingTitle([], d(9, 30))).toBeNull();
  });

  it('returns the meeting title', () => {
    expect(getCurrentMeetingTitle(singleMeeting, d(9, 30))).toBe('Standup');
  });

  it('returns the most recently started meeting for overlapping events', () => {
    // At 10:15, both are active, but "1:1 with Manager" started later (10:00)
    expect(getCurrentMeetingTitle(overlappingMeetings, d(10, 15))).toBe(
      '1:1 with Manager'
    );
  });

  it('returns null for event without title', () => {
    const noTitle: CalendarEvent[] = [
      { startDate: d(9, 0), endDate: d(10, 0) },
    ];
    expect(getCurrentMeetingTitle(noTitle, d(9, 30))).toBeNull();
  });
});
