import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS, db } from '../database';
import {
  DEFAULT_PHRASE_MAPPINGS,
  DEFAULT_SENTIMENT_LEXICON,
  runLocalNlpPipeline,
} from '../nlp';
import {
  ActivityLogRecord,
  ComplaintFilterOptions,
  ComplaintRecord,
  DuplicateGroupRecord,
  GrievanceCategoryName,
  NlpPipelineOutput,
  ProcessingResultRecord,
  SubmitComplaintInput,
  TfIdfTermWeight,
} from '../types';
import {
  generateComplaintId,
  generateRecordId,
  hasMeaningfulContent,
  sanitizeUserText,
} from '../utilities';

const MY_COMPLAINTS_STORAGE_KEY = 'campuspulse_my_complaint_ids';

export function getTrackedStudentComplaintIds(): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(MY_COMPLAINTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function trackStudentComplaintId(id: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const current = getTrackedStudentComplaintIds();
    if (!current.includes(id)) {
      localStorage.setItem(
        MY_COMPLAINTS_STORAGE_KEY,
        JSON.stringify([id, ...current])
      );
    }
  } catch {
    // ignore storage errors in restricted contexts
  }
}

function extractTopTfIdfTerms(
  vec: Record<string, number>,
  limit: number = 8
): TfIdfTermWeight[] {
  return Object.entries(vec)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term, weight]) => ({
      term,
      weight: Number(weight.toFixed(3)),
    }));
}

export function runNlpPipelineWithFallback(
  text: string,
  options: Parameters<typeof runLocalNlpPipeline>[1],
  executor: typeof runLocalNlpPipeline = runLocalNlpPipeline
): { output: NlpPipelineOutput; usedFallback: boolean; fallbackReason?: string } {
  try {
    return {
      output: executor(text, options),
      usedFallback: false,
    };
  } catch (err) {
    const fallbackCategory: GrievanceCategoryName =
      options?.userSelectedCategory ?? 'Infrastructure';
    const reason =
      err instanceof Error ? err.message : 'Unexpected local NLP error';
    const nowIso = new Date().toISOString();

    const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
    return {
      usedFallback: true,
      fallbackReason: reason,
      output: {
        validationPassed: true,
        languageDetection: {
          language: 'Unknown',
          confidence: 0.25,
          kannadaCharRatio: 0,
          romanKannadaTokenCount: 0,
          englishTokenCount: 0,
          unsupportedScriptRatio: 0,
          notes: `Fallback mode triggered: ${reason}`,
        },
        normalization: {
          originalText: text,
          normalizedText: text.toLowerCase(),
          tokens,
          filteredTokens: tokens,
          ngrams: [],
          appliedPhraseMappings: [],
          characterCount: text.length,
          wordCount: tokens.length,
        },
        tfidfVector: {},
        classification: {
          category: fallbackCategory,
          confidence: 0.2,
          modelVersion: 'fallback-safe-v1',
          classProbabilities: {
            Infrastructure: 0.2,
            Academics: 0.2,
            'Hostel and Food': 0.2,
            'Laboratory and Equipment': 0.2,
            'Placement and Administration': 0.2,
          },
          scores: [],
          matchedKeywords: [],
        },
        sentiment: {
          sentiment: 'Neutral',
          score: 0,
          strength: 0.2,
          hasMixedSentiment: false,
          reasoningSignals: ['fallback-safe-neutral'],
          positiveSignals: [],
          negativeSignals: [],
        },
        priority: {
          urgency: 'Medium',
          urgencyScore: 40,
          priority: 'Medium',
          reasons: ['Fallback routing applied after local NLP error'],
          triggers: [],
        },
        similarity: {
          isDuplicate: false,
          matchedGroupId: null,
          matchedComplaintId: null,
          similarityScore: 0,
          relatedComplaints: [],
        },
        informationExtraction: {
          campusLocation: options?.location || null,
          buildingOrRoom: null,
          department: null,
          mentionedDates: [],
          facilities: [],
          keywords: [],
        },
        summarization: {
          summary: text.slice(0, 160),
          sentenceCount: 1,
          selectedSentenceIndices: [0],
        },
        processedAt: nowIso,
        processingTimeMs: 0.1,
      },
    };
  }
}

