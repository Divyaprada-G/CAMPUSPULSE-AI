import React, { useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useToast } from '../components/ui/Toast';
import {
  useComplaints,
  useNlpIntelligenceData,
  useReferenceData,
} from '../hooks';
import {
  CsvImportReport,
  addDepartment,
  addLocation,
  clearSampleDataOnly,
  exportComplaintsToCsv,
  exportFullJsonBackup,
  importComplaintsFromCsv,
  loadSampleDataset,
  resetPhraseMappingsToDefault,
  resetSentimentLexiconToDefault,
  restoreJsonBackup,
  retrainNlpModels,
  toggleCategoryActive,
  toggleDepartmentActive,
  toggleLocationActive,
  updateApplicationSettings,
  updateCategory,
  updatePhraseMappings,
  updateSentimentLexicon,
} from '../services';
import {
  PhraseMappingEntry,
  PreferredLanguageInput,
  SentimentLexiconEntry,
} from '../types';

export function SettingsPage() {
  const { showToast } = useToast();
  const { complaints } = useComplaints();
  const { categories, departments, locations, settings } = useReferenceData();
  const { activeModel, trainingExamples, phraseMappings, sentimentLexicon } =
    useNlpIntelligenceData();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [csvImportSummary, setCsvImportSummary] =
    useState<CsvImportReport | null>(null);

  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptEmail, setNewDeptEmail] = useState('');
  const [newLocName, setNewLocName] = useState('');
  const [newLocZone, setNewLocZone] = useState('');

  const [phraseSearch, setPhraseSearch] = useState('');
  const [newSourcePhrase, setNewSourcePhrase] = useState('');
  const [newTargetEnglish, setNewTargetEnglish] = useState('');
  const [newScriptType, setNewScriptType] =
    useState<PhraseMappingEntry['languageType']>('Roman Kannada');

  const [sentimentSearch, setSentimentSearch] = useState('');
  const [newSentTerm, setNewSentTerm] = useState('');
  const [newSentPolarity, setNewSentPolarity] =
    useState<SentimentLexiconEntry['polarity']>('negative');
  const [newSentWeight, setNewSentWeight] = useState(2);
  const [newSentLang, setNewSentLang] =
    useState<SentimentLexiconEntry['language']>('English');

  const sampleCount = complaints.filter((c) => c.isSample).length;
  const userCount = complaints.filter((c) => !c.isSample).length;
  const thresholds = settings.priorityThresholds ?? {
    emergency: 82,
    high: 54,
    medium: 32,
  };

  const filteredPhrases = phraseMappings.filter((entry) => {
    const q = phraseSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.pattern.toLowerCase().includes(q) ||
      entry.replacement.toLowerCase().includes(q)
    );
  });

  const filteredSentiment = sentimentLexicon.filter((entry) => {
    const q = sentimentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.term.toLowerCase().includes(q) ||
      entry.polarity.toLowerCase().includes(q) ||
      entry.language.toLowerCase().includes(q)
    );
  });

  const handleLoadSample = async () => {
    setBusyAction('load-sample');
    try {
      const res = await loadSampleDataset();
      showToast(
        'Sample Data Loaded',
        `Loaded ${res.insertedCount} sample records and detected ${res.clustersFound} duplicate clusters.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Load Sample Failed',
        err instanceof Error ? err.message : 'Unable to load sample dataset.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearSample = async () => {
    setBusyAction('clear-sample');
    try {
      const res = await clearSampleDataOnly();
      showToast(
        'Sample Data Cleared',
        `Removed ${res.removedComplaints} sample record(s). All ${userCount} genuine student submission(s) remain intact.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Clear Sample Failed',
        err instanceof Error ? err.message : 'Unable to clear sample records.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportBackup = async () => {
    setBusyAction('export-json');
    try {
      await exportFullJsonBackup();
      showToast(
        'Backup Exported',
        'Full IndexedDB JSON backup downloaded.',
        'success'
      );
    } catch (err) {
      showToast(
        'Backup Failed',
        err instanceof Error ? err.message : 'Unable to export JSON backup.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBusyAction('restore-json');
    try {
      const text = await file.text();
      const res = await restoreJsonBackup(text);
      showToast(
        'Backup Restored',
        `Restored ${res.complaintsRestored} complaint record(s) from backup.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Restore Failed',
        err instanceof Error ? err.message : 'Invalid backup file.',
        'error'
      );
    } finally {
      setBusyAction(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleCsvImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBusyAction('import-csv');
    try {
      const text = await file.text();
      const report = await importComplaintsFromCsv(text, 'Administrator');
      setCsvImportSummary(report);
      showToast(
        'CSV Import Complete',
        `Imported ${report.importedCount} of ${report.totalRows} row(s). Skipped ${report.skippedDuplicateIds.length} duplicate ID(s).`,
        report.importedCount > 0 ? 'success' : 'error'
      );
    } catch (err) {
      showToast(
        'CSV Import Failed',
        err instanceof Error ? err.message : 'Unable to parse CSV file.',
        'error'
      );
    } finally {
      setBusyAction(null);
      if (csvInputRef.current) {
        csvInputRef.current.value = '';
      }
    }
  };

  const handleRetrainModels = async () => {
    setBusyAction('retrain');
    try {
      const updated = await retrainNlpModels('Administrator');
      showToast(
        'Models Retrained',
        `Active version ${updated.version}: NB ${updated.naiveBayesAccuracy}% · LR ${updated.logisticRegressionAccuracy ?? 0}% across ${updated.trainingSampleCount} samples.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Retraining Failed',
        err instanceof Error ? err.message : 'Unable to retrain models.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleThresholdUpdate = async (
    key: 'emergency' | 'high' | 'medium',
    rawVal: number
  ) => {
    const clamped = Math.max(10, Math.min(98, rawVal));
    const next = { ...thresholds, [key]: clamped };
    if (next.high >= next.emergency) next.high = Math.max(15, next.emergency - 5);
    if (next.medium >= next.high) next.medium = Math.max(10, next.high - 5);
    await updateApplicationSettings({ priorityThresholds: next });
  };

  const handleAddPhrase = async (e: React.FormEvent) => {
    e.preventDefault();
    const src = newSourcePhrase.trim();
    const tgt = newTargetEnglish.trim();
    if (!src || !tgt) return;

    const newEntry: PhraseMappingEntry = {
      id: `pm-custom-${Date.now()}`,
      pattern: src,
      replacement: tgt,
      languageType: newScriptType,
      enabled: true,
    };

    await updatePhraseMappings([newEntry, ...phraseMappings]);
    setNewSourcePhrase('');
    setNewTargetEnglish('');
    showToast('Phrase Added', `"${src}" -> "${tgt}" saved.`, 'success');
  };

  const handleTogglePhrase = async (id: string) => {
    const next = phraseMappings.map((p) =>
      p.id === id ? { ...p, enabled: !p.enabled } : p
    );
    await updatePhraseMappings(next);
  };

  const handleDeletePhrase = async (id: string) => {
    const next = phraseMappings.filter((p) => p.id !== id);
    await updatePhraseMappings(next);
    showToast('Phrase Removed', 'Mapping removed from dictionary.', 'success');
  };

  const handleResetPhrases = async () => {
    await resetPhraseMappingsToDefault();
    showToast(
      'Dictionary Reset',
      'Restored default Kannada-English phrase mappings.',
      'success'
    );
  };

  const handleAddSentimentTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    const term = newSentTerm.trim().toLowerCase();
    if (!term) return;

    const entry: SentimentLexiconEntry = {
      term,
      polarity: newSentPolarity,
      weight: Math.max(1, Math.min(3, newSentWeight)),
      language: newSentLang,
    };

    const deduped = sentimentLexicon.filter(
      (s) => s.term.toLowerCase() !== term
    );
    await updateSentimentLexicon([entry, ...deduped]);
    setNewSentTerm('');
    showToast(
      'Sentiment Term Saved',
      `"${term}" (${entry.polarity}, weight ${entry.weight}) updated.`,
      'success'
    );
  };

  const handleDeleteSentimentTerm = async (term: string) => {
    const next = sentimentLexicon.filter((s) => s.term !== term);
    await updateSentimentLexicon(next);
    showToast('Term Removed', `"${term}" removed from sentiment lexicon.`, 'success');
  };

  const handleResetSentiment = async () => {
    await resetSentimentLexiconToDefault();
    showToast(
      'Sentiment Dictionary Reset',
      'Restored default multilingual sentiment lexicon.',
      'success'
    );
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    await addDepartment(newDeptName, 'Department Head', newDeptEmail);
    setNewDeptName('');
    setNewDeptEmail('');
    showToast('Department Added', `${newDeptName.trim()} saved.`, 'success');
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocName.trim()) return;
    await addLocation(newLocName, newLocZone);
    setNewLocName('');
    setNewLocZone('');
    showToast('Location Added', `${newLocName.trim()} saved.`, 'success');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Data, Backup & CSV Import/Export Management */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Data Backup, CSV Import & Sample Management
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Synthetic sample records are strictly tagged and can be removed
              independently without affecting student or imported submissions.
            </p>
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            <span className="font-semibold text-slate-900">{userCount}</span>{' '}
            student submission(s) ·{' '}
            <span className="font-semibold text-slate-900">{sampleCount}</span>{' '}
            sample record(s)
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            disabled={busyAction !== null || sampleCount > 0}
            onClick={handleLoadSample}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-50"
          >
            {busyAction === 'load-sample'
              ? 'Loading 155 Sample Records...'
              : sampleCount > 0
                ? 'Sample Data Loaded'
                : 'Load Sample Data (155 Records)'}
          </button>

          <button
            type="button"
            disabled={busyAction !== null || sampleCount === 0}
            onClick={handleClearSample}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-rose-700 bg-white border border-rose-300 hover:bg-rose-50 rounded-md transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Sample Data Only
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleExportBackup}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download JSON Backup
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFile}
            className="hidden"
            id="restore-json-input"
          />
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Restore JSON Backup
          </button>

          <button
            type="button"
            disabled={busyAction !== null || complaints.length === 0}
            onClick={() =>
              exportComplaintsToCsv(complaints, 'campuspulse-all-export')
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export All CSV
          </button>

          <input
            ref={csvInputRef}
            type="file"
            accept="text/csv,.csv"
            onChange={handleCsvImportFile}
            className="hidden"
            id="import-csv-input"
          />
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-300 hover:bg-teal-100 rounded-md transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {busyAction === 'import-csv'
              ? 'Processing CSV...'
              : 'Import CSV Grievances'}
          </button>
        </div>

        {csvImportSummary && (
          <div className="bg-slate-50 border border-slate-200 rounded-md p-4 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 font-medium text-slate-800">
              <span>CSV Import Validation Summary</span>
              <span className="tabular-nums">
                {csvImportSummary.importedCount} imported ·{' '}
                {csvImportSummary.skippedDuplicateIds.length} duplicate IDs
                skipped · {csvImportSummary.errors.length} row error(s)
              </span>
            </div>
            {csvImportSummary.skippedDuplicateIds.length > 0 && (
              <p className="text-slate-600">
                Skipped Duplicate IDs (existing records preserved):{' '}
                <span className="font-mono">
                  {csvImportSummary.skippedDuplicateIds.join(', ')}
                </span>
              </p>
            )}
            {csvImportSummary.errors.length > 0 && (
              <ul className="list-disc pl-4 text-rose-700 space-y-0.5">
                {csvImportSummary.errors.slice(0, 6).map((err) => (
                  <li key={err.rowNumber}>
                    Row {err.rowNumber}: {err.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Local Classifier Training & Evaluation */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Classifier Training & Model Versioning
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Multinomial Naive Bayes and Logistic Regression classifiers run
              locally and retrain from stored training examples and admin
              corrections.
            </p>
          </div>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleRetrainModels}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${busyAction === 'retrain' ? 'animate-spin' : ''}`}
            />
            {busyAction === 'retrain' ? 'Retraining...' : 'Retrain Classifier'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-200 text-xs">
          <div>
            <span className="text-slate-500 block">Active Model Version</span>
            <span className="font-mono font-semibold text-slate-900 text-sm">
              {activeModel?.version ?? 'nb-v2.0.0'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Naive Bayes Accuracy</span>
            <span className="font-semibold text-teal-700 text-sm tabular-nums">
              {activeModel?.naiveBayesAccuracy ?? 0}%
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Logistic Regression</span>
            <span className="font-semibold text-blue-700 text-sm tabular-nums">
              {activeModel?.logisticRegressionAccuracy !== undefined
                ? `${activeModel.logisticRegressionAccuracy}%`
                : '—'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Labeled Corpus Size</span>
            <span className="font-semibold text-slate-900 text-sm tabular-nums">
              {trainingExamples.length} (
              {trainingExamples.filter((e) => e.source === 'admin_correction').length}{' '}
              corrections)
            </span>
          </div>
        </div>
      </section>

      {/* Processing, Priority Thresholds & Portal Preferences */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <h2 className="text-base font-semibold text-slate-900">
          Priority Thresholds & Processing Preferences
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2">
          <div>
            <label
              htmlFor="sim-threshold"
              className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5"
            >
              <span>Duplicate Similarity Threshold</span>
              <span className="tabular-nums font-semibold text-blue-700">
                {Math.round(settings.duplicateSimilarityThreshold * 100)}%
              </span>
            </label>
            <input
              id="sim-threshold"
              type="range"
              min={25}
              max={80}
              step={1}
              value={Math.round(settings.duplicateSimilarityThreshold * 100)}
              onChange={(e) =>
                updateApplicationSettings({
                  duplicateSimilarityThreshold: Number(e.target.value) / 100,
                })
              }
              className="w-full accent-blue-700"
            />
          </div>

          <div>
            <label
              htmlFor="ngram-max"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              TF-IDF N-gram Range
            </label>
            <select
              id="ngram-max"
              value={settings.ngramMax ?? 2}
              onChange={(e) =>
                updateApplicationSettings({
                  ngramMax: Number(e.target.value) === 1 ? 1 : 2,
                })
              }
              className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value={1}>Unigrams only (1-gram)</option>
              <option value={2}>Unigrams + Bigrams (1-2 gram)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="default-lang"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Default Student Portal Language
            </label>
            <select
              id="default-lang"
              value={settings.defaultStudentLanguage}
              onChange={(e) =>
                updateApplicationSettings({
                  defaultStudentLanguage: e.target
                    .value as PreferredLanguageInput,
                })
              }
              className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="Auto-detect">Auto-detect</option>
              <option value="English">English</option>
              <option value="Kannada">Kannada</option>
              <option value="Roman Kannada">Roman Kannada</option>
              <option value="Mixed Kannada-English">
                Mixed Kannada-English
              </option>
            </select>
          </div>
        </div>

        {/* Configurable Urgency / Priority Score Cutoffs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-200">
          <div>
            <label
              htmlFor="thresh-emergency"
              className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1"
            >
              <span>Urgent / Emergency Cutoff</span>
              <span className="tabular-nums font-semibold text-rose-700">
                {thresholds.emergency}/100
              </span>
            </label>
            <input
              id="thresh-emergency"
              type="range"
              min={65}
              max={95}
              step={1}
              value={thresholds.emergency}
              onChange={(e) =>
                handleThresholdUpdate('emergency', Number(e.target.value))
              }
              className="w-full accent-rose-600"
            />
          </div>

          <div>
            <label
              htmlFor="thresh-high"
              className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1"
            >
              <span>High Priority Cutoff</span>
              <span className="tabular-nums font-semibold text-amber-700">
                {thresholds.high}/100
              </span>
            </label>
            <input
              id="thresh-high"
              type="range"
              min={40}
              max={80}
              step={1}
              value={thresholds.high}
              onChange={(e) =>
                handleThresholdUpdate('high', Number(e.target.value))
              }
              className="w-full accent-amber-600"
            />
          </div>

          <div>
            <label
              htmlFor="thresh-medium"
              className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1"
            >
              <span>Medium Priority Cutoff</span>
              <span className="tabular-nums font-semibold text-blue-700">
                {thresholds.medium}/100
              </span>
            </label>
            <input
              id="thresh-medium"
              type="range"
              min={15}
              max={55}
              step={1}
              value={thresholds.medium}
              onChange={(e) =>
                handleThresholdUpdate('medium', Number(e.target.value))
              }
              className="w-full accent-blue-600"
            />
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-200 text-sm">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-slate-800 text-xs font-medium">
              Auto-assign default department from classified category
            </span>
            <input
              type="checkbox"
              checked={settings.autoAssignDepartment}
              onChange={(e) =>
                updateApplicationSettings({
                  autoAssignDepartment: e.target.checked,
                })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-slate-800 text-xs font-medium">
              Require consent confirmation before student submission
            </span>
            <input
              type="checkbox"
              checked={settings.requireConsentBeforeSubmit}
              onChange={(e) =>
                updateApplicationSettings({
                  requireConsentBeforeSubmit: e.target.checked,
                })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-slate-800 text-xs font-medium">
              Enable anonymous toggle by default on submission form
            </span>
            <input
              type="checkbox"
              checked={settings.anonymizeByDefault}
              onChange={(e) =>
                updateApplicationSettings({
                  anonymizeByDefault: e.target.checked,
                })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
          </label>
        </div>
      </section>

      {/* Complaint Categories & SLA Configuration */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Complaint Categories & SLA Routing ({categories.length})
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Configure target SLA hours, default routed department, and portal
            visibility per grievance category.
          </p>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900">{cat.name}</p>
                <p className="text-slate-500 mt-0.5">{cat.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <select
                  aria-label={`Default department for ${cat.name}`}
                  value={cat.defaultDepartment}
                  onChange={(e) =>
                    updateCategory(cat.id, {
                      defaultDepartment: e.target.value,
                    })
                  }
                  className="h-8 px-2 text-xs bg-white border border-slate-300 rounded text-slate-800"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1 text-slate-600">
                  <span>SLA:</span>
                  <input
                    type="number"
                    min={4}
                    max={240}
                    aria-label={`SLA hours for ${cat.name}`}
                    value={cat.slaHours}
                    onChange={(e) =>
                      updateCategory(cat.id, {
                        slaHours: Math.max(4, Number(e.target.value) || 24),
                      })
                    }
                    className="w-16 h-8 px-2 text-xs border border-slate-300 rounded tabular-nums text-slate-900"
                  />
                  <span>h</span>
                </label>
                <button
                  type="button"
                  onClick={() => toggleCategoryActive(cat.id, !cat.active)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                    cat.active
                      ? 'text-emerald-700 border-emerald-200 bg-emerald-50'
                      : 'text-slate-500 border-slate-200 bg-slate-50'
                  }`}
                >
                  {cat.active ? 'Active' : 'Disabled'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Editable Kannada-English Phrase Dictionary */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Kannada & Code-Mixed Phrase Dictionary ({phraseMappings.length})
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Editable normalization rules for Kannada script, Roman Kannada, and
              mixed campus expressions. Original text is always preserved.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetPhrases}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>

        <form
          onSubmit={handleAddPhrase}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-200"
        >
          <input
            type="text"
            value={newSourcePhrase}
            onChange={(e) => setNewSourcePhrase(e.target.value)}
            placeholder="Source phrase (e.g., work agtilla)"
            className="sm:col-span-4 h-9 px-3 text-xs border border-slate-300 rounded-md"
          />
          <input
            type="text"
            value={newTargetEnglish}
            onChange={(e) => setNewTargetEnglish(e.target.value)}
            placeholder="Normalized meaning (e.g., not working)"
            className="sm:col-span-4 h-9 px-3 text-xs border border-slate-300 rounded-md"
          />
          <select
            aria-label="Phrase script type"
            value={newScriptType}
            onChange={(e) =>
              setNewScriptType(
                e.target.value as PhraseMappingEntry['languageType']
              )
            }
            className="sm:col-span-2 h-9 px-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="Roman Kannada">Roman Kannada</option>
            <option value="Kannada">Kannada Script</option>
            <option value="Mixed">Mixed</option>
            <option value="Abbreviation">Abbreviation</option>
          </select>
          <button
            type="submit"
            disabled={!newSourcePhrase.trim() || !newTargetEnglish.trim()}
            className="sm:col-span-2 h-9 px-3 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md inline-flex items-center justify-center gap-1 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Rule
          </button>
        </form>

        <div className="flex items-center justify-between gap-3">
          <input
            type="text"
            value={phraseSearch}
            onChange={(e) => setPhraseSearch(e.target.value)}
            placeholder="Filter dictionary entries..."
            className="w-full max-w-xs h-8 px-3 text-xs border border-slate-300 rounded-md"
          />
          <span className="text-xs text-slate-500 tabular-nums">
            Showing {filteredPhrases.length} of {phraseMappings.length}
          </span>
        </div>

        <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-100">
          {filteredPhrases.map((entry) => (
            <div
              key={entry.id}
              className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0 flex-1">
                <span className="font-medium text-slate-900">
                  {entry.pattern}
                </span>
                <span className="text-slate-400 mx-2">→</span>
                <span className="text-teal-700 font-medium">
                  {entry.replacement}
                </span>
                <span className="text-slate-400 ml-2 text-[11px]">
                  ({entry.languageType})
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleTogglePhrase(entry.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                    entry.enabled
                      ? 'text-emerald-700 border-emerald-200 bg-emerald-50'
                      : 'text-slate-500 border-slate-200 bg-slate-50'
                  }`}
                >
                  {entry.enabled ? 'Active' : 'Disabled'}
                </button>
                <button
                  type="button"
                  aria-label={`Remove phrase ${entry.pattern}`}
                  onClick={() => handleDeletePhrase(entry.id)}
                  className="text-slate-400 hover:text-rose-600 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Editable Sentiment Dictionary */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Multilingual Sentiment Dictionary ({sentimentLexicon.length})
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Lexical polarity weights used by the local sentiment engine across
              English, Kannada, and Roman Kannada terms.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetSentiment}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>

        <form
          onSubmit={handleAddSentimentTerm}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-200"
        >
          <input
            type="text"
            value={newSentTerm}
            onChange={(e) => setNewSentTerm(e.target.value)}
            placeholder="Lexicon term (e.g., hazardous, ketta)"
            className="sm:col-span-4 h-9 px-3 text-xs border border-slate-300 rounded-md"
          />
          <select
            aria-label="Sentiment polarity"
            value={newSentPolarity}
            onChange={(e) =>
              setNewSentPolarity(
                e.target.value as SentimentLexiconEntry['polarity']
              )
            }
            className="sm:col-span-2 h-9 px-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="negative">Negative</option>
            <option value="positive">Positive</option>
          </select>
          <select
            aria-label="Sentiment weight"
            value={newSentWeight}
            onChange={(e) => setNewSentWeight(Number(e.target.value))}
            className="sm:col-span-2 h-9 px-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value={1}>Weight: 1 (Mild)</option>
            <option value={2}>Weight: 2 (Moderate)</option>
            <option value={3}>Weight: 3 (Strong)</option>
          </select>
          <select
            aria-label="Sentiment term language"
            value={newSentLang}
            onChange={(e) =>
              setNewSentLang(
                e.target.value as SentimentLexiconEntry['language']
              )
            }
            className="sm:col-span-2 h-9 px-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="English">English</option>
            <option value="Roman Kannada">Roman Kannada</option>
            <option value="Kannada">Kannada</option>
          </select>
          <button
            type="submit"
            disabled={!newSentTerm.trim()}
            className="sm:col-span-2 h-9 px-3 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md inline-flex items-center justify-center gap-1 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Term
          </button>
        </form>

        <div className="flex items-center justify-between gap-3">
          <input
            type="text"
            value={sentimentSearch}
            onChange={(e) => setSentimentSearch(e.target.value)}
            placeholder="Filter sentiment terms..."
            className="w-full max-w-xs h-8 px-3 text-xs border border-slate-300 rounded-md"
          />
          <span className="text-xs text-slate-500 tabular-nums">
            Showing {filteredSentiment.length} of {sentimentLexicon.length}
          </span>
        </div>

        <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-100">
          {filteredSentiment.map((entry) => (
            <div
              key={`${entry.term}-${entry.language}`}
              className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0 flex-1 flex flex-wrap items-center gap-2">
                <span className="font-medium text-slate-900">{entry.term}</span>
                <span
                  className={
                    entry.polarity === 'negative'
                      ? 'text-rose-700 font-medium'
                      : 'text-emerald-700 font-medium'
                  }
                >
                  · {entry.polarity}
                </span>
                <span className="text-slate-500 tabular-nums">
                  · weight {entry.weight}
                </span>
                <span className="text-slate-400">· {entry.language}</span>
              </div>
              <button
                type="button"
                aria-label={`Remove sentiment term ${entry.term}`}
                onClick={() => handleDeleteSentimentTerm(entry.term)}
                className="text-slate-400 hover:text-rose-600 p-1 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Departments & Locations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Departments ({departments.length})
          </h3>
          <form onSubmit={handleAddDepartment} className="flex gap-2">
            <input
              type="text"
              value={newDeptName}
              onChange={(e) => setNewDeptName(e.target.value)}
              placeholder="Department name"
              className="flex-1 h-9 px-3 text-xs border border-slate-300 rounded-md"
            />
            <input
              type="email"
              value={newDeptEmail}
              onChange={(e) => setNewDeptEmail(e.target.value)}
              placeholder="Email (optional)"
              className="w-36 h-9 px-3 text-xs border border-slate-300 rounded-md"
            />
            <button
              type="submit"
              className="px-3 h-9 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>

          <ul className="divide-y divide-slate-100 text-xs">
            {departments.map((d) => (
              <li
                key={d.id}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate">
                    {d.name}
                  </p>
                  <p className="text-slate-500 truncate">{d.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleDepartmentActive(d.id, !d.active)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                    d.active
                      ? 'text-emerald-700 border-emerald-200 bg-emerald-50'
                      : 'text-slate-500 border-slate-200 bg-slate-50'
                  }`}
                >
                  {d.active ? 'Active' : 'Disabled'}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Campus Locations ({locations.length})
          </h3>
          <form onSubmit={handleAddLocation} className="flex gap-2">
            <input
              type="text"
              value={newLocName}
              onChange={(e) => setNewLocName(e.target.value)}
              placeholder="Location name"
              className="flex-1 h-9 px-3 text-xs border border-slate-300 rounded-md"
            />
            <input
              type="text"
              value={newLocZone}
              onChange={(e) => setNewLocZone(e.target.value)}
              placeholder="Zone"
              className="w-32 h-9 px-3 text-xs border border-slate-300 rounded-md"
            />
            <button
              type="submit"
              className="px-3 h-9 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>

          <ul className="divide-y divide-slate-100 text-xs">
            {locations.map((l) => (
              <li
                key={l.id}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate">
                    {l.name}
                  </p>
                  <p className="text-slate-500 truncate">{l.zone}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleLocationActive(l.id, !l.active)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                    l.active
                      ? 'text-emerald-700 border-emerald-200 bg-emerald-50'
                      : 'text-slate-500 border-slate-200 bg-slate-50'
                  }`}
                >
                  {l.active ? 'Active' : 'Disabled'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Security, Privacy & Demonstration Access Notice */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          Security, Privacy & Demonstration Access Model
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600 leading-relaxed">
          <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-1">
            <p className="font-semibold text-slate-800">
              Offline Local Processing & Data Privacy
            </p>
            <p>
              All NLP classification, sentiment analysis, similarity clustering,
              and IndexedDB storage run locally in your browser without external
              AI APIs or keys. Anonymous grievances record no personal identity
              beyond &ldquo;Anonymous Student&rdquo;.
            </p>
          </div>
          <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-1">
            <p className="font-semibold text-slate-800">
              Demonstration Role Separation (Not Authenticated RBAC)
            </p>
            <p>
              The sidebar Admin Demo / Student Demo toggle switches between
              portal views for project demonstration only. Production deployment
              requiring protected admin workflows must add institutional SSO or
              server-side authentication.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
