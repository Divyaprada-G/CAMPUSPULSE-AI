import {
  ComplaintRecord,
  GrievanceCategoryName,
  LogisticRegressionModel,
  NaiveBayesModel,
  PhraseMappingEntry,
  SentimentLabel,
  SentimentLexiconEntry,
} from '../types';
import {
  PHASE2_CATEGORIES,
  getDefaultLogisticRegressionModel,
  getDefaultNaiveBayesModel,
  predictLogisticRegression,
  predictNaiveBayes,
} from './classifier';
import {
  HELD_OUT_DUPLICATE_PAIRS,
  HELD_OUT_RETRIEVAL_CORPUS,
  HELD_OUT_RETRIEVAL_QUERIES,
  HELD_OUT_TEST_SET,
  HeldOutDuplicatePair,
  HeldOutLabeledExample,
  HeldOutRetrievalDoc,
  HeldOutRetrievalQuery,
} from './heldOutDataset';
import { buildDuplicateFeatureTerms } from './duplicateDetector';
import {
  DEFAULT_PHRASE_MAPPINGS,
  DEFAULT_SENTIMENT_LEXICON,
  STOP_WORDS,
} from './languageResources';
import { normalizeText, tokenizeText } from './normalizer';
import { searchComplaintsSemantic } from './searchEngine';
import { analyzeSentiment } from './sentimentAnalyzer';
import {
  cosineSimilarity,
  fitTfIdfVocabulary,
  transformToTfIdfVector,
} from './tfidf';
import { BASE_TRAINING_DATASET } from './trainingDataset';

