-- =============================================================
-- Triage — Full Database Schema
-- Migration: 001_initial_schema.sql
--
-- Tables: notifications, context_log, decisions, feedback,
--         learned_rules, eval_runs, vip_contacts, app_config
--
-- Follows the spec data model exactly (§6), with additions:
-- - app_config table for privacy retention policy (spec §10)
-- - RLS policies for anonymous auth
-- - Indexes for common query patterns
-- - context_log snapshot pattern (decisions reference a snapshot, not live)
-- =============================================================

-- ─── Extensions ──────────────────────────────────────────────────

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── Custom Enum Types ──────────────────────────────────────────

-- Activity states from the context engine
CREATE TYPE activity_state AS ENUM ('still', 'walking', 'driving');

-- Time-of-day buckets
CREATE TYPE time_bucket AS ENUM ('morning', 'work_hours', 'evening', 'late_night');

-- Notification source apps
CREATE TYPE source_app AS ENUM ('Messages', 'Slack', 'Email', 'Calls');

-- Triage priority levels
CREATE TYPE priority_level AS ENUM ('urgent', 'batch', 'silence');

-- Which tier resolved the decision
CREATE TYPE decided_by_tier AS ENUM ('tier0_model', 'rule', 'feedback_prior', 'llm');

-- ─── Table: notifications ───────────────────────────────────────
-- Stores incoming notifications (real or mock).
-- preview_text is subject to privacy retention policy (see app_config).

CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_app  source_app NOT NULL,
  sender      TEXT NOT NULL,
  preview_text TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id     UUID NOT NULL DEFAULT auth.uid(),

  -- Privacy: flag for whether preview_text has been redacted by retention policy
  text_redacted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_notifications_user_created
  ON notifications (user_id, created_at DESC);

CREATE INDEX idx_notifications_sender
  ON notifications (user_id, sender, source_app);

-- ─── Table: context_log ─────────────────────────────────────────
-- Snapshots of user context at a point in time.
-- Decisions reference these snapshots (not live state).

CREATE TABLE context_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL DEFAULT auth.uid(),
  activity    activity_state NOT NULL,
  in_meeting  BOOLEAN NOT NULL DEFAULT FALSE,
  time_bucket time_bucket NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_context_log_user_recorded
  ON context_log (user_id, recorded_at DESC);

-- ─── Table: decisions ───────────────────────────────────────────
-- Triage decisions: one per notification, references a context snapshot.
-- context_id is a snapshot reference (not a live FK) — the context_log
-- row captures exactly what the context was when the decision was made.

CREATE TABLE decisions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  context_id      UUID NOT NULL REFERENCES context_log(id),
  decision        priority_level NOT NULL,
  decided_by      decided_by_tier NOT NULL,
  confidence      REAL,  -- populated for tier0_model and feedback_prior
  reasoning       TEXT,  -- LLM explanation, rule name, or prior summary
  latency_ms      INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_decisions_notification
  ON decisions (notification_id);

CREATE INDEX idx_decisions_created
  ON decisions (created_at DESC);

CREATE INDEX idx_decisions_tier
  ON decisions (decided_by);

-- ─── Table: feedback ────────────────────────────────────────────
-- User corrections to triage decisions.

CREATE TABLE feedback (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  decision_id       UUID NOT NULL REFERENCES decisions(id) ON DELETE CASCADE,
  corrected_priority priority_level NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_feedback_decision
  ON feedback (decision_id);

CREATE INDEX idx_feedback_created
  ON feedback (created_at DESC);

-- ─── Table: learned_rules ───────────────────────────────────────
-- Bayesian priors per (user, sender, source_app).
-- Uses Beta(alpha, beta) distribution instead of naive counting.
-- Alpha increments on "should've been urgent" corrections.
-- Beta increments on "should've been batch/silence" corrections.

CREATE TABLE learned_rules (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL DEFAULT auth.uid(),
  sender      TEXT NOT NULL,
  source_app  source_app NOT NULL,
  alpha       INTEGER NOT NULL DEFAULT 1,  -- start with uninformative prior
  beta        INTEGER NOT NULL DEFAULT 1,  -- Beta(1,1) = uniform
  last_updated TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- One rule per (user, sender, source_app) combo
  UNIQUE (user_id, sender, source_app)
);

CREATE INDEX idx_learned_rules_lookup
  ON learned_rules (user_id, sender, source_app);

-- ─── Table: eval_runs ───────────────────────────────────────────
-- Evaluation harness results — precision/recall/F1/cost/latency per run.

CREATE TABLE eval_runs (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  dataset_version     TEXT NOT NULL,
  precision_score     REAL NOT NULL,  -- "precision" is reserved in some SQL dialects
  recall_score        REAL NOT NULL,
  f1_score            REAL NOT NULL,
  pct_resolved_tier0  REAL NOT NULL DEFAULT 0,
  pct_resolved_tier1  REAL NOT NULL DEFAULT 0,
  pct_resolved_tier2  REAL NOT NULL DEFAULT 0,
  pct_resolved_tier3  REAL NOT NULL DEFAULT 0,
  avg_cost_usd        REAL NOT NULL DEFAULT 0,
  avg_latency_ms      REAL NOT NULL DEFAULT 0
);

-- ─── Table: vip_contacts ────────────────────────────────────────
-- User-defined VIP contacts (always urgent).

CREATE TABLE vip_contacts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL DEFAULT auth.uid(),
  contact_name TEXT NOT NULL,

  UNIQUE (user_id, contact_name)
);

