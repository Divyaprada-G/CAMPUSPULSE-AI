import { useMemo, useState } from 'react';
import { Download, FileJson, Printer } from 'lucide-react';
import { buildComprehensiveReport } from '../analytics';
import { EmptyState, LoadingState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { useComplaints, useDuplicateGroups, useReferenceData } from '../hooks';
import { exportComplaintsToCsv, exportReportAsJson } from '../services';
import { GrievanceCategoryName } from '../types';
import { formatDateTime } from '../utilities';

type ReportSectionTab =
  | 'all'
  | 'summary'
  | 'category'
  | 'priority'
  | 'department'
  | 'language'
  | 'duplicate'
  | 'resolution';

const REPORT_TABS: Array<{ id: ReportSectionTab; label: string }> = [
  { id: 'all', label: 'All Sections' },
  { id: 'summary', label: 'Complaint Summary' },
  { id: 'category', label: 'Category' },
  { id: 'priority', label: 'Priority' },
  { id: 'department', label: 'Department' },
  { id: 'language', label: 'Language' },
  { id: 'duplicate', label: 'Duplicate' },
  { id: 'resolution', label: 'Resolution' },
];

export function ReportsPage() {
  const { showToast } = useToast();
  const { complaints, isLoading } = useComplaints();
  const { groups } = useDuplicateGroups();
  const { categories, evaluationResults } = useReferenceData();

  const [source, setSource] = useState<'all' | 'user' | 'sample'>('all');
  const [category, setCategory] = useState<GrievanceCategoryName | 'All'>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [activeTab, setActiveTab] = useState<ReportSectionTab>('all');

  const filtered = useMemo(() => {
    return complaints.filter((c) => {
      if (source === 'user' && c.isSample) return false;
      if (source === 'sample' && !c.isSample) return false;
      if (category !== 'All' && c.category !== category) return false;
      if (dateFrom) {
        const fromTs = new Date(`${dateFrom}T00:00:00`).getTime();
        if (new Date(c.createdAt).getTime() < fromTs) return false;
      }
      if (dateTo) {
        const toTs = new Date(`${dateTo}T23:59:59.999`).getTime();
        if (new Date(c.createdAt).getTime() > toTs) return false;
      }
      return true;
    });
  }, [complaints, source, category, dateFrom, dateTo]);

  const report = useMemo(
    () =>
      buildComprehensiveReport(filtered, groups, {
        source,
        category,
        dateFrom,
        dateTo,
      }),
    [filtered, groups, source, category, dateFrom, dateTo]
  );

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    exportComplaintsToCsv(filtered, 'campuspulse-report');
    showToast(
      'CSV Exported',
      `Downloaded CSV report with ${filtered.length} grievance record(s).`,
      'success'
    );
  };

  const handleExportJson = () => {
    if (filtered.length === 0) return;
    exportReportAsJson(report, 'campuspulse-report');
    showToast(
      'JSON Report Exported',
      `Downloaded structured 7-section report across ${filtered.length} grievance record(s).`,
      'success'
    );
  };

  const showSection = (tab: Exclude<ReportSectionTab, 'all'>) =>
    activeTab === 'all' || activeTab === tab;

  if (isLoading) {
    return <LoadingState rows={5} />;
  }

  return (
    <div className="space-y-6">
      {/* Print-only Executive Header */}
      <div className="hidden print:block border-b border-slate-300 pb-4 mb-4">
        <h1 className="text-xl font-bold text-slate-900">
          CampusPulse AI — Multilingual Grievance Intelligence Report
        </h1>
        <p className="text-xs text-slate-600 mt-1 tabular-nums">
          Generated: {formatDateTime(report.generatedAt)} · Source:{' '}
          {source === 'all'
            ? 'All Records'
            : source === 'user'
              ? 'Student Submissions'
              : 'Sample Dataset'}{' '}
          · Category: {category} · Date Range: {dateFrom || 'Start'} to{' '}
          {dateTo || 'Present'}
        </p>
      </div>

      {/* Report Criteria & Exports */}
      <section className="no-print bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Administrative Report Builder
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Filter stored IndexedDB records across seven structured analytics
              views and export to CSV, JSON, or printable PDF.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50"
            >
              <FileJson className="w-3.5 h-3.5" />
              Export JSON Report
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          <div>
            <label
              htmlFor="rep-source"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Record Source
            </label>
            <select
              id="rep-source"
              value={source}
              onChange={(e) =>
                setSource(e.target.value as 'all' | 'user' | 'sample')
              }
              className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="all">All Records</option>
              <option value="user">Student Submissions Only</option>
              <option value="sample">Sample Dataset Only</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="rep-category"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Category
            </label>
            <select
              id="rep-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as GrievanceCategoryName | 'All')
              }
              className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="rep-from"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              From Date
            </label>
            <input
              id="rep-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label
              htmlFor="rep-to"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              To Date
            </label>
            <input
              id="rep-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
            />
          </div>
        </div>

        {/* Report Section Tabs */}
        <div
          role="tablist"
          aria-label="Report sections"
          className="flex flex-wrap gap-1.5 pt-3 border-t border-slate-200"
        >
          {REPORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title="No records match the report criteria"
          description="Adjust the source, category, or date range filters above to generate a report."
        />
      ) : (
        <div className="space-y-6">
          {/* 1. Complaint Summary Report */}
          {showSection('summary') && (
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                1. Complaint Summary Report
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Matched Total</p>
                  <p className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
                    {report.complaintSummary.total}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Pending</p>
                  <p className="text-xl font-semibold text-amber-700 mt-1 tabular-nums">
                    {report.complaintSummary.pending}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Under Review</p>
                  <p className="text-xl font-semibold text-slate-800 mt-1 tabular-nums">
                    {report.complaintSummary.underReview}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">In Progress</p>
                  <p className="text-xl font-semibold text-blue-700 mt-1 tabular-nums">
                    {report.complaintSummary.inProgress}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Resolved</p>
                  <p className="text-xl font-semibold text-emerald-700 mt-1 tabular-nums">
                    {report.complaintSummary.resolved}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Rejected</p>
                  <p className="text-xl font-semibold text-rose-700 mt-1 tabular-nums">
                    {report.complaintSummary.rejected}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 2. Category Report & 3. Priority Report */}
          {(showSection('category') || showSection('priority')) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {showSection('category') && (
                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">
                      2. Category Report
                    </h3>
                  </div>
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">Category</th>
                        <th className="py-2.5 px-4 text-right">Count</th>
                        <th className="py-2.5 px-4 text-right">Share</th>
                        <th className="py-2.5 px-4 text-right">High/Urgent</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.categoryReport.map((row) => (
                        <tr key={row.category}>
                          <td className="py-2.5 px-4 font-medium text-slate-800">
                            {row.category}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">
                            {row.count}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-slate-600">
                            {row.percentage.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-rose-700">
                            {row.highPriorityCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}

              {showSection('priority') && (
                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">
                      3. Priority Report
                    </h3>
                  </div>
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">Priority Level</th>
                        <th className="py-2.5 px-4 text-right">Count</th>
                        <th className="py-2.5 px-4 text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.priorityReport.map((row) => (
                        <tr key={row.priority}>
                          <td className="py-2.5 px-4 font-medium text-slate-800">
                            {row.priority}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">
                            {row.count}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-slate-600">
                            {row.percentage.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}
            </div>
          )}

          {/* 4. Department Report */}
          {showSection('department') && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  4. Department Report
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">Department</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                      <th className="py-2.5 px-3 text-right">Pending</th>
                      <th className="py-2.5 px-3 text-right">Under Review</th>
                      <th className="py-2.5 px-3 text-right">In Progress</th>
                      <th className="py-2.5 px-3 text-right">Resolved</th>
                      <th className="py-2.5 px-3 text-right">Rejected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.departmentReport.map((row) => (
                      <tr key={row.department}>
                        <td className="py-2.5 px-4 font-medium text-slate-800">
                          {row.department}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                          {row.total}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-amber-700">
                          {row.pending}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                          {row.underReview}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-blue-700">
                          {row.inProgress}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700">
                          {row.resolved}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-rose-700">
                          {row.rejected}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 5. Language Report & 7. Resolution Report */}
          {(showSection('language') || showSection('resolution')) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {showSection('language') && (
                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">
                      5. Language Report
                    </h3>
                  </div>
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">Language</th>
                        <th className="py-2.5 px-4 text-right">Count</th>
                        <th className="py-2.5 px-4 text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.languageReport.map((row) => (
                        <tr key={row.language}>
                          <td className="py-2.5 px-4 font-medium text-slate-800">
                            {row.language}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">
                            {row.count}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-slate-600">
                            {row.percentage.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}

              {showSection('resolution') && (
                <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    7. Resolution Report
                  </h3>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-xs text-slate-500 block">
                        Resolution Rate
                      </span>
                      <span className="text-xl font-semibold text-emerald-700 tabular-nums">
                        {report.resolutionReport.resolutionRate}%
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">
                        Avg Resolution Time
                      </span>
                      <span className="text-xl font-semibold text-slate-900 tabular-nums">
                        {report.resolutionReport.avgResolutionHours !== null
                          ? `${report.resolutionReport.avgResolutionHours} hrs`
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">
                        Fastest Turnaround
                      </span>
                      <span className="text-base font-semibold text-blue-700 tabular-nums">
                        {report.resolutionReport.fastestResolutionHours !== null
                          ? `${report.resolutionReport.fastestResolutionHours} hrs`
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">
                        Longest Turnaround
                      </span>
                      <span className="text-base font-semibold text-amber-700 tabular-nums">
                        {report.resolutionReport.slowestResolutionHours !== null
                          ? `${report.resolutionReport.slowestResolutionHours} hrs`
                          : '—'}
                      </span>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}

          {/* 6. Duplicate Report */}
          {showSection('duplicate') && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  6. Duplicate Intelligence Report
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {report.duplicateReport.totalClusters} cluster(s) ·{' '}
                  {report.duplicateReport.confirmedClusters} confirmed ·{' '}
                  {report.duplicateReport.linkedComplaintsCount} linked
                  complaint(s)
                </span>
              </div>
              {report.duplicateReport.clusters.length === 0 ? (
                <p className="p-5 text-xs text-slate-500">
                  No duplicate clusters overlap with the filtered complaint set.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">Group ID</th>
                        <th className="py-2.5 px-4">Cluster Summary</th>
                        <th className="py-2.5 px-4">Category</th>
                        <th className="py-2.5 px-4 text-right">Members</th>
                        <th className="py-2.5 px-4 text-right">Peak Sim.</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.duplicateReport.clusters.map((cl) => (
                        <tr key={cl.groupId}>
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-800">
                            {cl.groupId}
                          </td>
                          <td className="py-2.5 px-4 text-slate-800">
                            {cl.title}
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-600">
                            {cl.category}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">
                            {cl.memberCount}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-medium text-teal-700">
                            {Math.round(cl.similarityScore * 100)}%
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-700">
                            {cl.status}
                            {cl.confirmed ? ' (Confirmed)' : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Recorded Evaluation Logs */}
      {evaluationResults.length > 0 && activeTab === 'all' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              Local Processing Evaluation Runs
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Run Name</th>
                  <th className="py-2.5 px-4">Model</th>
                  <th className="py-2.5 px-4 text-right">Evaluated</th>
                  <th className="py-2.5 px-4 text-right">NB Match</th>
                  <th className="py-2.5 px-4 text-right">LR Match</th>
                  <th className="py-2.5 px-4 text-right">Clusters</th>
                  <th className="py-2.5 px-4 text-right">Avg Time</th>
                  <th className="py-2.5 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {evaluationResults.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-800">
                      {ev.runName}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600">
                      {ev.modelVersion ?? 'nb-v2.0.0'}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums">
                      {ev.totalEvaluated}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-medium text-teal-700">
                      {ev.categoryAccuracy}%
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-medium text-blue-700">
                      {ev.logisticRegressionAccuracy !== undefined
                        ? `${ev.logisticRegressionAccuracy}%`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums">
                      {ev.duplicateClustersFound}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums">
                      {ev.averageProcessingMs} ms
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 tabular-nums">
                      {formatDateTime(ev.evaluatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
