import {
  ExtractedEntitiesSummary,
  GrievanceCategoryName,
  PriorityLevel,
  RelatedComplaintReference,
  SentimentLabel,
  SupportedLanguage,
  UrgencyLevel,
} from './complaint';

export interface PhraseMappingEntry {
  id: string;
  pattern: string;
  replacement: string;
  languageType: 'Kannada' | 'Roman Kannada' | 'Mixed' | 'Abbreviation';
  enabled: boolean;
}

export interface SentimentLexiconEntry {
  term: string;
  polarity: 'positive' | 'negative';
  weight: number;
  language: 'English' | 'Kannada' | 'Roman Kannada';
}

export interface LanguageDetectionResult {
  language: SupportedLanguage;
  confidence: number;
  kannadaCharRatio: number;
  romanKannadaTokenCount: number;
  englishTokenCount: number;
  unsupportedScriptRatio: number;
  notes: string;
}

export interface NormalizationResult {
  originalText: string;
  normalizedText: string;
  appliedPhraseMappings: string[];
  tokens: string[];
  filteredTokens: string[];
  ngrams: string[];
  characterCount: number;
  wordCount: number;
}

export interface TfIdfVocabulary {
  terms: string[];
  termToIndex: Map<string, number>;
  idf: number[];
  documentCount: number;
}

export type SparseVector = Record<string, number>;

export interface ClassificationScore {
  category: GrievanceCategoryName;
  probability: number;
  logScore: number;
  matchedTerms: string[];
}

export interface NaiveBayesModel {
  version: string;
  trainedAt: string;
  categories: GrievanceCategoryName[];
  trainingCount: number;
  vocabularySize: number;
  alpha: number;
  classPriors: Record<GrievanceCategoryName, number>;
  classTotalTokens: Record<GrievanceCategoryName, number>;
  tokenCounts: Record<GrievanceCategoryName, Record<string, number>>;
  vocabulary: string[];
}

export interface LogisticRegressionModel {
  version: string;
  trainedAt: string;
  categories: GrievanceCategoryName[];
  vocabulary: string[];
  idf: number[];
  weights: Record<GrievanceCategoryName, number[]>;
  biases: Record<GrievanceCategoryName, number>;
  trainingAccuracy: number;
}

export interface ClassificationResult {
  category: GrievanceCategoryName;
  confidence: number;
  modelVersion: string;
  classProbabilities: Record<GrievanceCategoryName, number>;
  scores: ClassificationScore[];
  matchedKeywords: string[];
  logisticRegressionComparison?: {
    predictedCategory: GrievanceCategoryName;
    confidence: number;
  };
}

export interface SentimentAnalysisResult {
  sentiment: SentimentLabel;
  score: number; // -1.0 to +1.0
  strength: number; // 0.0 to 1.0 rule strength / confidence
  hasMixedSentiment: boolean;
  reasoningSignals: string[];
  positiveSignals: string[];
  negativeSignals: string[];
}

export interface PriorityEvaluationResult {
  urgency: UrgencyLevel;
  priority: PriorityLevel;
  urgencyScore: number; // 0 to 100
  reasons: string[];
  triggers: string[];
}

export interface DuplicateMatchResult {
  isDuplicate: boolean;
  matchedGroupId: string | null;
  matchedComplaintId: string | null;
  similarityScore: number;
  relatedComplaints: RelatedComplaintReference[];
}

export interface SummarizationResult {
  summary: string;
  sentenceCount: number;
  selectedSentenceIndices: number[];
}

export interface NlpPipelineOutput {
  validationPassed: boolean;
  languageDetection: LanguageDetectionResult;
  normalization: NormalizationResult;
  tfidfVector: SparseVector;
  classification: ClassificationResult;
  sentiment: SentimentAnalysisResult;
  priority: PriorityEvaluationResult;
  similarity: DuplicateMatchResult;
  informationExtraction: ExtractedEntitiesSummary;
  summarization: SummarizationResult;
  processedAt: string;
  processingTimeMs: number;
}
