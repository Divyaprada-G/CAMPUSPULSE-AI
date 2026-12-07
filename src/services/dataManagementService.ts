import { SEED_COMPLAINTS } from '../data/seedDataset';
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  db,
  mapCategoryName,
  normalizeComplaintStatus,
} from '../database';
import {
  DEFAULT_PHRASE_MAPPINGS,
  DEFAULT_SENTIMENT_LEXICON,
  buildDuplicateFeatureTerms,
  cosineSimilarity,
  fitTfIdfVocabulary,
  runLocalNlpPipeline,
  transformToTfIdfVector,
} from '../nlp';
import {
  ActivityLogRecord,
  ComplaintRecord,
  ComprehensiveReportPayload,
  DatabaseBackupPayload,
  DuplicateGroupRecord,
  EvaluationResultRecord,
  GrievanceCategoryName,
  PreferredLanguageInput,
  ProcessingResultRecord,
  SentimentLabel,
  StatusHistoryEntry,
  SupportedLanguage,
  UrgencyLevel,
} from '../types';
import {
  complaintsToCsv,
  generateComplaintId,
  generateRecordId,
  hasMeaningfulContent,
  isValidIsoTimestamp,
  parseCsvRecords,
  sanitizeUserText,
  stripDangerousKeys,
  triggerFileDownload,
} from '../utilities';
import { runNlpPipelineWithFallback } from './complaintService';

