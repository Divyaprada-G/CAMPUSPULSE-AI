import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { DEFAULT_SETTINGS, db, initializeDatabase } from '../database';
import {
  DEFAULT_PHRASE_MAPPINGS,
  DEFAULT_SENTIMENT_LEXICON,
} from '../nlp';
import {
  ActivityLogRecord,
  ApplicationSettingsRecord,
  CategoryRecord,
  ComplaintRecord,
  DepartmentRecord,
  DuplicateGroupRecord,
  EvaluationResultRecord,
  LocationRecord,
  NlpModelRecord,
  PhraseMappingEntry,
  SentimentLexiconEntry,
  TrainingExampleRecord,
} from '../types';

export function useDatabaseInitialization() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    initializeDatabase()
      .then(() => {
        if (active) setReady(true);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to initialize local IndexedDB storage.'
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return { ready, error };
}

export function useComplaints(): {
  complaints: ComplaintRecord[];
  isLoading: boolean;
} {
  const data = useLiveQuery(
    () => db.complaints.orderBy('createdAt').reverse().toArray(),
    []
  );
  return {
    complaints: data ?? [],
    isLoading: data === undefined,
  };
}

export function useDuplicateGroups(): {
  groups: DuplicateGroupRecord[];
  isLoading: boolean;
} {
  const data = useLiveQuery(
    () => db.duplicateGroups.orderBy('createdAt').reverse().toArray(),
    []
  );
  return {
    groups: data ?? [],
    isLoading: data === undefined,
  };
}

export function useActivityLogs(limit: number = 50): {
  logs: ActivityLogRecord[];
  isLoading: boolean;
} {
  const data = useLiveQuery(
    () => db.activityLogs.orderBy('timestamp').reverse().limit(limit).toArray(),
    [limit]
  );
  return {
    logs: data ?? [],
    isLoading: data === undefined,
  };
}

export function useNlpIntelligenceData(): {
  activeModel: NlpModelRecord | null;
  trainingExamples: TrainingExampleRecord[];
  phraseMappings: PhraseMappingEntry[];
  sentimentLexicon: SentimentLexiconEntry[];
  isLoading: boolean;
} {
  const activeModel = useLiveQuery(() => db.nlpModels.get('active'), []);
  const trainingExamples = useLiveQuery(
    () => db.trainingExamples.orderBy('createdAt').reverse().toArray(),
    []
  );
  const phraseRes = useLiveQuery(
    () => db.languageResources.get('phrase_mappings'),
    []
  );
  const sentimentRes = useLiveQuery(
    () => db.languageResources.get('sentiment_lexicon'),
    []
  );

  return {
    activeModel: activeModel ?? null,
    trainingExamples: trainingExamples ?? [],
    phraseMappings:
      phraseRes && phraseRes.id === 'phrase_mappings'
        ? phraseRes.entries
        : DEFAULT_PHRASE_MAPPINGS,
    sentimentLexicon:
      sentimentRes && sentimentRes.id === 'sentiment_lexicon'
        ? sentimentRes.entries
        : DEFAULT_SENTIMENT_LEXICON,
    isLoading:
      activeModel === undefined ||
      trainingExamples === undefined ||
      phraseRes === undefined ||
      sentimentRes === undefined,
  };
}

export function useReferenceData(): {
  categories: CategoryRecord[];
  departments: DepartmentRecord[];
  locations: LocationRecord[];
  settings: ApplicationSettingsRecord;
  evaluationResults: EvaluationResultRecord[];
  isLoading: boolean;
} {
  const categories = useLiveQuery(() => db.categories.toArray(), []);
  const departments = useLiveQuery(() => db.departments.toArray(), []);
  const locations = useLiveQuery(() => db.locations.toArray(), []);
  const settings = useLiveQuery(
    () => db.applicationSettings.get('default'),
    []
  );
  const evaluationResults = useLiveQuery(
    () => db.evaluationResults.orderBy('evaluatedAt').reverse().toArray(),
    []
  );

  return {
    categories: categories ?? [],
    departments: departments ?? [],
    locations: locations ?? [],
    settings: settings ?? DEFAULT_SETTINGS,
    evaluationResults: evaluationResults ?? [],
    isLoading:
      categories === undefined ||
      departments === undefined ||
      locations === undefined ||
      settings === undefined,
  };
}
