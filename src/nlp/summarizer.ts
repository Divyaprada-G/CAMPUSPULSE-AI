import { SummarizationResult } from '../types';
import { removeStopWordsPreservingNegations, tokenizeText } from './normalizer';

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function tokenOverlapRatio(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let shared = 0;
  for (const item of setA) {
    if (setB.has(item)) shared += 1;
  }
  return shared / Math.min(setA.size, setB.size);
}

export function summarizeComplaint(
  rawText: string,
  maxSentences: number = 2,
  maxLength: number = 180
): SummarizationResult {
  const cleaned = rawText.trim();
  const sentences = splitSentences(cleaned);

  if (sentences.length === 0) {
    return {
      summary: '',
      sentenceCount: 0,
      selectedSentenceIndices: [],
    };
  }

  if (sentences.length === 1 && cleaned.length <= maxLength) {
    return {
      summary: cleaned,
      sentenceCount: 1,
      selectedSentenceIndices: [0],
    };
  }

  // Compute keyword frequency across document
  const docTokens = removeStopWordsPreservingNegations(tokenizeText(cleaned));
  const freq = new Map<string, number>();
  for (const tok of docTokens) {
    freq.set(tok, (freq.get(tok) ?? 0) + 1);
  }

  const scored = sentences.map((sentence, idx) => {
    const sTokens = removeStopWordsPreservingNegations(tokenizeText(sentence));
    let score = 0;
    for (const tok of sTokens) {
      score += freq.get(tok) ?? 0;
    }
    const normalizedScore = sTokens.length > 0 ? score / Math.sqrt(sTokens.length) : 0;
    // Slight lead bias for first sentence
    const positionBonus = idx === 0 ? 1.15 : 1.0;

    return {
      idx,
      sentence,
      tokens: sTokens,
      score: normalizedScore * positionBonus,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const selected: typeof scored = [];
  for (const candidate of scored) {
    if (selected.length >= maxSentences) break;
    // Redundancy check against already chosen sentences
    const isRedundant = selected.some(
      (s) => tokenOverlapRatio(s.tokens, candidate.tokens) > 0.65
    );
    if (!isRedundant) {
      selected.push(candidate);
    }
  }

  // Restore original sentence narrative order
  selected.sort((a, b) => a.idx - b.idx);

  let summary = selected.map((s) => s.sentence).join(' ').trim();
  if (summary.length > maxLength) {
    summary = `${summary.slice(0, maxLength - 3).trim()}...`;
  }

  return {
    summary,
    sentenceCount: sentences.length,
    selectedSentenceIndices: selected.map((s) => s.idx),
  };
}
