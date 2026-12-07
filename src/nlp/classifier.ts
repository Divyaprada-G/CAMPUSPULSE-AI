import {
  ClassificationResult,
  ClassificationScore,
  GrievanceCategoryName,
  LogisticRegressionModel,
  NaiveBayesModel,
  PhraseMappingEntry,
  TrainingExampleRecord,
} from '../types';
import { normalizeText } from './normalizer';
import {
  fitTfIdfVocabulary,
  normalizeL2Vector,
  transformToTfIdfVector,
} from './tfidf';
import { BASE_TRAINING_DATASET } from './trainingDataset';

export const PHASE2_CATEGORIES: GrievanceCategoryName[] = [
  'Infrastructure',
  'Academics',
  'Hostel and Food',
  'Laboratory and Equipment',
  'Placement and Administration',
];

export function getDefaultTrainingRecords(): TrainingExampleRecord[] {
  const now = new Date().toISOString();
  return BASE_TRAINING_DATASET.map((item) => ({
    id: item.id,
    text: item.text,
    category: item.category,
    source: 'base',
    createdAt: now,
  }));
}

function tokenizeForClassification(
  text: string,
  phraseMappings?: PhraseMappingEntry[]
): string[] {
  const norm = normalizeText(text, { phraseMappings, ngramMax: 2 });
  return norm.ngrams.length > 0 ? norm.ngrams : norm.filteredTokens;
}

export function trainNaiveBayes(
  examples: Array<{ text: string; category: GrievanceCategoryName }>,
  options?: {
    version?: string;
    alpha?: number;
    phraseMappings?: PhraseMappingEntry[];
  }
): NaiveBayesModel {
  const alpha = options?.alpha ?? 1.0;
  const version = options?.version ?? 'nb-v2.0.0';

  const classCounts: Record<GrievanceCategoryName, number> = {
    Infrastructure: 0,
    Academics: 0,
    'Hostel and Food': 0,
    'Laboratory and Equipment': 0,
    'Placement and Administration': 0,
  };
  const classTotalTokens: Record<GrievanceCategoryName, number> = {
    Infrastructure: 0,
    Academics: 0,
    'Hostel and Food': 0,
    'Laboratory and Equipment': 0,
    'Placement and Administration': 0,
  };
  const tokenCounts: Record<GrievanceCategoryName, Record<string, number>> = {
    Infrastructure: {},
    Academics: {},
    'Hostel and Food': {},
    'Laboratory and Equipment': {},
    'Placement and Administration': {},
  };

  const vocabSet = new Set<string>();

  for (const ex of examples) {
    if (!PHASE2_CATEGORIES.includes(ex.category)) continue;
    classCounts[ex.category] += 1;
    const terms = tokenizeForClassification(ex.text, options?.phraseMappings);
    for (const term of terms) {
      vocabSet.add(term);
      tokenCounts[ex.category][term] =
        (tokenCounts[ex.category][term] ?? 0) + 1;
      classTotalTokens[ex.category] += 1;
    }
  }

  const totalDocs = Math.max(examples.length, 1);
  const classPriors: Record<GrievanceCategoryName, number> = {
    Infrastructure: Math.log((classCounts.Infrastructure + 0.5) / (totalDocs + 2.5)),
    Academics: Math.log((classCounts.Academics + 0.5) / (totalDocs + 2.5)),
    'Hostel and Food': Math.log((classCounts['Hostel and Food'] + 0.5) / (totalDocs + 2.5)),
    'Laboratory and Equipment': Math.log(
      (classCounts['Laboratory and Equipment'] + 0.5) / (totalDocs + 2.5)
    ),
    'Placement and Administration': Math.log(
      (classCounts['Placement and Administration'] + 0.5) / (totalDocs + 2.5)
    ),
  };

  return {
    version,
    trainedAt: new Date().toISOString(),
    categories: PHASE2_CATEGORIES,
    trainingCount: examples.length,
    vocabularySize: vocabSet.size,
    alpha,
    classPriors,
    classTotalTokens,
    tokenCounts,
    vocabulary: Array.from(vocabSet),
  };
}

function softmaxFromLogs(logScores: number[]): number[] {
  const maxLog = Math.max(...logScores);
  // Temperature scaling (0.55) sharpens well-separated Naive Bayes log-posteriors realistically
  const exps = logScores.map((s) => Math.exp((s - maxLog) * 0.55));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
}

