import {
  GrievanceCategoryName,
  PriorityLevel,
  SentimentLabel,
  SupportedLanguage,
  UrgencyLevel,
} from './complaint';

export interface DashboardKPIs {
  total: number;
  pending: number;
  underReview: number;
  inProgress: number;
  resolved: number;
  rejected: number;
  highPriority: number;
  duplicateClusters: number;
  userSubmittedCount: number;
  sampleCount: number;
  resolutionRate: number;
}

export interface CategoryDistributionItem {
  category: GrievanceCategoryName;
  count: number;
  percentage: number;
  pendingCount: number;
  highPriorityCount: number;
}

export interface LanguageDistributionItem {
  language: SupportedLanguage;
  count: number;
  percentage: number;
}

export interface SentimentDistributionItem {
  sentiment: SentimentLabel;
  count: number;
  percentage: number;
}

export interface PriorityDistributionItem {
  priority: PriorityLevel;
  count: number;
  percentage: number;
}

export interface UrgencyDistributionItem {
  urgency: UrgencyLevel;
  count: number;
  percentage: number;
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  submitted: number;
  resolved: number;
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  submitted: number;
  resolved: number;
}

export interface ResolutionStatistics {
  total: number;
  pending: number;
  underReview: number;
  inProgress: number;
  resolved: number;
  rejected: number;
  resolutionRate: number;
  avgResolutionHours: number | null;
  fastestResolutionHours: number | null;
  slowestResolutionHours: number | null;
}

export interface LocationHotspotItem {
  location: string;
  count: number;
  highPriorityCount: number;
}

export interface DepartmentWorkloadItem {
  department: string;
  total: number;
  pending: number;
  underReview: number;
  inProgress: number;
  resolved: number;
  rejected: number;
}

export interface DuplicateReportItem {
  groupId: string;
  title: string;
  category: GrievanceCategoryName;
  memberCount: number;
  similarityScore: number;
  status: string;
  confirmed: boolean;
  primaryComplaintId: string;
  complaintIds: string[];
}

export interface ComprehensiveReportPayload {
  generatedAt: string;
  filters: {
    source: 'all' | 'user' | 'sample';
    category: GrievanceCategoryName | 'All';
    dateFrom: string;
    dateTo: string;
  };
  complaintSummary: DashboardKPIs;
  categoryReport: CategoryDistributionItem[];
  priorityReport: PriorityDistributionItem[];
  departmentReport: DepartmentWorkloadItem[];
  languageReport: LanguageDistributionItem[];
  sentimentReport: SentimentDistributionItem[];
  duplicateReport: {
    totalClusters: number;
    confirmedClusters: number;
    linkedComplaintsCount: number;
    clusters: DuplicateReportItem[];
  };
  resolutionReport: ResolutionStatistics;
}
