/**
 * Privacy Redaction — Content Sanitization
 *
 * Strips sensitive patterns from notification preview_text before
 * it's sent to the Tier 3 LLM (per spec §10).
 *
 * Patterns redacted:
 * - OTP / verification codes (6-digit codes)
 * - Credit/debit card numbers (13-19 digit sequences)
 * - SSN-like patterns (XXX-XX-XXXX)
 * - Phone numbers
 * - Email addresses
 *
 * The redacted text is safe to send to an external API.
 * Original text is stored locally (and subject to retention policy).
 */

import { Notification } from '../types';

// ─── Redaction Patterns ─────────────────────────────────────────

interface RedactionRule {
  name: string;
  pattern: RegExp;
  replacement: string;
}

const REDACTION_RULES: RedactionRule[] = [
  {
    name: 'otp_code',
    // Matches 4-8 digit codes, often preceded by "code", "OTP", "is", "pin"
    pattern: /\b(?:code|otp|pin|verification|token)\s*(?:is|:)?\s*(\d{4,8})\b/gi,
    replacement: '[OTP_REDACTED]',
  },
  {
    name: 'standalone_otp',
    // Standalone 6-digit codes (common OTP length)
    pattern: /\b(\d{6})\b/g,
    replacement: '[CODE_REDACTED]',
  },
  {
    name: 'credit_card',
    // 13-19 digit card numbers, with optional spaces/dashes
    pattern: /\b(\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{1,7})\b/g,
    replacement: '[CARD_REDACTED]',
  },
  {
    name: 'ssn',
    // SSN pattern: XXX-XX-XXXX
    pattern: /\b(\d{3}-\d{2}-\d{4})\b/g,
    replacement: '[SSN_REDACTED]',
  },
  {
    name: 'phone_number',
    // US phone numbers: (XXX) XXX-XXXX, XXX-XXX-XXXX, +1XXXXXXXXXX
    pattern: /(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)?\d{3}[\s.-]?\d{4}\b/g,
    replacement: '[PHONE_REDACTED]',
  },
  {
    name: 'email',
    // Email addresses
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    replacement: '[EMAIL_REDACTED]',
  },
];

// ─── Redaction Functions ────────────────────────────────────────

/**
 * Redact sensitive patterns from text.
 *
 * @param text - Raw notification preview text
 * @returns Redacted text safe for external API calls
 */
export function redactText(text: string): string {
  let redacted = text;

  for (const rule of REDACTION_RULES) {
    redacted = redacted.replace(rule.pattern, rule.replacement);
  }

  return redacted;
}

/**
 * Create a redacted copy of a notification for Tier 3 LLM calls.
 * The original notification is NOT modified.
 *
 * @param notification - Original notification with sensitive preview text
 * @returns New notification with redacted preview text
 */
export function redactNotification(notification: Notification): Notification {
  return {
    ...notification,
    previewText: redactText(notification.previewText),
  };
}

/**
 * Check if a text contains any patterns that would be redacted.
 * Useful for UI indicators (e.g., showing a "sensitive" badge).
 */
export function containsSensitiveContent(text: string): boolean {
  return REDACTION_RULES.some((rule) => rule.pattern.test(text));
}
