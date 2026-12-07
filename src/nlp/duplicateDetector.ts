import {
  ComplaintRecord,
  DuplicateMatchResult,
  PhraseMappingEntry,
  RelatedComplaintReference,
} from '../types';
import { normalizeText } from './normalizer';
import {
  cosineSimilarity,
  fitTfIdfVocabulary,
  transformToTfIdfVector,
} from './tfidf';

export function buildDuplicateFeatureTerms(
  text: string,
  phraseMappings?: PhraseMappingEntry[]
): string[] {
  const norm = normalizeText(text, { phraseMappings, ngramMax: 2 });
  if (norm.filteredTokens.length === 0) return norm.ngrams;
  const bigrams = norm.ngrams.filter((g) => g.includes('_'));
  // Weight canonical unigrams 2x relative to bigrams so rare df=1 bigrams
  // do not overwhelm shared domain concepts across 150+ document corpora.
  return [...norm.filteredTokens, ...norm.filteredTokens, ...bigrams];
}

export function computeTfIdfCosinePair(
  textA: string,
  textB: string,
  phraseMappings?: PhraseMappingEntry[]
): number {
  const termsA = buildDuplicateFeatureTerms(textA, phraseMappings);
  const termsB = buildDuplicateFeatureTerms(textB, phraseMappings);
  if (termsA.length === 0 || termsB.length === 0) return 0;

  const vocab = fitTfIdfVocabulary([termsA, termsB]);
  const vecA = transformToTfIdfVector(termsA, vocab);
  const vecB = transformToTfIdfVector(termsB, vocab);
  return cosineSimilarity(vecA, vecB);
}

export function findDuplicateAndRelatedComplaints(
  candidateText: string,
  candidateLocation: string,
  candidateCategory: string,
  existingComplaints: ComplaintRecord[],
  options?: {
    threshold?: number;
    relatedThreshold?: number;
    maxRelated?: number;
    phraseMappings?: PhraseMappingEntry[];
    excludeComplaintId?: string;
  }
): DuplicateMatchResult {
  const threshold = options?.threshold ?? 0.38;
  const relatedThreshold = options?.relatedThreshold ?? 0.18;
  const maxRelated = options?.maxRelated ?? 4;

  const filteredExisting = existingComplaints.filter(
    (c) => c.id !== options?.excludeComplaintId
  );

  if (filteredExisting.length === 0) {
    return {
      isDuplicate: false,
      matchedGroupId: null,
      matchedComplaintId: null,
      similarityScore: 0,
      relatedComplaints: [],
    };
  }

  const candidateTerms = buildDuplicateFeatureTerms(
    candidateText,
    options?.phraseMappings
  );
  const existingTermLists = filteredExisting.map((c) =>
    buildDuplicateFeatureTerms(c.originalText, options?.phraseMappings)
  );

  const vocab = fitTfIdfVocabulary([candidateTerms, ...existingTermLists]);
  const candidateVec = transformToTfIdfVector(candidateTerms, vocab);

  const scored: Array<{
    complaint: ComplaintRecord;
    score: number;
  }> = [];

  for (let i = 0; i < filteredExisting.length; i++) {
    const existing = filteredExisting[i];
    const existingVec = transformToTfIdfVector(existingTermLists[i], vocab);
    let sim = cosineSimilarity(candidateVec, existingVec);

    // Subtle contextual proximity adjustments when location or category matches
    if (
      sim > 0.12 &&
      existing.category === candidateCategory
    ) {
      sim += 0.03;
    }
    if (
      sim > 0.12 &&
      existing.location &&
      candidateLocation &&
      existing.location.toLowerCase() === candidateLocation.toLowerCase()
    ) {
      sim += 0.05;
    }

    sim = Number(Math.min(0.99, sim).toFixed(3));
    if (sim >= relatedThreshold) {
      scored.push({ complaint: existing, score: sim });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const relatedComplaints: RelatedComplaintReference[] = scored
    .slice(0, maxRelated)
    .map((s) => ({
      complaintId: s.complaint.id,
      similarityScore: s.score,
      excerpt:
        s.complaint.originalText.length > 96
          ? `${s.complaint.originalText.slice(0, 96)}...`
          : s.complaint.originalText,
      category: s.complaint.category,
      status: s.complaint.status,
    }));

  const top = scored[0];
  if (top && top.score >= threshold) {
    return {
      isDuplicate: true,
      matchedGroupId: top.complaint.duplicateGroupId ?? null,
      matchedComplaintId: top.complaint.id,
      similarityScore: top.score,
      relatedComplaints,
    };
  }

  return {
    isDuplicate: false,
    matchedGroupId: null,
    matchedComplaintId: null,
    similarityScore: top ? top.score : 0,
    relatedComplaints,
  };
}
