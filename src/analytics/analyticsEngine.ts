import {
  CategoryDistributionItem,
  ComplaintRecord,
  ComprehensiveReportPayload,
  DailyTrendPoint,
  DashboardKPIs,
  DepartmentWorkloadItem,
  DuplicateGroupRecord,
  GrievanceCategoryName,
  LanguageDistributionItem,
  LocationHotspotItem,
  MonthlyTrendPoint,
  PriorityDistributionItem,
  PriorityLevel,
  ResolutionStatistics,
  SentimentDistributionItem,
  SentimentLabel,
  SupportedLanguage,
  UrgencyDistributionItem,
  UrgencyLevel,
} from '../types';
import { toLocalDateKey } from '../utilities';

const ALL_CATEGORIES: GrievanceCategoryName[] = [
  'Infrastructure',
  'Academics',
  'Hostel and Food',
  'Laboratory and Equipment',
  'Placement and Administration',
];

const ALL_LANGUAGES: SupportedLanguage[] = [
  'English',
  'Kannada',
  'Roman Kannada',
  'Mixed Kannada-English',
  'Unknown',
];

const ALL_SENTIMENTS: SentimentLabel[] = [
  'Negative',
  'Neutral',
  'Positive',
];

const ALL_PRIORITIES: PriorityLevel[] = ['Urgent', 'High', 'Medium', 'Low'];
const ALL_URGENCIES: UrgencyLevel[] = ['Emergency', 'High', 'Medium', 'Low'];

export function computeDashboardKPIs(
  complaints: ComplaintRecord[],
  duplicateGroups: DuplicateGroupRecord[]
): DashboardKPIs {
  let pending = 0;
  let underReview = 0;
  let inProgress = 0;
  let resolved = 0;
  let rejected = 0;
  let highPriority = 0;
  let userSubmittedCount = 0;
  let sampleCount = 0;

  for (const c of complaints) {
    if (c.status === 'Pending') pending += 1;
    else if (c.status === 'Under Review') underReview += 1;
    else if (c.status === 'In Progress') inProgress += 1;
    else if (c.status === 'Resolved') resolved += 1;
    else if (c.status === 'Rejected') rejected += 1;

    if (
      (c.priority === 'High' || c.priority === 'Urgent') &&
      c.status !== 'Resolved' &&
      c.status !== 'Rejected'
    ) {
      highPriority += 1;
    }

    if (c.isSample || c.source === 'sample') {
      sampleCount += 1;
    } else {
      userSubmittedCount += 1;
    }
  }

  const resolutionRate =
    complaints.length === 0
      ? 0
      : Number(((resolved / complaints.length) * 100).toFixed(1));

  return {
    total: complaints.length,
    pending,
    underReview,
    inProgress,
    resolved,
    rejected,
    highPriority,
    duplicateClusters: duplicateGroups.length,
    userSubmittedCount,
    sampleCount,
    resolutionRate,
  };
}

export function computeCategoryDistribution(
  complaints: ComplaintRecord[]
): CategoryDistributionItem[] {
  const total = Math.max(complaints.length, 1);

  return ALL_CATEGORIES.map((category) => {
    const items = complaints.filter((c) => c.category === category);
    const pendingCount = items.filter(
      (c) => c.status === 'Pending' || c.status === 'Under Review'
    ).length;
    const highPriorityCount = items.filter(
      (c) => c.priority === 'High' || c.priority === 'Urgent'
    ).length;

    return {
      category,
      count: items.length,
      percentage:
        complaints.length === 0
          ? 0
          : Number(((items.length / total) * 100).toFixed(1)),
      pendingCount,
      highPriorityCount,
    };
  }).sort((a, b) => b.count - a.count);
}

export function computeLanguageDistribution(
  complaints: ComplaintRecord[]
): LanguageDistributionItem[] {
  const total = Math.max(complaints.length, 1);

  return ALL_LANGUAGES.map((language) => {
    const count = complaints.filter((c) => c.language === language).length;
    return {
      language,
      count,
      percentage:
        complaints.length === 0
          ? 0
          : Number(((count / total) * 100).toFixed(1)),
    };
  });
}

