import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  computeCategoryDistribution,
  computeDailyTrends,
  computeDepartmentWorkload,
  computeLanguageDistribution,
  computeLocationHotspots,
  computeMonthlyTrends,
  computePriorityDistribution,
  computeResolutionStatistics,
  computeSentimentDistribution,
} from '../analytics';
import {
  CategoryDistributionChart,
  HorizontalBreakdownList,
  TrendBarChart,
} from '../components/charts/Charts';
import { EmptyState, LoadingState } from '../components/ui/EmptyState';
import { useComplaints, useNlpIntelligenceData } from '../hooks';
import {
  FullHeldOutBenchmarkReport,
  runFullHeldOutBenchmarkReport,
} from '../nlp';

export function AnalyticsPage() {
  const navigate = useNavigate();
  const { complaints, isLoading } = useComplaints();
  const { activeModel } = useNlpIntelligenceData();
  const [sourceScope, setSourceScope] = useState<'all' | 'user' | 'sample'>(
    'all'
  );
  const [heldOutReport, setHeldOutReport] =
    useState<FullHeldOutBenchmarkReport | null>(null);

  const scoped = useMemo(() => {
    if (sourceScope === 'user') return complaints.filter((c) => !c.isSample);
    if (sourceScope === 'sample') return complaints.filter((c) => c.isSample);
    return complaints;
  }, [complaints, sourceScope]);

  const categories = useMemo(
    () => computeCategoryDistribution(scoped),
    [scoped]
  );
  const languages = useMemo(
    () => computeLanguageDistribution(scoped),
    [scoped]
  );
  const sentiments = useMemo(
    () => computeSentimentDistribution(scoped),
    [scoped]
  );
  const priorities = useMemo(
    () => computePriorityDistribution(scoped),
    [scoped]
  );
  const trends = useMemo(() => computeDailyTrends(scoped, 14), [scoped]);
  const monthlyTrends = useMemo(() => computeMonthlyTrends(scoped, 6), [scoped]);
  const resolutionStats = useMemo(
    () => computeResolutionStatistics(scoped),
    [scoped]
  );
  const hotspots = useMemo(() => computeLocationHotspots(scoped), [scoped]);
  const deptWorkload = useMemo(
    () => computeDepartmentWorkload(scoped),
    [scoped]
  );

  if (isLoading) {
    return <LoadingState rows={6} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Filter analytics by source"
          className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-md"
        >
          {(
            [
              { id: 'all', label: `All (${complaints.length})` },
              {
                id: 'user',
                label: `Student (${complaints.filter((c) => !c.isSample).length})`,
              },
              {
                id: 'sample',
                label: `Sample (${complaints.filter((c) => c.isSample).length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSourceScope(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                sourceScope === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500 tabular-nums">
          Computed locally across {scoped.length} grievance record(s)
        </span>
      </div>

      {scoped.length === 0 ? (
        <EmptyState
          title="No grievance records to analyze"
          description="Submit grievances or load the synthetic sample dataset to view live category, language, sentiment, and location analytics."
          action={
            <button
              type="button"
              onClick={() => navigate('/student/submit')}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md"
            >
              Submit Grievance
            </button>
          }
        />
      ) : (
        <>
          {/* Resolution Statistics Summary */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Resolution Performance & Lifecycle Breakdown
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {resolutionStats.pending} Pending ·{' '}
                {resolutionStats.underReview} Under Review ·{' '}
                {resolutionStats.inProgress} In Progress ·{' '}
                {resolutionStats.resolved} Resolved ·{' '}
                {resolutionStats.rejected} Rejected
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
              <div>
                <span className="text-xs text-slate-500 block">
                  Resolution Rate
                </span>
                <span className="text-xl font-semibold text-emerald-700 tabular-nums">
                  {resolutionStats.resolutionRate}%
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">
                  Avg Resolution Time
                </span>
                <span className="text-xl font-semibold text-slate-900 tabular-nums">
                  {resolutionStats.avgResolutionHours !== null
                    ? `${resolutionStats.avgResolutionHours} hrs`
                    : '—'}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">
                  Fastest Turnaround
                </span>
                <span className="text-xl font-semibold text-blue-700 tabular-nums">
                  {resolutionStats.fastestResolutionHours !== null
                    ? `${resolutionStats.fastestResolutionHours} hrs`
                    : '—'}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">
                  Longest Turnaround
                </span>
                <span className="text-xl font-semibold text-amber-700 tabular-nums">
                  {resolutionStats.slowestResolutionHours !== null
                    ? `${resolutionStats.slowestResolutionHours} hrs`
                    : '—'}
                </span>
              </div>
            </div>
          </section>

          {/* Daily & Monthly Trends */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">
                14-Day Submission & Resolution Activity
              </h2>
              <TrendBarChart data={trends} />
            </section>

            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">
                6-Month Submission & Resolution Trends
              </h2>
              <TrendBarChart data={monthlyTrends} labelStep={1} />
            </section>
          </div>

          {/* Category Breakdown */}
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-4">
              Category Distribution
            </h2>
            <CategoryDistributionChart data={categories} />
          </section>

          {/* Language, Sentiment, Priority */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <section className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">
                Language Breakdown
              </h2>
              <HorizontalBreakdownList
                barColorClass="bg-blue-600"
                items={languages.map((l) => ({
                  label: l.language,
                  count: l.count,
                  percentage: l.percentage,
                }))}
              />
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">
                Sentiment Distribution
              </h2>
              <HorizontalBreakdownList
                barColorClass="bg-teal-600"
                items={sentiments.map((s) => ({
                  label: s.sentiment,
                  count: s.count,
                  percentage: s.percentage,
                }))}
              />
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">
                Priority Distribution
              </h2>
              <HorizontalBreakdownList
                barColorClass="bg-slate-700"
                items={priorities.map((p) => ({
                  label: p.priority,
                  count: p.count,
                  percentage: p.percentage,
                }))}
              />
            </section>
          </div>

          {/* Location Hotspots & Department Workload */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">
                  Campus Location Hotspots
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">Location</th>
                      <th className="py-2.5 px-4 text-right">Total</th>
                      <th className="py-2.5 px-4 text-right">High / Urgent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {hotspots.map((loc) => (
                      <tr key={loc.location}>
                        <td className="py-2.5 px-4 font-medium text-slate-800">
                          {loc.location}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-slate-900 font-medium">
                          {loc.count}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-rose-700 font-medium">
                          {loc.highPriorityCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">
                  Department Workload
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">Department</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                      <th className="py-2.5 px-3 text-right">Pending</th>
                      <th className="py-2.5 px-3 text-right">Review</th>
                      <th className="py-2.5 px-3 text-right">In Prog.</th>
                      <th className="py-2.5 px-3 text-right">Resolved</th>
                      <th className="py-2.5 px-3 text-right">Rejected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {deptWorkload.map((dept) => (
                      <tr key={dept.department}>
                        <td className="py-2.5 px-4 font-medium text-slate-800">
                          {dept.department}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-900">
                          {dept.total}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-amber-700">
                          {dept.pending}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                          {dept.underReview}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-blue-700">
                          {dept.inProgress}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700">
                          {dept.resolved}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-rose-700">
                          {dept.rejected}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {activeModel && (
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Local Classifier Profile ({activeModel.version})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Training-set fit on {activeModel.trainingSampleCount}{' '}
                    training samples ({activeModel.adminCorrectionCount} admin
                    corrections). Run the disjoint held-out benchmark below for
                    unbiased evaluation.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setHeldOutReport(runFullHeldOutBenchmarkReport())
                  }
                  className="px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
                >
                  {heldOutReport
                    ? 'Re-run Held-Out Benchmark'
                    : 'Run Held-Out Benchmark'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm pt-2 border-t border-slate-100">
                <div>
                  <span className="text-xs text-slate-500 block">
                    Naive Bayes (Train Fit)
                  </span>
                  <span className="text-lg font-semibold text-teal-700 tabular-nums">
                    {activeModel.naiveBayesAccuracy}%
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">
                    Logistic Regression (Train Fit)
                  </span>
                  <span className="text-lg font-semibold text-blue-700 tabular-nums">
                    {activeModel.logisticRegressionAccuracy !== undefined
                      ? `${activeModel.logisticRegressionAccuracy}%`
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">
                    Vocabulary Terms
                  </span>
                  <span className="text-lg font-semibold text-slate-900 tabular-nums">
                    {activeModel.naiveBayes.vocabularySize}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">
                    Categories Modeled
                  </span>
                  <span className="text-lg font-semibold text-slate-900 tabular-nums">
                    {activeModel.naiveBayes.categories.length}
                  </span>
                </div>
              </div>

              {heldOutReport && (
                <div className="pt-4 border-t border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Held-Out Evaluation & Algorithm Comparison (
                      {heldOutReport.datasetSummary.heldOutTestCount} unseen
                      samples ·{' '}
                      {heldOutReport.datasetSummary.duplicatePairsCount} pairs ·{' '}
                      {heldOutReport.datasetSummary.retrievalQueryCount}{' '}
                      queries)
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      Disjoint verified:{' '}
                      {heldOutReport.datasetSummary.disjointVerified
                        ? 'Yes'
                        : 'No'}{' '}
                      · {heldOutReport.executionTimeMs} ms
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3">Task & Algorithm</th>
                          <th className="py-2.5 px-3 text-right">Accuracy / P@1</th>
                          <th className="py-2.5 px-3 text-right">Precision / P@3</th>
                          <th className="py-2.5 px-3 text-right">Recall / P@5</th>
                          <th className="py-2.5 px-3 text-right">Macro F1 / F1</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="py-2 px-3 font-medium text-slate-800">
                            Classification: TF-IDF + Naive Bayes
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.classification.naiveBayes.accuracy}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.classification.naiveBayes.macroPrecision}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.classification.naiveBayes.macroRecall}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-semibold text-teal-700">
                            {heldOutReport.classification.naiveBayes.macroF1}%
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-medium text-slate-800">
                            Classification: TF-IDF + Logistic Regression
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.classification.logisticRegression.accuracy}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.classification.logisticRegression.macroPrecision}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.classification.logisticRegression.macroRecall}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-semibold text-blue-700">
                            {heldOutReport.classification.logisticRegression.macroF1}%
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-medium text-slate-800">
                            Sentiment Analysis: Lexicon + Negation Window
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.sentiment.accuracy}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.sentiment.macroPrecision}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.sentiment.macroRecall}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-semibold text-slate-900">
                            {heldOutReport.sentiment.macroF1}%
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-medium text-slate-800">
                            Duplicate Detection: Keyword Jaccard (Baseline)
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.duplicateDetection.keywordJaccard.accuracy}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.duplicateDetection.keywordJaccard.precision}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.duplicateDetection.keywordJaccard.recall}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.duplicateDetection.keywordJaccard.f1}%
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-medium text-slate-800">
                            Duplicate Detection: Phrase-Normalized TF-IDF Cosine
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.duplicateDetection.tfidfCosine.accuracy}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.duplicateDetection.tfidfCosine.precision}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.duplicateDetection.tfidfCosine.recall}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-semibold text-teal-700">
                            {heldOutReport.duplicateDetection.tfidfCosine.f1}%
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-medium text-slate-800">
                            Retrieval: Raw Keyword Overlap (P@1 / P@3 / P@5)
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.retrieval.keywordMatch.precisionAt1}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.retrieval.keywordMatch.precisionAt3}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.retrieval.keywordMatch.precisionAt5}%
                          </td>
                          <td className="py-2 px-3 text-right text-slate-400">
                            —
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-medium text-slate-800">
                            Retrieval: Phrase-Normalized TF-IDF Semantic (P@1 / P@3 / P@5)
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.retrieval.tfidfSemantic.precisionAt1}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.retrieval.tfidfSemantic.precisionAt3}%
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            {heldOutReport.retrieval.tfidfSemantic.precisionAt5}%
                          </td>
                          <td className="py-2 px-3 text-right text-slate-400">
                            —
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
