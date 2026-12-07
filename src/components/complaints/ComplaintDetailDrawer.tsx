import React, { useEffect, useState } from 'react';
import { PHASE2_CATEGORIES } from '../../nlp';
import {
  addAdminRemark,
  assignComplaintDepartment,
  correctComplaintClassification,
  updateComplaintPriority,
  updateComplaintStatus,
} from '../../services';
import {
  ComplaintRecord,
  ComplaintStatus,
  DepartmentRecord,
  GrievanceCategoryName,
  PriorityLevel,
} from '../../types';
import { formatDateTime } from '../../utilities';
import { SlideOver } from '../ui/SlideOver';
import {
  PriorityIndicator,
  SentimentText,
  StatusIndicator,
  UrgencyIndicator,
} from '../ui/StatusText';
import { useToast } from '../ui/Toast';

const STATUS_OPTIONS: ComplaintStatus[] = [
  'Pending',
  'Under Review',
  'In Progress',
  'Resolved',
  'Rejected',
];

const PRIORITY_OPTIONS: PriorityLevel[] = ['Urgent', 'High', 'Medium', 'Low'];

interface ComplaintDetailDrawerProps {
  complaint: ComplaintRecord | null;
  departments: DepartmentRecord[];
  mode?: 'admin' | 'student';
  onClose: () => void;
}

