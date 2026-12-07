import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Download, Search, Sparkles } from 'lucide-react';
import { ComplaintDetailDrawer } from '../components/complaints/ComplaintDetailDrawer';
import { EmptyState, LoadingState } from '../components/ui/EmptyState';
import {
  PriorityIndicator,
  SentimentText,
  StatusIndicator,
} from '../components/ui/StatusText';
import {
  useComplaints,
  useNlpIntelligenceData,
  useReferenceData,
} from '../hooks';
import {
  searchComplaintsSemantic,
  summarizeCorpusInsights,
} from '../nlp';
import { exportComplaintsToCsv, filterComplaintsList } from '../services';
import {
  ComplaintRecord,
  ComplaintSortBy,
  ComplaintStatus,
  GrievanceCategoryName,
  PriorityLevel,
  SentimentLabel,
  SupportedLanguage,
} from '../types';
import { formatDateTime } from '../utilities';

export function AllComplaintsPage() {
  const navigate = useNavigate();
  const { id: routeComplaintId } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const { complaints, isLoading } = useComplaints();
  const { categories, departments, locations } = useReferenceData();
  const { phraseMappings } = useNlpIntelligenceData();

  const [searchMode, setSearchMode] = useState<'keyword' | 'semantic'>('keyword');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ComplaintStatus | 'All'>('All');
  const [category, setCategory] = useState<GrievanceCategoryName | 'All'>('All');
  const [priority, setPriority] = useState<PriorityLevel | 'All'>('All');
  const [sentiment, setSentiment] = useState<SentimentLabel | 'All'>('All');
  const [language, setLanguage] = useState<SupportedLanguage | 'All'>('All');
  const [location, setLocation] = useState<string | 'All'>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<ComplaintSortBy>('newest');
  const [source, setSource] = useState<'all' | 'user' | 'sample'>('all');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [showInsights, setShowInsights] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const paramCat = searchParams.get('category');
    if (paramCat) {
      setCategory(paramCat as GrievanceCategoryName);
    }
    const queryId = routeComplaintId ?? searchParams.get('id');
    if (queryId) {
      setSelectedId(queryId);
    }
  }, [routeComplaintId, searchParams]);

  const baseFiltered = useMemo(
    () =>
      filterComplaintsList(complaints, {
        search: searchMode === 'keyword' ? search : '',
        status,
        category,
        priority,
        sentiment,
        language,
        location,
        dateFrom,
        dateTo,
        sortBy,
        source,
      }),
    [
      complaints,
      searchMode,
      search,
      status,
      category,
      priority,
      sentiment,
      language,
      location,
      dateFrom,
      dateTo,
      sortBy,
      source,
    ]
  );

  const semanticMatches = useMemo(() => {
    if (searchMode !== 'semantic' || !search.trim()) return [];
    return searchComplaintsSemantic(search, baseFiltered, {
      phraseMappings,
      minScore: 0.05,
      maxResults: 50,
    });
  }, [searchMode, search, baseFiltered, phraseMappings]);

  const semanticScoreById = useMemo(() => {
    const map = new Map<
      string,
      { relevance: number; cosine: number; terms: string[] }
    >();
    for (const m of semanticMatches) {
      map.set(m.complaint.id, {
        relevance: m.relevanceScore,
        cosine: m.cosineScore,
        terms: m.matchedTerms,
      });
    }
    return map;
  }, [semanticMatches]);

  const displayedComplaints = useMemo(() => {
    if (searchMode === 'semantic' && search.trim()) {
      return semanticMatches.map((m) => m.complaint);
    }
    return baseFiltered;
  }, [searchMode, search, semanticMatches, baseFiltered]);

  const corpusInsights = useMemo(() => {
    if (!showInsights || displayedComplaints.length === 0) return null;
    return summarizeCorpusInsights(displayedComplaints, {
      phraseMappings,
      maxSentences: 3,
    });
  }, [showInsights, displayedComplaints, phraseMappings]);

  // Reset pagination whenever active query/filters change
  useEffect(() => {
    setPage(1);
  }, [
    searchMode,
    search,
    status,
    category,
    priority,
    sentiment,
    language,
    location,
    dateFrom,
    dateTo,
    sortBy,
    source,
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(displayedComplaints.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedComplaints = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return displayedComplaints.slice(start, start + pageSize);
  }, [displayedComplaints, safePage, pageSize]);

  const selectedComplaint: ComplaintRecord | null = useMemo(
    () => complaints.find((c) => c.id === selectedId) ?? null,
    [complaints, selectedId]
  );

  const resetFilters = () => {
    setSearch('');
    setStatus('All');
    setCategory('All');
    setPriority('All');
    setSentiment('All');
    setLanguage('All');
    setLocation('All');
    setDateFrom('');
    setDateTo('');
    setSortBy('newest');
    setSource('all');
    setPage(1);
  };

  const handleCloseDrawer = () => {
    setSelectedId(null);
    if (routeComplaintId) {
      navigate('/complaints', { replace: true });
    }
  };

  if (isLoading) {
    return <LoadingState rows={7} />;
  }

  return (
    <div className="space-y-5">
      {/* Search, Mode Toggle & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  searchMode === 'semantic'
                    ? 'Semantic query (e.g., water supply problem in hostel)...'
                    : 'Search complaint ID, keywords, location, department...'
                }
                className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div
              role="group"
              aria-label="Search mode"
              className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md"
            >
              <button
                type="button"
                onClick={() => setSearchMode('keyword')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  searchMode === 'keyword'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Keyword
              </button>
              <button
                type="button"
                onClick={() => setSearchMode('semantic')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  searchMode === 'semantic'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                TF-IDF Semantic
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={displayedComplaints.length === 0}
              onClick={() => setShowInsights((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 h-9 text-xs font-medium rounded-md border whitespace-nowrap transition-colors disabled:opacity-50 ${
                showInsights
                  ? 'bg-teal-50 text-teal-800 border-teal-300'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {showInsights ? 'Hide Corpus Insights' : 'Corpus Insights'}
            </button>
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 h-9 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
            >
              Reset Filters
            </button>
            <button
              type="button"
              disabled={displayedComplaints.length === 0}
              onClick={() =>
                exportComplaintsToCsv(
                  displayedComplaints,
                  'campuspulse-filtered'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <select
            aria-label="Filter by source"
            value={source}
            onChange={(e) =>
              setSource(e.target.value as 'all' | 'user' | 'sample')
            }
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="all">Source: All Records</option>
            <option value="user">Source: Student Submissions</option>
            <option value="sample">Source: Sample Dataset</option>
          </select>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as ComplaintStatus | 'All')
            }
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="All">Status: All</option>
            <option value="Pending">Pending</option>
            <option value="Under Review">Under Review</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Rejected">Rejected</option>
          </select>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as GrievanceCategoryName | 'All')
            }
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="All">Category: All</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) =>
              setPriority(e.target.value as PriorityLevel | 'All')
            }
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="All">Priority: All</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            aria-label="Filter by sentiment"
            value={sentiment}
            onChange={(e) =>
              setSentiment(e.target.value as SentimentLabel | 'All')
            }
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="All">Sentiment: All</option>
            <option value="Negative">Negative</option>
            <option value="Neutral">Neutral</option>
            <option value="Positive">Positive</option>
          </select>

          <select
            aria-label="Filter by language"
            value={language}
            onChange={(e) =>
              setLanguage(e.target.value as SupportedLanguage | 'All')
            }
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="All">Language: All</option>
            <option value="English">English</option>
            <option value="Kannada">Kannada</option>
            <option value="Roman Kannada">Roman Kannada</option>
            <option value="Mixed Kannada-English">Mixed Kannada-English</option>
            <option value="Unknown">Unknown</option>
          </select>

          <select
            aria-label="Filter by campus location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="All">Location: All</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.name}>
                {loc.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Submitted from date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Submitted from date"
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          />

          <input
            type="date"
            aria-label="Submitted to date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Submitted to date"
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          />

          <select
            aria-label="Sort complaints"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ComplaintSortBy)}
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
            <option value="priority">Sort: Highest Priority</option>
            <option value="urgency">Sort: Highest Urgency Score</option>
          </select>
        </div>
      </div>

      {/* Automatic Extractive Corpus Insights Panel */}
      {showInsights && corpusInsights && (
        <section
          aria-label="Extractive corpus summary and top TF-IDF terms"
          className="bg-white border border-teal-200 rounded-lg p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Extractive Corpus Insights ({corpusInsights.totalAnalyzed}{' '}
              grievances)
            </h2>
            <span className="text-xs text-slate-600 tabular-nums">
              {corpusInsights.dominantCategory
                ? `Dominant: ${corpusInsights.dominantCategory}`
                : ''}{' '}
              · {corpusInsights.highUrgencyCount} emergency/high urgency
            </span>
          </div>

          {corpusInsights.summarySentences.length > 0 && (
            <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-5">
              {corpusInsights.summarySentences.map((line, i) => (
                <li key={i} className="leading-relaxed">
                  {line}
                </li>
              ))}
            </ul>
          )}

          {corpusInsights.topKeywords.length > 0 && (
            <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
              <span className="font-medium text-slate-700">
                Top TF-IDF Terms:{' '}
              </span>
              <span className="font-mono tabular-nums">
                {corpusInsights.topKeywords
                  .map((kw) => `${kw.term} (${kw.weight.toFixed(2)})`)
                  .join(' · ')}
              </span>
            </div>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 tabular-nums">
        <span>
          Showing {paginatedComplaints.length} of {displayedComplaints.length}{' '}
          matching complaint(s)
          {displayedComplaints.length !== complaints.length
            ? ` (${complaints.length} total)`
            : ''}
        </span>
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5">
            <span>Rows:</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="h-7 px-1.5 text-xs bg-white border border-slate-300 rounded text-slate-700"
            >
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>
          <span>Click any row to inspect or manage grievance</span>
        </div>
      </div>

      {complaints.length === 0 ? (
        <EmptyState
          title="No complaints in database"
          description="Submit a grievance through the Student Portal or load the synthetic sample dataset in Settings."
          action={
            <button
              type="button"
              onClick={() => navigate('/student/submit')}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md"
            >
              Submit Grievance
            </button>
          }
          secondaryAction={
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
            >
              Go to Settings
            </button>
          }
        />
      ) : displayedComplaints.length === 0 ? (
        <EmptyState
          title="No matching grievances"
          description={
            searchMode === 'semantic' && search.trim()
              ? 'No complaints met the semantic similarity threshold for this query. Try broader campus keywords or switch to Keyword search.'
              : 'No records matched the active filter criteria.'
          }
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
            >
              Clear All Filters
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">ID</th>
                  <th className="py-2.5 px-4">Grievance</th>
                  <th className="py-2.5 px-4">Category & Dept</th>
                  <th className="py-2.5 px-4">Language</th>
                  <th className="py-2.5 px-4">Sentiment</th>
                  <th className="py-2.5 px-4">Priority</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginatedComplaints.map((item) => {
                  const sem = semanticScoreById.get(item.id);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-800 whitespace-nowrap">
                        <div>{item.id}</div>
                        <div className="text-[11px] font-sans text-slate-400">
                          {item.isSample ? 'Sample' : 'Student'}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-sm">
                        <p className="text-slate-900 font-medium truncate">
                          {item.originalText}
                        </p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {item.location}
                          {item.duplicateGroupId
                            ? ` · Cluster ${item.duplicateGroupId}`
                            : ''}
                          {sem
                            ? ` · ${Math.round(sem.relevance * 100)}% match`
                            : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <span className="font-medium text-slate-800 block">
                          {item.category}
                        </span>
                        <span>{item.department}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {item.language}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <SentimentText sentiment={item.sentiment} />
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
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
              <span className="tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ComplaintDetailDrawer
        complaint={selectedComplaint}
        departments={departments}
        mode="admin"
        onClose={handleCloseDrawer}
      />
    </div>
  );
}
