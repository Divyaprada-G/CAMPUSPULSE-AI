import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { useToast } from '../components/ui/Toast';
import { useReferenceData } from '../hooks';
import { submitStudentComplaint } from '../services';
import {
  ComplaintRecord,
  GrievanceCategoryName,
  PreferredLanguageInput,
} from '../types';
import { formatDateTime } from '../utilities';

const MAX_DESCRIPTION_LENGTH = 2000;
const MIN_DESCRIPTION_LENGTH = 12;

const LANGUAGE_OPTIONS: PreferredLanguageInput[] = [
  'Auto-detect',
  'English',
  'Kannada',
  'Roman Kannada',
  'Mixed Kannada-English',
];

export function StudentSubmitPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { categories, locations, departments, settings } = useReferenceData();

  const [description, setDescription] = useState('');
  const [preferredLanguage, setPreferredLanguage] =
    useState<PreferredLanguageInput>(settings.defaultStudentLanguage);
  const [category, setCategory] = useState<GrievanceCategoryName | ''>('');
  const [location, setLocation] = useState('');
  const [department, setDepartment] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(settings.anonymizeByDefault);
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] =
    useState<ComplaintRecord | null>(null);

  useEffect(() => {
    setPreferredLanguage(settings.defaultStudentLanguage);
    setIsAnonymous(settings.anonymizeByDefault);
  }, [settings.defaultStudentLanguage, settings.anonymizeByDefault]);

  const activeLocations = locations.filter((l) => l.active);
  const activeDepartments = departments.filter((d) => d.active);
  const activeCategories = categories.filter((c) => c.active);

  const handleClear = () => {
    setDescription('');
    setPreferredLanguage(settings.defaultStudentLanguage);
    setCategory('');
    setLocation('');
    setDepartment('');
    setIsAnonymous(settings.anonymizeByDefault);
    setConsentAccepted(false);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = description.trim();
    if (trimmed.length < MIN_DESCRIPTION_LENGTH) {
      setError(
        `Please enter at least ${MIN_DESCRIPTION_LENGTH} characters describing the grievance.`
      );
      return;
    }
    if (!location) {
      setError('Please select the campus location where the issue occurred.');
      return;
    }
    if (settings.requireConsentBeforeSubmit && !consentAccepted) {
      setError('Please confirm the submission consent checkbox before submitting.');
      return;
    }

    setIsSubmitting(true);
    try {
      const saved = await submitStudentComplaint({
        description: trimmed,
        preferredLanguage,
        category,
        location,
        department,
        isAnonymous,
        consentAccepted,
      });
      setSubmittedRecord(saved);
      showToast(
        'Grievance Submitted',
        `Complaint ${saved.id} has been recorded.`,
        'success'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to submit grievance.';
      setError(message);
      showToast('Submission Error', message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedRecord) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3.5">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Grievance Submitted Successfully
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Your grievance has been processed locally and saved persistently
              for administrative review.
            </p>
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-xs text-slate-500 block">
              Unique Complaint ID
            </span>
            <span className="font-mono font-semibold text-slate-900">
              {submittedRecord.id}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">
              Submission Date & Time
            </span>
            <span className="font-medium text-slate-900 tabular-nums">
              {formatDateTime(submittedRecord.createdAt)}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">
              Detected Language
            </span>
            <span className="font-medium text-slate-900">
              {submittedRecord.language}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">
              Assigned Category
            </span>
            <span className="font-medium text-slate-900">
              {submittedRecord.category}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">
              Routed Department
            </span>
            <span className="font-medium text-slate-900">
              {submittedRecord.department}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">
              Assigned Priority
            </span>
            <span className="font-medium text-slate-900">
              {submittedRecord.priority} ({submittedRecord.urgency} urgency)
            </span>
          </div>
          {submittedRecord.duplicateGroupId && (
            <div className="sm:col-span-2 pt-2 border-t border-slate-200">
              <span className="text-xs text-slate-500 block">
                Similar Grievance Cluster Linked
              </span>
              <span className="text-xs font-medium text-blue-700 font-mono">
                {submittedRecord.duplicateGroupId}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/student/my-complaints')}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
          >
            View My Complaints
          </button>
          <button
            type="button"
            onClick={() => {
              setSubmittedRecord(null);
              handleClear();
            }}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
          >
            Submit Another Grievance
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Student Grievance Submission
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Write in English, Kannada script (ಕನ್ನಡ), Roman Kannada, or mixed
            Kannada-English.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium rounded-md px-4 py-3"
          >
            {error}
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="grievance-description"
              className="block text-sm font-medium text-slate-800"
            >
              Complaint Description <span className="text-rose-600">*</span>
            </label>
            <span
              className={`text-xs tabular-nums ${
                description.length > MAX_DESCRIPTION_LENGTH
                  ? 'text-rose-600 font-semibold'
                  : 'text-slate-500'
              }`}
            >
              {description.length} / {MAX_DESCRIPTION_LENGTH} characters
            </span>
          </div>
          <textarea
            id="grievance-description"
            rows={5}
            maxLength={MAX_DESCRIPTION_LENGTH}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the issue clearly, including relevant timings, block or room details (e.g., Hostel Block 1 nalli morning inda water barthilla...)"
            className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-y"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Minimum {MIN_DESCRIPTION_LENGTH} characters required.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="preferred-language"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Preferred Language
            </label>
            <select
              id="preferred-language"
              value={preferredLanguage}
              onChange={(e) =>
                setPreferredLanguage(e.target.value as PreferredLanguageInput)
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="campus-location"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Campus Location <span className="text-rose-600">*</span>
            </label>
            <select
              id="campus-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              <option value="">Select campus location...</option>
              {activeLocations.map((loc) => (
                <option key={loc.id} value={loc.name}>
                  {loc.name} ({loc.zone})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="grievance-category"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Category (optional)
            </label>
            <select
              id="grievance-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as GrievanceCategoryName | '')
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              <option value="">Auto-classify from text</option>
              {activeCategories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="grievance-department"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Department (optional)
            </label>
            <select
              id="grievance-department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              <option value="">Auto-route based on category</option>
              {activeDepartments.map((dept) => (
                <option key={dept.id} value={dept.name}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Anonymous Toggle & Consent */}
        <div className="pt-4 border-t border-slate-200 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <span className="text-sm font-medium text-slate-800 block">
                Anonymous Submission
              </span>
              <span className="text-xs text-slate-500">
                Hide student attribution from administrative review queues.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isAnonymous}
              aria-label="Toggle anonymous submission"
              onClick={() => setIsAnonymous((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-blue-600/30 ${
                isAnonymous ? 'bg-blue-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-150 ${
                  isAnonymous ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-600 leading-relaxed">
              I confirm that this grievance describes an authentic campus issue
              and consent to local processing and administrative review.
              {settings.requireConsentBeforeSubmit && (
                <span className="text-rose-600"> *</span>
              )}
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={handleClear}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
          >
            Clear
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
          >
            {isSubmitting ? 'Submitting...' : 'Submit Grievance'}
          </button>
        </div>
      </form>
    </div>
  );
}