export function ComplaintDetailDrawer({
  complaint,
  departments,
  mode = 'admin',
  onClose,
}: ComplaintDetailDrawerProps) {
  const { showToast } = useToast();
  const [selectedStatus, setSelectedStatus] = useState<ComplaintStatus>('Pending');
  const [statusNote, setStatusNote] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedPriority, setSelectedPriority] = useState<PriorityLevel>('Medium');
  const [correctedCategory, setCorrectedCategory] =
    useState<GrievanceCategoryName>('Infrastructure');
  const [remarkInput, setRemarkInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (complaint) {
      setSelectedStatus(complaint.status);
      setSelectedDepartment(complaint.department);
      setSelectedPriority(complaint.priority);
      setCorrectedCategory(complaint.category);
      setStatusNote('');
      setResolutionNotes(complaint.resolutionNotes ?? '');
      setRemarkInput('');
    }
  }, [complaint]);

  if (!complaint) return null;

  const handleStatusUpdate = async () => {
    setIsSaving(true);
    try {
      await updateComplaintStatus(
        complaint.id,
        selectedStatus,
        'Administrator',
        statusNote,
        resolutionNotes
      );
      setStatusNote('');
      showToast(
        'Status Updated',
        `${complaint.id} marked as ${selectedStatus}.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Update Failed',
        err instanceof Error ? err.message : 'Unable to update status.',
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDepartmentUpdate = async (dept: string) => {
    setSelectedDepartment(dept);
    setIsSaving(true);
    try {
      await assignComplaintDepartment(complaint.id, dept, 'Administrator');
      showToast(
        'Department Assigned',
        `${complaint.id} routed to ${dept}.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Assignment Failed',
        err instanceof Error ? err.message : 'Unable to assign department.',
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handlePriorityUpdate = async (prio: PriorityLevel) => {
    setSelectedPriority(prio);
    setIsSaving(true);
    try {
      await updateComplaintPriority(complaint.id, prio, 'Administrator');
      showToast(
        'Priority Updated',
        `${complaint.id} set to ${prio} priority.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Priority Update Failed',
        err instanceof Error ? err.message : 'Unable to update priority.',
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCorrectClassification = async () => {
    setIsSaving(true);
    try {
      const updatedModel = await correctComplaintClassification(
        complaint.id,
        correctedCategory,
        'Administrator'
      );
      showToast(
        'Classification Corrected & Model Retrained',
        `Saved as ${correctedCategory} and retrained classifier (${updatedModel.version}, ${updatedModel.naiveBayesAccuracy}% accuracy).`,
        'success'
      );
    } catch (err) {
      showToast(
        'Correction Failed',
        err instanceof Error ? err.message : 'Unable to correct category.',
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarkInput.trim()) return;
    setIsSaving(true);
    try {
      await addAdminRemark(complaint.id, remarkInput, 'Administrator');
      setRemarkInput('');
      showToast('Remark Added', 'Administrator note recorded.', 'success');
    } catch (err) {
      showToast(
        'Remark Failed',
        err instanceof Error ? err.message : 'Unable to save remark.',
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const activeDepartments = departments.filter((d) => d.active);
  const proc = complaint.processingResult;
  const entities = proc.extractedEntities;
  const probabilities = proc.classProbabilities
    ? (Object.entries(proc.classProbabilities) as Array<
        [GrievanceCategoryName, number]
      >).sort((a, b) => b[1] - a[1])
    : [];

  return (
    <SlideOver
      open={Boolean(complaint)}
      onClose={onClose}
      title={`Grievance ${complaint.id}`}
      subtitle={`Submitted ${formatDateTime(complaint.createdAt)} · ${complaint.isSample ? 'Sample Dataset' : 'Student Submission'}`}
    >
      <div className="space-y-6">
        {/* Top Metadata Strip (Zero-pill discipline: clean unboxed text with separators) */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 pb-4 border-b border-slate-200">
          <StatusIndicator status={complaint.status} />
          <span aria-hidden="true" className="text-slate-300">
            |
          </span>
          <PriorityIndicator priority={complaint.priority} />
          <span aria-hidden="true" className="text-slate-300">
            |
          </span>
          <SentimentText sentiment={complaint.sentiment} />
          <span aria-hidden="true" className="text-slate-300">
            |
          </span>
          <span>{complaint.language}</span>
          {complaint.isAnonymous && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                |
              </span>
              <span className="font-medium text-slate-700">Anonymous</span>
            </>
          )}
        </div>

        {/* Original Complaint Text */}
        <div>
          <h3 className="text-xs font-semibold text-slate-500 tracking-wide mb-2">
            Submitted Description
          </h3>
          <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap bg-slate-50 p-4 rounded-md border border-slate-200">
            {complaint.originalText}
          </p>
          {mode === 'admin' &&
            complaint.normalizedText &&
            complaint.normalizedText !== complaint.originalText && (
              <div className="mt-2.5">
                <p className="text-xs font-medium text-slate-500 mb-1">
                  Normalized Representation
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {complaint.normalizedText}
                </p>
              </div>
            )}
        </div>

        {/* Structured Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200 text-sm">
          <div>
            <span className="text-xs text-slate-500 block">Category</span>
            <span className="font-medium text-slate-900">
              {complaint.category}
              {complaint.classificationCorrected && (
                <span className="text-xs font-normal text-blue-700 ml-1.5">
                  (Admin Corrected)
                </span>
              )}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Campus Location</span>
            <span className="font-medium text-slate-900">
              {complaint.location}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">
              Assigned Department
            </span>
            <span className="font-medium text-slate-900">
              {complaint.department}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Urgency</span>
            <div className="flex items-center gap-2">
              <UrgencyIndicator urgency={complaint.urgency} />
              {mode === 'admin' && (
                <span className="text-xs text-slate-500 tabular-nums">
                  ({proc.urgencyScore}/100)
                </span>
              )}
            </div>
          </div>
          {complaint.resolvedAt && (
            <div>
              <span className="text-xs text-slate-500 block">Resolved At</span>
              <span className="font-medium text-emerald-700 tabular-nums">
                {formatDateTime(complaint.resolvedAt)}
              </span>
            </div>
          )}
          {complaint.duplicateGroupId && (
            <div className="sm:col-span-2">
              <span className="text-xs text-slate-500 block">
                Duplicate Cluster
              </span>
              <span className="font-mono text-xs font-medium text-blue-700">
                {complaint.duplicateGroupId}
                {proc.duplicateSimilarity
                  ? ` (${Math.round(proc.duplicateSimilarity * 100)}% similarity)`
                  : ''}
              </span>
            </div>
          )}
        </div>

        {complaint.resolutionNotes && (
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-md p-3.5">
            <span className="text-xs font-semibold text-emerald-800 block mb-1">
              Recorded Resolution Notes
            </span>
            <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
              {complaint.resolutionNotes}
            </p>
          </div>
        )}

        {/* Explainable Local NLP Details — Admin Only */}
        {mode === 'admin' && (
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Explainable Local NLP Analysis
              </h3>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {proc.modelVersion ?? 'nb-v2.0.0'} ·{' '}
                {proc.processingTimeMs ?? '—'} ms
              </span>
            </div>

            {proc.extractiveSummary && (
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3">
                <span className="text-[11px] font-medium text-slate-500 block mb-1">
                  Extractive Summary
                </span>
                <p className="text-xs text-slate-800 leading-relaxed">
                  {proc.extractiveSummary}
                </p>
              </div>
            )}

            {/* Classification Probabilities & Admin Correction */}
            <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700">
                  Predicted Category:{' '}
                  <span className="text-slate-900 font-semibold">
                    {proc.predictedCategory}
                  </span>
                </span>
                <span className="text-slate-600 tabular-nums">
                  Confidence: {Math.round(proc.categoryConfidence * 100)}%
                </span>
              </div>

              {probabilities.length > 0 && (
                <div className="space-y-1.5">
                  {probabilities.map(([cat, prob]) => (
                    <div
                      key={cat}
                      className="grid grid-cols-12 items-center gap-2 text-[11px]"
                    >
                      <span className="col-span-5 text-slate-600 truncate">
                        {cat}
                      </span>
                      <div className="col-span-5 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full"
                          style={{
                            width: `${Math.max(2, Math.round(prob * 100))}%`,
                          }}
                        />
                      </div>
                      <span className="col-span-2 text-right tabular-nums text-slate-700">
                        {Math.round(prob * 100)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200">
                <label
                  htmlFor="correct-category-select"
                  className="block text-[11px] font-medium text-slate-600 mb-1.5"
                >
                  Correct Category & Retrain Local Classifier
                </label>
                <div className="flex gap-2">
                  <select
                    id="correct-category-select"
                    value={correctedCategory}
                    disabled={isSaving}
                    onChange={(e) =>
                      setCorrectedCategory(
                        e.target.value as GrievanceCategoryName
                      )
                    }
                    className="flex-1 h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900"
                  >
                    {PHASE2_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isSaving || correctedCategory === complaint.category}
                    onClick={handleCorrectClassification}
                    className="px-3 h-8 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap disabled:opacity-50"
                  >
                    Save & Retrain
                  </button>
                </div>
              </div>
            </div>

            {/* Sentiment & Urgency Explanations */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="border border-slate-200 rounded-md p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-600">
                    Sentiment Signals
                  </span>
                  <span className="tabular-nums text-slate-700">
                    {complaint.sentimentScore >= 0 ? '+' : ''}
                    {complaint.sentimentScore}
                    {proc.sentimentStrength !== undefined
                      ? ` · strength ${proc.sentimentStrength}`
                      : ''}
                  </span>
                </div>
                {proc.hasMixedSentiment && (
                  <p className="text-[11px] text-amber-700">
                    Mixed positive and negative polarity detected
                  </p>
                )}
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {proc.sentimentSignals && proc.sentimentSignals.length > 0
                    ? proc.sentimentSignals.join(' · ')
                    : 'No strong sentiment cues'}
                </p>
              </div>

              <div className="border border-slate-200 rounded-md p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-600">
                    Urgency Reasons
                  </span>
                  <span className="tabular-nums text-slate-700">
                    {complaint.urgency} ({proc.urgencyScore}/100)
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {proc.urgencyReasons && proc.urgencyReasons.length > 0
                    ? proc.urgencyReasons.join(' · ')
                    : 'Standard routing baseline'}
                </p>
              </div>
            </div>

            {/* Extracted Entities */}
            {entities && (
              <div className="border border-slate-200 rounded-md p-3 space-y-2 text-xs">
                <span className="font-medium text-slate-700 block">
                  Extracted Information
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                  <div>
                    <span className="text-slate-500">Mentioned Location: </span>
                    <span className="text-slate-800 font-medium">
                      {entities.campusLocation ?? 'Not detected'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Building / Room: </span>
                    <span className="text-slate-800 font-medium">
                      {entities.buildingOrRoom ?? 'Not detected'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Department Hint: </span>
                    <span className="text-slate-800 font-medium">
                      {entities.department ?? 'Not detected'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Dates / Times: </span>
                    <span className="text-slate-800 font-medium">
                      {entities.mentionedDates.length > 0
                        ? entities.mentionedDates.join(', ')
                        : 'Not detected'}
                    </span>
                  </div>
                  {entities.facilities.length > 0 && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-500">Facilities: </span>
                      <span className="text-slate-800 font-medium">
                        {entities.facilities.join(' · ')}
                      </span>
                    </div>
                  )}
                  {(entities.keywords.length > 0 ||
                    proc.matchedKeywords.length > 0) && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-500">Keywords: </span>
                      <span className="text-slate-700">
                        {Array.from(
                          new Set([
                            ...proc.matchedKeywords,
                            ...entities.keywords,
                          ])
                        )
                          .slice(0, 10)
                          .join(' · ')}
                      </span>
                    </div>
                  )}
                  {proc.topTfIdfTerms && proc.topTfIdfTerms.length > 0 && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-500">
                        Top TF-IDF Weighted Terms:{' '}
                      </span>
                      <span className="text-slate-700 font-mono tabular-nums">
                        {proc.topTfIdfTerms
                          .slice(0, 6)
                          .map((t) => `${t.term} (${t.weight.toFixed(2)})`)
                          .join(' · ')}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Related Complaints */}
            {proc.relatedComplaints && proc.relatedComplaints.length > 0 && (
              <div className="border border-slate-200 rounded-md p-3 space-y-2 text-xs">
                <span className="font-medium text-slate-700 block">
                  Similar Complaints ({proc.relatedComplaints.length})
                </span>
                <ul className="divide-y divide-slate-100">
                  {proc.relatedComplaints.map((rel) => (
                    <li
                      key={rel.complaintId}
                      className="py-1.5 flex items-start justify-between gap-3 text-[11px]"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-medium text-slate-800">
                          {rel.complaintId}
                        </span>
                        <span className="text-slate-500">
                          {' '}
                          · {rel.category} · {rel.status}
                        </span>
                        <p className="text-slate-600 truncate mt-0.5">
                          {rel.excerpt}
                        </p>
                      </div>
                      <span className="font-medium text-teal-700 tabular-nums shrink-0">
                        {Math.round(rel.similarityScore * 100)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Administrator Management Controls */}
        {mode === 'admin' && (
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Administrator Actions
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="detail-dept"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Assign Department
                </label>
                <select
                  id="detail-dept"
                  value={selectedDepartment}
                  disabled={isSaving}
                  onChange={(e) => handleDepartmentUpdate(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  {activeDepartments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                  {!activeDepartments.some(
                    (d) => d.name === selectedDepartment
                  ) && (
                    <option value={selectedDepartment}>
                      {selectedDepartment}
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="detail-priority"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Priority Level{' '}
                  {complaint.priorityOverridden && (
                    <span className="text-[11px] font-normal text-blue-700">
                      (Overridden)
                    </span>
                  )}
                </label>
                <select
                  id="detail-priority"
                  value={selectedPriority}
                  disabled={isSaving}
                  onChange={(e) =>
                    handlePriorityUpdate(e.target.value as PriorityLevel)
                  }
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="detail-status"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Update Status
                  </label>
                  <select
                    id="detail-status"
                    value={selectedStatus}
                    disabled={isSaving}
                    onChange={(e) =>
                      setSelectedStatus(e.target.value as ComplaintStatus)
                    }
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="detail-status-note"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Status Change Note (optional)
                  </label>
                  <input
                    id="detail-status-note"
                    type="text"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Reason or administrative action taken..."
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="detail-resolution-notes"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Resolution Notes (recorded on complaint & history)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <textarea
                    id="detail-resolution-notes"
                    rows={2}
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Document verification details, technician/ward action, or resolution outcome..."
                    className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleStatusUpdate}
                    className="px-4 h-9 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 self-end disabled:opacity-50"
                  >
                    Save Status
                  </button>
                </div>
              </div>
            </div>

            <form onSubmit={handleAddRemark} className="space-y-2">
              <label
                htmlFor="detail-remark"
                className="block text-xs font-medium text-slate-600"
              >
                Add Administrator Remark
              </label>
              <div className="flex gap-2">
                <input
                  id="detail-remark"
                  type="text"
                  value={remarkInput}
                  onChange={(e) => setRemarkInput(e.target.value)}
                  placeholder="Enter official remark or follow-up note..."
                  className="flex-1 h-9 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={isSaving || !remarkInput.trim()}
                  className="px-3.5 h-9 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  Add Remark
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Administrator Remarks List */}
        <div className="pt-5 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Administrator Remarks ({complaint.adminRemarks.length})
          </h3>
          {complaint.adminRemarks.length === 0 ? (
            <p className="text-xs text-slate-500">
              No administrator remarks recorded yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {complaint.adminRemarks.map((rem) => (
                <li
                  key={rem.id}
                  className="bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5"
                >
                  <p className="text-sm text-slate-800">{rem.remark}</p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {rem.author} · {formatDateTime(rem.timestamp)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Status History Timeline */}
        <div className="pt-5 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Status History ({complaint.statusHistory.length})
          </h3>
          <ol className="space-y-3">
            {complaint.statusHistory.map((entry) => (
              <li
                key={entry.id}
                className="flex items-start justify-between gap-4 text-xs pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
              >
                <div>
                  <p className="font-medium text-slate-800">
                    {entry.fromStatus
                      ? `${entry.fromStatus} -> ${entry.toStatus}`
                      : `Created (${entry.toStatus})`}
                  </p>
                  {entry.note && (
                    <p className="text-slate-600 mt-0.5">{entry.note}</p>
                  )}
                  <p className="text-slate-500 mt-0.5">{entry.changedBy}</p>
                </div>
                <span className="text-slate-500 tabular-nums shrink-0">
                  {formatDateTime(entry.timestamp)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </SlideOver>
  );
}
