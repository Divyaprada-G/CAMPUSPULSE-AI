import {
  LanguageDetectionResult,
  PhraseMappingEntry,
  PreferredLanguageInput,
  SupportedLanguage,
} from '../types';
import {
  DEFAULT_PHRASE_MAPPINGS,
  ROMAN_KANNADA_INDICATORS,
} from './languageResources';

const KANNADA_CHAR_REGEX = /[\u0C80-\u0CFF]/g;
const LATIN_WORD_REGEX = /[a-zA-Z]+/g;
// Detect scripts other than Latin, Kannada, digits, or standard punctuation
const OTHER_SCRIPT_CHAR_REGEX =
  /[\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0D00-\u0D7F\u0600-\u06FF\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/g;

export function detectLanguage(
  text: string,
  preferred?: PreferredLanguageInput,
  customPhrases?: PhraseMappingEntry[]
): LanguageDetectionResult {
  const cleaned = text.trim();
  const nonSpaceChars = cleaned.replace(/\s+/g, '');
  const totalChars = Math.max(nonSpaceChars.length, 1);

  const kannadaMatches = cleaned.match(KANNADA_CHAR_REGEX) ?? [];
  const otherScriptMatches = cleaned.match(OTHER_SCRIPT_CHAR_REGEX) ?? [];
  const kannadaCharRatio = kannadaMatches.length / totalChars;
  const unsupportedScriptRatio = otherScriptMatches.length / totalChars;

  const lower = cleaned.toLowerCase();
  const latinWords = lower.match(LATIN_WORD_REGEX) ?? [];

  // Build indicator set including custom Roman Kannada phrase tokens
  const phraseIndicators = new Set(ROMAN_KANNADA_INDICATORS);
  const phrases = customPhrases ?? DEFAULT_PHRASE_MAPPINGS;
  for (const entry of phrases) {
    if (entry.enabled && entry.languageType === 'Roman Kannada') {
      for (const tok of entry.pattern.toLowerCase().split(/\s+/)) {
        if (tok.length >= 3) phraseIndicators.add(tok);
      }
    }
  }

  let romanKannadaTokenCount = 0;
  let englishTokenCount = 0;

  for (const word of latinWords) {
    if (phraseIndicators.has(word)) {
      romanKannadaTokenCount += 1;
    } else if (word.length >= 2) {
      englishTokenCount += 1;
    }
  }

  let detected: SupportedLanguage = 'Unknown';
  let confidence = 0.5;
  let notes = '';

  if (cleaned.length < 2 || (kannadaMatches.length === 0 && latinWords.length === 0)) {
    detected = 'Unknown';
    confidence = 0.35;
    notes = 'Input contains no recognizable English or Kannada words.';
  } else if (unsupportedScriptRatio > 0.25) {
    detected = 'Unknown';
    confidence = Number(Math.min(0.92, 0.55 + unsupportedScriptRatio * 0.4).toFixed(2));
    notes = 'Detected unsupported script characters outside English/Kannada.';
  } else if (kannadaCharRatio >= 0.55) {
    detected = 'Kannada';
    confidence = Math.min(0.96, 0.76 + kannadaCharRatio * 0.2);
    notes = 'Predominantly Kannada Unicode script.';
  } else if (kannadaCharRatio > 0.05 && latinWords.length > 0) {
    detected = 'Mixed Kannada-English';
    confidence = Math.min(0.94, 0.72 + kannadaCharRatio * 0.3);
    notes = 'Contains both Kannada Unicode script and Latin words.';
  } else if (kannadaCharRatio > 0.05) {
    detected = 'Kannada';
    confidence = 0.81;
    notes = 'Kannada Unicode characters detected.';
  } else if (romanKannadaTokenCount >= 2) {
    const romanRatio = romanKannadaTokenCount / Math.max(latinWords.length, 1);
    if (romanRatio >= 0.48) {
      detected = 'Roman Kannada';
      confidence = Math.min(0.93, 0.68 + romanRatio * 0.25);
      notes = `Identified ${romanKannadaTokenCount} Roman Kannada indicator token(s).`;
    } else {
      detected = 'Mixed Kannada-English';
      confidence = Math.min(0.91, 0.68 + romanRatio * 0.32);
      notes = `Code-mixed text (${romanKannadaTokenCount} Roman Kannada, ${englishTokenCount} English tokens).`;
    }
  } else if (romanKannadaTokenCount === 1 && latinWords.length <= 14) {
    detected = 'Mixed Kannada-English';
    confidence = 0.74;
    notes = 'Single Roman Kannada marker within short Latin-script text.';
  } else if (englishTokenCount > 0) {
    detected = 'English';
    confidence = Math.min(0.95, 0.75 + Math.min(englishTokenCount, 10) * 0.02);
    notes = 'Latin-script text without Roman Kannada markers; heuristic estimate.';
  }

  // Respect explicit user preference if provided and text is valid
  if (
    preferred &&
    preferred !== 'Auto-detect' &&
    detected !== 'Unknown'
  ) {
    if (preferred === detected) {
      confidence = Math.min(0.97, confidence + 0.03);
    } else {
      detected = preferred;
      confidence = 0.86;
      notes = `User selected preferred language (${preferred}).`;
    }
  }

  return {
    language: detected,
    confidence: Number(confidence.toFixed(2)),
    kannadaCharRatio: Number(kannadaCharRatio.toFixed(3)),
    romanKannadaTokenCount,
    englishTokenCount,
    unsupportedScriptRatio: Number(unsupportedScriptRatio.toFixed(3)),
    notes,
  };
}
