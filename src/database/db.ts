import Dexie, { Table } from 'dexie';
import {
  ActivityLogRecord,
  ApplicationSettingsRecord,
  CategoryRecord,
  ComplaintRecord,
  ComplaintStatus,
  DepartmentRecord,
  DuplicateGroupRecord,
  EvaluationResultRecord,
  GrievanceCategoryName,
  LanguageResourceRecord,
  LocationRecord,
  NlpModelRecord,
  ProcessingResultRecord,
  TrainingExampleRecord,
} from '../types';

export const DATABASE_NAME = 'CampusPulseAIDB';
export const CURRENT_SCHEMA_VERSION = 3;

const LEGACY_CATEGORY_MAP: Record<string, GrievanceCategoryName> = {
  'Academic & Examinations': 'Academics',
  'Hostel & Accommodation': 'Hostel and Food',
  'Infrastructure & Facilities': 'Infrastructure',
  'Administration & Finance': 'Placement and Administration',
  'Safety & Campus Welfare': 'Infrastructure',
};

export function mapCategoryName(name: string): GrievanceCategoryName {
  if (
    name === 'Infrastructure' ||
    name === 'Academics' ||
    name === 'Hostel and Food' ||
    name === 'Laboratory and Equipment' ||
    name === 'Placement and Administration'
  ) {
    return name;
  }
  return LEGACY_CATEGORY_MAP[name] ?? 'Infrastructure';
}

export function normalizeComplaintStatus(status: string): ComplaintStatus {
  if (
    status === 'Pending' ||
    status === 'Under Review' ||
    status === 'In Progress' ||
    status === 'Resolved' ||
    status === 'Rejected'
  ) {
    return status;
  }
  if (status === 'Escalated') return 'Under Review';
  if (status === 'Closed') return 'Resolved';
  return 'Pending';
}

export class CampusPulseDatabase extends Dexie {
  complaints!: Table<ComplaintRecord, string>;
  categories!: Table<CategoryRecord, string>;
  processingResults!: Table<ProcessingResultRecord, string>;
  duplicateGroups!: Table<DuplicateGroupRecord, string>;
  departments!: Table<DepartmentRecord, string>;
  locations!: Table<LocationRecord, string>;
  activityLogs!: Table<ActivityLogRecord, string>;
  applicationSettings!: Table<ApplicationSettingsRecord, string>;
  evaluationResults!: Table<EvaluationResultRecord, string>;
  trainingExamples!: Table<TrainingExampleRecord, string>;
  nlpModels!: Table<NlpModelRecord, string>;
  languageResources!: Table<LanguageResourceRecord, string>;

  constructor() {
    super(DATABASE_NAME);

    this.version(1).stores({
      complaints:
        'id, language, category, sentiment, urgency, priority, location, department, status, duplicateGroupId, createdAt, updatedAt, source, isSample',
      categories: 'id, name, active',
      processingResults:
        'id, complaintId, detectedLanguage, predictedCategory, processedAt, isSample',
      duplicateGroups:
        'id, category, primaryComplaintId, status, createdAt, isSample',
      departments: 'id, name, active',
      locations: 'id, name, zone, active',
      activityLogs: 'id, complaintId, action, timestamp, isSample',
      applicationSettings: 'id',
      evaluationResults: 'id, evaluatedAt',
    });

    this.version(2)
      .stores({
        complaints:
          'id, language, category, sentiment, urgency, priority, location, department, status, duplicateGroupId, createdAt, updatedAt, source, isSample',
        categories: 'id, name, active',
        processingResults:
          'id, complaintId, detectedLanguage, predictedCategory, processedAt, isSample',
        duplicateGroups:
          'id, category, primaryComplaintId, status, createdAt, isSample',
        departments: 'id, name, active',
        locations: 'id, name, zone, active',
        activityLogs: 'id, complaintId, action, timestamp, isSample',
        applicationSettings: 'id',
        evaluationResults: 'id, evaluatedAt',
        trainingExamples: 'id, category, source, complaintId, createdAt',
        nlpModels: 'id, version, updatedAt',
        languageResources: 'id, updatedAt',
      })
      .upgrade(async (tx) => {
        await tx
          .table('complaints')
          .toCollection()
          .modify((c: Record<string, unknown>) => {
            if (typeof c.category === 'string') {
              c.category = mapCategoryName(c.category);
            }
            if (c.urgency === 'Critical') {
              c.urgency = 'Emergency';
            }
            if (c.sentiment === 'Critical Distress') {
              c.sentiment = 'Negative';
            }
          });

        await tx
          .table('processingResults')
          .toCollection()
          .modify((p: Record<string, unknown>) => {
            if (typeof p.predictedCategory === 'string') {
              p.predictedCategory = mapCategoryName(p.predictedCategory);
            }
            if (p.urgency === 'Critical') {
              p.urgency = 'Emergency';
            }
            if (p.sentiment === 'Critical Distress') {
              p.sentiment = 'Negative';
            }
          });

        await tx
          .table('duplicateGroups')
          .toCollection()
          .modify((g: Record<string, unknown>) => {
            if (typeof g.category === 'string') {
              g.category = mapCategoryName(g.category);
            }
          });

        await tx.table('categories').clear();
      });

    this.version(CURRENT_SCHEMA_VERSION)
      .stores({
        complaints:
          'id, language, category, sentiment, urgency, priority, location, department, status, duplicateGroupId, createdAt, updatedAt, source, isSample',
        categories: 'id, name, active',
        processingResults:
          'id, complaintId, detectedLanguage, predictedCategory, processedAt, isSample',
        duplicateGroups:
          'id, category, primaryComplaintId, status, createdAt, isSample',
        departments: 'id, name, active',
        locations: 'id, name, zone, active',
        activityLogs: 'id, complaintId, action, timestamp, isSample',
        applicationSettings: 'id',
        evaluationResults: 'id, evaluatedAt',
        trainingExamples: 'id, category, source, complaintId, createdAt',
        nlpModels: 'id, version, updatedAt',
        languageResources: 'id, updatedAt',
      })
      .upgrade(async (tx) => {
        await tx
          .table('complaints')
          .toCollection()
          .modify((c: Record<string, unknown>) => {
            if (typeof c.status === 'string') {
              c.status = normalizeComplaintStatus(c.status);
            }
            if (Array.isArray(c.statusHistory)) {
              c.statusHistory = (
                c.statusHistory as Array<Record<string, unknown>>
              ).map((entry) => ({
                ...entry,
                fromStatus:
                  typeof entry.fromStatus === 'string'
                    ? normalizeComplaintStatus(entry.fromStatus)
                    : null,
                toStatus:
                  typeof entry.toStatus === 'string'
                    ? normalizeComplaintStatus(entry.toStatus)
                    : 'Pending',
              }));
            }
          });

        await tx
          .table('applicationSettings')
          .toCollection()
          .modify((s: Record<string, unknown>) => {
            if (!s.priorityThresholds) {
              s.priorityThresholds = { emergency: 82, high: 54, medium: 32 };
            }
            s.schemaVersion = CURRENT_SCHEMA_VERSION;
          });
      });
  }
}

export const db = new CampusPulseDatabase();