export async function loadSampleDataset(): Promise<{
  insertedCount: number;
  clustersFound: number;
}> {
  const existingSampleCount = await db.complaints
    .where('source')
    .equals('sample')
    .count();

  if (existingSampleCount > 0) {
    throw new Error(
      `Sample data is already loaded (${existingSampleCount} records). Clear sample data first if you wish to reload it.`
    );
  }

  const [settingsRecord, modelRecord, phraseRes, sentimentRes] =
    await Promise.all([
      db.applicationSettings.get('default'),
      db.nlpModels.get('active'),
      db.languageResources.get('phrase_mappings'),
      db.languageResources.get('sentiment_lexicon'),
    ]);

  const settings = settingsRecord ?? DEFAULT_SETTINGS;
  const phraseMappings =
    phraseRes && phraseRes.id === 'phrase_mappings'
      ? phraseRes.entries
      : DEFAULT_PHRASE_MAPPINGS;
  const sentimentLexicon =
    sentimentRes && sentimentRes.id === 'sentiment_lexicon'
      ? sentimentRes.entries
      : DEFAULT_SENTIMENT_LEXICON;
  const now = Date.now();

  const sampleComplaints: ComplaintRecord[] = [];
  const sampleProcessingResults: ProcessingResultRecord[] = [];
  const sampleLogs: ActivityLogRecord[] = [];

  let exactNbMatches = 0;
  let exactLrMatches = 0;
  let totalProcessingMs = 0;
  const langCounts: Record<SupportedLanguage, number> = {
    English: 0,
    Kannada: 0,
    'Roman Kannada': 0,
    'Mixed Kannada-English': 0,
    Unknown: 0,
  };

  for (let idx = 0; idx < SEED_COMPLAINTS.length; idx++) {
    const item = SEED_COMPLAINTS[idx];
    const createdDate = new Date(
      now - item.daysAgo * 86400000 - item.hoursOffset * 3600000
    );
    const createdIso = createdDate.toISOString();
    const updatedIso =
      item.status === 'Pending'
        ? createdIso
        : new Date(createdDate.getTime() + 4 * 3600000).toISOString();
    const resolvedIso = item.status === 'Resolved' ? updatedIso : null;

    const complaintId = `SMP-${String(idx + 1).padStart(4, '0')}`;
    const processingId = `NLP-SMP-${String(idx + 1).padStart(4, '0')}`;

    const nlp = runLocalNlpPipeline(item.text, {
      preferredLanguage: item.preferredLanguage,
      priorityThresholds: settings.priorityThresholds,
      nbModel: modelRecord?.naiveBayes,
      lrModel: modelRecord?.logisticRegression,
      phraseMappings,
      sentimentLexicon,
      ngramMax: settings.ngramMax ?? 2,
    });

    if (nlp.classification.category === item.expectedCategory) {
      exactNbMatches += 1;
    }
    if (
      nlp.classification.logisticRegressionComparison?.predictedCategory ===
      item.expectedCategory
    ) {
      exactLrMatches += 1;
    }

    totalProcessingMs += nlp.processingTimeMs;
    langCounts[nlp.languageDetection.language] += 1;

    const topTfIdfTerms = Object.entries(nlp.tfidfVector)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([term, weight]) => ({ term, weight: Number(weight.toFixed(3)) }));

    const procRecord: ProcessingResultRecord = {
      id: processingId,
      complaintId,
      detectedLanguage: nlp.languageDetection.language,
      languageConfidence: nlp.languageDetection.confidence,
      languageNotes: nlp.languageDetection.notes,
      normalizedText: nlp.normalization.normalizedText,
      canonicalTokens: nlp.normalization.filteredTokens,
      tfidfVector: nlp.tfidfVector,
      predictedCategory: nlp.classification.category,
      categoryConfidence: nlp.classification.confidence,
      classProbabilities: nlp.classification.classProbabilities,
      modelVersion: nlp.classification.modelVersion,
      sentiment: nlp.sentiment.sentiment,
      sentimentScore: nlp.sentiment.score,
      sentimentStrength: nlp.sentiment.strength,
      sentimentSignals: nlp.sentiment.reasoningSignals,
      urgency: nlp.priority.urgency,
      urgencyScore: nlp.priority.urgencyScore,
      urgencyReasons: nlp.priority.reasons,
      priority: nlp.priority.priority,
      matchedKeywords: nlp.classification.matchedKeywords,
      extractedEntities: nlp.informationExtraction,
      extractiveSummary: nlp.summarization.summary,
      processingTimeMs: nlp.processingTimeMs,
      processedAt: createdIso,
      isSample: true,
    };
    sampleProcessingResults.push(procRecord);

    const statusHistory: StatusHistoryEntry[] = [
      {
        id: generateRecordId('HIST'),
        fromStatus: null,
        toStatus: 'Pending',
        changedBy: item.isAnonymous ? 'Anonymous Student' : 'Sample Student',
        note: 'Synthetic sample grievance processed locally.',
        timestamp: createdIso,
      },
    ];

    if (item.status !== 'Pending') {
      statusHistory.push({
        id: generateRecordId('HIST'),
        fromStatus: 'Pending',
        toStatus: item.status,
        changedBy: 'Campus Administrator',
        note: item.remark ?? `Moved to ${item.status}.`,
        timestamp: updatedIso,
      });
    }

    const adminRemarks = item.remark
      ? [
          {
            id: generateRecordId('REM'),
            author: 'Campus Administrator',
            remark: item.remark,
            timestamp: updatedIso,
          },
        ]
      : [];

    const complaint: ComplaintRecord = {
      id: complaintId,
      originalText: item.text,
      normalizedText: nlp.normalization.normalizedText,
      preferredLanguage: item.preferredLanguage,
      language: nlp.languageDetection.language,
      category: nlp.classification.category,
      userSelectedCategory: null,
      classificationCorrected: false,
      priorityOverridden: false,
      sentiment: nlp.sentiment.sentiment,
      sentimentScore: nlp.sentiment.score,
      urgency: nlp.priority.urgency,
      priority: nlp.priority.priority,
      location: item.location,
      department: item.department,
      isAnonymous: item.isAnonymous,
      consentAccepted: true,
      createdAt: createdIso,
      updatedAt: updatedIso,
      resolvedAt: resolvedIso,
      resolutionNotes:
        item.status === 'Resolved'
          ? item.remark ?? 'Issue verified and resolved in sample workflow.'
          : undefined,
      status: item.status,
      duplicateGroupId: null,
      processingResultId: processingId,
      processingResult: {
        detectedLanguage: nlp.languageDetection.language,
        languageConfidence: nlp.languageDetection.confidence,
        languageNotes: nlp.languageDetection.notes,
        predictedCategory: nlp.classification.category,
        categoryConfidence: nlp.classification.confidence,
        classProbabilities: nlp.classification.classProbabilities,
        modelVersion: nlp.classification.modelVersion,
        sentimentScore: nlp.sentiment.score,
        sentimentLabel: nlp.sentiment.sentiment,
        sentimentStrength: nlp.sentiment.strength,
        sentimentSignals: nlp.sentiment.reasoningSignals,
        hasMixedSentiment: nlp.sentiment.hasMixedSentiment,
        urgencyScore: nlp.priority.urgencyScore,
        urgencyLevel: nlp.priority.urgency,
        urgencyReasons: nlp.priority.reasons,
        priorityLevel: nlp.priority.priority,
        matchedKeywords: nlp.classification.matchedKeywords,
        topTfIdfTerms,
        duplicateSimilarity: null,
        extractedEntities: nlp.informationExtraction,
        extractiveSummary: nlp.summarization.summary,
        processedAt: createdIso,
        processingTimeMs: nlp.processingTimeMs,
      },
      statusHistory,
      adminRemarks,
      source: 'sample',
      isSample: true,
    };

    sampleComplaints.push(complaint);
  }

  // Cluster duplicate complaints within sample dataset using TF-IDF + Cosine Similarity
  const duplicateGroups: DuplicateGroupRecord[] = [];
  const visited = new Set<string>();
  const threshold = settings.duplicateSimilarityThreshold;

  const termLists = sampleComplaints.map((c) =>
    buildDuplicateFeatureTerms(c.originalText, phraseMappings)
  );

  const vocab = fitTfIdfVocabulary(termLists);
  const vectors = termLists.map((terms) => transformToTfIdfVector(terms, vocab));

  for (let i = 0; i < sampleComplaints.length; i++) {
    const anchor = sampleComplaints[i];
    if (visited.has(anchor.id)) continue;

    const anchorVec = vectors[i];
    const members: ComplaintRecord[] = [anchor];
    const memberSimilarities: Record<string, number> = { [anchor.id]: 1 };
    let maxSim = 0;

    for (let j = i + 1; j < sampleComplaints.length; j++) {
      const candidate = sampleComplaints[j];
      if (visited.has(candidate.id)) continue;

      let sim = cosineSimilarity(anchorVec, vectors[j]);
      if (sim > 0.12 && anchor.category === candidate.category) sim += 0.03;
      if (sim > 0.12 && anchor.location === candidate.location) sim += 0.05;
      sim = Math.min(0.99, Number(sim.toFixed(3)));

      if (sim >= threshold) {
        members.push(candidate);
        memberSimilarities[candidate.id] = sim;
        visited.add(candidate.id);
        if (sim > maxSim) maxSim = sim;
      }
    }

    if (members.length > 1) {
      visited.add(anchor.id);
      const groupId = `DUP-SMP-${String(duplicateGroups.length + 1).padStart(3, '0')}`;
      const nowIso = new Date().toISOString();
      duplicateGroups.push({
        id: groupId,
        title: `${anchor.category} — ${anchor.location}`,
        category: anchor.category,
        primaryComplaintId: anchor.id,
        complaintIds: members.map((m) => m.id),
        similarityScore: maxSim,
        memberSimilarities,
        mainIssueSummary:
          anchor.processingResult.extractiveSummary ??
          anchor.originalText.slice(0, 160),
        confirmed: false,
        status: 'Active',
        createdAt: nowIso,
        updatedAt: nowIso,
        isSample: true,
      });

      for (const m of members) {
        m.duplicateGroupId = groupId;
        m.processingResult.duplicateSimilarity = maxSim;
      }
    }
  }

  const nowIso = new Date().toISOString();
  const evalRecord: EvaluationResultRecord = {
    id: generateRecordId('EVAL'),
    runName: 'Sample Dataset Local NLP Benchmark',
    modelVersion: modelRecord?.version ?? 'nb-v2.0.0',
    evaluatedAt: nowIso,
    totalEvaluated: sampleComplaints.length,
    categoryAccuracy: Number(
      ((exactNbMatches / sampleComplaints.length) * 100).toFixed(1)
    ),
    logisticRegressionAccuracy: Number(
      ((exactLrMatches / sampleComplaints.length) * 100).toFixed(1)
    ),
    languageDistribution: langCounts,
    duplicateClustersFound: duplicateGroups.length,
    averageProcessingMs: Number(
      (totalProcessingMs / sampleComplaints.length).toFixed(2)
    ),
    notes:
      'Evaluated locally across synthetic English, Kannada script, Roman Kannada, and mixed student grievances.',
  };

  sampleLogs.push({
    id: generateRecordId('LOG'),
    action: 'SAMPLE_DATA_LOADED',
    actor: 'Administrator',
    summary: `Loaded ${sampleComplaints.length} clearly labeled synthetic sample grievances (${duplicateGroups.length} duplicate clusters detected).`,
    timestamp: nowIso,
    isSample: false,
  });

  await db.transaction(
    'rw',
    [
      db.complaints,
      db.processingResults,
      db.duplicateGroups,
      db.evaluationResults,
      db.activityLogs,
    ],
    async () => {
      await db.complaints.bulkPut(sampleComplaints);
      await db.processingResults.bulkPut(sampleProcessingResults);
      if (duplicateGroups.length > 0) {
        await db.duplicateGroups.bulkPut(duplicateGroups);
      }
      await db.evaluationResults.put(evalRecord);
      await db.activityLogs.bulkPut(sampleLogs);
    }
  );

  return {
    insertedCount: sampleComplaints.length,
    clustersFound: duplicateGroups.length,
  };
}

