/**
 * LLM Triage — Tier 3 Integration
 *
 * Provider-agnostic abstraction for LLM-based notification triage.
 * Currently backed by Gemini, but the codebase only depends on the
 * `callTier3LLM` interface — swapping providers is a contained change
 * in this single file.
 *
 * Key design decisions:
 * - Uses Gemini's structured output mode (responseMimeType + responseSchema)
 *   to force valid JSON — no free-text parsing.
 * - Tier 2 learned_prior is passed into the prompt as a soft signal
 *   (spec §8 Tier 2→3 connection).
 * - Defensive validation: malformed responses fall back to 'batch'.
 * - Model name is a config constant for easy swapping.
 */

import { Context, LearnedPrior, Notification, Priority } from '../types';

// ─── Configuration ──────────────────────────────────────────────

/**
 * Default Gemini model. Use 'gemini-2.5-flash' for cost/latency,
 * 'gemini-2.5-pro' for quality. Change this constant to swap.
 */
export const GEMINI_MODEL = 'gemini-2.5-flash';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// ─── Provider-Agnostic Interface ────────────────────────────────

export interface Tier3Input {
  context: Context;
  notification: Notification;
  learnedPrior: LearnedPrior | null;
}

export interface Tier3Output {
  priority: Priority;
  reasoning: string;
}

/**
 * The single entry point for Tier 3 LLM triage.
 * All triage cascade code calls this function — it never touches
 * the Gemini API shape directly.
 *
 * To swap providers: replace the implementation of `callGemini` below
 * and update the API key env var. No other file changes needed.
 */
export async function callTier3LLM(input: Tier3Input): Promise<Tier3Output> {
  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

  if (!apiKey) {
    console.warn('[Tier3] EXPO_PUBLIC_GEMINI_API_KEY not set — falling back to batch');
    return {
      priority: 'batch',
      reasoning: 'LLM API key not configured — defaulting to batch.',
    };
  }

  try {
    return await callGemini(apiKey, input);
  } catch (error) {
    console.error('[Tier3] LLM call failed:', error);
    return {
      priority: 'batch',
      reasoning: `LLM call failed: ${error instanceof Error ? error.message : 'unknown error'} — defaulting to batch.`,
    };
  }
}

// ─── Prompt Construction ────────────────────────────────────────

/**
 * Build the system instruction for the Gemini model.
 * This is stable across providers — only the API call mechanism changes.
 */
function buildSystemInstruction(): string {
  return `You are a notification triage assistant. Given the user's current context and an incoming notification, decide whether it is urgent (show now), batch (queue for later), or silence (low priority, log only).

Rules:
- "urgent" means the user should be interrupted RIGHT NOW — reserve this for genuinely time-sensitive or safety-critical content.
- "batch" means it can wait until the user's context changes (e.g. meeting ends, arrives at destination).
- "silence" means it's low-priority noise that doesn't need attention at all.

Consider:
1. The user's current activity (still/walking/driving) and whether they're in a meeting.
2. The time of day and its implications.
3. The sender's identity and the notification content.
4. If a learned_prior is provided, it represents the system's Bayesian confidence about this sender based on past user corrections. Use it as a soft signal, not a hard rule — you may override it if the specific content warrants it.

Return ONLY a JSON object with "priority" and "reasoning" fields. The reasoning should be a short, specific explanation (1-2 sentences) of WHY you chose that priority, referencing the specific context and content factors.`;
}

/**
 * Build the user prompt with full context, notification, and learned prior.
 */
function buildUserPrompt(input: Tier3Input): string {
  const { context, notification, learnedPrior } = input;

  const promptData: Record<string, unknown> = {
    context: {
      activity: context.activity,
      inMeeting: context.inMeeting,
      timeBucket: context.timeBucket,
    },
    notification: {
      source_app: notification.sourceApp,
      sender: notification.sender,
      preview_text: notification.previewText,
    },
  };

  // Wire in the Tier 2 → Tier 3 learned prior signal (spec §8)
  if (learnedPrior) {
    promptData.learned_prior = {
      sender: learnedPrior.sender,
      urgency_probability: learnedPrior.urgencyProbability,
      confidence: learnedPrior.confidence,
    };
  }

  return JSON.stringify(promptData, null, 2);
}

// ─── Gemini Provider Implementation ─────────────────────────────

/**
 * The JSON schema passed to Gemini's structured output mode.
 * Forces the model to produce exactly { priority, reasoning }.
 */
const RESPONSE_SCHEMA = {
  type: 'OBJECT' as const,
  properties: {
    priority: {
      type: 'STRING' as const,
      enum: ['urgent', 'batch', 'silence'],
      description: 'The triage priority for this notification.',
    },
    reasoning: {
      type: 'STRING' as const,
      description:
        'Short explanation (1-2 sentences) of why this priority was chosen.',
    },
  },
  required: ['priority', 'reasoning'],
};

/**
 * Call the Gemini API with structured output.
 * This is the only function that touches the Gemini-specific API shape.
 */
async function callGemini(
  apiKey: string,
  input: Tier3Input
): Promise<Tier3Output> {
  const url = `${GEMINI_API_BASE}/${GEMINI_MODEL}:generateContent?key=${apiKey}`;

  const requestBody = {
    system_instruction: {
      parts: [{ text: buildSystemInstruction() }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: buildUserPrompt(input) }],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.2, // Low temperature for deterministic triage
      maxOutputTokens: 256,
    },
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini API error ${response.status}: ${errorText}`);
  }

  const data = await response.json();

  // Extract the generated text from Gemini's response structure
  const generatedText =
    data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!generatedText) {
    throw new Error('Gemini response missing generated text');
  }

  // Parse and validate the JSON response
  return validateAndParseResponse(generatedText);
}

// ─── Response Validation ────────────────────────────────────────

const VALID_PRIORITIES: Set<string> = new Set(['urgent', 'batch', 'silence']);

/**
 * Defensively validate the LLM response.
 * If the JSON is malformed or missing required fields,
 * falls back to 'batch' — never crashes.
 *
 * This validation is provider-agnostic and applies to any LLM response.
 */
export function validateAndParseResponse(rawText: string): Tier3Output {
  let parsed: unknown;

  try {
    parsed = JSON.parse(rawText);
  } catch {
    console.warn('[Tier3] Malformed JSON from LLM, falling back to batch:', rawText);
    return {
      priority: 'batch',
      reasoning: 'LLM returned malformed JSON — defaulting to batch.',
    };
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    Array.isArray(parsed)
  ) {
    console.warn('[Tier3] LLM response is not an object:', parsed);
    return {
      priority: 'batch',
      reasoning: 'LLM returned non-object response — defaulting to batch.',
    };
  }

  const obj = parsed as Record<string, unknown>;

  // Validate priority
  if (typeof obj.priority !== 'string' || !VALID_PRIORITIES.has(obj.priority)) {
    console.warn('[Tier3] Invalid priority from LLM:', obj.priority);
    return {
      priority: 'batch',
      reasoning: `LLM returned invalid priority "${obj.priority}" — defaulting to batch.`,
    };
  }

  // Validate reasoning
  const reasoning =
    typeof obj.reasoning === 'string' && obj.reasoning.length > 0
      ? obj.reasoning
      : 'No reasoning provided by LLM.';

  return {
    priority: obj.priority as Priority,
    reasoning,
  };
}