export function computeSentimentDistribution(
  complaints: ComplaintRecord[]
): SentimentDistributionItem[] {
  const total = Math.max(complaints.length, 1);

  return ALL_SENTIMENTS.map((sentiment) => {
    const count = complaints.filter((c) => c.sentiment === sentiment).length;
    return {
      sentiment,
      count,
      percentage:
        complaints.length === 0
          ? 0
          : Number(((count / total) * 100).toFixed(1)),
    };
  });
}

export function computePriorityDistribution(
  complaints: ComplaintRecord[]
): PriorityDistributionItem[] {
  const total = Math.max(complaints.length, 1);

  return ALL_PRIORITIES.map((priority) => {
    const count = complaints.filter((c) => c.priority === priority).length;
    return {
      priority,
      count,
      percentage:
        complaints.length === 0
          ? 0
          : Number(((count / total) * 100).toFixed(1)),
    };
  });
}

export function computeUrgencyDistribution(
  complaints: ComplaintRecord[]
): UrgencyDistributionItem[] {
  const total = Math.max(complaints.length, 1);

  return ALL_URGENCIES.map((urgency) => {
    const count = complaints.filter((c) => c.urgency === urgency).length;
    return {
      urgency,
      count,
      percentage:
        complaints.length === 0
          ? 0
          : Number(((count / total) * 100).toFixed(1)),
    };
  });
}

export function computeDailyTrends(
  complaints: ComplaintRecord[],
  days: number = 14
): DailyTrendPoint[] {
  const now = new Date();
  const map = new Map<string, { submitted: number; resolved: number; label: string }>();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const key = toLocalDateKey(d.toISOString());
    const label = new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
    }).format(d);
    map.set(key, { submitted: 0, resolved: 0, label });
  }

  for (const c of complaints) {
    const createdKey = toLocalDateKey(c.createdAt);
    const entry = map.get(createdKey);
    if (entry) {
      entry.submitted += 1;
    }

    if (c.status === 'Resolved') {
      const updatedKey = toLocalDateKey(c.resolvedAt ?? c.updatedAt);
      const resEntry = map.get(updatedKey);
      if (resEntry) {
        resEntry.resolved += 1;
      }
    }
  }

  return Array.from(map.entries()).map(([date, val]) => ({
    date,
    label: val.label,
    submitted: val.submitted,
    resolved: val.resolved,
  }));
}

export function computeMonthlyTrends(
  complaints: ComplaintRecord[],
  months: number = 6
): MonthlyTrendPoint[] {
  const now = new Date();
  const map = new Map<
    string,
    { label: string; submitted: number; resolved: number }
  >();

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      year: '2-digit',
    }).format(d);
    map.set(monthKey, { label, submitted: 0, resolved: 0 });
  }

  for (const c of complaints) {
    const created = new Date(c.createdAt);
    if (!Number.isNaN(created.getTime())) {
      const createdKey = `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(2, '0')}`;
      const entry = map.get(createdKey);
      if (entry) {
        entry.submitted += 1;
      }
    }

    if (c.status === 'Resolved') {
      const resDate = new Date(c.resolvedAt ?? c.updatedAt);
      if (!Number.isNaN(resDate.getTime())) {
        const resKey = `${resDate.getFullYear()}-${String(resDate.getMonth() + 1).padStart(2, '0')}`;
        const resEntry = map.get(resKey);
        if (resEntry) {
          resEntry.resolved += 1;
        }
      }
    }
  }

  return Array.from(map.entries()).map(([monthKey, val]) => ({
    monthKey,
    label: val.label,
    submitted: val.submitted,
    resolved: val.resolved,
  }));
}

export function computeResolutionStatistics(
  complaints: ComplaintRecord[]
): ResolutionStatistics {
  let pending = 0;
  let underReview = 0;
  let inProgress = 0;
  let resolved = 0;
  let rejected = 0;
  const resolutionHours: number[] = [];

  for (const c of complaints) {
    if (c.status === 'Pending') pending += 1;
    else if (c.status === 'Under Review') underReview += 1;
    else if (c.status === 'In Progress') inProgress += 1;
    else if (c.status === 'Resolved') {
      resolved += 1;
      const start = new Date(c.createdAt).getTime();
      const end = new Date(c.resolvedAt ?? c.updatedAt).getTime();
      if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start) {
        resolutionHours.push((end - start) / 3600000);
      }
    } else if (c.status === 'Rejected') {
      rejected += 1;
    }
  }

  const total = complaints.length;
  const resolutionRate =
    total === 0 ? 0 : Number(((resolved / total) * 100).toFixed(1));

  if (resolutionHours.length === 0) {
    return {
      total,
      pending,
      underReview,
      inProgress,
      resolved,
      rejected,
      resolutionRate,
      avgResolutionHours: null,
      fastestResolutionHours: null,
      slowestResolutionHours: null,
    };
  }

  const sum = resolutionHours.reduce((acc, h) => acc + h, 0);
  return {
    total,
    pending,
    underReview,
    inProgress,
    resolved,
    rejected,
    resolutionRate,
    avgResolutionHours: Number((sum / resolutionHours.length).toFixed(1)),
    fastestResolutionHours: Number(Math.min(...resolutionHours).toFixed(1)),
    slowestResolutionHours: Number(Math.max(...resolutionHours).toFixed(1)),
  };
}

