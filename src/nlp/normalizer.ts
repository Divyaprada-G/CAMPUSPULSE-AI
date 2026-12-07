import { NormalizationResult, PhraseMappingEntry } from '../types';
import {
  DEFAULT_PHRASE_MAPPINGS,
  PRESERVED_NEGATIONS,
  STOP_WORDS,
} from './languageResources';

function collapseRepeatedCharacters(input: string): string {
  // Collapse 3+ repeated Latin letters to 1 (e.g. "waterrrrr" -> "water", "noooo" -> "no", "badddd" -> "bad")
  // Preserve valid double letters like "oo", "ee", "ll", "ss" when length == 2
  return input.replace(/([a-zA-Z])\1{2,}/g, '$1');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractNgrams(
  tokens: string[],
  options: { minN?: number; maxN?: number } = {}
): string[] {
  const minN = options.minN ?? 1;
  const maxN = options.maxN ?? 2;
  const result: string[] = [];

  for (let n = minN; n <= maxN; n++) {
    if (n <= 0 || tokens.length < n) continue;
    for (let i = 0; i <= tokens.length - n; i++) {
      result.push(tokens.slice(i, i + n).join('_'));
    }
  }
  return result;
}

export function tokenizeText(text: string): string[] {
  return text.match(/[\u0C80-\u0CFF]+|[a-z0-9]+/gi)?.map((t) => t.toLowerCase()) ?? [];
}

export function removeStopWordsPreservingNegations(tokens: string[]): string[] {
  return tokens.filter((tok) => {
    if (PRESERVED_NEGATIONS.has(tok)) return true;
    if (tok.length <= 1) return false;
    return !STOP_WORDS.has(tok);
  });
}

export function normalizeText(
  rawText: string,
  options?: {
    phraseMappings?: PhraseMappingEntry[];
    ngramMax?: 1 | 2;
  }
): NormalizationResult {
  const nfc = rawText.normalize('NFC');

  // Punctuation & whitespace normalization (preserving sentence terminators)
  let working = nfc
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Lowercase Latin segments while preserving Kannada script intact
  working = working.replace(/[A-Za-z]+/g, (m) => m.toLowerCase());

  // Collapse exaggerated repeated characters
  working = collapseRepeatedCharacters(working);

  // Apply configurable Kannada/Roman-Kannada/Abbreviation phrase mappings (longest patterns first)
  const mappings = (options?.phraseMappings ?? DEFAULT_PHRASE_MAPPINGS)
    .filter((m) => m.enabled)
    .slice()
    .sort((a, b) => b.pattern.length - a.pattern.length);

  const appliedPhraseMappings: string[] = [];

  for (const mapping of mappings) {
    const patternLower = mapping.pattern.toLowerCase();
    const isAscii = /^[a-z0-9 -]+$/.test(patternLower);
    const regex = isAscii
      ? new RegExp(`\\b${escapeRegExp(patternLower)}\\b`, 'gi')
      : new RegExp(escapeRegExp(mapping.pattern), 'g');

    if (regex.test(working)) {
      working = working.replace(regex, mapping.replacement);
      appliedPhraseMappings.push(`${mapping.pattern} -> ${mapping.replacement}`);
    }
  }

  // Clean extra spaces introduced by replacements and strip non-sentence punctuation for tokenizing
  const normalizedText = working.replace(/\s{2,}/g, ' ').trim();
  const tokens = tokenizeText(normalizedText);
  const filteredTokens = removeStopWordsPreservingNegations(tokens);
  const ngrams = extractNgrams(filteredTokens, {
    minN: 1,
    maxN: options?.ngramMax ?? 2,
  });

  return {
    originalText: rawText,
    normalizedText,
    appliedPhraseMappings,
    tokens,
    filteredTokens,
    ngrams,
    characterCount: normalizedText.length,
    wordCount: tokens.length,
  };
}
