import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { ComplaintDetailDrawer } from '../components/complaints/ComplaintDetailDrawer';
import { EmptyState, LoadingState } from '../components/ui/EmptyState';
import { PriorityIndicator, StatusIndicator } from '../components/ui/StatusText';
import { useComplaints, useReferenceData } from '../hooks';
import { getTrackedStudentComplaintIds } from '../services';
import { ComplaintRecord, ComplaintStatus } from '../types';
import { formatDateTime } from '../utilities';

export function MyComplaintsPage() {
  const navigate = useNavigate();
  const { complaints, isLoading } = useComplaints();
  const { departments } = useReferenceData();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | 'All'>('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const trackedIds = useMemo(() => new Set(getTrackedStudentComplaintIds()), []);

  const myComplaints = useMemo(() => {
    // Only genuine user-submitted complaints (never mix synthetic sample records)
    return complaints.filter(
      (c) => (!c.isSample && c.source === 'user') || trackedIds.has(c.id)
    );
  }, [complaints, trackedIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return myComplaints.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (q.length > 0) {
        const hay = `${c.id} ${c.originalText} ${c.category} ${c.location} ${c.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [myComplaints, search, statusFilter]);

  const selectedComplaint: ComplaintRecord | null = useMemo(
    () => myComplaints.find((c) => c.id === selectedId) ?? null,
    [myComplaints, selectedId]
  );

  if (isLoading) {
    return <LoadingState rows={4} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ID, location, or text..."
              className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as ComplaintStatus | 'All')
            }
            className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Under Review">Under Review</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        <span className="text-xs text-slate-500 tabular-nums">
          {filtered.length} grievance{filtered.length === 1 ? '' : 's'}
        </span>
      </div>

      {myComplaints.length === 0 ? (
        <EmptyState
          title="No submitted grievances yet"
          description="Grievances you submit through the Student Portal appear here with live status updates and administrator remarks."
          action={
            <button
              type="button"
              onClick={() => navigate('/student/submit')}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
            >
              Submit First Grievance
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching complaints"
          description="Adjust your search query or status filter to view your submitted grievances."
          action={
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('All');
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Complaint ID</th>
                  <th className="py-2.5 px-4">Description</th>
                  <th className="py-2.5 px-4">Category & Location</th>
                  <th className="py-2.5 px-4">Priority</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs text-slate-800 whitespace-nowrap">
                      {item.id}
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <p className="text-slate-900 font-medium truncate">
                        {item.originalText}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.language}
                        {item.adminRemarks.length > 0
                          ? ` · ${item.adminRemarks.length} remark(s)`
                          : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <span className="font-medium text-slate-800 block">
                        {item.category}
                      </span>
                      <span>{item.location}</span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <PriorityIndicator priority={item.priority} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusIndicator status={item.status} />
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(item.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ComplaintDetailDrawer
        complaint={selectedComplaint}
        departments={departments}
        mode="student"
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}