CREATE INDEX idx_vip_contacts_user
  ON vip_contacts (user_id);

-- ─── Table: app_config ──────────────────────────────────────────
-- Application configuration, including privacy retention policy.
-- One row per user.

CREATE TABLE app_config (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID NOT NULL DEFAULT auth.uid() UNIQUE,

  -- Privacy: number of days to retain preview_text before purging.
  -- NULL = retain forever. Default = 30 days per spec §10.
  preview_text_retention_days INTEGER DEFAULT 30,

  -- Triage thresholds (configurable from Settings screen)
  tier0_confidence_threshold  REAL NOT NULL DEFAULT 0.75,
  tier2_confidence_threshold  REAL NOT NULL DEFAULT 0.80,
  tier2_min_samples           INTEGER NOT NULL DEFAULT 5,

  -- Debouncer config
  activity_debounce_count     INTEGER NOT NULL DEFAULT 3,

  -- Digest delivery
  digest_max_hold_minutes     INTEGER NOT NULL DEFAULT 120,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Row Level Security (RLS) ────────────────────────────────────
-- Enable RLS on all tables. For anonymous auth, we use auth.uid()
-- which Supabase assigns even to anonymous sessions.

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE context_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE learned_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE vip_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_config ENABLE ROW LEVEL SECURITY;

-- Notifications: users can read/write their own
CREATE POLICY "Users manage own notifications"
  ON notifications FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Context log: users can read/write their own
CREATE POLICY "Users manage own context_log"
  ON context_log FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Decisions: users can read all (for dashboard), write via their notifications
CREATE POLICY "Users read own decisions"
  ON decisions FOR SELECT
  USING (
    notification_id IN (
      SELECT id FROM notifications WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users insert own decisions"
  ON decisions FOR INSERT
  WITH CHECK (
    notification_id IN (
      SELECT id FROM notifications WHERE user_id = auth.uid()
    )
  );

-- Feedback: users can manage feedback on their own decisions
CREATE POLICY "Users manage own feedback"
  ON feedback FOR ALL
  USING (
    decision_id IN (
      SELECT d.id FROM decisions d
      JOIN notifications n ON d.notification_id = n.id
      WHERE n.user_id = auth.uid()
    )
  )
  WITH CHECK (
    decision_id IN (
      SELECT d.id FROM decisions d
      JOIN notifications n ON d.notification_id = n.id
      WHERE n.user_id = auth.uid()
    )
  );

-- Learned rules: users manage their own
CREATE POLICY "Users manage own learned_rules"
  ON learned_rules FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- VIP contacts: users manage their own
CREATE POLICY "Users manage own vip_contacts"
  ON vip_contacts FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- App config: users manage their own
CREATE POLICY "Users manage own app_config"
  ON app_config FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Eval runs: public read (no user-scoped data), insert by anyone
ALTER TABLE eval_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read eval_runs"
  ON eval_runs FOR SELECT USING (true);
CREATE POLICY "Anyone can insert eval_runs"
  ON eval_runs FOR INSERT WITH CHECK (true);

-- ─── Privacy Retention Function ──────────────────────────────────
-- Stored procedure to purge preview_text older than N days.
-- Called by a Supabase cron job or manually.
-- Per spec §10: "purge raw content after N days, keep only decision metadata"

CREATE OR REPLACE FUNCTION purge_expired_preview_text()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  rows_affected INTEGER := 0;
BEGIN
  UPDATE notifications n
  SET
    preview_text = '[REDACTED — retention policy]',
    text_redacted = TRUE
  FROM app_config c
  WHERE n.user_id = c.user_id
    AND c.preview_text_retention_days IS NOT NULL
    AND n.text_redacted = FALSE
    AND n.created_at < now() - (c.preview_text_retention_days || ' days')::INTERVAL;

  GET DIAGNOSTICS rows_affected = ROW_COUNT;
  RETURN rows_affected;
END;
$$;

-- ─── Trigger: auto-update updated_at on app_config ──────────────

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON app_config
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ─── Realtime ────────────────────────────────────────────────────
-- Enable Supabase Realtime on the notifications table
-- so the mock feed can stream notifications to the app.

ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE decisions;
