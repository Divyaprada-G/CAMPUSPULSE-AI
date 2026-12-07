import { SparseVector, TfIdfVocabulary } from '../types';

export function computeTermFrequency(
  terms: string[],
  sublinear: boolean = false
): Record<string, number> {
  const counts: Record<string, number> = {};
  if (terms.length === 0) return counts;

  for (const term of terms) {
    counts[term] = (counts[term] ?? 0) + 1;
  }

  const tf: Record<string, number> = {};
  for (const [term, count] of Object.entries(counts)) {
    tf[term] = sublinear
      ? 1 + Math.log(count)
      : count / terms.length;
  }
  return tf;
}

export function fitTfIdfVocabulary(
  documents: string[][],
  options: { minDf?: number } = {}
): TfIdfVocabulary {
  const minDf = options.minDf ?? 1;
  const docCount = documents.length;
  const dfMap = new Map<string, number>();

  for (const docTerms of documents) {
    const uniqueTerms = new Set(docTerms);
    for (const term of uniqueTerms) {
      dfMap.set(term, (dfMap.get(term) ?? 0) + 1);
    }
  }

  const terms: string[] = [];
  const termToIndex = new Map<string, number>();
  const idf: number[] = [];

  for (const [term, df] of Array.from(dfMap.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    if (df < minDf) continue;
    const idx = terms.length;
    terms.push(term);
    termToIndex.set(term, idx);
    // Smooth IDF: log((N + 1) / (df + 1)) + 1
    idf.push(Math.log((docCount + 1) / (df + 1)) + 1);
  }

  return {
    terms,
    termToIndex,
    idf,
    documentCount: docCount,
  };
}

export function normalizeL2Vector(vec: SparseVector): SparseVector {
  let sumSquares = 0;
  for (const val of Object.values(vec)) {
    sumSquares += val * val;
  }
  const norm = Math.sqrt(sumSquares);
  if (norm === 0) return {};

  const normalized: SparseVector = {};
  for (const [key, val] of Object.entries(vec)) {
    normalized[key] = Number((val / norm).toFixed(6));
  }
  return normalized;
}

export function transformToTfIdfVector(
  terms: string[],
  vocab: TfIdfVocabulary,
  sublinearTf: boolean = false
): SparseVector {
  const tf = computeTermFrequency(terms, sublinearTf);
  const rawVec: SparseVector = {};

  for (const [term, tfVal] of Object.entries(tf)) {
    const idx = vocab.termToIndex.get(term);
    if (idx !== undefined) {
      rawVec[term] = tfVal * vocab.idf[idx];
    }
  }

  return normalizeL2Vector(rawVec);
}

export function cosineSimilarity(vecA: SparseVector, vecB: SparseVector): number {
  const keysA = Object.keys(vecA);
  const keysB = Object.keys(vecB);
  if (keysA.length === 0 || keysB.length === 0) return 0;

  let dot = 0;
  let normSqA = 0;
  let normSqB = 0;

  for (const k of keysA) {
    const va = vecA[k];
    normSqA += va * va;
    if (vecB[k] !== undefined) {
      dot += va * vecB[k];
    }
  }
  for (const k of keysB) {
    const vb = vecB[k];
    normSqB += vb * vb;
  }

  const denom = Math.sqrt(normSqA) * Math.sqrt(normSqB);
  if (denom === 0) return 0;

  const sim = dot / denom;
  return Number(Math.max(0, Math.min(1, sim)).toFixed(4));
}
