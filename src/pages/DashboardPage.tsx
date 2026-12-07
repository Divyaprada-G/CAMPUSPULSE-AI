import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  computeCategoryDistribution,
  computeDashboardKPIs,
} from '../analytics';
import { CategoryDistributionChart } from '../components/charts/Charts';
import { ComplaintDetailDrawer } from '../components/complaints/ComplaintDetailDrawer';
import { EmptyState, LoadingState } from '../components/ui/EmptyState';
import { PriorityIndicator, StatusIndicator } from '../components/ui/StatusText';
import { useToast } from '../components/ui/Toast';
import {
  useActivityLogs,
  useComplaints,
  useDuplicateGroups,
  useReferenceData,
} from '../hooks';
import { loadSampleDataset } from '../services';
import { ComplaintRecord, GrievanceCategoryName } from '../types';
import { formatRelativeTime } from '../utilities';

type SourceScope = 'all' | 'user' | 'sample';

export function DashboardPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { complaints, isLoading } = useComplaints();
  const { groups } = useDuplicateGroups();
  const { logs } = useActivityLogs(12);
  const { departments } = useReferenceData();

  const [sourceScope, setSourceScope] = useState<SourceScope>('all');
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(
    null
  );
  const [isLoadingSample, setIsLoadingSample] = useState(false);

  const scopedComplaints = useMemo(() => {
    if (sourceScope === 'user') return complaints.filter((c) => !c.isSample);
    if (sourceScope === 'sample') return complaints.filter((c) => c.isSample);
    return complaints;
  }, [complaints, sourceScope]);

  const kpis = useMemo(
    () => computeDashboardKPIs(scopedComplaints, groups),
    [scopedComplaints, groups]
  );

  const categoryDistribution = useMemo(
    () => computeCategoryDistribution(scopedComplaints),
    [scopedComplaints]
  );

  const priorityQueue = useMemo(() => {
    const rank = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
    return scopedComplaints
      .filter((c) => c.status !== 'Resolved' && c.status !== 'Rejected')
      .sort((a, b) => {
        const diff = rank[a.priority] - rank[b.priority];
        if (diff !== 0) return diff;
        return (
          b.processingResult.urgencyScore - a.processingResult.urgencyScore
        );
      })
      .slice(0, 6);
  }, [scopedComplaints]);

  const recentSubmissions = useMemo(
    () => scopedComplaints.slice(0, 6),
    [scopedComplaints]
  );

  const selectedComplaint: ComplaintRecord | null = useMemo(
    () => complaints.find((c) => c.id === selectedComplaintId) ?? null,
    [complaints, selectedComplaintId]
  );

  const handleLoadSample = async () => {
    setIsLoadingSample(true);
    try {
      const res = await loadSampleDataset();
      showToast(
        'Sample Data Loaded',
        `Added ${res.insertedCount} synthetic multilingual grievances and detected ${res.clustersFound} duplicate clusters.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Unable to Load Sample Data',
        err instanceof Error ? err.message : 'Unexpected error',
        'error'
      );
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handleCategoryDrilldown = (category: GrievanceCategoryName) => {
    navigate(`/complaints?category=${encodeURIComponent(category)}`);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <LoadingState rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Scope Bar & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Filter dashboard records by source"
          className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-md"
        >
          {(
            [
              { id: 'all', label: `All Records (${complaints.length})` },
              {
                id: 'user',
                label: `Student Submissions (${complaints.filter((c) => !c.isSample).length})`,
              },
              {
                id: 'sample',
                label: `Sample Dataset (${complaints.filter((c) => c.isSample).length})`,
              },
            ] as Array<{ id: SourceScope; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSourceScope(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                sourceScope === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {complaints.every((c) => !c.isSample) && (
          <button
            type="button"
            disabled={isLoadingSample}
            onClick={handleLoadSample}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {isLoadingSample ? 'Loading Sample Data...' : 'Load Sample Data'}
          </button>
        )}
      </div>

      {/* KPI Grid */}
      <section
        aria-label="Key grievance metrics"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Total Grievances</p>
          <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {kpis.total}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {kpis.userSubmittedCount} student · {kpis.sampleCount} sample
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Pending & Review</p>
          <p className="text-2xl font-semibold text-amber-700 mt-1 tabular-nums">
            {kpis.pending + kpis.underReview}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {kpis.pending} pending · {kpis.underReview} under review
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">In Progress</p>
          <p className="text-2xl font-semibold text-blue-700 mt-1 tabular-nums">
            {kpis.inProgress}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Active department action
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Resolved</p>
          <p className="text-2xl font-semibold text-emerald-700 mt-1 tabular-nums">
            {kpis.resolved}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {kpis.resolutionRate}% resolved · {kpis.rejected} rejected
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 col-span-2 sm:col-span-1">
          <p className="text-xs font-medium text-slate-500">High Priority</p>
          <p className="text-2xl font-semibold text-rose-700 mt-1 tabular-nums">
            {kpis.highPriority}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Open high & urgent items
          </p>
        </div>
      </section>

      {scopedComplaints.length === 0 ? (
        <EmptyState
          title="No grievances stored yet"
          description="Submit a student grievance in English, Kannada, or mixed text, or load the synthetic sample dataset to evaluate the dashboard."
          action={
            <button
              type="button"
              onClick={() => navigate('/student/submit')}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
            >
              Submit Grievance
            </button>
          }
          secondaryAction={
            complaints.every((c) => !c.isSample) ? (
              <button
                type="button"
                disabled={isLoadingSample}
                onClick={handleLoadSample}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors disabled:opacity-50"
              >
                {isLoadingSample ? 'Loading...' : 'Load Sample Data'}
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Category Distribution + Priority Queue */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Category Distribution
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/analytics')}
                  className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  Full Analytics
                </button>
              </div>
              <CategoryDistributionChart
                data={categoryDistribution}
                onSelectCategory={handleCategoryDrilldown}
              />
            </section>

            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Priority Queue
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/complaints')}
                  className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  Manage All
                </button>
              </div>

              {priorityQueue.length === 0 ? (
                <div className="p-6 text-sm text-slate-500 text-center">
                  All grievances in this view are resolved or rejected.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">ID</th>
                        <th className="py-2.5 px-4">Grievance Summary</th>
                        <th className="py-2.5 px-4">Priority</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {priorityQueue.map((item) => (
                        <tr
                          key={item.id}
                          onClick={() => setSelectedComplaintId(item.id)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {item.id}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <p className="text-slate-900 font-medium truncate">
                              {item.originalText}
                            </p>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {item.category} · {item.location} ·{' '}
                              {item.language}
                            </p>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <PriorityIndicator priority={item.priority} />
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <StatusIndicator status={item.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Recent Submissions + Complaint Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Recent Submissions
                </h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  Showing {recentSubmissions.length} of {scopedComplaints.length}
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {recentSubmissions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedComplaintId(item.id)}
                    className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {item.originalText}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        <span className="font-mono text-slate-700">
                          {item.id}
                        </span>{' '}
                        · {item.category} · {item.language} ·{' '}
                        {item.isSample ? 'Sample' : 'Student'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusIndicator status={item.status} />
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">
                  Complaint Activity
                </h2>
              </div>

              {logs.length === 0 ? (
                <div className="p-6 text-sm text-slate-500 text-center">
                  No activity logged yet.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <li key={log.id} className="px-5 py-3 text-xs">
                      <p className="text-slate-800 font-medium leading-snug">
                        {log.summary}
                      </p>
                      <p className="text-slate-500 mt-1 tabular-nums">
                        {log.actor} · {formatRelativeTime(log.timestamp)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <ComplaintDetailDrawer
        complaint={selectedComplaint}
        departments={departments}
        mode="admin"
        onClose={() => setSelectedComplaintId(null)}
      />
    </div>
  );
}
