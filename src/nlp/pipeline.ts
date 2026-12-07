import {
  ComplaintRecord,
  GrievanceCategoryName,
  LogisticRegressionModel,
  NaiveBayesModel,
  NlpPipelineOutput,
  PhraseMappingEntry,
  PreferredLanguageInput,
  SentimentLexiconEntry,
} from '../types';
import { classifyWithModels } from './classifier';
import { findDuplicateAndRelatedComplaints } from './duplicateDetector';
import { extractInformation } from './informationExtractor';
import { detectLanguage } from './languageDetector';
import { normalizeText } from './normalizer';
import { evaluatePriority } from './priorityEngine';
import { analyzeSentiment } from './sentimentAnalyzer';
import { summarizeComplaint } from './summarizer';
import { fitTfIdfVocabulary, transformToTfIdfVector } from './tfidf';

export interface NlpPipelineOptions {
  preferredLanguage?: PreferredLanguageInput;
  userSelectedCategory?: GrievanceCategoryName | null;
  location?: string;
  existingComplaints?: ComplaintRecord[];
  similarityThreshold?: number;
  priorityThresholds?: { emergency: number; high: number; medium: number };
  nbModel?: NaiveBayesModel;
  lrModel?: LogisticRegressionModel;
  phraseMappings?: PhraseMappingEntry[];
  sentimentLexicon?: SentimentLexiconEntry[];
  ngramMax?: 1 | 2;
}

export function runLocalNlpPipeline(
  rawText: string,
  options?: NlpPipelineOptions
): NlpPipelineOutput {
  const started = performance.now();

  // 1. Validation
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    throw new Error('Complaint text cannot be empty.');
  }

  // 2. Language Identification
  const languageDetection = detectLanguage(
    trimmed,
    options?.preferredLanguage,
    options?.phraseMappings
  );

  // 3 & 4. Normalization, Kannada/Code-Mixed Phrase Handling & Tokenization
  const normalization = normalizeText(trimmed, {
    phraseMappings: options?.phraseMappings,
    ngramMax: options?.ngramMax ?? 2,
  });

  // 5. TF-IDF Feature Extraction
  const featureTerms =
    normalization.ngrams.length > 0
      ? normalization.ngrams
      : normalization.filteredTokens;
  const singleDocVocab = fitTfIdfVocabulary([featureTerms]);
  const tfidfVector = transformToTfIdfVector(featureTerms, singleDocVocab);

  // 6. Issue Classification (Multinomial Naive Bayes + Logistic Regression comparison)
  const classification = classifyWithModels(featureTerms, {
    nbModel: options?.nbModel,
    lrModel: options?.lrModel,
    userSelectedCategory: options?.userSelectedCategory,
  });

  // 7. Lexicon-Based Sentiment Analysis
  const sentiment = analyzeSentiment(
    trimmed,
    normalization,
    options?.sentimentLexicon
  );

  // 8 & 9. Similarity Analysis against stored complaints (when provided)
  const similarity = findDuplicateAndRelatedComplaints(
    trimmed,
    options?.location ?? '',
    classification.category,
    options?.existingComplaints ?? [],
    {
      threshold: options?.similarityThreshold ?? 0.38,
      phraseMappings: options?.phraseMappings,
    }
  );

  // 8b. Rule-Based Urgency & Priority Detection (incorporates repeated complaint count & thresholds)
  const priority = evaluatePriority(
    trimmed,
    normalization,
    classification,
    sentiment,
    {
      duplicateCount: similarity.relatedComplaints.filter(
        (r) => r.similarityScore >= (options?.similarityThreshold ?? 0.38)
      ).length,
      thresholds: options?.priorityThresholds,
    }
  );

  // 10. Information Extraction
  const informationExtraction = extractInformation(trimmed, normalization);

  // 11. Extractive Summarization
  const summarization = summarizeComplaint(trimmed);

  const elapsed = Math.max(
    0.2,
    Number((performance.now() - started).toFixed(2))
  );

  return {
    validationPassed: true,
    languageDetection,
    normalization,
    tfidfVector,
    classification,
    sentiment,
    priority,
    similarity,
    informationExtraction,
    summarization,
    processedAt: new Date().toISOString(),
    processingTimeMs: elapsed,
  };
}