export async function submitStudentComplaint(
  input: SubmitComplaintInput,
  pipelineExecutor: typeof runLocalNlpPipeline = runLocalNlpPipeline
): Promise<ComplaintRecord> {
  const sanitizedDescription = sanitizeUserText(input.description, 2000);
  const sanitizedLocation = sanitizeUserText(input.location, 160);
  const sanitizedDepartment = input.department
    ? sanitizeUserText(input.department, 160)
    : '';

  if (sanitizedDescription.length < 12) {
    throw new Error('Please provide at least 12 characters describing your grievance.');
  }
  if (!hasMeaningfulContent(sanitizedDescription)) {
    throw new Error(
      'Please enter a meaningful complaint description using English or Kannada words.'
    );
  }
  if (!sanitizedLocation) {
    throw new Error('Please select a campus location.');
  }

  const [settingsRecord, existingComplaints, modelRecord, phraseRes, sentimentRes] =
    await Promise.all([
      db.applicationSettings.get('default'),
      db.complaints.toArray(),
      db.nlpModels.get('active'),
      db.languageResources.get('phrase_mappings'),
      db.languageResources.get('sentiment_lexicon'),
    ]);

  const settings = settingsRecord ?? DEFAULT_SETTINGS;

  if (settings.requireConsentBeforeSubmit && !input.consentAccepted) {
    throw new Error('Please accept the submission consent confirmation.');
  }

  const phraseMappings =
    phraseRes && phraseRes.id === 'phrase_mappings'
      ? phraseRes.entries
      : DEFAULT_PHRASE_MAPPINGS;
  const sentimentLexicon =
    sentimentRes && sentimentRes.id === 'sentiment_lexicon'
      ? sentimentRes.entries
      : DEFAULT_SENTIMENT_LEXICON;

  const userCategory =
    input.category && input.category.length > 0 ? input.category : null;

  const { output: nlpOutput, usedFallback, fallbackReason } =
    runNlpPipelineWithFallback(
      sanitizedDescription,
      {
        preferredLanguage: input.preferredLanguage,
        userSelectedCategory: userCategory,
        location: sanitizedLocation,
        existingComplaints,
        similarityThreshold: settings.duplicateSimilarityThreshold,
        priorityThresholds: settings.priorityThresholds,
        nbModel: modelRecord?.naiveBayes,
        lrModel: modelRecord?.logisticRegression,
        phraseMappings,
        sentimentLexicon,
        ngramMax: settings.ngramMax ?? 2,
      },
      pipelineExecutor
    );

  const categories = await db.categories.toArray();
  const matchedCat =
    categories.find((c) => c.name === nlpOutput.classification.category) ??
    DEFAULT_CATEGORIES.find((c) => c.name === nlpOutput.classification.category);

  const resolvedDepartment =
    sanitizedDepartment.length > 0
      ? sanitizedDepartment
      : settings.autoAssignDepartment && matchedCat
        ? matchedCat.defaultDepartment
        : 'Unassigned';

  const nowIso = new Date().toISOString();
  const complaintId = generateComplaintId(new Date(nowIso));
  const processingResultId = generateRecordId('NLP');
  const duplicateMatch = nlpOutput.similarity;
  const topTfIdfTerms = extractTopTfIdfTerms(nlpOutput.tfidfVector, 8);
  const trimmed = sanitizedDescription;

  let assignedDuplicateGroupId: string | null = null;

  const processingRecord: ProcessingResultRecord = {
    id: processingResultId,
    complaintId,
    detectedLanguage: nlpOutput.languageDetection.language,
    languageConfidence: nlpOutput.languageDetection.confidence,
    languageNotes: nlpOutput.languageDetection.notes,
    normalizedText: nlpOutput.normalization.normalizedText,
    canonicalTokens: nlpOutput.normalization.filteredTokens,
    tfidfVector: nlpOutput.tfidfVector,
    predictedCategory: nlpOutput.classification.category,
    categoryConfidence: nlpOutput.classification.confidence,
    classProbabilities: nlpOutput.classification.classProbabilities,
    modelVersion: nlpOutput.classification.modelVersion,
    sentiment: nlpOutput.sentiment.sentiment,
    sentimentScore: nlpOutput.sentiment.score,
    sentimentStrength: nlpOutput.sentiment.strength,
    sentimentSignals: nlpOutput.sentiment.reasoningSignals,
    urgency: nlpOutput.priority.urgency,
    urgencyScore: nlpOutput.priority.urgencyScore,
    urgencyReasons: nlpOutput.priority.reasons,
    priority: nlpOutput.priority.priority,
    matchedKeywords: nlpOutput.classification.matchedKeywords,
    extractedEntities: nlpOutput.informationExtraction,
    relatedComplaints: duplicateMatch.relatedComplaints,
    extractiveSummary: nlpOutput.summarization.summary,
    processingTimeMs: nlpOutput.processingTimeMs,
    processedAt: nowIso,
    isSample: false,
  };

  await db.transaction(
    'rw',
    [
      db.complaints,
      db.processingResults,
      db.duplicateGroups,
      db.activityLogs,
    ],
    async () => {
      if (duplicateMatch.isDuplicate && duplicateMatch.matchedComplaintId) {
        if (duplicateMatch.matchedGroupId) {
          const existingGroup = await db.duplicateGroups.get(
            duplicateMatch.matchedGroupId
          );
          if (existingGroup) {
            assignedDuplicateGroupId = existingGroup.id;
            const nextSims = {
              ...(existingGroup.memberSimilarities ?? {
                [existingGroup.primaryComplaintId]: 1,
              }),
              [complaintId]: duplicateMatch.similarityScore,
            };
            await db.duplicateGroups.update(existingGroup.id, {
              complaintIds: Array.from(
                new Set([...existingGroup.complaintIds, complaintId])
              ),
              similarityScore: Math.max(
                existingGroup.similarityScore,
                duplicateMatch.similarityScore
              ),
              memberSimilarities: nextSims,
              updatedAt: nowIso,
            });
          }
        } else {
          const matchedComplaint = await db.complaints.get(
            duplicateMatch.matchedComplaintId
          );
          if (matchedComplaint) {
            const newGroupId = generateRecordId('DUP');
            assignedDuplicateGroupId = newGroupId;

            const newGroup: DuplicateGroupRecord = {
              id: newGroupId,
              title: `${nlpOutput.classification.category} — ${input.location}`,
              category: nlpOutput.classification.category,
              primaryComplaintId: matchedComplaint.id,
              complaintIds: [matchedComplaint.id, complaintId],
              similarityScore: duplicateMatch.similarityScore,
              memberSimilarities: {
                [matchedComplaint.id]: 1,
                [complaintId]: duplicateMatch.similarityScore,
              },
              mainIssueSummary:
                matchedComplaint.processingResult.extractiveSummary ??
                matchedComplaint.originalText.slice(0, 160),
              confirmed: false,
              status: 'Active',
              createdAt: nowIso,
              updatedAt: nowIso,
              isSample: false,
            };

            await db.duplicateGroups.put(newGroup);
            await db.complaints.update(matchedComplaint.id, {
              duplicateGroupId: newGroupId,
              updatedAt: nowIso,
            });
          }
        }
      }

      const complaintRecord: ComplaintRecord = {
        id: complaintId,
        originalText: trimmed,
        normalizedText: nlpOutput.normalization.normalizedText,
        preferredLanguage: input.preferredLanguage,
        language: nlpOutput.languageDetection.language,
        category: nlpOutput.classification.category,
        userSelectedCategory: userCategory,
        classificationCorrected: false,
        priorityOverridden: false,
        sentiment: nlpOutput.sentiment.sentiment,
        sentimentScore: nlpOutput.sentiment.score,
        urgency: nlpOutput.priority.urgency,
        priority: nlpOutput.priority.priority,
        location: input.location,
        department: resolvedDepartment,
        isAnonymous: input.isAnonymous,
        consentAccepted: input.consentAccepted,
        createdAt: nowIso,
        updatedAt: nowIso,
        resolvedAt: null,
        status: 'Pending',
        duplicateGroupId: assignedDuplicateGroupId,
        processingResultId,
        processingResult: {
          detectedLanguage: nlpOutput.languageDetection.language,
          languageConfidence: nlpOutput.languageDetection.confidence,
          languageNotes: nlpOutput.languageDetection.notes,
          predictedCategory: nlpOutput.classification.category,
          categoryConfidence: nlpOutput.classification.confidence,
          classProbabilities: nlpOutput.classification.classProbabilities,
          modelVersion: nlpOutput.classification.modelVersion,
          sentimentScore: nlpOutput.sentiment.score,
          sentimentLabel: nlpOutput.sentiment.sentiment,
          sentimentStrength: nlpOutput.sentiment.strength,
          sentimentSignals: nlpOutput.sentiment.reasoningSignals,
          hasMixedSentiment: nlpOutput.sentiment.hasMixedSentiment,
          urgencyScore: nlpOutput.priority.urgencyScore,
          urgencyLevel: nlpOutput.priority.urgency,
          urgencyReasons: nlpOutput.priority.reasons,
          priorityLevel: nlpOutput.priority.priority,
          matchedKeywords: nlpOutput.classification.matchedKeywords,
          topTfIdfTerms,
          duplicateSimilarity: duplicateMatch.isDuplicate
            ? duplicateMatch.similarityScore
            : null,
          relatedComplaints: duplicateMatch.relatedComplaints,
          extractedEntities: nlpOutput.informationExtraction,
          extractiveSummary: nlpOutput.summarization.summary,
          processedAt: nowIso,
          processingTimeMs: nlpOutput.processingTimeMs,
        },
        statusHistory: [
          {
            id: generateRecordId('HIST'),
            fromStatus: null,
            toStatus: 'Pending',
            changedBy: input.isAnonymous ? 'Anonymous Student' : 'Student Portal',
            note: 'Grievance submitted and processed locally.',
            timestamp: nowIso,
          },
        ],
        adminRemarks: [],
        source: 'user',
        isSample: false,
      };

      await db.complaints.put(complaintRecord);
      await db.processingResults.put(processingRecord);

      const logEntry: ActivityLogRecord = {
        id: generateRecordId('LOG'),
        complaintId,
        action: 'COMPLAINT_SUBMITTED',
        actor: input.isAnonymous ? 'Anonymous Student' : 'Student',
        summary: usedFallback
          ? `New grievance ${complaintId} saved with fallback metadata (${fallbackReason ?? 'NLP recovery'})`
          : `New grievance ${complaintId} submitted (${nlpOutput.classification.category}, ${nlpOutput.languageDetection.language})`,
        timestamp: nowIso,
        isSample: false,
      };
      await db.activityLogs.put(logEntry);

      if (assignedDuplicateGroupId) {
        await db.activityLogs.put({
          id: generateRecordId('LOG'),
          complaintId,
          action: 'DUPLICATE_LINKED',
          actor: 'Local Similarity Engine',
          summary: `Linked ${complaintId} to duplicate cluster ${assignedDuplicateGroupId} (${Math.round(duplicateMatch.similarityScore * 100)}% match)`,
          timestamp: nowIso,
          isSample: false,
        });
      }
    }
  );

  trackStudentComplaintId(complaintId);

  const saved = await db.complaints.get(complaintId);
  if (!saved) {
    throw new Error('Failed to verify saved grievance in IndexedDB.');
  }
  return saved;
}