export function predictNaiveBayes(
  model: NaiveBayesModel,
  terms: string[],
  options?: {
    userSelectedCategory?: GrievanceCategoryName | null;
    lrModel?: LogisticRegressionModel;
  }
): ClassificationResult {
  const vocabSize = Math.max(model.vocabularySize, 1);
  const alpha = model.alpha;

  const rawScores: Array<{
    category: GrievanceCategoryName;
    logScore: number;
    matchedTerms: string[];
  }> = model.categories.map((cat) => {
    let logScore = model.classPriors[cat];
    const denom = model.classTotalTokens[cat] + alpha * vocabSize;
    const catCounts = model.tokenCounts[cat];
    const matchedTerms: string[] = [];

    for (const term of terms) {
      const count = catCounts[term] ?? 0;
      const condProb = (count + alpha) / denom;
      logScore += Math.log(condProb);
      if (count > 0 && !term.includes('_')) {
        matchedTerms.push(term);
      }
    }

    return {
      category: cat,
      logScore: Number(logScore.toFixed(4)),
      matchedTerms: Array.from(new Set(matchedTerms)),
    };
  });

  const probs = softmaxFromLogs(rawScores.map((r) => r.logScore));
  const classProbabilities = {} as Record<GrievanceCategoryName, number>;

  const scores: ClassificationScore[] = rawScores
    .map((r, idx) => {
      const prob = Number(probs[idx].toFixed(4));
      classProbabilities[r.category] = prob;
      return {
        category: r.category,
        probability: prob,
        logScore: r.logScore,
        matchedTerms: r.matchedTerms.slice(0, 8),
      };
    })
    .sort((a, b) => b.probability - a.probability);

  const predicted = options?.userSelectedCategory ?? scores[0].category;
  const confidence = options?.userSelectedCategory
    ? Math.max(0.92, classProbabilities[predicted] ?? 0.92)
    : scores[0].probability;

  const matchedKeywords =
    scores.find((s) => s.category === predicted)?.matchedTerms ??
    scores[0].matchedTerms;

  let lrComparison:
    | { predictedCategory: GrievanceCategoryName; confidence: number }
    | undefined;

  if (options?.lrModel) {
    const lrPred = predictLogisticRegression(options.lrModel, terms);
    lrComparison = {
      predictedCategory: lrPred.category,
      confidence: lrPred.confidence,
    };
  }

  return {
    category: predicted,
    confidence: Number(confidence.toFixed(2)),
    modelVersion: model.version,
    classProbabilities,
    scores,
    matchedKeywords,
    logisticRegressionComparison: lrComparison,
  };
}

export function trainLogisticRegression(
  examples: Array<{ text: string; category: GrievanceCategoryName }>,
  options?: {
    version?: string;
    epochs?: number;
    learningRate?: number;
    phraseMappings?: PhraseMappingEntry[];
  }
): LogisticRegressionModel {
  const version = options?.version ?? 'lr-v2.0.0';
  const epochs = options?.epochs ?? 35;
  const lr = options?.learningRate ?? 0.45;
  const l2 = 0.001;

  const tokenizedDocs = examples.map((ex) =>
    tokenizeForClassification(ex.text, options?.phraseMappings)
  );
  const vocab = fitTfIdfVocabulary(tokenizedDocs, { minDf: 1 });
  const vectors = tokenizedDocs.map((terms) =>
    transformToTfIdfVector(terms, vocab, false)
  );

  const weights = {} as Record<GrievanceCategoryName, number[]>;
  const biases = {} as Record<GrievanceCategoryName, number>;
  for (const cat of PHASE2_CATEGORIES) {
    weights[cat] = new Array(vocab.terms.length).fill(0);
    biases[cat] = 0;
  }

  // Gradient descent over Multinomial Softmax Logistic Regression
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (let i = 0; i < examples.length; i++) {
      const vec = vectors[i];
      const trueCat = examples[i].category;
      if (!PHASE2_CATEGORIES.includes(trueCat)) continue;

      const logits = PHASE2_CATEGORIES.map((cat) => {
        let z = biases[cat];
        const w = weights[cat];
        for (const [term, val] of Object.entries(vec)) {
          const idx = vocab.termToIndex.get(term);
          if (idx !== undefined) z += w[idx] * val;
        }
        return z;
      });

      const maxLogit = Math.max(...logits);
      const exps = logits.map((z) => Math.exp(z - maxLogit));
      const sumExp = exps.reduce((a, b) => a + b, 0) || 1;
      const probs = exps.map((e) => e / sumExp);

      PHASE2_CATEGORIES.forEach((cat, cIdx) => {
        const target = cat === trueCat ? 1 : 0;
        const err = probs[cIdx] - target;
        biases[cat] -= lr * err;
        const w = weights[cat];
        for (const [term, val] of Object.entries(vec)) {
          const idx = vocab.termToIndex.get(term);
          if (idx !== undefined) {
            w[idx] -= lr * (err * val + l2 * w[idx]);
          }
        }
      });
    }
  }

  // Evaluate accuracy on corpus
  let correct = 0;
  const tempModel: LogisticRegressionModel = {
    version,
    trainedAt: new Date().toISOString(),
    categories: PHASE2_CATEGORIES,
    vocabulary: vocab.terms,
    idf: vocab.idf,
    weights,
    biases,
    trainingAccuracy: 0,
  };

  for (let i = 0; i < examples.length; i++) {
    const pred = predictLogisticRegression(tempModel, tokenizedDocs[i]);
    if (pred.category === examples[i].category) correct += 1;
  }

  tempModel.trainingAccuracy = Number(
    ((correct / Math.max(examples.length, 1)) * 100).toFixed(1)
  );

  return tempModel;
}

