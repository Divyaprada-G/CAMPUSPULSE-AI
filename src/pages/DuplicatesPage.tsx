import { useMemo, useState } from 'react';
import { Check, GitMerge, RefreshCw, Unlink } from 'lucide-react';
import { ComplaintDetailDrawer } from '../components/complaints/ComplaintDetailDrawer';
import { EmptyState, LoadingState } from '../components/ui/EmptyState';
import { PriorityIndicator, StatusIndicator } from '../components/ui/StatusText';
import { useToast } from '../components/ui/Toast';
import { useComplaints, useDuplicateGroups, useReferenceData } from '../hooks';
import {
  confirmDuplicateGroup,
  mergeDuplicateGroups,
  recalculateDuplicateGroupSimilarity,
  removeComplaintFromDuplicateGroup,
  rescanAllDuplicates,
  updateDuplicateGroupStatus,
} from '../services';
import { ComplaintRecord, DuplicateGroupStatus } from '../types';
import { formatDateTime } from '../utilities';

export function DuplicatesPage() {
  const { showToast } = useToast();
  const { groups, isLoading: groupsLoading } = useDuplicateGroups();
  const { complaints, isLoading: complaintsLoading } = useComplaints();
  const { departments } = useReferenceData();

  const [statusFilter, setStatusFilter] = useState<DuplicateGroupStatus | 'All'>('All');
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(
    null
  );
  const [mergeTargets, setMergeTargets] = useState<Record<string, string>>({});
  const [isScanning, setIsScanning] = useState(false);
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);

  const complaintMap = useMemo(() => {
    const map = new Map<string, ComplaintRecord>();
    for (const c of complaints) map.set(c.id, c);
    return map;
  }, [complaints]);

  const filteredGroups = useMemo(() => {
    if (statusFilter === 'All') return groups;
    return groups.filter((g) => g.status === statusFilter);
  }, [groups, statusFilter]);

  const selectedComplaint: ComplaintRecord | null = useMemo(
    () => complaints.find((c) => c.id === selectedComplaintId) ?? null,
    [complaints, selectedComplaintId]
  );

  const handleRescan = async () => {
    setIsScanning(true);
    try {
      const count = await rescanAllDuplicates();
      showToast(
        'Duplicate Scan Complete',
        `Identified ${count} duplicate complaint cluster(s).`,
        'success'
      );
    } catch (err) {
      showToast(
        'Scan Failed',
        err instanceof Error ? err.message : 'Could not scan duplicates.',
        'error'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleConfirmGroup = async (groupId: string) => {
    setBusyGroupId(groupId);
    try {
      await confirmDuplicateGroup(groupId, 'Administrator');
      showToast(
        'Relationship Confirmed',
        `Cluster ${groupId} confirmed as related grievances.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Confirmation Failed',
        err instanceof Error ? err.message : 'Unable to confirm cluster.',
        'error'
      );
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleRecalculateSimilarity = async (groupId: string) => {
    setBusyGroupId(groupId);
    try {
      const score = await recalculateDuplicateGroupSimilarity(
        groupId,
        'Administrator'
      );
      showToast(
        'Similarity Recalculated',
        `Updated TF-IDF cosine similarity for ${groupId} (${Math.round(score * 100)}% peak).`,
        'success'
      );
    } catch (err) {
      showToast(
        'Recalculation Failed',
        err instanceof Error ? err.message : 'Unable to recalculate similarity.',
        'error'
      );
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleRemoveMember = async (groupId: string, complaintId: string) => {
    setBusyGroupId(groupId);
    try {
      const res = await removeComplaintFromDuplicateGroup(
        groupId,
        complaintId,
        'Administrator'
      );
      showToast(
        'Complaint Unlinked',
        res.groupDissolved
          ? `Unlinked ${complaintId} and dissolved ${groupId}. All original complaint records remain preserved.`
          : `Unlinked ${complaintId} from ${groupId}. Original complaint record preserved.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Unlink Failed',
        err instanceof Error ? err.message : 'Unable to unlink complaint.',
        'error'
      );
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleMergeGroup = async (sourceGroupId: string) => {
    const targetGroupId = mergeTargets[sourceGroupId];
    if (!targetGroupId) return;

    setBusyGroupId(sourceGroupId);
    try {
      await mergeDuplicateGroups(sourceGroupId, targetGroupId, 'Administrator');
      setMergeTargets((prev) => {
        const next = { ...prev };
        delete next[sourceGroupId];
        return next;
      });
      showToast(
        'Clusters Merged',
        `Merged ${sourceGroupId} into ${targetGroupId}.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Merge Failed',
        err instanceof Error ? err.message : 'Unable to merge clusters.',
        'error'
      );
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleGroupStatus = async (
    groupId: string,
    nextStatus: DuplicateGroupStatus,
    resolveMembers: boolean
  ) => {
    setBusyGroupId(groupId);
    try {
      await updateDuplicateGroupStatus(
        groupId,
        nextStatus,
        resolveMembers ? 'Resolved' : undefined
      );
      showToast(
        'Cluster Updated',
        `Duplicate group ${groupId} marked ${nextStatus}.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Update Failed',
        err instanceof Error ? err.message : 'Unable to update group.',
        'error'
      );
    } finally {
      setBusyGroupId(null);
    }
  };

  if (groupsLoading || complaintsLoading) {
    return <LoadingState rows={4} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Filter duplicate groups by status"
            className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-md"
          >
            {(['All', 'Active', 'Under Review', 'Resolved'] as const).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    statusFilter === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              )
            )}
          </div>
          <span className="text-xs text-slate-500 tabular-nums ml-2">
            {filteredGroups.length} cluster(s)
          </span>
        </div>

        <button
          type="button"
          disabled={isScanning || complaints.length < 2}
          onClick={handleRescan}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`}
          />
          {isScanning ? 'Scanning...' : 'Run Duplicate Scan'}
        </button>
      </div>

      {filteredGroups.length === 0 ? (
        <EmptyState
          title="No duplicate groups detected"
          description={
            complaints.length < 2
              ? 'Duplicate clustering activates automatically once multiple complaints are stored in IndexedDB.'
              : 'No complaint clusters exceed the current similarity threshold. You can adjust the threshold in Settings or run a manual scan.'
          }
          action={
            complaints.length >= 2 ? (
              <button
                type="button"
                onClick={handleRescan}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md"
              >
                Run Duplicate Scan
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredGroups.map((group) => {
            const members = group.complaintIds
              .map((id) => complaintMap.get(id))
              .filter((c): c is ComplaintRecord => Boolean(c));
            const anchor =
              complaintMap.get(group.primaryComplaintId) ?? members[0];
            const issueSummary =
              group.mainIssueSummary ??
              anchor?.processingResult.extractiveSummary ??
              anchor?.originalText.slice(0, 160);
            const otherGroups = groups.filter((g) => g.id !== group.id);
            const isBusy = busyGroupId === group.id;

            return (
              <section
                key={group.id}
                className="bg-white border border-slate-200 rounded-lg overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-slate-200 space-y-3 bg-slate-50/70">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-800">
                          {group.id}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">
                          {group.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums font-medium text-teal-700">
                          {Math.round(group.similarityScore * 100)}% peak similarity
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {members.length} linked complaint(s)
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Status: {group.status}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            group.confirmed
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-500'
                          }
                        >
                          {group.confirmed ? 'Confirmed Duplicate' : 'Pending Verification'}
                        </span>
                      </div>
                      <h2 className="text-sm font-semibold text-slate-900 mt-1">
                        {group.title}
                      </h2>
                      {issueSummary && (
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Main Issue Summary: {issueSummary}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!group.confirmed && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleConfirmGroup(group.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Confirm Duplicate
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRecalculateSimilarity(group.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Recalculate
                      </button>
                      {group.status !== 'Resolved' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleGroupStatus(group.id, 'Resolved', true)
                          }
                          className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50"
                        >
                          Resolve Cluster & Members
                        </button>
                      )}
                    </div>
                  </div>

                  {otherGroups.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 text-xs">
                      <span className="text-slate-500">Merge this group into:</span>
                      <select
                        aria-label={`Select target group to merge ${group.id} into`}
                        value={mergeTargets[group.id] ?? ''}
                        onChange={(e) =>
                          setMergeTargets((prev) => ({
                            ...prev,
                            [group.id]: e.target.value,
                          }))
                        }
                        className="h-7 px-2 text-xs bg-white border border-slate-300 rounded text-slate-800"
                      >
                        <option value="">Select target cluster...</option>
                        {otherGroups.map((other) => (
                          <option key={other.id} value={other.id}>
                            {other.id} — {other.title} ({other.complaintIds.length})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isBusy || !mergeTargets[group.id]}
                        onClick={() => handleMergeGroup(group.id)}
                        className="inline-flex items-center gap-1 px-2.5 h-7 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded disabled:opacity-50"
                      >
                        <GitMerge className="w-3 h-3" />
                        Merge Group
                      </button>
                    </div>
                  )}
                </div>

                <div className="divide-y divide-slate-100">
                  {members.map((member) => {
                    const memberSim =
                      group.memberSimilarities?.[member.id] ??
                      (member.id === group.primaryComplaintId
                        ? 1
                        : member.processingResult.duplicateSimilarity ??
                          group.similarityScore);

                    return (
                      <div
                        key={member.id}
                        className="px-5 py-3.5 hover:bg-slate-50 transition-colors flex flex-wrap sm:flex-nowrap items-start justify-between gap-4"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedComplaintId(member.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                            <span className="font-mono font-medium text-slate-800">
                              {member.id}
                            </span>
                            {member.id === group.primaryComplaintId ? (
                              <span className="text-blue-700 font-semibold">
                                · Primary Anchor
                              </span>
                            ) : (
                              <span className="text-teal-700 font-medium tabular-nums">
                                · {Math.round(memberSim * 100)}% similarity
                              </span>
                            )}
                            <span>· {member.language}</span>
                            <span>
                              · {member.isSample ? 'Sample' : 'Student'}
                            </span>
                          </div>
                          <p className="text-sm text-slate-900 leading-snug">
                            {member.originalText}
                          </p>
                        </button>

                        <div className="flex items-center gap-3 shrink-0 pt-1">
                          <PriorityIndicator priority={member.priority} />
                          <StatusIndicator status={member.status} />
                          <span className="text-xs text-slate-400 tabular-nums hidden md:inline">
                            {formatDateTime(member.createdAt)}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleRemoveMember(group.id, member.id)
                            }
                            title="Unlink from duplicate cluster (keeps original complaint record)"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-rose-700 bg-white border border-slate-200 hover:border-rose-300 rounded disabled:opacity-50"
                          >
                            <Unlink className="w-3 h-3" />
                            Unlink
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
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