export async function clearSampleDataOnly(): Promise<{
  removedComplaints: number;
}> {
  const nowIso = new Date().toISOString();
  let removedComplaints = 0;

  await db.transaction(
    'rw',
    [
      db.complaints,
      db.processingResults,
      db.duplicateGroups,
      db.activityLogs,
    ],
    async () => {
      const sampleComplaints = await db.complaints
        .filter((c) => c.isSample === true || c.source === 'sample')
        .toArray();

      removedComplaints = sampleComplaints.length;
      const sampleIds = new Set(sampleComplaints.map((c) => c.id));

      await db.complaints.bulkDelete(Array.from(sampleIds));

      const sampleProc = await db.processingResults
        .filter((p) => p.isSample === true || sampleIds.has(p.complaintId))
        .primaryKeys();
      await db.processingResults.bulkDelete(sampleProc);

      // Update or remove duplicate groups containing sample IDs while keeping user complaints intact
      const allGroups = await db.duplicateGroups.toArray();
      for (const group of allGroups) {
        const remainingIds = group.complaintIds.filter((id) => !sampleIds.has(id));
        if (remainingIds.length <= 1) {
          await db.duplicateGroups.delete(group.id);
          for (const userId of remainingIds) {
            await db.complaints.update(userId, { duplicateGroupId: null });
          }
        } else if (remainingIds.length !== group.complaintIds.length) {
          await db.duplicateGroups.update(group.id, {
            complaintIds: remainingIds,
            primaryComplaintId: remainingIds.includes(group.primaryComplaintId)
              ? group.primaryComplaintId
              : remainingIds[0],
            isSample: false,
            updatedAt: nowIso,
          });
        }
      }

      const sampleLogs = await db.activityLogs
        .filter((l) => l.isSample === true)
        .primaryKeys();
      await db.activityLogs.bulkDelete(sampleLogs);

      await db.activityLogs.put({
        id: generateRecordId('LOG'),
        action: 'SAMPLE_DATA_CLEARED',
        actor: 'Administrator',
        summary: `Cleared ${removedComplaints} synthetic sample record(s). Genuine student submissions were preserved.`,
        timestamp: nowIso,
        isSample: false,
      });
    }
  );

  return { removedComplaints };
}