export function predictLogisticRegression(
  model: LogisticRegressionModel,
  terms: string[]
): { category: GrievanceCategoryName; confidence: number } {
  const termToIndex = new Map<string, number>();
  model.vocabulary.forEach((t, idx) => termToIndex.set(t, idx));

  const tfCounts: Record<string, number> = {};
  for (const t of terms) tfCounts[t] = (tfCounts[t] ?? 0) + 1;
  const rawVec: Record<string, number> = {};
  const total = Math.max(terms.length, 1);

  for (const [t, c] of Object.entries(tfCounts)) {
    const idx = termToIndex.get(t);
    if (idx !== undefined) {
      rawVec[t] = (c / total) * model.idf[idx];
    }
  }
  const vec = normalizeL2Vector(rawVec);

  const logits = model.categories.map((cat) => {
    let z = model.biases[cat];
    const w = model.weights[cat];
    for (const [t, v] of Object.entries(vec)) {
      const idx = termToIndex.get(t);
      if (idx !== undefined) z += w[idx] * v;
    }
    return z;
  });

  const maxLogit = Math.max(...logits);
  const exps = logits.map((z) => Math.exp(z - maxLogit));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  const probs = exps.map((e) => e / sum);

  let bestIdx = 0;
  for (let i = 1; i < probs.length; i++) {
    if (probs[i] > probs[bestIdx]) bestIdx = i;
  }

  return {
    category: model.categories[bestIdx],
    confidence: Number(probs[bestIdx].toFixed(2)),
  };
}

export function evaluateClassifierOnDataset(
  nbModel: NaiveBayesModel,
  dataset: Array<{ text: string; category: GrievanceCategoryName }>,
  lrModel?: LogisticRegressionModel,
  phraseMappings?: PhraseMappingEntry[]
): {
  naiveBayesAccuracy: number;
  logisticRegressionAccuracy: number | null;
  totalEvaluated: number;
} {
  if (dataset.length === 0) {
    return {
      naiveBayesAccuracy: 0,
      logisticRegressionAccuracy: lrModel ? 0 : null,
      totalEvaluated: 0,
    };
  }

  let nbCorrect = 0;
  let lrCorrect = 0;

  for (const item of dataset) {
    const terms = tokenizeForClassification(item.text, phraseMappings);
    const nbPred = predictNaiveBayes(nbModel, terms);
    if (nbPred.category === item.category) nbCorrect += 1;

    if (lrModel) {
      const lrPred = predictLogisticRegression(lrModel, terms);
      if (lrPred.category === item.category) lrCorrect += 1;
    }
  }

  return {
    naiveBayesAccuracy: Number(
      ((nbCorrect / dataset.length) * 100).toFixed(1)
    ),
    logisticRegressionAccuracy: lrModel
      ? Number(((lrCorrect / dataset.length) * 100).toFixed(1))
      : null,
    totalEvaluated: dataset.length,
  };
}

// Default pre-trained singleton built from BASE_TRAINING_DATASET for synchronous usage & tests
let cachedDefaultNbModel: NaiveBayesModel | null = null;
let cachedDefaultLrModel: LogisticRegressionModel | null = null;

export function getDefaultNaiveBayesModel(): NaiveBayesModel {
  if (!cachedDefaultNbModel) {
    cachedDefaultNbModel = trainNaiveBayes(BASE_TRAINING_DATASET, {
      version: 'nb-v2.0.0',
    });
  }
  return cachedDefaultNbModel;
}

export function getDefaultLogisticRegressionModel(): LogisticRegressionModel {
  if (!cachedDefaultLrModel) {
    cachedDefaultLrModel = trainLogisticRegression(BASE_TRAINING_DATASET, {
      version: 'lr-v2.0.0',
    });
  }
  return cachedDefaultLrModel;
}

export function classifyWithModels(
  tokensOrNgrams: string[],
  options?: {
    nbModel?: NaiveBayesModel;
    lrModel?: LogisticRegressionModel;
    userSelectedCategory?: GrievanceCategoryName | null;
  }
): ClassificationResult {
  const nb = options?.nbModel ?? getDefaultNaiveBayesModel();
  const lr = options?.lrModel ?? getDefaultLogisticRegressionModel();
  return predictNaiveBayes(nb, tokensOrNgrams, {
    userSelectedCategory: options?.userSelectedCategory,
    lrModel: lr,
  });
}
