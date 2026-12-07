import {
  DEFAULT_PHRASE_MAPPINGS,
  DEFAULT_SENTIMENT_LEXICON,
  evaluateClassifierOnDataset,
  getDefaultTrainingRecords,
  trainLogisticRegression,
  trainNaiveBayes,
} from '../nlp';
import { NlpModelRecord } from '../types';
import { db } from './db';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_DEPARTMENTS,
  DEFAULT_LOCATIONS,
  DEFAULT_PRIORITY_THRESHOLDS,
  DEFAULT_SETTINGS,
} from './defaults';

let initPromise: Promise<void> | null = null;

export function resetDatabaseInitializationCache(): void {
  initPromise = null;
}

export async function initializeDatabase(): Promise<void> {
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      await db.open();

      await db.transaction(
        'rw',
        [
          db.categories,
          db.departments,
          db.locations,
          db.applicationSettings,
          db.trainingExamples,
          db.languageResources,
          db.nlpModels,
        ],
        async () => {
          const catCount = await db.categories.count();
          if (catCount === 0) {
            await db.categories.bulkPut(DEFAULT_CATEGORIES);
          }

          const deptCount = await db.departments.count();
          if (deptCount === 0) {
            await db.departments.bulkPut(DEFAULT_DEPARTMENTS);
          }

          const locCount = await db.locations.count();
          if (locCount === 0) {
            await db.locations.bulkPut(DEFAULT_LOCATIONS);
          }

          const settings = await db.applicationSettings.get('default');
          if (!settings) {
            await db.applicationSettings.put({
              ...DEFAULT_SETTINGS,
              updatedAt: new Date().toISOString(),
            });
          } else if (!settings.ngramMax || !settings.priorityThresholds) {
            await db.applicationSettings.update('default', {
              ngramMax: settings.ngramMax ?? 2,
              priorityThresholds:
                settings.priorityThresholds ?? DEFAULT_PRIORITY_THRESHOLDS,
              schemaVersion: DEFAULT_SETTINGS.schemaVersion,
            });
          }

          const phraseRes = await db.languageResources.get('phrase_mappings');
          const activePhrases =
            phraseRes && phraseRes.id === 'phrase_mappings'
              ? phraseRes.entries
              : DEFAULT_PHRASE_MAPPINGS;
          if (!phraseRes) {
            await db.languageResources.put({
              id: 'phrase_mappings',
              entries: DEFAULT_PHRASE_MAPPINGS,
              updatedAt: new Date().toISOString(),
            });
          }

          const sentimentRes =
            await db.languageResources.get('sentiment_lexicon');
          if (!sentimentRes) {
            await db.languageResources.put({
              id: 'sentiment_lexicon',
              entries: DEFAULT_SENTIMENT_LEXICON,
              updatedAt: new Date().toISOString(),
            });
          }

          let examples = await db.trainingExamples.toArray();
          if (examples.length === 0) {
            examples = getDefaultTrainingRecords();
            await db.trainingExamples.bulkPut(examples);
          }

          const existingModel = await db.nlpModels.get('active');
          if (!existingModel) {
            const nbModel = trainNaiveBayes(examples, {
              version: 'nb-v2.0.0',
              phraseMappings: activePhrases,
            });
            const lrModel = trainLogisticRegression(examples, {
              version: 'lr-v2.0.0',
              phraseMappings: activePhrases,
            });
            const evalMetrics = evaluateClassifierOnDataset(
              nbModel,
              examples,
              lrModel,
              activePhrases
            );
            const adminCorrectionCount = examples.filter(
              (e) => e.source === 'admin_correction'
            ).length;

            const modelRecord: NlpModelRecord = {
              id: 'active',
              version: nbModel.version,
              naiveBayes: nbModel,
              logisticRegression: lrModel,
              trainingSampleCount: examples.length,
              adminCorrectionCount,
              naiveBayesAccuracy: evalMetrics.naiveBayesAccuracy,
              logisticRegressionAccuracy:
                evalMetrics.logisticRegressionAccuracy ?? undefined,
              updatedAt: new Date().toISOString(),
            };
            await db.nlpModels.put(modelRecord);
          }
        }
      );
    } catch (error) {
      initPromise = null;
      throw error;
    }
  })();

  return initPromise;
}