export async function exportFullJsonBackup(): Promise<void> {
  const nowIso = new Date().toISOString();

  const [
    complaints,
    categories,
    processingResults,
    duplicateGroups,
    departments,
    locations,
    activityLogs,
    applicationSettings,
    evaluationResults,
    trainingExamples,
    nlpModels,
    languageResources,
  ] = await Promise.all([
    db.complaints.toArray(),
    db.categories.toArray(),
    db.processingResults.toArray(),
    db.duplicateGroups.toArray(),
    db.departments.toArray(),
    db.locations.toArray(),
    db.activityLogs.toArray(),
    db.applicationSettings.toArray(),
    db.evaluationResults.toArray(),
    db.trainingExamples.toArray(),
    db.nlpModels.toArray(),
    db.languageResources.toArray(),
  ]);

  const payload: DatabaseBackupPayload = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: nowIso,
    appName: 'CampusPulse AI',
    tables: {
      complaints,
      categories,
      processingResults,
      duplicateGroups,
      departments,
      locations,
      activityLogs,
      applicationSettings,
      evaluationResults,
      trainingExamples,
      nlpModels,
      languageResources,
    },
  };

  const dateStamp = nowIso.slice(0, 10);
  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    `campuspulse-backup-${dateStamp}.json`,
    'application/json'
  );

  await db.activityLogs.put({
    id: generateRecordId('LOG'),
    action: 'BACKUP_EXPORTED',
    actor: 'Administrator',
    summary: `Exported JSON backup (${complaints.length} complaints).`,
    timestamp: nowIso,
    isSample: false,
  });
}