export interface ClassMetricsRow<L extends string> {
  label: L;
  support: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface MulticlassEvaluationResult<L extends string> {
  total: number;
  accuracy: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  labels: L[];
  confusionMatrix: number[][];
  perClass: ClassMetricsRow<L>[];
}

export interface BinaryEvaluationResult {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface RetrievalPrecisionResult {
  queryCount: number;
  precisionAt1: number;
  precisionAt3: number;
  precisionAt5: number;
}

export interface FullHeldOutBenchmarkReport {
  datasetSummary: {
    baseTrainingCount: number;
    heldOutTestCount: number;
    duplicatePairsCount: number;
    retrievalCorpusCount: number;
    retrievalQueryCount: number;
    disjointVerified: boolean;
  };
  classification: {
    naiveBayes: MulticlassEvaluationResult<GrievanceCategoryName>;
    logisticRegression: MulticlassEvaluationResult<GrievanceCategoryName>;
  };
  sentiment: MulticlassEvaluationResult<SentimentLabel>;
  duplicateDetection: {
    keywordJaccard: BinaryEvaluationResult;
    tfidfCosine: BinaryEvaluationResult;
  };
  retrieval: {
    keywordMatch: RetrievalPrecisionResult;
    tfidfSemantic: RetrievalPrecisionResult;
  };
  executionTimeMs: number;
}

export function computeMulticlassMetrics<L extends string>(
  yTrue: L[],
  yPred: L[],
  labels: L[]
): MulticlassEvaluationResult<L> {
  const n = labels.length;
  const idxMap = new Map<L, number>();
  labels.forEach((l, i) => idxMap.set(l, i));

  const matrix: number[][] = Array.from({ length: n }, () =>
    new Array(n).fill(0)
  );
  let correct = 0;

  for (let i = 0; i < yTrue.length; i++) {
    const tIdx = idxMap.get(yTrue[i]);
    const pIdx = idxMap.get(yPred[i]);
    if (tIdx === undefined || pIdx === undefined) continue;
    matrix[tIdx][pIdx] += 1;
    if (tIdx === pIdx) correct += 1;
  }

  const perClass: ClassMetricsRow<L>[] = labels.map((label, c) => {
    const tp = matrix[c][c];
    let fp = 0;
    let fn = 0;
    let support = 0;
    for (let i = 0; i < n; i++) {
      support += matrix[c][i];
      if (i !== c) {
        fp += matrix[i][c];
        fn += matrix[c][i];
      }
    }
    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 =
      precision + recall === 0
        ? 0
        : (2 * precision * recall) / (precision + recall);

    return {
      label,
      support,
      precision: Number((precision * 100).toFixed(1)),
      recall: Number((recall * 100).toFixed(1)),
      f1: Number((f1 * 100).toFixed(1)),
    };
  });

  const activeClasses = perClass.filter((r) => r.support > 0);
  const denom = Math.max(activeClasses.length, 1);

  return {
    total: yTrue.length,
    accuracy: Number(((correct / Math.max(yTrue.length, 1)) * 100).toFixed(1)),
    macroPrecision: Number(
      (
        activeClasses.reduce((s, r) => s + r.precision, 0) / denom
      ).toFixed(1)
    ),
    macroRecall: Number(
      (activeClasses.reduce((s, r) => s + r.recall, 0) / denom).toFixed(1)
    ),
    macroF1: Number(
      (activeClasses.reduce((s, r) => s + r.f1, 0) / denom).toFixed(1)
    ),
    labels,
    confusionMatrix: matrix,
    perClass,
  };
}

export function evaluateHeldOutClassifiers(
  testSet: HeldOutLabeledExample[] = HELD_OUT_TEST_SET,
  options?: {
    nbModel?: NaiveBayesModel;
    lrModel?: LogisticRegressionModel;
    phraseMappings?: PhraseMappingEntry[];
  }
): {
  naiveBayes: MulticlassEvaluationResult<GrievanceCategoryName>;
  logisticRegression: MulticlassEvaluationResult<GrievanceCategoryName>;
} {
  const nb = options?.nbModel ?? getDefaultNaiveBayesModel();
  const lr = options?.lrModel ?? getDefaultLogisticRegressionModel();
  const mappings = options?.phraseMappings ?? DEFAULT_PHRASE_MAPPINGS;

  const yTrue: GrievanceCategoryName[] = [];
  const nbPreds: GrievanceCategoryName[] = [];
  const lrPreds: GrievanceCategoryName[] = [];

  for (const item of testSet) {
    const norm = normalizeText(item.text, {
      phraseMappings: mappings,
      ngramMax: 2,
    });
    const terms = norm.ngrams.length > 0 ? norm.ngrams : norm.filteredTokens;
    yTrue.push(item.category);
    nbPreds.push(predictNaiveBayes(nb, terms).category);
    lrPreds.push(predictLogisticRegression(lr, terms).category);
  }

  return {
    naiveBayes: computeMulticlassMetrics(yTrue, nbPreds, PHASE2_CATEGORIES),
    logisticRegression: computeMulticlassMetrics(
      yTrue,
      lrPreds,
      PHASE2_CATEGORIES
    ),
  };
}

export function evaluateHeldOutSentiment(
  testSet: HeldOutLabeledExample[] = HELD_OUT_TEST_SET,
  options?: {
    phraseMappings?: PhraseMappingEntry[];
    sentimentLexicon?: SentimentLexiconEntry[];
  }
): MulticlassEvaluationResult<SentimentLabel> {
  const mappings = options?.phraseMappings ?? DEFAULT_PHRASE_MAPPINGS;
  const lexicon = options?.sentimentLexicon ?? DEFAULT_SENTIMENT_LEXICON;
  const labels: SentimentLabel[] = ['Negative', 'Neutral', 'Positive'];

  const yTrue: SentimentLabel[] = [];
  const yPred: SentimentLabel[] = [];

  for (const item of testSet) {
    const norm = normalizeText(item.text, {
      phraseMappings: mappings,
      ngramMax: 2,
    });
    const sent = analyzeSentiment(item.text, norm, lexicon);
    yTrue.push(item.sentiment);
    yPred.push(sent.sentiment);
  }

  return computeMulticlassMetrics(yTrue, yPred, labels);
}

function computeBinaryMetrics(
  results: Array<{ truth: boolean; pred: boolean }>
): BinaryEvaluationResult {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (const r of results) {
    if (r.truth && r.pred) tp += 1;
    else if (!r.truth && r.pred) fp += 1;
    else if (r.truth && !r.pred) fn += 1;
    else tn += 1;
  }

  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 =
    precision + recall === 0
      ? 0
      : (2 * precision * recall) / (precision + recall);
  const accuracy = (tp + tn) / Math.max(results.length, 1);

  return {
    tp,
    fp,
    fn,
    tn,
    accuracy: Number((accuracy * 100).toFixed(1)),
    precision: Number((precision * 100).toFixed(1)),
    recall: Number((recall * 100).toFixed(1)),
    f1: Number((f1 * 100).toFixed(1)),
  };
}

export function evaluateDuplicateDetectionComparison(
  pairs: HeldOutDuplicatePair[] = HELD_OUT_DUPLICATE_PAIRS,
  options?: {
    jaccardThreshold?: number;
    tfidfThreshold?: number;
    phraseMappings?: PhraseMappingEntry[];
  }
): {
  keywordJaccard: BinaryEvaluationResult;
  tfidfCosine: BinaryEvaluationResult;
} {
  const jaccardThreshold = options?.jaccardThreshold ?? 0.35;
  const tfidfThreshold = options?.tfidfThreshold ?? 0.36;
  const mappings = options?.phraseMappings ?? DEFAULT_PHRASE_MAPPINGS;

  const allDocs = pairs.flatMap((p) => [
    buildDuplicateFeatureTerms(p.textA, mappings),
    buildDuplicateFeatureTerms(p.textB, mappings),
  ]);
  const corpusVocab = fitTfIdfVocabulary(allDocs);

  const jaccardEval: Array<{ truth: boolean; pred: boolean }> = [];
  const tfidfEval: Array<{ truth: boolean; pred: boolean }> = [];

  for (const pair of pairs) {
    // Naive keyword Jaccard baseline (raw tokens without phrase mapping or TF-IDF weighting)
    const rawA = tokenizeText(pair.textA).filter(
      (t) => t.length > 2 && !STOP_WORDS.has(t)
    );
    const rawB = tokenizeText(pair.textB).filter(
      (t) => t.length > 2 && !STOP_WORDS.has(t)
    );
    const setA = new Set(rawA);
    const setB = new Set(rawB);
    let intersection = 0;
    for (const t of setA) {
      if (setB.has(t)) intersection += 1;
    }
    const union = setA.size + setB.size - intersection;
    const jaccard = union === 0 ? 0 : intersection / union;
    jaccardEval.push({
      truth: pair.isDuplicate,
      pred: jaccard >= jaccardThreshold,
    });

    const termsA = buildDuplicateFeatureTerms(pair.textA, mappings);
    const termsB = buildDuplicateFeatureTerms(pair.textB, mappings);
    const vecA = transformToTfIdfVector(termsA, corpusVocab);
    const vecB = transformToTfIdfVector(termsB, corpusVocab);
    let sim = cosineSimilarity(vecA, vecB);
    if (sim > 0.12 && pair.categoryA === pair.categoryB) sim += 0.03;
    if (
      sim > 0.12 &&
      pair.locationA.toLowerCase() === pair.locationB.toLowerCase()
    ) {
      sim += 0.05;
    }
    tfidfEval.push({
      truth: pair.isDuplicate,
      pred: Math.min(0.99, sim) >= tfidfThreshold,
    });
  }

  return {
    keywordJaccard: computeBinaryMetrics(jaccardEval),
    tfidfCosine: computeBinaryMetrics(tfidfEval),
  };
}

function toComplaintStub(doc: HeldOutRetrievalDoc): ComplaintRecord {
  const norm = normalizeText(doc.text, {
    phraseMappings: DEFAULT_PHRASE_MAPPINGS,
    ngramMax: 2,
  });
  return {
    id: doc.id,
    originalText: doc.text,
    normalizedText: norm.normalizedText,
    preferredLanguage: 'Auto-detect',
    language: 'English',
    category: doc.category,
    sentiment: 'Negative',
    sentimentScore: -0.5,
    urgency: 'Medium',
    priority: 'Medium',
    location: doc.location,
    department: doc.department,
    isAnonymous: false,
    consentAccepted: true,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    status: 'Pending',
    duplicateGroupId: null,
    processingResultId: `NLP-${doc.id}`,
    processingResult: {
      detectedLanguage: 'English',
      languageConfidence: 0.9,
      predictedCategory: doc.category,
      categoryConfidence: 0.9,
      sentimentScore: -0.5,
      sentimentLabel: 'Negative',
      urgencyScore: 40,
      urgencyLevel: 'Medium',
      priorityLevel: 'Medium',
      matchedKeywords: [],
      duplicateSimilarity: null,
      processedAt: '2026-11-01T10:00:00.000Z',
    },
    statusHistory: [],
    adminRemarks: [],
    source: 'user',
    isSample: false,
  };
}

function meanPrecisionAtK(
  rankedIdsPerQuery: string[][],
  relevantSets: Set<string>[],
  k: number
): number {
  let sum = 0;
  for (let i = 0; i < rankedIdsPerQuery.length; i++) {
    const topK = rankedIdsPerQuery[i].slice(0, k);
    const relSet = relevantSets[i];
    const hits = topK.filter((id) => relSet.has(id)).length;
    const denom = Math.min(k, Math.max(relSet.size, 1));
    sum += hits / denom;
  }
  return Number(((sum / Math.max(rankedIdsPerQuery.length, 1)) * 100).toFixed(1));
}

export function evaluateRetrievalPrecisionAtK(
  docs: HeldOutRetrievalDoc[] = HELD_OUT_RETRIEVAL_CORPUS,
  queries: HeldOutRetrievalQuery[] = HELD_OUT_RETRIEVAL_QUERIES
): {
  keywordMatch: RetrievalPrecisionResult;
  tfidfSemantic: RetrievalPrecisionResult;
} {
  const complaints = docs.map(toComplaintStub);
  const relevantSets = queries.map((q) => new Set(q.relevantIds));

  const keywordRanked: string[][] = queries.map((q) => {
    const queryTokens = q.query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 2);

    return complaints
      .map((c) => {
        const hay = `${c.originalText} ${c.category} ${c.location}`.toLowerCase();
        const overlap = queryTokens.filter((t) => hay.includes(t)).length;
        return { id: c.id, overlap };
      })
      .filter((item) => item.overlap > 0)
      .sort((a, b) => b.overlap - a.overlap)
      .map((item) => item.id);
  });

