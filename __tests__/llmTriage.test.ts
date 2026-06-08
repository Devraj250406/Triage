/**
 * LLM Triage — Tests
 *
 * Tests the provider-agnostic LLM triage layer with mocked Gemini responses.
 *
 * Covers:
 * - Valid structured Gemini response → correct parse
 * - Malformed JSON → fallback to 'batch'
 * - Missing priority field → fallback to 'batch'
 * - Invalid priority value → fallback to 'batch'
 * - Missing reasoning → uses fallback text
 * - Network/API errors → fallback to 'batch'
 * - Missing API key → fallback to 'batch'
 * - Tier 2 → Tier 3 learned_prior wiring
 * - Non-object response → fallback to 'batch'
 */

import {
  callTier3LLM,
  validateAndParseResponse,
  Tier3Input,
} from '../src/triage/llmTriage';
import { Context, LearnedPrior, Notification } from '../src/types';

// ─── Test Fixtures ──────────────────────────────────────────────

const mockContext: Context = {
  activity: 'still',
  inMeeting: false,
  meetingEndTime: null,
  timeBucket: 'evening',
  timestamp: '2026-07-07T18:00:00Z',
};

const mockNotification: Notification = {
  id: 'test-notif-1',
  sourceApp: 'Messages',
  sender: 'Mom',
  previewText: 'call me when you can, nothing urgent',
  createdAt: '2026-07-07T18:00:00Z',
};

const mockLearnedPrior: LearnedPrior = {
  sender: 'Mom',
  sourceApp: 'Messages',
  urgencyProbability: 0.18,
  confidence: 'high',
};

const baseInput: Tier3Input = {
  context: mockContext,
  notification: mockNotification,
  learnedPrior: mockLearnedPrior,
};

// ─── Helper: Create a mock Gemini API response ──────────────────

function geminiResponse(text: string) {
  return {
    candidates: [
      {
        content: {
          parts: [{ text }],
        },
      },
    ],
  };
}

// ─── validateAndParseResponse (pure validation, no network) ──────

describe('validateAndParseResponse', () => {
  it('parses a valid response correctly', () => {
    const raw = JSON.stringify({
      priority: 'batch',
      reasoning:
        'Mom said "nothing urgent" — safe to batch while user is idle at home.',
    });

    const result = validateAndParseResponse(raw);
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('nothing urgent');
  });

  it('accepts all valid priority values', () => {
    for (const priority of ['urgent', 'batch', 'silence']) {
      const raw = JSON.stringify({ priority, reasoning: 'test' });
      const result = validateAndParseResponse(raw);
      expect(result.priority).toBe(priority);
    }
  });

  it('falls back to batch on malformed JSON', () => {
    const result = validateAndParseResponse('this is not json {{{');
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('malformed JSON');
  });

  it('falls back to batch on empty string', () => {
    const result = validateAndParseResponse('');
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('malformed JSON');
  });

  it('falls back to batch when priority is missing', () => {
    const raw = JSON.stringify({ reasoning: 'some reasoning' });
    const result = validateAndParseResponse(raw);
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('invalid priority');
  });

  it('falls back to batch when priority is invalid', () => {
    const raw = JSON.stringify({
      priority: 'critical',
      reasoning: 'test',
    });
    const result = validateAndParseResponse(raw);
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('invalid priority');
  });

  it('falls back to batch when priority is not a string', () => {
    const raw = JSON.stringify({ priority: 42, reasoning: 'test' });
    const result = validateAndParseResponse(raw);
    expect(result.priority).toBe('batch');
  });

  it('uses fallback text when reasoning is missing', () => {
    const raw = JSON.stringify({ priority: 'urgent' });
    const result = validateAndParseResponse(raw);
    expect(result.priority).toBe('urgent');
    expect(result.reasoning).toBe('No reasoning provided by LLM.');
  });

  it('uses fallback text when reasoning is empty string', () => {
    const raw = JSON.stringify({ priority: 'silence', reasoning: '' });
    const result = validateAndParseResponse(raw);
    expect(result.priority).toBe('silence');
    expect(result.reasoning).toBe('No reasoning provided by LLM.');
  });

  it('falls back to batch when response is an array', () => {
    const raw = JSON.stringify([{ priority: 'urgent', reasoning: 'test' }]);
    const result = validateAndParseResponse(raw);
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('non-object');
  });

  it('falls back to batch when response is null', () => {
    const raw = 'null';
    const result = validateAndParseResponse(raw);
    expect(result.priority).toBe('batch');
  });

  it('falls back to batch when response is a primitive', () => {
    const raw = '"just a string"';
    const result = validateAndParseResponse(raw);
    expect(result.priority).toBe('batch');
  });
});

