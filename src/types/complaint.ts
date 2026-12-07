export type SupportedLanguage =
  | 'English'
  | 'Kannada'
  | 'Roman Kannada'
  | 'Mixed Kannada-English'
  | 'Unknown';

export type PreferredLanguageInput =
  | Exclude<SupportedLanguage, 'Unknown'>
  | 'Auto-detect';

export type GrievanceCategoryName =
  | 'Infrastructure'
  | 'Academics'
  | 'Hostel and Food'
  | 'Laboratory and Equipment'
  | 'Placement and Administration';

export type SentimentLabel = 'Positive' | 'Negative' | 'Neutral';

export type UrgencyLevel = 'Emergency' | 'High' | 'Medium' | 'Low';

export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Urgent';

export type ComplaintStatus =
  | 'Pending'
  | 'Under Review'
  | 'In Progress'
  | 'Resolved'
  | 'Rejected';

export type ComplaintSource = 'user' | 'sample';

export interface StatusHistoryEntry {
  id: string;
  fromStatus: ComplaintStatus | null;
  toStatus: ComplaintStatus;
  changedBy: string;
  note?: string;
  timestamp: string;
}

export interface AdminRemark {
  id: string;
  author: string;
  remark: string;
  timestamp: string;
}

export interface ExtractedEntitiesSummary {
  campusLocation: string | null;
  buildingOrRoom: string | null;
  department: string | null;
  facilities: string[];
  mentionedDates: string[];
  keywords: string[];
}

export interface RelatedComplaintReference {
  complaintId: string;
  similarityScore: number;
  excerpt: string;
  category: GrievanceCategoryName;
  status: ComplaintStatus;
}

export interface TfIdfTermWeight {
  term: string;
  weight: number;
}

export interface ProcessingResultSummary {
  detectedLanguage: SupportedLanguage;
  languageConfidence: number;
  languageNotes?: string;
  predictedCategory: GrievanceCategoryName;
  categoryConfidence: number;
  classProbabilities?: Record<GrievanceCategoryName, number>;
  modelVersion?: string;
  sentimentScore: number;
  sentimentLabel: SentimentLabel;
  sentimentStrength?: number;
  sentimentSignals?: string[];
  hasMixedSentiment?: boolean;
  urgencyScore: number;
  urgencyLevel: UrgencyLevel;
  urgencyReasons?: string[];
  priorityLevel: PriorityLevel;
  matchedKeywords: string[];
  topTfIdfTerms?: TfIdfTermWeight[];
  duplicateSimilarity: number | null;
  relatedComplaints?: RelatedComplaintReference[];
  extractedEntities?: ExtractedEntitiesSummary;
  extractiveSummary?: string;
  processedAt: string;
  processingTimeMs?: number;
}

export interface ComplaintRecord {
  id: string;
  originalText: string;
  normalizedText: string;
  preferredLanguage: PreferredLanguageInput;
  language: SupportedLanguage;
  category: GrievanceCategoryName;
  userSelectedCategory?: GrievanceCategoryName | null;
  classificationCorrected?: boolean;
  priorityOverridden?: boolean;
  sentiment: SentimentLabel;
  sentimentScore: number;
  urgency: UrgencyLevel;
  priority: PriorityLevel;
  location: string;
  department: string;
  isAnonymous: boolean;
  consentAccepted: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  resolutionNotes?: string;
  status: ComplaintStatus;
  duplicateGroupId: string | null;
  processingResultId: string;
  processingResult: ProcessingResultSummary;
  statusHistory: StatusHistoryEntry[];
  adminRemarks: AdminRemark[];
  source: ComplaintSource;
  isSample: boolean;
}

export interface SubmitComplaintInput {
  description: string;
  preferredLanguage: PreferredLanguageInput;
  category?: GrievanceCategoryName | '';
  location: string;
  department?: string;
  isAnonymous: boolean;
  consentAccepted: boolean;
}
