import {
  ComplaintRecord,
  PhraseMappingEntry,
  TfIdfTermWeight,
} from '../types';
import { normalizeText } from './normalizer';
import { summarizeComplaint } from './summarizer';
import {
  cosineSimilarity,
  fitTfIdfVocabulary,
  transformToTfIdfVector,
} from './tfidf';

export interface SemanticSearchMatch {
  complaint: ComplaintRecord;
  relevanceScore: number;
  cosineScore: number;
  keywordMatchCount: number;
  matchedTerms: string[];
}

export interface CorpusInsightsSummary {
  totalAnalyzed: number;
  summarySentences: string[];
  topKeywords: TfIdfTermWeight[];
  dominantCategory: string | null;
  highUrgencyCount: number;
}

export function searchComplaintsSemantic(
  query: string,
  complaints: ComplaintRecord[],
  options?: {
    phraseMappings?: PhraseMappingEntry[];
    minScore?: number;
    maxResults?: number;
  }
): SemanticSearchMatch[] {
  const trimmed = query.trim();
  if (!trimmed || complaints.length === 0) return [];

  const minScore = options?.minScore ?? 0.08;
  const maxResults = options?.maxResults ?? 25;

  const queryNorm = normalizeText(trimmed, {
    phraseMappings: options?.phraseMappings,
    ngramMax: 2,
  });
  const queryTerms =
    queryNorm.ngrams.length > 0
      ? queryNorm.ngrams
      : queryNorm.filteredTokens;
  const queryUnigrams = queryNorm.filteredTokens;

  const docTermLists = complaints.map((c) => {
    const combined = `${c.originalText} ${c.category} ${c.location} ${c.department}`;
    const norm = normalizeText(combined, {
      phraseMappings: options?.phraseMappings,
      ngramMax: 2,
    });
    return norm.ngrams.length > 0 ? norm.ngrams : norm.filteredTokens;
  });

  const vocab = fitTfIdfVocabulary([queryTerms, ...docTermLists]);
  const queryVec = transformToTfIdfVector(queryTerms, vocab);
  const queryLower = trimmed.toLowerCase();

  const matches: SemanticSearchMatch[] = [];

  for (let i = 0; i < complaints.length; i++) {
    const complaint = complaints[i];
    const docTerms = docTermLists[i];
    const docVec = transformToTfIdfVector(docTerms, vocab);
    const cos = cosineSimilarity(queryVec, docVec);

    const docTermSet = new Set(docTerms);
    const matchedTerms = queryUnigrams.filter(
      (t) => docTermSet.has(t) || complaint.originalText.toLowerCase().includes(t)
    );

    const idBoost = complaint.id.toLowerCase().includes(queryLower) ? 0.55 : 0;
    const exactSubstringBoost =
      complaint.originalText.toLowerCase().includes(queryLower) ||
      complaint.normalizedText.toLowerCase().includes(queryLower)
        ? 0.25
        : 0;

    const combinedScore = Math.min(
      0.99,
      Number((cos + idBoost + exactSubstringBoost).toFixed(3))
    );

    if (combinedScore >= minScore || matchedTerms.length > 0) {
      matches.push({
        complaint,
        relevanceScore: combinedScore,
        cosineScore: Number(cos.toFixed(3)),
        keywordMatchCount: matchedTerms.length,
        matchedTerms: Array.from(new Set(matchedTerms)).slice(0, 8),
      });
    }
  }

  return matches
    .sort((a, b) => {
      if (b.relevanceScore !== a.relevanceScore) {
        return b.relevanceScore - a.relevanceScore;
      }
      return b.keywordMatchCount - a.keywordMatchCount;
    })
    .slice(0, maxResults);
}

export function summarizeCorpusInsights(
  complaints: ComplaintRecord[],
  options?: { phraseMappings?: PhraseMappingEntry[]; maxSentences?: number }
): CorpusInsightsSummary {
  if (complaints.length === 0) {
    return {
      totalAnalyzed: 0,
      summarySentences: [],
      topKeywords: [],
      dominantCategory: null,
      highUrgencyCount: 0,
    };
  }

  const maxSentences = options?.maxSentences ?? 3;
  const termLists = complaints.map((c) => {
    const norm = normalizeText(c.originalText, {
      phraseMappings: options?.phraseMappings,
      ngramMax: 1,
    });
    return norm.filteredTokens.filter((t) => t.length > 2);
  });

  const vocab = fitTfIdfVocabulary(termLists);
  const aggregatedWeights = new Map<string, number>();

  for (let i = 0; i < complaints.length; i++) {
    const vec = transformToTfIdfVector(termLists[i], vocab);
    for (const [term, weight] of Object.entries(vec)) {
      aggregatedWeights.set(term, (aggregatedWeights.get(term) ?? 0) + weight);
    }
  }

  const topKeywords: TfIdfTermWeight[] = Array.from(aggregatedWeights.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([term, weight]) => ({
      term,
      weight: Number((weight / complaints.length).toFixed(3)),
    }));

  // Rank representative complaint excerpts using keyword coverage + urgency score
  const topTermSet = new Set(topKeywords.map((k) => k.term));
  const rankedDocs = complaints
    .map((c, idx) => {
      const tokens = new Set(termLists[idx]);
      let coverage = 0;
      for (const term of topTermSet) {
        if (tokens.has(term)) coverage += 1;
      }
      const urgencyBonus =
        c.urgency === 'Emergency'
          ? 2.5
          : c.urgency === 'High'
            ? 1.5
            : 0.5;
      return {
        complaint: c,
        tokens,
        score: coverage + urgencyBonus,
      };
    })
    .sort((a, b) => b.score - a.score);

  const summarySentences: string[] = [];
  const seenTokens: Set<string>[] = [];

  for (const candidate of rankedDocs) {
    if (summarySentences.length >= maxSentences) break;
    const isNearDuplicate = seenTokens.some((prev) => {
      if (prev.size === 0 || candidate.tokens.size === 0) return false;
      let shared = 0;
      for (const t of candidate.tokens) {
        if (prev.has(t)) shared += 1;
      }
      return shared / Math.min(prev.size, candidate.tokens.size) > 0.6;
    });
    if (isNearDuplicate) continue;

    const extracted = summarizeComplaint(candidate.complaint.originalText, 1, 160);
    if (extracted.summary) {
      summarySentences.push(
        `[${candidate.complaint.id} · ${candidate.complaint.category}] ${extracted.summary}`
      );
      seenTokens.push(candidate.tokens);
    }
  }

  const catCounts = new Map<string, number>();
  let highUrgencyCount = 0;
  for (const c of complaints) {
    catCounts.set(c.category, (catCounts.get(c.category) ?? 0) + 1);
    if (c.urgency === 'Emergency' || c.urgency === 'High') {
      highUrgencyCount += 1;
    }
  }

  const dominantCategory =
    Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return {
    totalAnalyzed: complaints.length,
    summarySentences,
    topKeywords,
    dominantCategory,
    highUrgencyCount,
  };
}
