import { describe, expect, it } from 'vitest';
import {
  BASE_TRAINING_DATASET,
  analyzeSentiment,
  computeTermFrequency,
  computeTfIdfCosinePair,
  cosineSimilarity,
  detectLanguage,
  evaluateClassifierOnDataset,
  evaluatePriority,
  extractInformation,
  extractNgrams,
  findDuplicateAndRelatedComplaints,
  fitTfIdfVocabulary,
  getDefaultLogisticRegressionModel,
  getDefaultNaiveBayesModel,
  normalizeL2Vector,
  normalizeText,
  predictLogisticRegression,
  predictNaiveBayes,
  removeStopWordsPreservingNegations,
  runLocalNlpPipeline,
  summarizeComplaint,
  tokenizeText,
  trainLogisticRegression,
  trainNaiveBayes,
  transformToTfIdfVector,
} from '../index';
import { ComplaintRecord } from '../../types';

function makeStoredComplaint(
  id: string,
  text: string,
  category: ComplaintRecord['category'] = 'Hostel and Food',
  location: string = 'Boys Hostel - Block 1 & 2',
  duplicateGroupId: string | null = null
): ComplaintRecord {
  const out = runLocalNlpPipeline(text, { location });
  return {
    id,
    originalText: text,
    normalizedText: out.normalization.normalizedText,
    preferredLanguage: 'Auto-detect',
    language: out.languageDetection.language,
    category,
    sentiment: out.sentiment.sentiment,
    sentimentScore: out.sentiment.score,
    urgency: out.priority.urgency,
    priority: out.priority.priority,
    location,
    department: 'Hostel & Mess Administration',
    isAnonymous: false,
    consentAccepted: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'Pending',
    duplicateGroupId,
    processingResultId: `NLP-${id}`,
    processingResult: {
      detectedLanguage: out.languageDetection.language,
      languageConfidence: out.languageDetection.confidence,
      predictedCategory: out.classification.category,
      categoryConfidence: out.classification.confidence,
      sentimentScore: out.sentiment.score,
      sentimentLabel: out.sentiment.sentiment,
      urgencyScore: out.priority.urgencyScore,
      urgencyLevel: out.priority.urgency,
      priorityLevel: out.priority.priority,
      matchedKeywords: out.classification.matchedKeywords,
      duplicateSimilarity: null,
      processedAt: new Date().toISOString(),
    },
    statusHistory: [],
    adminRemarks: [],
    source: 'user',
    isSample: false,
  };
}

