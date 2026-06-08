/**
 * Supabase Client — API Layer
 *
 * Initializes the Supabase client with environment variables.
 * Uses anonymous auth for the MVP (no email/password).
 *
 * Environment variables required:
 *   EXPO_PUBLIC_SUPABASE_URL  — your Supabase project URL
 *   EXPO_PUBLIC_SUPABASE_ANON_KEY — your Supabase anon/public key
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Database } from './database.types';

// ─── Environment Validation ─────────────────────────────────────

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL) {
  console.warn(
    '[Supabase] EXPO_PUBLIC_SUPABASE_URL is not set. ' +
    'The app will not be able to connect to Supabase. ' +
    'Set this in your .env file.'
  );
}

if (!SUPABASE_ANON_KEY) {
  console.warn(
    '[Supabase] EXPO_PUBLIC_SUPABASE_ANON_KEY is not set. ' +
    'The app will not be able to connect to Supabase. ' +
    'Set this in your .env file.'
  );
}

// ─── Client Initialization ──────────────────────────────────────

export const supabase: SupabaseClient<Database> = createClient<Database>(
  SUPABASE_URL ?? 'https://placeholder.supabase.co',
  SUPABASE_ANON_KEY ?? 'placeholder-key',
  {
    auth: {
      // Anonymous auth: auto-create an anonymous session
      // so auth.uid() is available for RLS policies
      autoRefreshToken: true,
      persistSession: true,
    },
    realtime: {
      params: {
        // Subscribe to notifications table changes
        eventsPerSecond: 10,
      },
    },
  }
);

// ─── Anonymous Auth Helper ──────────────────────────────────────

/**
 * Ensure the user has an anonymous session.
 * Called once at app startup. If there's already a session, this is a no-op.
 * If not, creates an anonymous session so auth.uid() is available for RLS.
 */
export async function ensureAnonymousSession(): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession();

  if (session?.user) {
    return session.user.id;
  }

  // Create anonymous session
  const { data, error } = await supabase.auth.signInAnonymously();

  if (error) {
    console.error('[Supabase] Failed to create anonymous session:', error.message);
    return null;
  }

  return data.user?.id ?? null;
}

// ─── Typed Helpers ──────────────────────────────────────────────

/**
 * Get the current user ID from the Supabase session.
 * Returns null if no session exists.
 */
export async function getCurrentUserId(): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id ?? null;
}
