import {
  NormalizationResult,
  SentimentAnalysisResult,
  SentimentLabel,
  SentimentLexiconEntry,
} from '../types';
import {
  DEFAULT_SENTIMENT_LEXICON,
  PRESERVED_NEGATIONS,
  SENTIMENT_INTENSIFIERS,
} from './languageResources';

export function analyzeSentiment(
  rawText: string,
  normalization: NormalizationResult,
  customLexicon?: SentimentLexiconEntry[]
): SentimentAnalysisResult {
  const lexicon = customLexicon ?? DEFAULT_SENTIMENT_LEXICON;
  const lexiconMap = new Map<string, SentimentLexiconEntry>();
  for (const entry of lexicon) {
    lexiconMap.set(entry.term.toLowerCase(), entry);
  }

  // Use tokens from normalizedText (where phrases like "work agtilla" -> "not working" & negations are preserved)
  const tokens = normalization.tokens;
  const reasoningSignals: string[] = [];
  const positiveSignals: string[] = [];
  const negativeSignals: string[] = [];

  let positiveTotal = 0;
  let negativeTotal = 0;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const entry = lexiconMap.get(token);
    if (!entry) continue;

    // Inspect preceding 1..2 tokens for negation or intensifier
    const prev1 = i >= 1 ? tokens[i - 1] : '';
    const prev2 = i >= 2 ? tokens[i - 2] : '';

    const hasNegationBefore =
      PRESERVED_NEGATIONS.has(prev1) || PRESERVED_NEGATIONS.has(prev2);
    const hasNegationAfter =
      i + 1 < tokens.length && PRESERVED_NEGATIONS.has(tokens[i + 1]);

    const isNegated = hasNegationBefore || hasNegationAfter;

    const isIntensified =
      SENTIMENT_INTENSIFIERS.has(prev1) || SENTIMENT_INTENSIFIERS.has(prev2);
    const mult = isIntensified ? 1.4 : 1.0;

    let effectivePolarity = entry.polarity;
    let effectiveWeight = entry.weight * mult;

    if (isNegated) {
      // Negation flips positive -> negative strongly (e.g. "not working", "not good")
      // and flips negative -> mild positive/neutral (e.g. "no problem")
      if (entry.polarity === 'positive') {
        effectivePolarity = 'negative';
        effectiveWeight = Math.max(1.4, entry.weight * 1.15 * mult);
        reasoningSignals.push(
          `negation-flip: ${prev1 || tokens[i + 1]} + ${token} (-${effectiveWeight.toFixed(1)})`
        );
      } else {
        effectivePolarity = 'positive';
        effectiveWeight = entry.weight * 0.55;
        reasoningSignals.push(
          `negation-mitigated: ${prev1 || tokens[i + 1]} + ${token} (+${effectiveWeight.toFixed(1)})`
        );
      }
    } else {
      const prefix = isIntensified ? 'intensified-' : '';
      const sign = effectivePolarity === 'positive' ? '+' : '-';
      reasoningSignals.push(
        `${prefix}${effectivePolarity}: ${token} (${sign}${effectiveWeight.toFixed(1)})`
      );
    }

    if (effectivePolarity === 'positive') {
      positiveTotal += effectiveWeight;
      positiveSignals.push(token);
    } else {
      negativeTotal += effectiveWeight;
      negativeSignals.push(isNegated ? `not ${token}` : token);
    }
  }

  // Handle standalone unavailability / non-functioning phrases and Kannada negative verbal suffixes
  const normLower = normalization.normalizedText.toLowerCase();
  const nonFunctioningPhrases = [
    'not available',
    'not coming',
    'not happening',
    'not opening',
    'not downloadable',
    'not updated',
    'not received',
    'not published',
    'not enough',
    'not proper',
    'not heating',
    'did not ring',
    'no hot water',
    'no water',
    'no running water',
  ];
  for (const phrase of nonFunctioningPhrases) {
    if (normLower.includes(phrase)) {
      negativeTotal += 1.6;
      negativeSignals.push(phrase);
      reasoningSignals.push(`unavailability: ${phrase} (-1.6)`);
    }
  }

  // Morphologically detect Kannada negative verbal suffixes (-ುತ್ತಿಲ್ಲ / -ಾಗಿಲ್ಲ / -ಕ್ಕಿಲ್ಲ / -ಡಿಲ್ಲ)
  // when not already matched in the sentiment lexicon
  for (const tok of tokens) {
    if (
      !lexiconMap.has(tok) &&
      /[\u0C80-\u0CFF]{2,}(?:ುತ್ತಿಲ್ಲ|ಾಗಿಲ್ಲ|ಕ್ಕಿಲ್ಲ|ಡಿಲ್ಲ|ಲಿಲ್ಲ)$/.test(tok)
    ) {
      negativeTotal += 1.5;
      negativeSignals.push(tok);
      reasoningSignals.push(`kannada-negation-verb: ${tok} (-1.5)`);
    }
  }

  const net = positiveTotal - negativeTotal;
  const totalMagnitude = positiveTotal + negativeTotal;

  // Normalize score smoothly to [-1, +1]
  let score = totalMagnitude === 0 ? 0 : net / Math.max(totalMagnitude, 3.0);
  const exclamationCount = (rawText.match(/!/g) ?? []).length;
  if (exclamationCount > 0 && score < 0) {
    score = Math.max(-1, score - Math.min(0.1, exclamationCount * 0.03));
  }
  score = Number(Math.max(-1, Math.min(1, score)).toFixed(2));

  const hasMixedSentiment = positiveTotal > 0.6 && negativeTotal > 0.6;

  let sentiment: SentimentLabel = 'Neutral';
  if (score <= -0.14 || (negativeTotal > positiveTotal + 0.5)) {
    sentiment = 'Negative';
  } else if (score >= 0.16 || (positiveTotal > negativeTotal + 0.5)) {
    sentiment = 'Positive';
  } else {
    sentiment = 'Neutral';
  }

  // Rule strength / confidence reflects how clear the lexical evidence is
  const margin = Math.abs(positiveTotal - negativeTotal);
  const strength =
    totalMagnitude === 0
      ? 0.45
      : Number(
          Math.min(0.96, 0.52 + Math.min(margin, 4) * 0.11 - (hasMixedSentiment ? 0.08 : 0)).toFixed(2)
        );

  if (hasMixedSentiment) {
    reasoningSignals.push('mixed-sentiment: both positive and negative expressions detected');
  }

  return {
    sentiment,
    score,
    strength,
    hasMixedSentiment,
    reasoningSignals: Array.from(new Set(reasoningSignals)).slice(0, 8),
    positiveSignals: Array.from(new Set(positiveSignals)),
    negativeSignals: Array.from(new Set(negativeSignals)),
  };
}