describe('CampusPulse AI — Local NLP Intelligence Engine', () => {
  // 1. Text Normalization
  it('normalizes Unicode NFC, lowercase, whitespace, repeated characters, and shorthand', () => {
    const raw = '  Library   WI-FI   wont   workkkkk   in   dept   comp   lab!!  ';
    const res = normalizeText(raw);

    expect(res.originalText).toBe(raw);
    expect(res.normalizedText).toContain('wifi');
    expect(res.normalizedText).toContain('will not');
    expect(res.normalizedText).toContain('work');
    expect(res.normalizedText).toContain('department');
    expect(res.normalizedText).toContain('computer');
    expect(res.tokens.length).toBeGreaterThan(0);
  });

  // 2. Language Identification
  it('identifies English, Kannada script, Roman Kannada, Mixed Kannada-English, and Unknown text', () => {
    expect(
      detectLanguage('The classroom ceiling fan in Block A is broken since morning.')
        .language
    ).toBe('English');

    expect(
      detectLanguage('ಬಾಲಕರ ಹಾಸ್ಟೆಲ್‌ನಲ್ಲಿ ಬೆಳಗ್ಗೆಯಿಂದ ನೀರು ಬರುತ್ತಿಲ್ಲ ತಕ್ಷಣ ಸರಿಪಡಿಸಿ.')
        .language
    ).toBe('Kannada');

    expect(
      detectLanguage('Namma kothadi nalli neeru barthilla tumba thondre aagide.')
        .language
    ).toBe('Roman Kannada');

    expect(
      detectLanguage('Boys hostel nalli water work agtilla morning inda.')
        .language
    ).toBe('Mixed Kannada-English');

    expect(detectLanguage('12345 ??? ---').language).toBe('Unknown');
    expect(
      detectLanguage('यह एक हिंदी वाक्य है जो समर्थित नहीं है').language
    ).toBe('Unknown');
  });

  // 3. Kannada & Code-Mixed Phrase Handling without blind translation
  it('maps common Kannada and Roman Kannada campus expressions while preserving untranslated words', () => {
    const res = normalizeText(
      'Taragati room B-102 nalli projector work agtilla mathu oota tumba samasye ide.'
    );
    expect(res.normalizedText).toContain('classroom');
    expect(res.normalizedText).toContain('not working');
    expect(res.normalizedText).toContain('food');
    expect(res.normalizedText).toContain('very');
    expect(res.normalizedText).toContain('problem');
    expect(res.normalizedText).toContain('b-102');
    expect(res.appliedPhraseMappings.length).toBeGreaterThanOrEqual(4);
  });

  // 4. Tokenization & Stop-word Removal Preserving Negations
  it('removes stop-words while strictly preserving meaningful negation words', () => {
    const tokens = tokenizeText(
      'The portal is not working and has no hall ticket, never illa alla.'
    );
    const filtered = removeStopWordsPreservingNegations(tokens);

    expect(filtered).toContain('not');
    expect(filtered).toContain('no');
    expect(filtered).toContain('never');
    expect(filtered).toContain('illa');
    expect(filtered).toContain('alla');
    expect(filtered).not.toContain('the');
    expect(filtered).not.toContain('is');
    expect(filtered).not.toContain('and');

    const ngrams = extractNgrams(filtered, { minN: 1, maxN: 2 });
    expect(ngrams).toContain('not_working');
  });

  // 5. TF-IDF Feature Extraction & Vector Normalization
  it('computes TF, DF, smooth IDF, n-gram TF-IDF vectors, and L2 unit normalization', () => {
    const docs = [
      ['hostel', 'water', 'not', 'coming', 'hostel_water'],
      ['hostel', 'food', 'stale', 'mess'],
      ['library', 'wifi', 'slow'],
    ];

    const tf = computeTermFrequency(docs[0]);
    expect(tf.hostel).toBeCloseTo(1 / 5, 5);

    const vocab = fitTfIdfVocabulary(docs);
    expect(vocab.documentCount).toBe(3);
    // 'hostel' appears in 2 docs, 'wifi' in 1 doc -> IDF(wifi) > IDF(hostel)
    const hostelIdx = vocab.termToIndex.get('hostel')!;
    const wifiIdx = vocab.termToIndex.get('wifi')!;
    expect(vocab.idf[wifiIdx]).toBeGreaterThan(vocab.idf[hostelIdx]);

    const vec = transformToTfIdfVector(docs[0], vocab);
    const normSq = Object.values(vec).reduce((acc, v) => acc + v * v, 0);
    expect(normSq).toBeCloseTo(1, 3);

    const normalized = normalizeL2Vector({ a: 3, b: 4 });
    expect(normalized.a).toBeCloseTo(0.6, 4);
    expect(normalized.b).toBeCloseTo(0.8, 4);
  });

  // 6. Multinomial Naive Bayes + Logistic Regression + Evaluation + Retraining
  it('trains and evaluates Multinomial Naive Bayes and Logistic Regression and retrains on corrections', () => {
    const nb = getDefaultNaiveBayesModel();
    const lr = getDefaultLogisticRegressionModel();
    const evalMetrics = evaluateClassifierOnDataset(nb, BASE_TRAINING_DATASET, lr);

    expect(evalMetrics.totalEvaluated).toBe(BASE_TRAINING_DATASET.length);
    expect(evalMetrics.naiveBayesAccuracy).toBeGreaterThanOrEqual(85);
    expect(evalMetrics.logisticRegressionAccuracy).toBeGreaterThanOrEqual(85);

    const labNorm = normalizeText(
      'Oscilloscopes in the Electronics Lab give inaccurate voltage readings.'
    );
    const predNb = predictNaiveBayes(nb, labNorm.ngrams, { lrModel: lr });
    const predLr = predictLogisticRegression(lr, labNorm.ngrams);

    expect(predNb.category).toBe('Laboratory and Equipment');
    expect(predLr.category).toBe('Laboratory and Equipment');
    expect(
      Object.values(predNb.classProbabilities).reduce((a, b) => a + b, 0)
    ).toBeCloseTo(1, 2);

    // Verify retraining with newly added admin correction changes version & incorporates tokens
    const expanded = [
      ...BASE_TRAINING_DATASET,
      {
        text: 'Quantum spectrometer calibration certificate missing in physics wing',
        category: 'Laboratory and Equipment' as const,
      },
    ];
    const retrainedNb = trainNaiveBayes(expanded, { version: 'nb-v2.0.1' });
    const retrainedLr = trainLogisticRegression(expanded, {
      version: 'lr-v2.0.1',
    });
    expect(retrainedNb.version).toBe('nb-v2.0.1');
    expect(retrainedNb.trainingCount).toBe(expanded.length);
    expect(retrainedLr.version).toBe('lr-v2.0.1');
  });

  // 7 & 8. Sentiment Analysis & Negation Handling
  it('detects Positive, Negative, Neutral, mixed sentiment, and flips negated phrases', () => {
    const posNorm = normalizeText(
      'Thank you, the new digital smartboards work smoothly and improved classroom visibility.'
    );
    const pos = analyzeSentiment(posNorm.originalText, posNorm);
    expect(pos.sentiment).toBe('Positive');
    expect(pos.score).toBeGreaterThan(0);

    const negNegatedNorm = normalizeText('Projector work agtilla and food is not good.');
    const negNegated = analyzeSentiment(negNegatedNorm.originalText, negNegatedNorm);
    expect(negNegated.sentiment).toBe('Negative');
    expect(negNegated.score).toBeLessThan(0);
    expect(negNegated.reasoningSignals.some((s) => s.includes('negation-flip'))).toBe(
      true
    );

    const neutralNorm = normalizeText('Please share the revised semester timetable.');
    const neutral = analyzeSentiment(neutralNorm.originalText, neutralNorm);
    expect(neutral.sentiment).toBe('Neutral');

    const mixedNorm = normalizeText(
      'The library reading room is clean and comfortable, but wifi is very slow.'
    );
    const mixed = analyzeSentiment(mixedNorm.originalText, mixedNorm);
    expect(mixed.hasMixedSentiment).toBe(true);
    expect(mixed.strength).toBeGreaterThan(0);
  });

  // 9. Urgency & Priority Calibration
  it('assigns Emergency only to critical hazards/safety issues and avoids inflating ordinary negative complaints', () => {
    const emergencyOut = runLocalNlpPipeline(
      'Exposed live wire near drinking water cooler gives severe electric shock to students.'
    );
    expect(emergencyOut.priority.urgency).toBe('Emergency');
    expect(emergencyOut.priority.priority).toBe('Urgent');
    expect(emergencyOut.priority.reasons.length).toBeGreaterThan(0);

    const ordinaryOut = runLocalNlpPipeline(
      'The breakfast served in mess was slightly cold today.'
    );
    expect(ordinaryOut.priority.urgency).not.toBe('Emergency');
    expect(['Low', 'Medium']).toContain(ordinaryOut.priority.urgency);
  });

  // 10. Cosine Similarity
  it('computes valid cosine similarity in [0, 1] between TF-IDF vectors', () => {
    const simSame = computeTfIdfCosinePair(
      'No water supply in Boys Hostel Block 1 since yesterday evening',
      'Boys hostel block 1 has no water supply since last night'
    );
    const simDiff = computeTfIdfCosinePair(
      'No water supply in Boys Hostel Block 1 since yesterday evening',
      'Placement cell shortlist for software recruitment drive pending'
    );

    expect(simSame).toBeGreaterThan(simDiff);
    expect(simSame).toBeGreaterThan(0.35);
    expect(simDiff).toBeLessThan(0.2);

    expect(cosineSimilarity({ a: 1 }, { b: 1 })).toBe(0);
  });

  // 11. Duplicate Detection & Related Complaints
  it('identifies duplicate and related complaints using TF-IDF + Cosine Similarity without deleting originals', () => {
    const stored = [
      makeStoredComplaint(
        'CMP-1001',
        'Central Library Wi-Fi keeps disconnecting every ten minutes on second floor.',
        'Infrastructure',
        'Central Library',
        null
      ),
      makeStoredComplaint(
        'CMP-1002',
        'Mess breakfast was stale and cold this morning.',
        'Hostel and Food',
        'Central Dining & Mess Hall',
        null
      ),
    ];

    const match = findDuplicateAndRelatedComplaints(
      'Wi-Fi internet in Central Library second floor keeps disconnecting constantly.',
      'Central Library',
      'Infrastructure',
      stored,
      { threshold: 0.35 }
    );

    expect(match.isDuplicate).toBe(true);
    expect(match.matchedComplaintId).toBe('CMP-1001');
    expect(match.similarityScore).toBeGreaterThanOrEqual(0.35);
    expect(match.relatedComplaints.length).toBeGreaterThan(0);
    expect(stored.length).toBe(2);
  });

  // 12. Information Extraction
  it('extracts location, building/room, department, facilities, dates, and returns null when absent', () => {
    const norm = normalizeText(
      'Ceiling fan and projector in Room A-204 Academic Block A not working since yesterday.'
    );
    const extracted = extractInformation(norm.originalText, norm);

    expect(extracted.campusLocation).toBe('Academic Block A');
    expect(extracted.buildingOrRoom).toMatch(/A-204/i);
    expect(extracted.facilities.length).toBeGreaterThanOrEqual(2);
    expect(extracted.mentionedDates.length).toBeGreaterThanOrEqual(1);

    const sparseNorm = normalizeText('Something is wrong with the form.');
    const sparse = extractInformation(sparseNorm.originalText, sparseNorm);
    expect(sparse.campusLocation).toBeNull();
    expect(sparse.buildingOrRoom).toBeNull();
    expect(sparse.department).toBeNull();
  });

  // 13. Extractive Summarization & Full Pipeline
  it('generates concise non-redundant extractive summaries and runs the full 11-step pipeline', () => {
    const longComplaint =
      'Students in Computer Science Lab 3 cannot run compilers during practical exams. ' +
      'Twelve desktop computers in Computer Science Lab 3 are stuck on boot loop since Tuesday. ' +
      'Twelve desktop computers in Computer Science Lab 3 fail to boot during practical exams. ' +
      'Please assign technicians urgently before Friday internal lab assessment.';

    const summary = summarizeComplaint(longComplaint, 2, 180);
    expect(summary.summary.length).toBeGreaterThan(20);
    expect(summary.summary.length).toBeLessThanOrEqual(180);
    expect(summary.sentenceCount).toBe(4);

    const pipelineOut = runLocalNlpPipeline(
      'Exam hall ticket download agtilla portal nalli, naale exam ide!'
    );
    expect(pipelineOut.validationPassed).toBe(true);
    expect(pipelineOut.languageDetection.language).toBe('Mixed Kannada-English');
    expect(pipelineOut.classification.category).toBe('Academics');
    expect(pipelineOut.sentiment.sentiment).toBe('Negative');
    expect(pipelineOut.priority.urgency).toBe('High');
    expect(pipelineOut.summarization.summary.length).toBeGreaterThan(0);
  });
});