const PRIORITY_RANK = { Urgent: 0, High: 1, Medium: 2, Low: 3 };

export function filterComplaintsList(
  complaints: ComplaintRecord[],
  filters: ComplaintFilterOptions
): ComplaintRecord[] {
  const search = (filters.search ?? '').trim().toLowerCase();
  const fromTs = filters.dateFrom
    ? new Date(`${filters.dateFrom}T00:00:00`).getTime()
    : null;
  const toTs = filters.dateTo
    ? new Date(`${filters.dateTo}T23:59:59.999`).getTime()
    : null;

  const matched = complaints.filter((c) => {
    if (filters.source === 'user' && c.isSample) return false;
    if (filters.source === 'sample' && !c.isSample) return false;
    if (filters.status && filters.status !== 'All' && c.status !== filters.status) {
      return false;
    }
    if (
      filters.category &&
      filters.category !== 'All' &&
      c.category !== filters.category
    ) {
      return false;
    }
    if (
      filters.priority &&
      filters.priority !== 'All' &&
      c.priority !== filters.priority
    ) {
      return false;
    }
    if (
      filters.sentiment &&
      filters.sentiment !== 'All' &&
      c.sentiment !== filters.sentiment
    ) {
      return false;
    }
    if (
      filters.language &&
      filters.language !== 'All' &&
      c.language !== filters.language
    ) {
      return false;
    }
    if (
      filters.location &&
      filters.location !== 'All' &&
      c.location !== filters.location
    ) {
      return false;
    }
    if (
      filters.department &&
      filters.department !== 'All' &&
      c.department !== filters.department
    ) {
      return false;
    }
    if (fromTs !== null && !Number.isNaN(fromTs)) {
      if (new Date(c.createdAt).getTime() < fromTs) return false;
    }
    if (toTs !== null && !Number.isNaN(toTs)) {
      if (new Date(c.createdAt).getTime() > toTs) return false;
    }
    if (search.length > 0) {
      const hay = `${c.id} ${c.originalText} ${c.normalizedText} ${c.category} ${c.location} ${c.department} ${c.language} ${c.sentiment}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const sortBy = filters.sortBy ?? 'newest';
  return [...matched].sort((a, b) => {
    if (sortBy === 'oldest') {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
    if (sortBy === 'priority') {
      const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (pDiff !== 0) return pDiff;
      return b.processingResult.urgencyScore - a.processingResult.urgencyScore;
    }
    if (sortBy === 'urgency') {
      const uDiff =
        b.processingResult.urgencyScore - a.processingResult.urgencyScore;
      if (uDiff !== 0) return uDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}