  const semanticRanked: string[][] = queries.map((q) =>
    searchComplaintsSemantic(q.query, complaints, {
      phraseMappings: DEFAULT_PHRASE_MAPPINGS,
      minScore: 0.04,
      maxResults: 10,
    }).map((m) => m.complaint.id)
  );

  return {
    keywordMatch: {
      queryCount: queries.length,
      precisionAt1: meanPrecisionAtK(keywordRanked, relevantSets, 1),
      precisionAt3: meanPrecisionAtK(keywordRanked, relevantSets, 3),
      precisionAt5: meanPrecisionAtK(keywordRanked, relevantSets, 5),
    },
    tfidfSemantic: {
      queryCount: queries.length,
      precisionAt1: meanPrecisionAtK(semanticRanked, relevantSets, 1),
      precisionAt3: meanPrecisionAtK(semanticRanked, relevantSets, 3),
      precisionAt5: meanPrecisionAtK(semanticRanked, relevantSets, 5),
    },
  };
}

export function runFullHeldOutBenchmarkReport(): FullHeldOutBenchmarkReport {
  const start = performance.now();

  const trainTexts = new Set(
    BASE_TRAINING_DATASET.map((t) => t.text.trim().toLowerCase())
  );
  const disjointVerified = HELD_OUT_TEST_SET.every(
    (t) => !trainTexts.has(t.text.trim().toLowerCase())
  );

  const classification = evaluateHeldOutClassifiers();
  const sentiment = evaluateHeldOutSentiment();
  const duplicateDetection = evaluateDuplicateDetectionComparison();
  const retrieval = evaluateRetrievalPrecisionAtK();

  return {
    datasetSummary: {
      baseTrainingCount: BASE_TRAINING_DATASET.length,
      heldOutTestCount: HELD_OUT_TEST_SET.length,
      duplicatePairsCount: HELD_OUT_DUPLICATE_PAIRS.length,
      retrievalCorpusCount: HELD_OUT_RETRIEVAL_CORPUS.length,
      retrievalQueryCount: HELD_OUT_RETRIEVAL_QUERIES.length,
      disjointVerified,
    },
    classification,
    sentiment,
    duplicateDetection,
    retrieval,
    executionTimeMs: Number((performance.now() - start).toFixed(2)),
  };
}
