const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Sanitizes free-text user inputs safely while preserving English,
 * Kannada Unicode (\u0C80-\u0CFF), punctuation, and line breaks.
 * Strips null bytes, ASCII control chars (other than \n and \t),
 * zero-width spoofing characters, and enforces a maximum length.
 */
export function sanitizeUserText(
  raw: unknown,
  maxLength: number = 4000
): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\u200B\u200E\u200F\u202A-\u202E]/g, '')
    .trim();

  if (cleaned.length <= maxLength) return cleaned;
  return cleaned.slice(0, maxLength).trim();
}

/**
 * Validates that a dynamic string contains at least one alphanumeric
 * or Kannada-script character (rejects pure symbol/control payloads).
 */
export function hasMeaningfulContent(text: string): boolean {
  return /[a-zA-Z0-9\u0C80-\u0CFF]/.test(text);
}

/**
 * Neutralizes spreadsheet formula injection (CSV/TSV injection) by prefixing
 * leading '=', '+', '-', '@', '\t', or '\r' triggers with a single quote.
 */
export function neutralizeCsvFormula(value: unknown): string {
  const str = String(value ?? '');
  if (str.length === 0) return '';
  if (/^[\s]*[=+\-@]/.test(str) || str.startsWith('\t') || str.startsWith('\r')) {
    return `'${str}`;
  }
  return str;
}

/**
 * Recursively strips prototype-pollution keys from parsed untrusted JSON.
 */
export function stripDangerousKeys<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item)) as unknown as T;
  }
  if (input !== null && typeof input === 'object') {
    const cleanObj: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      cleanObj[key] = stripDangerousKeys(val);
    }
    return cleanObj as T;
  }
  return input;
}

export function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length < 10) return false;
  const ms = Date.parse(value);
  return !Number.isNaN(ms);
}
