/**
 * Database Types — Auto-generated from Supabase schema
 *
 * These types mirror the SQL schema in 001_initial_schema.sql.
 * In a production setup, you'd generate these with:
 *   npx supabase gen types typescript --project-id <id>
 *
 * For now, these are hand-maintained to match the migration exactly.
 */

export type ActivityState = 'still' | 'walking' | 'driving';
export type TimeBucketDb = 'morning' | 'work_hours' | 'evening' | 'late_night';
export type SourceAppDb = 'Messages' | 'Slack' | 'Email' | 'Calls';
export type PriorityLevel = 'urgent' | 'batch' | 'silence';
export type DecidedByTier = 'tier0_model' | 'rule' | 'feedback_prior' | 'llm';

export interface Database {
  public: {
    Tables: {
      notifications: {
        Row: {
          id: string;
          source_app: SourceAppDb;
          sender: string;
          preview_text: string;
          created_at: string;
          user_id: string;
          text_redacted: boolean;
        };
        Insert: {
          id?: string;
          source_app: SourceAppDb;
          sender: string;
          preview_text: string;
          created_at?: string;
          user_id?: string;
          text_redacted?: boolean;
        };
        Update: {
          id?: string;
          source_app?: SourceAppDb;
          sender?: string;
          preview_text?: string;
          created_at?: string;
          user_id?: string;
          text_redacted?: boolean;
        };
      };

      context_log: {
        Row: {
          id: string;
          user_id: string;
          activity: ActivityState;
          in_meeting: boolean;
          time_bucket: TimeBucketDb;
          recorded_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          activity: ActivityState;
          in_meeting: boolean;
          time_bucket: TimeBucketDb;
          recorded_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          activity?: ActivityState;
          in_meeting?: boolean;
          time_bucket?: TimeBucketDb;
          recorded_at?: string;
        };
      };

      decisions: {
        Row: {
          id: string;
          notification_id: string;
          context_id: string;
          decision: PriorityLevel;
          decided_by: DecidedByTier;
          confidence: number | null;
          reasoning: string | null;
          latency_ms: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          notification_id: string;
          context_id: string;
          decision: PriorityLevel;
          decided_by: DecidedByTier;
          confidence?: number | null;
          reasoning?: string | null;
          latency_ms?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          notification_id?: string;
          context_id?: string;
          decision?: PriorityLevel;
          decided_by?: DecidedByTier;
          confidence?: number | null;
          reasoning?: string | null;
          latency_ms?: number;
          created_at?: string;
        };
      };

      feedback: {
        Row: {
          id: string;
          decision_id: string;
          corrected_priority: PriorityLevel;
          created_at: string;
        };
        Insert: {
          id?: string;
          decision_id: string;
          corrected_priority: PriorityLevel;
          created_at?: string;
        };
        Update: {
          id?: string;
          decision_id?: string;
          corrected_priority?: PriorityLevel;
          created_at?: string;
        };
      };

      learned_rules: {
        Row: {
          id: string;
          user_id: string;
          sender: string;
          source_app: SourceAppDb;
          alpha: number;
          beta: number;
          last_updated: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          sender: string;
          source_app: SourceAppDb;
          alpha?: number;
          beta?: number;
          last_updated?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          sender?: string;
          source_app?: SourceAppDb;
          alpha?: number;
          beta?: number;
          last_updated?: string;
        };
      };

      eval_runs: {
        Row: {
          id: string;
          run_at: string;
          dataset_version: string;
          precision_score: number;
          recall_score: number;
          f1_score: number;
          pct_resolved_tier0: number;
          pct_resolved_tier1: number;
          pct_resolved_tier2: number;
          pct_resolved_tier3: number;
          avg_cost_usd: number;
          avg_latency_ms: number;
        };
        Insert: {
          id?: string;
          run_at?: string;
          dataset_version: string;
          precision_score: number;
          recall_score: number;
          f1_score: number;
          pct_resolved_tier0?: number;
          pct_resolved_tier1?: number;
          pct_resolved_tier2?: number;
          pct_resolved_tier3?: number;
          avg_cost_usd?: number;
          avg_latency_ms?: number;
        };
        Update: {
          id?: string;
          run_at?: string;
          dataset_version?: string;
          precision_score?: number;
          recall_score?: number;
          f1_score?: number;
          pct_resolved_tier0?: number;
          pct_resolved_tier1?: number;
          pct_resolved_tier2?: number;
          pct_resolved_tier3?: number;
          avg_cost_usd?: number;
          avg_latency_ms?: number;
        };
      };

      vip_contacts: {
        Row: {
          id: string;
          user_id: string;
          contact_name: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          contact_name: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          contact_name?: string;
        };
      };

      app_config: {
        Row: {
          id: string;
          user_id: string;
          preview_text_retention_days: number | null;
          tier0_confidence_threshold: number;
          tier2_confidence_threshold: number;
          tier2_min_samples: number;
          activity_debounce_count: number;
          digest_max_hold_minutes: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          preview_text_retention_days?: number | null;
          tier0_confidence_threshold?: number;
          tier2_confidence_threshold?: number;
          tier2_min_samples?: number;
          activity_debounce_count?: number;
          digest_max_hold_minutes?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          preview_text_retention_days?: number | null;
          tier0_confidence_threshold?: number;
          tier2_confidence_threshold?: number;
          tier2_min_samples?: number;
          activity_debounce_count?: number;
          digest_max_hold_minutes?: number;
          created_at?: string;
          updated_at?: string;
        };
      };
    };

    Functions: {
      purge_expired_preview_text: {
        Args: Record<string, never>;
        Returns: number;
      };
    };
  };
}