// ─── callTier3LLM (integration with mocked fetch) ───────────────

// Use globalThis to mock fetch in a way that works without @types/node
const _globalThis = globalThis as any;

describe('callTier3LLM', () => {
  const originalFetch = _globalThis.fetch;
  const originalEnv = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_GEMINI_API_KEY = 'test-api-key';
  });

  afterEach(() => {
    _globalThis.fetch = originalFetch;
    if (originalEnv !== undefined) {
      process.env.EXPO_PUBLIC_GEMINI_API_KEY = originalEnv;
    } else {
      delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    }
  });

  it('returns parsed result from a valid Gemini response', async () => {
    const validBody = geminiResponse(
      JSON.stringify({
        priority: 'batch',
        reasoning: 'Mom said nothing urgent, user is idle — batch.',
      })
    );

    _globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(validBody),
    });

    const result = await callTier3LLM(baseInput);
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('nothing urgent');

    // Verify fetch was called with correct URL containing model name
    const fetchCall = (_globalThis.fetch as jest.Mock).mock.calls[0];
    expect(fetchCall[0]).toContain('gemini-2.5-flash');
    expect(fetchCall[0]).toContain('generateContent');
  });

  it('sends learned_prior in the prompt when provided', async () => {
    _globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve(
          geminiResponse(
            JSON.stringify({ priority: 'batch', reasoning: 'test' })
          )
        ),
    });

    await callTier3LLM(baseInput);

    // Verify the request body includes the learned_prior
    const fetchCall = (_globalThis.fetch as jest.Mock).mock.calls[0];
    const body = JSON.parse(fetchCall[1].body);
    const userPrompt = body.contents[0].parts[0].text;
    expect(userPrompt).toContain('learned_prior');
    expect(userPrompt).toContain('0.18');
    expect(userPrompt).toContain('"confidence": "high"');
  });

  it('omits learned_prior from prompt when null', async () => {
    _globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve(
          geminiResponse(
            JSON.stringify({ priority: 'urgent', reasoning: 'test' })
          )
        ),
    });

    await callTier3LLM({
      ...baseInput,
      learnedPrior: null,
    });

    const fetchCall = (_globalThis.fetch as jest.Mock).mock.calls[0];
    const body = JSON.parse(fetchCall[1].body);
    const userPrompt = body.contents[0].parts[0].text;
    expect(userPrompt).not.toContain('learned_prior');
  });

  it('uses structured output config in Gemini request', async () => {
    _globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve(
          geminiResponse(
            JSON.stringify({ priority: 'batch', reasoning: 'test' })
          )
        ),
    });

    await callTier3LLM(baseInput);

    const fetchCall = (_globalThis.fetch as jest.Mock).mock.calls[0];
    const body = JSON.parse(fetchCall[1].body);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseSchema).toBeDefined();
    expect(body.generationConfig.responseSchema.properties.priority.enum).toEqual([
      'urgent',
      'batch',
      'silence',
    ]);
  });

  it('falls back to batch when Gemini returns malformed JSON', async () => {
    _globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve(
          geminiResponse('I think this is urgent because...')
        ),
    });

    const result = await callTier3LLM(baseInput);
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('malformed JSON');
  });

  it('falls back to batch when Gemini response is missing candidates', async () => {
    _globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ candidates: [] }),
    });

    const result = await callTier3LLM(baseInput);
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('failed');
  });

  it('falls back to batch on HTTP error', async () => {
    _globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      text: () => Promise.resolve('Rate limited'),
    });

    const result = await callTier3LLM(baseInput);
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('429');
  });

  it('falls back to batch on network error', async () => {
    _globalThis.fetch = jest.fn().mockRejectedValue(new Error('Network timeout'));

    const result = await callTier3LLM(baseInput);
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('Network timeout');
  });

  it('falls back to batch when API key is not set', async () => {
    delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    // Set a spy BEFORE calling the function to verify it's not called
    const mockFetch = jest.fn();
    _globalThis.fetch = mockFetch;

    const result = await callTier3LLM(baseInput);
    expect(result.priority).toBe('batch');
    expect(result.reasoning).toContain('not configured');

    // Verify fetch was NOT called
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('includes system instruction in request', async () => {
    _globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve(
          geminiResponse(
            JSON.stringify({ priority: 'silence', reasoning: 'spam' })
          )
        ),
    });

    await callTier3LLM(baseInput);

    const fetchCall = (_globalThis.fetch as jest.Mock).mock.calls[0];
    const body = JSON.parse(fetchCall[1].body);
    expect(body.system_instruction.parts[0].text).toContain(
      'notification triage assistant'
    );
  });
});