export function computeLocationHotspots(
  complaints: ComplaintRecord[]
): LocationHotspotItem[] {
  const map = new Map<string, { count: number; highPriorityCount: number }>();

  for (const c of complaints) {
    const current = map.get(c.location) ?? { count: 0, highPriorityCount: 0 };
    current.count += 1;
    if (c.priority === 'High' || c.priority === 'Urgent') {
      current.highPriorityCount += 1;
    }
    map.set(c.location, current);
  }

  return Array.from(map.entries())
    .map(([location, stats]) => ({
      location,
      count: stats.count,
      highPriorityCount: stats.highPriorityCount,
    }))
    .sort((a, b) => b.count - a.count);
}

export function computeDepartmentWorkload(
  complaints: ComplaintRecord[]
): DepartmentWorkloadItem[] {
  const map = new Map<string, DepartmentWorkloadItem>();

  for (const c of complaints) {
    const current = map.get(c.department) ?? {
      department: c.department,
      total: 0,
      pending: 0,
      underReview: 0,
      inProgress: 0,
      resolved: 0,
      rejected: 0,
    };
    current.total += 1;
    if (c.status === 'Pending') current.pending += 1;
    else if (c.status === 'Under Review') current.underReview += 1;
    else if (c.status === 'In Progress') current.inProgress += 1;
    else if (c.status === 'Resolved') current.resolved += 1;
    else if (c.status === 'Rejected') current.rejected += 1;

    map.set(c.department, current);
  }

  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

export function buildComprehensiveReport(
  filteredComplaints: ComplaintRecord[],
  allGroups: DuplicateGroupRecord[],
  filters: {
    source: 'all' | 'user' | 'sample';
    category: GrievanceCategoryName | 'All';
    dateFrom: string;
    dateTo: string;
  }
): ComprehensiveReportPayload {
  const filteredIds = new Set(filteredComplaints.map((c) => c.id));
  const matchingGroups = allGroups.filter((g) =>
    g.complaintIds.some((id) => filteredIds.has(id))
  );

  const complaintSummary = computeDashboardKPIs(
    filteredComplaints,
    matchingGroups
  );
  const categoryReport = computeCategoryDistribution(filteredComplaints);
  const priorityReport = computePriorityDistribution(filteredComplaints);
  const departmentReport = computeDepartmentWorkload(filteredComplaints);
  const languageReport = computeLanguageDistribution(filteredComplaints);
  const sentimentReport = computeSentimentDistribution(filteredComplaints);
  const resolutionReport = computeResolutionStatistics(filteredComplaints);

  const linkedIds = new Set<string>();
  for (const g of matchingGroups) {
    for (const id of g.complaintIds) {
      if (filteredIds.has(id)) linkedIds.add(id);
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    filters,
    complaintSummary,
    categoryReport,
    priorityReport,
    departmentReport,
    languageReport,
    sentimentReport,
    duplicateReport: {
      totalClusters: matchingGroups.length,
      confirmedClusters: matchingGroups.filter((g) => g.confirmed).length,
      linkedComplaintsCount: linkedIds.size,
      clusters: matchingGroups.map((g) => ({
        groupId: g.id,
        title: g.title,
        category: g.category,
        memberCount: g.complaintIds.length,
        similarityScore: g.similarityScore,
        status: g.status,
        confirmed: Boolean(g.confirmed),
        primaryComplaintId: g.primaryComplaintId,
        complaintIds: g.complaintIds,
      })),
    },
    resolutionReport,
  };
}
