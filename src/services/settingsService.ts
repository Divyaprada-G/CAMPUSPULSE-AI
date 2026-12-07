import { db } from '../database';
import {
  DEFAULT_PHRASE_MAPPINGS,
  DEFAULT_SENTIMENT_LEXICON,
} from '../nlp';
import {
  ApplicationSettingsRecord,
  CategoryRecord,
  DepartmentRecord,
  GrievanceCategoryName,
  LocationRecord,
  PhraseMappingEntry,
  SentimentLexiconEntry,
} from '../types';
import { generateRecordId } from '../utilities';

export async function updateApplicationSettings(
  updates: Partial<Omit<ApplicationSettingsRecord, 'id' | 'schemaVersion'>>
): Promise<void> {
  const nowIso = new Date().toISOString();
  const current = await db.applicationSettings.get('default');
  if (!current) return;

  await db.transaction(
    'rw',
    [db.applicationSettings, db.activityLogs],
    async () => {
      await db.applicationSettings.update('default', {
        ...updates,
        updatedAt: nowIso,
      });

      await db.activityLogs.put({
        id: generateRecordId('LOG'),
        action: 'SETTINGS_UPDATED',
        actor: 'Administrator',
        summary: 'System configuration settings updated.',
        timestamp: nowIso,
        isSample: false,
      });
    }
  );
}

export async function updatePhraseMappings(
  entries: PhraseMappingEntry[],
  actor: string = 'Administrator'
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction(
    'rw',
    [db.languageResources, db.activityLogs],
    async () => {
      await db.languageResources.put({
        id: 'phrase_mappings',
        entries,
        updatedAt: nowIso,
      });

      await db.activityLogs.put({
        id: generateRecordId('LOG'),
        action: 'PHRASE_DICTIONARY_UPDATED',
        actor,
        summary: `Updated Kannada-English phrase dictionary (${entries.length} rules, ${entries.filter((e) => e.enabled).length} active).`,
        timestamp: nowIso,
        isSample: false,
      });
    }
  );
}

export async function resetPhraseMappingsToDefault(): Promise<void> {
  await updatePhraseMappings(DEFAULT_PHRASE_MAPPINGS, 'Administrator');
}

export async function updateSentimentLexicon(
  entries: SentimentLexiconEntry[],
  actor: string = 'Administrator'
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction(
    'rw',
    [db.languageResources, db.activityLogs],
    async () => {
      await db.languageResources.put({
        id: 'sentiment_lexicon',
        entries,
        updatedAt: nowIso,
      });

      await db.activityLogs.put({
        id: generateRecordId('LOG'),
        action: 'SENTIMENT_DICTIONARY_UPDATED',
        actor,
        summary: `Updated sentiment dictionary (${entries.length} lexical entries).`,
        timestamp: nowIso,
        isSample: false,
      });
    }
  );
}

export async function resetSentimentLexiconToDefault(): Promise<void> {
  await updateSentimentLexicon(DEFAULT_SENTIMENT_LEXICON, 'Administrator');
}

export async function updateCategory(
  id: string,
  updates: Partial<Omit<CategoryRecord, 'id'>>,
  actor: string = 'Administrator'
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction('rw', [db.categories, db.activityLogs], async () => {
    const existing = await db.categories.get(id);
    if (!existing) throw new Error(`Category ${id} not found.`);
    await db.categories.update(id, updates);
    await db.activityLogs.put({
      id: generateRecordId('LOG'),
      action: 'CATEGORY_UPDATED',
      actor,
      summary: `Updated category ${existing.name} (SLA ${updates.slaHours ?? existing.slaHours}h, Dept ${updates.defaultDepartment ?? existing.defaultDepartment}).`,
      timestamp: nowIso,
      isSample: false,
    });
  });
}

export async function toggleCategoryActive(
  id: string,
  active: boolean
): Promise<void> {
  await updateCategory(id, { active });
}

export async function addCategory(
  name: GrievanceCategoryName,
  description: string,
  defaultDepartment: string,
  slaHours: number
): Promise<CategoryRecord> {
  const record: CategoryRecord = {
    id: generateRecordId('CAT'),
    name,
    description: description.trim() || `${name} grievances`,
    defaultDepartment: defaultDepartment.trim() || 'Campus Estates & IT',
    slaHours: Math.max(4, Math.min(240, slaHours || 36)),
    active: true,
  };
  await db.categories.put(record);
  return record;
}

export async function addDepartment(
  name: string,
  headTitle: string,
  email: string
): Promise<DepartmentRecord> {
  const record: DepartmentRecord = {
    id: generateRecordId('DEPT'),
    name: name.trim(),
    headTitle: headTitle.trim() || 'Department Coordinator',
    email: email.trim() || 'office@campus.edu.in',
    active: true,
  };
  await db.departments.put(record);
  return record;
}

export async function toggleDepartmentActive(
  id: string,
  active: boolean
): Promise<void> {
  await db.departments.update(id, { active });
}

export async function addLocation(
  name: string,
  zone: string
): Promise<LocationRecord> {
  const record: LocationRecord = {
    id: generateRecordId('LOC'),
    name: name.trim(),
    zone: zone.trim() || 'Main Campus',
    active: true,
  };
  await db.locations.put(record);
  return record;
}

export async function toggleLocationActive(
  id: string,
  active: boolean
): Promise<void> {
  await db.locations.update(id, { active });
}
