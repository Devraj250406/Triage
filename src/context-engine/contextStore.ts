/**
 * Context Store — Zustand Store
 *
 * Combines all context signals (activity, meeting, time bucket)
 * into a single reactive Context object.
 *
 * The store itself handles polling coordination and state updates;
 * the actual detection logic is delegated to the pure functions
 * in activityDetector, meetingDetector, and timeBucket.
 */

import { create } from 'zustand';
import {
  ActivityState,
  CalendarEvent,
  Context,
  GpsReading,
  TimeBucket,
} from '../types';
import {
  computeSpeedFromReadings,
  createActivityDebouncer,
} from './activityDetector';
import { getMeetingEndTime, isInMeeting } from './meetingDetector';
import { getTimeBucket } from './timeBucket';

// ─── Store State Interface ────────────────────────────────────────

interface ContextStoreState {
  // Current combined context
  context: Context;

  // Last GPS reading for speed computation
  lastGpsReading: GpsReading | null;

  // Calendar events cache
  calendarEvents: CalendarEvent[];

  // Debouncer instance (stateful)
  _debouncer: ReturnType<typeof createActivityDebouncer>;

  // Actions
  updateGpsReading: (reading: GpsReading) => void;
  updateCalendarEvents: (events: CalendarEvent[]) => void;
  refreshTimeBucket: () => void;
  refreshMeetingStatus: () => void;
  getSnapshot: () => Context;

  // For testing / permission-denied fallback
  setActivity: (activity: ActivityState) => void;
  setMeetingStatus: (inMeeting: boolean, endTime: Date | null) => void;
}

// ─── Store Implementation ─────────────────────────────────────────

export const useContextStore = create<ContextStoreState>((set, get) => {
  const debouncer = createActivityDebouncer(3, 'still');

  return {
    context: {
      activity: 'still',
      inMeeting: false,
      meetingEndTime: null,
      timeBucket: getTimeBucket(new Date()),
      timestamp: new Date().toISOString(),
    },

    lastGpsReading: null,
    calendarEvents: [],
    _debouncer: debouncer,

    updateGpsReading: (reading: GpsReading) => {
      const { lastGpsReading, _debouncer } = get();

      if (lastGpsReading !== null) {
        const speed = computeSpeedFromReadings(lastGpsReading, reading);
        const activity = _debouncer.update(speed);

        set((state) => ({
          lastGpsReading: reading,
          context: {
            ...state.context,
            activity,
            timestamp: new Date().toISOString(),
          },
        }));
      } else {
        set({ lastGpsReading: reading });
      }
    },

    updateCalendarEvents: (events: CalendarEvent[]) => {
      const now = new Date();
      set((state) => ({
        calendarEvents: events,
        context: {
          ...state.context,
          inMeeting: isInMeeting(events, now),
          meetingEndTime: getMeetingEndTime(events, now),
          timestamp: now.toISOString(),
        },
      }));
    },

    refreshTimeBucket: () => {
      const now = new Date();
      set((state) => ({
        context: {
          ...state.context,
          timeBucket: getTimeBucket(now),
          timestamp: now.toISOString(),
        },
      }));
    },

    refreshMeetingStatus: () => {
      const { calendarEvents } = get();
      const now = new Date();
      set((state) => ({
        context: {
          ...state.context,
          inMeeting: isInMeeting(calendarEvents, now),
          meetingEndTime: getMeetingEndTime(calendarEvents, now),
          timestamp: now.toISOString(),
        },
      }));
    },

    getSnapshot: () => {
      return { ...get().context };
    },

    // Manual overrides for testing or permission-denied graceful degradation
    setActivity: (activity: ActivityState) => {
      set((state) => ({
        context: {
          ...state.context,
          activity,
          timestamp: new Date().toISOString(),
        },
      }));
    },

    setMeetingStatus: (inMeeting: boolean, endTime: Date | null) => {
      set((state) => ({
        context: {
          ...state.context,
          inMeeting,
          meetingEndTime: endTime,
          timestamp: new Date().toISOString(),
        },
      }));
    },
  };
});

/**
 * Get a context snapshot without subscribing to updates.
 * Useful for Supabase context_log inserts and triage decisions.
 */
export function getContextSnapshot(): Context {
  return useContextStore.getState().getSnapshot();
}