function normalizeLegacySentiment(val: string): SentimentLabel {
  if (val === 'Positive' || val === 'Neutral' || val === 'Negative') return val;
  return 'Negative';
}

function normalizeLegacyUrgency(val: string): UrgencyLevel {
  if (val === 'Critical' || val === 'Emergency') return 'Emergency';
  if (val === 'High' || val === 'Medium' || val === 'Low') return val;
  return 'Medium';
}

export async function restoreJsonBackup(rawJson: string): Promise<{
  complaintsRestored: number;
}> {
  if (rawJson.length > 15_000_000) {
    throw new Error('Backup file exceeds maximum supported size (15 MB).');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON file. Could not parse backup content.');
  }

  const sanitizedParsed = stripDangerousKeys(parsed);
  const backup = sanitizedParsed as Partial<DatabaseBackupPayload>;
  if (
    !backup ||
    backup.appName !== 'CampusPulse AI' ||
    typeof backup.schemaVersion !== 'number' ||
    !backup.tables ||
    !Array.isArray(backup.tables.complaints)
  ) {
    throw new Error(
      'Invalid backup format. Please select a valid CampusPulse AI JSON backup file.'
    );
  }

  const tables = backup.tables;
  if (tables.complaints.length > 10_000) {
    throw new Error('Backup exceeds maximum supported record count (10,000).');
  }

  const nowIso = new Date().toISOString();

  const normalizedComplaints = tables.complaints.map((c, idx) => {
    if (
      !c ||
      typeof c !== 'object' ||
      typeof c.id !== 'string' ||
      !c.id.trim() ||
      typeof c.originalText !== 'string' ||
      !c.originalText.trim()
    ) {
      throw new Error(
        `Invalid complaint record at index ${idx}: missing id or originalText.`
      );
    }

    const cleanOriginal = sanitizeUserText(c.originalText, 2000);
    const cleanNormalized = sanitizeUserText(
      typeof c.normalizedText === 'string' ? c.normalizedText : cleanOriginal,
      2500
    );

    return {
      ...c,
      id: sanitizeUserText(c.id, 64),
      originalText: cleanOriginal,
      normalizedText: cleanNormalized,
      location: sanitizeUserText(c.location || 'Campus Main', 160),
      department: sanitizeUserText(c.department || 'Unassigned', 160),
      resolutionNotes:
        typeof c.resolutionNotes === 'string'
          ? sanitizeUserText(c.resolutionNotes, 2000)
          : undefined,
      createdAt: isValidIsoTimestamp(c.createdAt) ? c.createdAt : nowIso,
      updatedAt: isValidIsoTimestamp(c.updatedAt) ? c.updatedAt : nowIso,
      category: mapCategoryName(c.category),
      sentiment: normalizeLegacySentiment(c.sentiment),
      urgency: normalizeLegacyUrgency(c.urgency),
      status: normalizeComplaintStatus(c.status),
    };
  });

  const normalizedProcessing = (tables.processingResults ?? []).map((p) => ({
    ...p,
    predictedCategory: mapCategoryName(p.predictedCategory),
    sentiment: normalizeLegacySentiment(p.sentiment),
    urgency: normalizeLegacyUrgency(p.urgency),
  }));

  const normalizedGroups = (tables.duplicateGroups ?? []).map((g) => ({
    ...g,
    category: mapCategoryName(g.category),
  }));

  await db.transaction(
    'rw',
    [
      db.complaints,
      db.categories,
      db.processingResults,
      db.duplicateGroups,
      db.departments,
      db.locations,
      db.activityLogs,
      db.applicationSettings,
      db.evaluationResults,
      db.trainingExamples,
      db.nlpModels,
      db.languageResources,
    ],
    async () => {
      await Promise.all([
        db.complaints.clear(),
        db.processingResults.clear(),
        db.duplicateGroups.clear(),
        db.activityLogs.clear(),
        db.evaluationResults.clear(),
      ]);

      if (tables.categories?.length) {
        await db.categories.clear();
        await db.categories.bulkPut(
          tables.categories.map((cat) => ({
            ...cat,
            name: mapCategoryName(cat.name),
          }))
        );
      }
      if (tables.departments?.length) {
        await db.departments.clear();
        await db.departments.bulkPut(tables.departments);
      }
      if (tables.locations?.length) {
        await db.locations.clear();
        await db.locations.bulkPut(tables.locations);
      }
      if (tables.applicationSettings?.length) {
        await db.applicationSettings.clear();
        await db.applicationSettings.bulkPut(tables.applicationSettings);
      }
      if (normalizedComplaints.length) {
        await db.complaints.bulkPut(normalizedComplaints);
      }
      if (normalizedProcessing.length) {
        await db.processingResults.bulkPut(normalizedProcessing);
      }
      if (normalizedGroups.length) {
        await db.duplicateGroups.bulkPut(normalizedGroups);
      }
      if (tables.evaluationResults?.length) {
        await db.evaluationResults.bulkPut(tables.evaluationResults);
      }
      if (tables.activityLogs?.length) {
        await db.activityLogs.bulkPut(tables.activityLogs);
      }
      if (tables.trainingExamples?.length) {
        await db.trainingExamples.clear();
        await db.trainingExamples.bulkPut(tables.trainingExamples);
      }
      if (tables.nlpModels?.length) {
        await db.nlpModels.clear();
        await db.nlpModels.bulkPut(tables.nlpModels);
      }
      if (tables.languageResources?.length) {
        await db.languageResources.clear();
        await db.languageResources.bulkPut(tables.languageResources);
      }

      await db.activityLogs.put({
        id: generateRecordId('LOG'),
        action: 'BACKUP_RESTORED',
        actor: 'Administrator',
        summary: `Restored backup (${normalizedComplaints.length} complaints).`,
        timestamp: nowIso,
        isSample: false,
      });
    }
  );

  return { complaintsRestored: normalizedComplaints.length };
}

