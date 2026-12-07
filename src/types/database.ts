import {
  ComplaintRecord,
  ComplaintStatus,
  ExtractedEntitiesSummary,
  GrievanceCategoryName,
  PriorityLevel,
  RelatedComplaintReference,
  SentimentLabel,
  SupportedLanguage,
  UrgencyLevel,
} from './complaint';
import {
  LogisticRegressionModel,
  NaiveBayesModel,
  PhraseMappingEntry,
  SentimentLexiconEntry,
  SparseVector,
} from './nlp';

export interface CategoryRecord {
  id: string;
  name: GrievanceCategoryName;
  description: string;
  defaultDepartment: string;
  slaHours: number;
  active: boolean;
}

export interface ProcessingResultRecord {
  id: string;
  complaintId: string;
  detectedLanguage: SupportedLanguage;
  languageConfidence: number;
  languageNotes?: string;
  normalizedText: string;
  canonicalTokens: string[];
  tfidfVector?: SparseVector;
  predictedCategory: GrievanceCategoryName;
  categoryConfidence: number;
  classProbabilities?: Record<GrievanceCategoryName, number>;
  modelVersion?: string;
  sentiment: SentimentLabel;
  sentimentScore: number;
  sentimentStrength?: number;
  sentimentSignals?: string[];
  urgency: UrgencyLevel;
  urgencyScore: number;
  urgencyReasons?: string[];
  priority: PriorityLevel;
  matchedKeywords: string[];
  extractedEntities?: ExtractedEntitiesSummary;
  relatedComplaints?: RelatedComplaintReference[];
  extractiveSummary?: string;
  processingTimeMs: number;
  processedAt: string;
  isSample: boolean;
}

export type DuplicateGroupStatus =
  | 'Active'
  | 'Under Review'
  | 'Resolved'
  | 'Dismissed';

export interface DuplicateGroupRecord {
  id: string;
  title: string;
  category: GrievanceCategoryName;
  primaryComplaintId: string;
  complaintIds: string[];
  similarityScore: number;
  memberSimilarities?: Record<string, number>;
  mainIssueSummary?: string;
  confirmed?: boolean;
  status: DuplicateGroupStatus;
  createdAt: string;
  updatedAt: string;
  isSample: boolean;
}

export interface DepartmentRecord {
  id: string;
  name: string;
  headTitle: string;
  email: string;
  active: boolean;
}

export interface LocationRecord {
  id: string;
  name: string;
  zone: string;
  active: boolean;
}

export type ActivityActionType =
  | 'COMPLAINT_SUBMITTED'
  | 'STATUS_CHANGED'
  | 'DEPARTMENT_ASSIGNED'
  | 'PRIORITY_CHANGED'
  | 'CLASSIFICATION_CORRECTED'
  | 'MODEL_RETRAINED'
  | 'PHRASE_DICTIONARY_UPDATED'
  | 'SENTIMENT_DICTIONARY_UPDATED'
  | 'CATEGORY_UPDATED'
  | 'REMARK_ADDED'
  | 'DUPLICATE_LINKED'
  | 'DUPLICATE_GROUP_UPDATED'
  | 'DUPLICATE_CONFIRMED'
  | 'DUPLICATE_MEMBER_REMOVED'
  | 'DUPLICATE_GROUPS_MERGED'
  | 'SAMPLE_DATA_LOADED'
  | 'SAMPLE_DATA_CLEARED'
  | 'CSV_IMPORTED'
  | 'BACKUP_EXPORTED'
  | 'BACKUP_RESTORED'
  | 'SETTINGS_UPDATED';

export interface ActivityLogRecord {
  id: string;
  complaintId?: string | null;
  action: ActivityActionType;
  actor: string;
  summary: string;
  details?: string;
  timestamp: string;
  isSample?: boolean;
}

export interface PriorityThresholds {
  emergency: number;
  high: number;
  medium: number;
}

export interface ApplicationSettingsRecord {
  id: 'default';
  duplicateSimilarityThreshold: number;
  priorityThresholds: PriorityThresholds;
  autoAssignDepartment: boolean;
  defaultStudentLanguage: 'Auto-detect' | Exclude<SupportedLanguage, 'Unknown'>;
  requireConsentBeforeSubmit: boolean;
  anonymizeByDefault: boolean;
  ngramMax: 1 | 2;
  schemaVersion: number;
  updatedAt: string;
}

export interface EvaluationResultRecord {
  id: string;
  runName: string;
  modelVersion?: string;
  evaluatedAt: string;
  totalEvaluated: number;
  categoryAccuracy: number;
  logisticRegressionAccuracy?: number;
  languageDistribution: Record<SupportedLanguage, number>;
  duplicateClustersFound: number;
  averageProcessingMs: number;
  notes: string;
}

export interface TrainingExampleRecord {
  id: string;
  text: string;
  category: GrievanceCategoryName;
  language?: SupportedLanguage;
  source: 'base' | 'admin_correction';
  complaintId?: string;
  createdAt: string;
}

export interface NlpModelRecord {
  id: 'active';
  version: string;
  naiveBayes: NaiveBayesModel;
  logisticRegression?: LogisticRegressionModel;
  trainingSampleCount: number;
  adminCorrectionCount: number;
  naiveBayesAccuracy: number;
  logisticRegressionAccuracy?: number;
  updatedAt: string;
}

export interface PhraseMappingsResourceRecord {
  id: 'phrase_mappings';
  entries: PhraseMappingEntry[];
  updatedAt: string;
}

export interface SentimentLexiconResourceRecord {
  id: 'sentiment_lexicon';
  entries: SentimentLexiconEntry[];
  updatedAt: string;
}

export type LanguageResourceRecord =
  | PhraseMappingsResourceRecord
  | SentimentLexiconResourceRecord;

export interface DatabaseBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  appName: 'CampusPulse AI';
  tables: {
    complaints: ComplaintRecord[];
    categories: CategoryRecord[];
    processingResults: ProcessingResultRecord[];
    duplicateGroups: DuplicateGroupRecord[];
    departments: DepartmentRecord[];
    locations: LocationRecord[];
    activityLogs: ActivityLogRecord[];
    applicationSettings: ApplicationSettingsRecord[];
    evaluationResults: EvaluationResultRecord[];
    trainingExamples?: TrainingExampleRecord[];
    nlpModels?: NlpModelRecord[];
    languageResources?: LanguageResourceRecord[];
  };
}

export type ComplaintSortBy = 'newest' | 'oldest' | 'priority' | 'urgency';

export interface ComplaintFilterOptions {
  search?: string;
  status?: ComplaintStatus | 'All';
  category?: GrievanceCategoryName | 'All';
  priority?: PriorityLevel | 'All';
  sentiment?: SentimentLabel | 'All';
  language?: SupportedLanguage | 'All';
  location?: string | 'All';
  department?: string | 'All';
  dateFrom?: string;
  dateTo?: string;
  source?: 'all' | 'user' | 'sample';
  sortBy?: ComplaintSortBy;
}
