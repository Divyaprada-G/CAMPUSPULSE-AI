import { describe, expect, it } from 'vitest';
import {
  HELD_OUT_TEST_SET,
  detectLanguage,
  normalizeText,
  runFullHeldOutBenchmarkReport,
  runLocalNlpPipeline,
  summarizeComplaint,
} from '../index';

describe('CampusPulse AI — Phase 4 Held-Out Model Evaluation & Difficult NLP Cases', () => {
  it('evaluates Naive Bayes vs Logistic Regression, Sentiment, Duplicate Detection, and Retrieval on disjoint held-out benchmarks', () => {
    const report = runFullHeldOutBenchmarkReport();

    // Print exact observed metrics for QA reporting (never fabricated)
    console.info('\n=== HELD-OUT BENCHMARK REPORT ===');
    console.info(JSON.stringify(report, null, 2));

    expect(report.datasetSummary.disjointVerified).toBe(true);
    expect(report.datasetSummary.baseTrainingCount).toBe(100);
    expect(report.datasetSummary.heldOutTestCount).toBe(60);
    expect(report.datasetSummary.duplicatePairsCount).toBe(28);
    expect(report.datasetSummary.retrievalQueryCount).toBe(10);

    // Confusion matrix must sum to total held-out examples (60)
    const nbSum = report.classification.naiveBayes.confusionMatrix
      .flat()
      .reduce((a, b) => a + b, 0);
    const lrSum = report.classification.logisticRegression.confusionMatrix
      .flat()
      .reduce((a, b) => a + b, 0);
    expect(nbSum).toBe(HELD_OUT_TEST_SET.length);
    expect(lrSum).toBe(HELD_OUT_TEST_SET.length);

    // Honest quality bounds on held-out multilingual set
    expect(report.classification.naiveBayes.accuracy).toBeGreaterThanOrEqual(70);
    expect(report.classification.logisticRegression.accuracy).toBeGreaterThanOrEqual(70);
    expect(report.sentiment.accuracy).toBeGreaterThanOrEqual(75);
    expect(report.duplicateDetection.tfidfCosine.f1).toBeGreaterThanOrEqual(75);
    expect(report.retrieval.tfidfSemantic.precisionAt1).toBeGreaterThanOrEqual(75);
  });

  it('handles difficult NLP edge cases: spelling typos, short, long, mixed, negations, ambiguous, and invalid inputs', () => {
    // 1. Empty & whitespace-only inputs rejected cleanly
    expect(() => runLocalNlpPipeline('')).toThrow();
    expect(() => runLocalNlpPipeline('    \n\t  ')).toThrow();

    // 2. Symbols-only / unsupported script detected as Unknown safely
    const symbolOut = runLocalNlpPipeline('!!! ??? ### --- 12345');
    expect(symbolOut.languageDetection.language).toBe('Unknown');

    const unsupportedOut = runLocalNlpPipeline(
      'यह एक परीक्षण शिकायत है जो समर्थित नहीं है'
    );
    expect(unsupportedOut.languageDetection.language).toBe('Unknown');

    // 3. Spelling mistakes still carry partial lexical signal without crashing
    const typoOut = runLocalNlpPipeline(
      'Classroom projctor and ceiling fan not wrking since Tuesday.'
    );
    expect(typoOut.validationPassed).toBe(true);
    expect(typoOut.sentiment.sentiment).toBe('Negative');

    // 4. Short messages handled cleanly
    const shortOut = runLocalNlpPipeline('Hostel water illa.');
    expect(shortOut.validationPassed).toBe(true);
    expect(shortOut.sentiment.sentiment).toBe('Negative');
    expect(shortOut.normalization.filteredTokens).toContain('not');

    // 5. Long multi-sentence complaint summarized concisely without crashing
    const longText = [
      'Students in Computer Science Lab 3 have faced continuous system failures for ten days.',
      'Twelve workstations freeze immediately after logging into the Linux programming environment.',
      'Compilers for C++ and Java crash during internal practical examinations.',
      'We reported this to the lab assistant twice last week without any hardware replacement.',
      'Please schedule emergency maintenance before Monday practical viva exams.',
      'Backup desktops in Lab 2 are also running out of memory during compilation.',
    ].join(' ');
    const longOut = runLocalNlpPipeline(longText);
    const sum = summarizeComplaint(longText, 2, 200);
    expect(longOut.classification.category).toBe('Laboratory and Equipment');
    expect(sum.sentenceCount).toBe(6);
    expect(sum.summary.length).toBeLessThanOrEqual(200);

    // 6. Negation preservation across English & Kannada during stop-word filtering
    const negNorm = normalizeText('No water never available not working');
    expect(negNorm.filteredTokens).toEqual(
      expect.arrayContaining(['no', 'never', 'not'])
    );
    const rawNegNorm = normalizeText('Hostel water illa alla', {
      phraseMappings: [],
    });
    expect(rawNegNorm.filteredTokens).toEqual(
      expect.arrayContaining(['illa', 'alla'])
    );

    // 7. Ambiguous neutral inquiry does not falsely trigger Emergency urgency
    const ambigOut = runLocalNlpPipeline(
      'Kindly share the office timings for submitting library and hostel clearance forms.'
    );
    expect(ambigOut.sentiment.sentiment).toBe('Neutral');
    expect(ambigOut.priority.urgency).not.toBe('Emergency');

    // 8. Mixed Kannada-English language identification
    expect(
      detectLanguage('Hostel block 2 nalli water barthilla morning inda').language
    ).toBe('Mixed Kannada-English');
  });
});