export interface CsvImportReport {
  totalRows: number;
  importedCount: number;
  skippedDuplicateIds: string[];
  errors: Array<{ rowNumber: number; message: string }>;
  importedIds: string[];
}

function pickColumn(
  row: Record<string, string>,
  candidates: string[]
): string {
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    const match = keys.find(
      (k) => k.toLowerCase().trim() === candidate.toLowerCase()
    );
    if (match && row[match] !== undefined) {
      return row[match].trim();
    }
  }
  return '';
}

function parsePreferredLanguage(val: string): PreferredLanguageInput {
  if (
    val === 'English' ||
    val === 'Kannada' ||
    val === 'Roman Kannada' ||
    val === 'Mixed Kannada-English'
  ) {
    return val;
  }
  return 'Auto-detect';
}

function parseOptionalCategory(val: string): GrievanceCategoryName | null {
  if (!val) return null;
  if (
    val === 'Infrastructure' ||
    val === 'Academics' ||
    val === 'Hostel and Food' ||
    val === 'Laboratory and Equipment' ||
    val === 'Placement and Administration'
  ) {
    return val;
  }
  return null;
}

export async function importComplaintsFromCsv(
  rawCsv: string,
  actor: string = 'Administrator'
): Promise<CsvImportReport> {
  const { headers, rows } = parseCsvRecords(rawCsv);
  const lowerHeaders = headers.map((h) => h.toLowerCase());
  const hasTextColumn = lowerHeaders.some((h) =>
    [
      'original text',
      'description',
      'complaint',
      'grievance',
      'text',
    ].includes(h)
  );

  if (!hasTextColumn) {
    throw new Error(
      'CSV validation failed: missing required grievance text column ("Original Text" or "description").'
    );
  }

  const [
    settingsRecord,
    existingComplaints,
    modelRecord,
    phraseRes,
    sentimentRes,
    categories,
  ] = await Promise.all([
    db.applicationSettings.get('default'),
    db.complaints.toArray(),
    db.nlpModels.get('active'),
    db.languageResources.get('phrase_mappings'),
    db.languageResources.get('sentiment_lexicon'),
    db.categories.toArray(),
  ]);

  const settings = settingsRecord ?? DEFAULT_SETTINGS;
  const phraseMappings =
    phraseRes && phraseRes.id === 'phrase_mappings'
      ? phraseRes.entries
      : DEFAULT_PHRASE_MAPPINGS;
  const sentimentLexicon =
    sentimentRes && sentimentRes.id === 'sentiment_lexicon'
      ? sentimentRes.entries
      : DEFAULT_SENTIMENT_LEXICON;

  const existingIds = new Set(existingComplaints.map((c) => c.id));
  const seenInCsv = new Set<string>();
  const runningCorpus = [...existingComplaints];

  const importedComplaints: ComplaintRecord[] = [];
  const importedProcessing: ProcessingResultRecord[] = [];
  const skippedDuplicateIds: string[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let i = 0; i < rows.length; i++) {
    const rowNumber = i + 2; // +1 for header, 1-indexed
    const row = rows[i];

    const text = sanitizeUserText(
      pickColumn(row, [
        'Original Text',
        'description',
        'complaint',
        'grievance',
        'text',
      ]),
      2000
    );
    if (!text || text.length < 12 || !hasMeaningfulContent(text)) {
      errors.push({
        rowNumber,
        message: 'Description is missing, too short (<12 chars), or lacks meaningful text.',
      });
      continue;
    }

    const rawId = sanitizeUserText(
      pickColumn(row, ['Complaint ID', 'id', 'complaintId']),
      64
    );
    if (rawId && (existingIds.has(rawId) || seenInCsv.has(rawId))) {
      skippedDuplicateIds.push(rawId);
      continue;
    }

    const complaintId =
      rawId ||
      `${generateComplaintId(new Date())}-${String(i + 1).padStart(2, '0')}`;
    seenInCsv.add(complaintId);

    const location =
      sanitizeUserText(pickColumn(row, ['Location', 'Campus Location']), 160) ||
      'Academic Block A';
    const preferredLang = parsePreferredLanguage(
      pickColumn(row, ['Preferred Language', 'Language'])
    );
    const explicitCategory = parseOptionalCategory(
      pickColumn(row, ['Category'])
    );
    const explicitDept = sanitizeUserText(pickColumn(row, ['Department']), 160);
    const rawStatus = pickColumn(row, ['Status']);
    const status = rawStatus ? normalizeComplaintStatus(rawStatus) : 'Pending';
    const rawAnon = pickColumn(row, ['Anonymous']).toLowerCase();
    const isAnonymous = rawAnon === 'yes' || rawAnon === 'true';
    const rawDate = pickColumn(row, ['Submitted At', 'Created At', 'createdAt']);
    const parsedDate = rawDate ? new Date(rawDate) : new Date();
    const createdIso = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();
    const resolutionNotes = sanitizeUserText(
      pickColumn(row, ['Resolution Notes']),
      2000
    );

    const { output: nlp } = runNlpPipelineWithFallback(text, {
      preferredLanguage: preferredLang,
      userSelectedCategory: explicitCategory,
      location,
      existingComplaints: runningCorpus,
      similarityThreshold: settings.duplicateSimilarityThreshold,
      priorityThresholds: settings.priorityThresholds,
      nbModel: modelRecord?.naiveBayes,
      lrModel: modelRecord?.logisticRegression,
      phraseMappings,
      sentimentLexicon,
      ngramMax: settings.ngramMax ?? 2,
    });

    const matchedCat =
      categories.find((c) => c.name === nlp.classification.category) ??
      DEFAULT_CATEGORIES.find((c) => c.name === nlp.classification.category);
    const department =
      explicitDept ||
      (settings.autoAssignDepartment && matchedCat
        ? matchedCat.defaultDepartment
        : 'Unassigned');

    const processingId = generateRecordId('NLP');
    const topTfIdfTerms = Object.entries(nlp.tfidfVector)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([term, weight]) => ({ term, weight: Number(weight.toFixed(3)) }));

    const procRecord: ProcessingResultRecord = {
      id: processingId,
      complaintId,
      detectedLanguage: nlp.languageDetection.language,
      languageConfidence: nlp.languageDetection.confidence,
      languageNotes: nlp.languageDetection.notes,
      normalizedText: nlp.normalization.normalizedText,
      canonicalTokens: nlp.normalization.filteredTokens,
      tfidfVector: nlp.tfidfVector,
      predictedCategory: nlp.classification.category,
      categoryConfidence: nlp.classification.confidence,
      classProbabilities: nlp.classification.classProbabilities,
      modelVersion: nlp.classification.modelVersion,
      sentiment: nlp.sentiment.sentiment,
      sentimentScore: nlp.sentiment.score,
      sentimentStrength: nlp.sentiment.strength,
      sentimentSignals: nlp.sentiment.reasoningSignals,
      urgency: nlp.priority.urgency,
      urgencyScore: nlp.priority.urgencyScore,
      urgencyReasons: nlp.priority.reasons,
      priority: nlp.priority.priority,
      matchedKeywords: nlp.classification.matchedKeywords,
      extractedEntities: nlp.informationExtraction,
      relatedComplaints: nlp.similarity.relatedComplaints,
      extractiveSummary: nlp.summarization.summary,
      processingTimeMs: nlp.processingTimeMs,
      processedAt: new Date().toISOString(),
      isSample: false,
    };

    const complaintRecord: ComplaintRecord = {
      id: complaintId,
      originalText: text,
      normalizedText: nlp.normalization.normalizedText,
      preferredLanguage: preferredLang,
      language: nlp.languageDetection.language,
      category: nlp.classification.category,
      userSelectedCategory: explicitCategory,
      classificationCorrected: false,
      priorityOverridden: false,
      sentiment: nlp.sentiment.sentiment,
      sentimentScore: nlp.sentiment.score,
      urgency: nlp.priority.urgency,
      priority: nlp.priority.priority,
      location,
      department,
      isAnonymous,
      consentAccepted: true,
      createdAt: createdIso,
      updatedAt: new Date().toISOString(),
      resolvedAt: status === 'Resolved' ? new Date().toISOString() : null,
      resolutionNotes: resolutionNotes || undefined,
      status,
      duplicateGroupId: null,
      processingResultId: processingId,
      processingResult: {
        detectedLanguage: nlp.languageDetection.language,
        languageConfidence: nlp.languageDetection.confidence,
        languageNotes: nlp.languageDetection.notes,
        predictedCategory: nlp.classification.category,
        categoryConfidence: nlp.classification.confidence,
        classProbabilities: nlp.classification.classProbabilities,
        modelVersion: nlp.classification.modelVersion,
        sentimentScore: nlp.sentiment.score,
        sentimentLabel: nlp.sentiment.sentiment,
        sentimentStrength: nlp.sentiment.strength,
        sentimentSignals: nlp.sentiment.reasoningSignals,
        hasMixedSentiment: nlp.sentiment.hasMixedSentiment,
        urgencyScore: nlp.priority.urgencyScore,
        urgencyLevel: nlp.priority.urgency,
        urgencyReasons: nlp.priority.reasons,
        priorityLevel: nlp.priority.priority,
        matchedKeywords: nlp.classification.matchedKeywords,
        topTfIdfTerms,
        duplicateSimilarity: nlp.similarity.isDuplicate
          ? nlp.similarity.similarityScore
          : null,
        relatedComplaints: nlp.similarity.relatedComplaints,
        extractedEntities: nlp.informationExtraction,
        extractiveSummary: nlp.summarization.summary,
        processedAt: new Date().toISOString(),
        processingTimeMs: nlp.processingTimeMs,
      },
      statusHistory: [
        {
          id: generateRecordId('HIST'),
          fromStatus: null,
          toStatus: status,
          changedBy: actor,
          note: 'Imported from CSV and processed via local NLP pipeline.',
          timestamp: createdIso,
        },
      ],
      adminRemarks: [],
      source: 'user',
      isSample: false,
    };

    importedComplaints.push(complaintRecord);
    importedProcessing.push(procRecord);
    runningCorpus.push(complaintRecord);
  }

  if (importedComplaints.length > 0) {
    const nowIso = new Date().toISOString();
    await db.transaction(
      'rw',
      [db.complaints, db.processingResults, db.activityLogs],
      async () => {
        await db.complaints.bulkPut(importedComplaints);
        await db.processingResults.bulkPut(importedProcessing);
        await db.activityLogs.put({
          id: generateRecordId('LOG'),
          action: 'CSV_IMPORTED',
          actor,
          summary: `Imported ${importedComplaints.length} complaint(s) from CSV (${skippedDuplicateIds.length} duplicate IDs skipped, ${errors.length} row errors)`,
          timestamp: nowIso,
          isSample: false,
        });
      }
    );
  }

  return {
    totalRows: rows.length,
    importedCount: importedComplaints.length,
    skippedDuplicateIds,
    errors,
    importedIds: importedComplaints.map((c) => c.id),
  };
}

export function exportComplaintsToCsv(
  complaints: ComplaintRecord[],
  filenamePrefix: string = 'campuspulse-grievances'
): void {
  const csv = complaintsToCsv(complaints);
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${dateStamp}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportReportAsJson(
  report: ComprehensiveReportPayload,
  filenamePrefix: string = 'campuspulse-intelligence-report'
): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    JSON.stringify(report, null, 2),
    `${filenamePrefix}-${dateStamp}.json`,
    'application/json'
  );
}
