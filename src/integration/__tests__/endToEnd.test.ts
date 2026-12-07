import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildComprehensiveReport,
  computeDashboardKPIs,
  computeMonthlyTrends,
  computeResolutionStatistics,
} from '../../analytics';
import {
  db,
  initializeDatabase,
  resetDatabaseInitializationCache,
} from '../../database';
import {
  searchComplaintsSemantic,
  summarizeCorpusInsights,
} from '../../nlp';
import {
  addAdminRemark,
  assignComplaintDepartment,
  confirmDuplicateGroup,
  correctComplaintClassification,
  filterComplaintsList,
  importComplaintsFromCsv,
  mergeDuplicateGroups,
  recalculateDuplicateGroupSimilarity,
  removeComplaintFromDuplicateGroup,
  submitStudentComplaint,
  updateApplicationSettings,
  updateCategory,
  updateComplaintPriority,
  updateComplaintStatus,
  updateSentimentLexicon,
} from '../../services';
import { complaintsToCsv } from '../../utilities';

async function resetCleanDb() {
  resetDatabaseInitializationCache();
  await db.delete();
  await db.open();
  await initializeDatabase();
}

describe('CampusPulse AI End-to-End Integration', () => {
  beforeEach(async () => {
    await resetCleanDb();
  });

  it('validates student submissions and processes English, Kannada, and Mixed grievances locally', async () => {
    await expect(
      submitStudentComplaint({
        description: 'Too short',
        preferredLanguage: 'Auto-detect',
        location: 'Hostel Block A',
        isAnonymous: false,
        consentAccepted: true,
      })
    ).rejects.toThrow();

    await expect(
      submitStudentComplaint({
        description: 'Hostel water supply has been off since morning.',
        preferredLanguage: 'Auto-detect',
        location: '',
        isAnonymous: false,
        consentAccepted: true,
      })
    ).rejects.toThrow();

    const eng = await submitStudentComplaint({
      description:
        'WiFi router in Academic Block A classroom 204 is completely down and urgent exam portal cannot load.',
      preferredLanguage: 'Auto-detect',
      location: 'Academic Block A',
      isAnonymous: false,
      consentAccepted: true,
    });

    const kn = await submitStudentComplaint({
      description:
        'ಹಾಸ್ಟೆಲ್ ಮೆಸಿನಲ್ಲಿ ಇಂದು ಬೆಳಿಗ್ಗೆ ಉಪಾಹಾರ ಮತ್ತು ಕುಡಿಯುವ ನೀರು ತುಂಬಾ ಕೆಟ್ಟದಾಗಿದೆ, ದಯವಿಟ್ಟು ಸರಿಪಡಿಸಿ.',
      preferredLanguage: 'Auto-detect',
      location: 'Hostel Block B',
      isAnonymous: true,
      consentAccepted: true,
    });

    const mixed = await submitStudentComplaint({
      description:
        'Chemistry lab microscope equipment work agtilla and broken glass safety issue ide tumba urgent.',
      preferredLanguage: 'Auto-detect',
      location: 'Science Lab Wing',
      isAnonymous: false,
      consentAccepted: true,
    });

    expect(eng.status).toBe('Pending');
    expect(eng.language).toBe('English');
    expect(eng.processingResult.topTfIdfTerms?.length).toBeGreaterThan(0);

    expect(kn.language).toBe('Kannada');
    expect(kn.category).toBe('Hostel and Food');

    expect(mixed.language).toBe('Mixed Kannada-English');
    expect(mixed.normalizedText).toContain('not working');
    expect(mixed.category).toBe('Laboratory and Equipment');

    const storedProc = await db.processingResults.get(mixed.processingResultId);
    expect(storedProc).toBeDefined();
    expect(Object.keys(storedProc?.tfidfVector ?? {}).length).toBeGreaterThan(0);
  });

  it('runs admin status lifecycle, remarks, retraining, semantic search, and corpus insights', async () => {
    const c1 = await submitStudentComplaint({
      description:
        'Hostel Block A bathroom water leakage and pipe burst causing severe flooding since morning.',
      preferredLanguage: 'English',
      location: 'Hostel Block A',
      isAnonymous: false,
      consentAccepted: true,
    });

    const c2 = await submitStudentComplaint({
      description:
        'Library second floor quiet reading hall AC cooling is failing during exam preparation.',
      preferredLanguage: 'English',
      location: 'Central Library',
      isAnonymous: false,
      consentAccepted: true,
    });

    await updateComplaintStatus(
      c1.id,
      'Under Review',
      'Administrator',
      'Assigned inspection team'
    );
    await updateComplaintStatus(
      c1.id,
      'In Progress',
      'Administrator',
      'Plumber dispatched'
    );
    await updateComplaintStatus(
      c1.id,
      'Resolved',
      'Administrator',
      'Pipe replaced',
      'Replaced main valve and cleared water accumulation in Block A.'
    );
    await assignComplaintDepartment(c2.id, 'Campus Estates & IT');
    await updateComplaintPriority(c2.id, 'Urgent');
    await addAdminRemark(c2.id, 'Escalated to HVAC technician.');

    const updatedC1 = await db.complaints.get(c1.id);
    expect(updatedC1?.status).toBe('Resolved');
    expect(updatedC1?.resolvedAt).toBeTruthy();
    expect(updatedC1?.resolutionNotes).toContain('Replaced main valve');
    expect(updatedC1?.statusHistory.length).toBe(4);

    const updatedC2 = await db.complaints.get(c2.id);
    expect(updatedC2?.priority).toBe('Urgent');
    expect(updatedC2?.priorityOverridden).toBe(true);
    expect(updatedC2?.adminRemarks.length).toBe(1);

    const retrained = await correctComplaintClassification(
      c2.id,
      'Infrastructure',
      'Administrator'
    );
    expect(retrained.adminCorrectionCount).toBeGreaterThanOrEqual(1);

    const all = await db.complaints.toArray();
    const filteredResolved = filterComplaintsList(all, {
      status: 'Resolved',
      sortBy: 'newest',
    });
    expect(filteredResolved.map((c) => c.id)).toEqual([c1.id]);

    const semantic = searchComplaintsSemantic('water leakage pipe burst', all);
    expect(semantic.length).toBeGreaterThan(0);
    expect(semantic[0].complaint.id).toBe(c1.id);

    const insights = summarizeCorpusInsights(all);
    expect(insights.totalAnalyzed).toBe(2);
    expect(insights.summarySentences.length).toBeGreaterThan(0);
    expect(insights.topKeywords.length).toBeGreaterThan(0);
  });

  it('manages duplicate clusters cleanly without deleting original complaints', async () => {
    await updateApplicationSettings({ duplicateSimilarityThreshold: 0.3 });

    const a1 = await submitStudentComplaint({
      description:
        'Hostel Block A drinking water purifier tap is broken and dirty water is leaking.',
      preferredLanguage: 'English',
      location: 'Hostel Block A',
      isAnonymous: false,
      consentAccepted: true,
    });
    const a2 = await submitStudentComplaint({
      description:
        'Hostel Block A drinking water purifier is broken and leaking dirty water.',
      preferredLanguage: 'English',
      location: 'Hostel Block A',
      isAnonymous: true,
      consentAccepted: true,
    });

    const b1 = await submitStudentComplaint({
      description:
        'Placement portal login page gives server timeout error during company registration.',
      preferredLanguage: 'English',
      location: 'Placement Cell',
      isAnonymous: false,
      consentAccepted: true,
    });
    const b2 = await submitStudentComplaint({
      description:
        'Placement portal login fails with server timeout during company registration.',
      preferredLanguage: 'English',
      location: 'Placement Cell',
      isAnonymous: false,
      consentAccepted: true,
    });

    const groups = await db.duplicateGroups.toArray();
    expect(groups.length).toBe(2);

    const groupA = groups.find((g) => g.complaintIds.includes(a1.id))!;
    const groupB = groups.find((g) => g.complaintIds.includes(b1.id))!;
    expect(groupA).toBeDefined();
    expect(groupB).toBeDefined();
    expect(groupA.memberSimilarities?.[a2.id]).toBeGreaterThan(0.3);

    await confirmDuplicateGroup(groupA.id, 'Administrator');
    const confirmedA = await db.duplicateGroups.get(groupA.id);
    expect(confirmedA?.confirmed).toBe(true);

    const recalcScore = await recalculateDuplicateGroupSimilarity(groupA.id);
    expect(recalcScore).toBeGreaterThan(0.3);

    const merged = await mergeDuplicateGroups(groupB.id, groupA.id);
    expect(merged.complaintIds).toHaveLength(4);
    expect(await db.duplicateGroups.get(groupB.id)).toBeUndefined();

    const unlinkRes = await removeComplaintFromDuplicateGroup(groupA.id, b2.id);
    expect(unlinkRes.groupDissolved).toBe(false);

    // Original complaint record must NEVER be deleted
    const preservedB2 = await db.complaints.get(b2.id);
    expect(preservedB2).toBeDefined();
    expect(preservedB2?.duplicateGroupId).toBeNull();
  });

  it('computes live analytics, 7-section reports, and validates CSV export/import without overwriting duplicates', async () => {
    const existing = await submitStudentComplaint({
      description:
        'Semester timetable clash for fifth semester computer science elective exam.',
      preferredLanguage: 'English',
      location: 'Academic Block B',
      isAnonymous: false,
      consentAccepted: true,
    });
    await updateComplaintStatus(
      existing.id,
      'Resolved',
      'Administrator',
      'Schedule adjusted',
      'Updated exam timetable published.'
    );

    const allBefore = await db.complaints.toArray();
    const groupsBefore = await db.duplicateGroups.toArray();

    const kpis = computeDashboardKPIs(allBefore, groupsBefore);
    expect(kpis.total).toBe(1);
    expect(kpis.resolved).toBe(1);
    expect(kpis.resolutionRate).toBe(100);

    const monthly = computeMonthlyTrends(allBefore, 6);
    expect(monthly.length).toBe(6);

    const resolutionStats = computeResolutionStatistics(allBefore);
    expect(resolutionStats.resolved).toBe(1);
    expect(resolutionStats.avgResolutionHours).not.toBeNull();

    const report = buildComprehensiveReport(allBefore, groupsBefore, {
      source: 'all',
      category: 'All',
      dateFrom: '',
      dateTo: '',
    });
    expect(report.categoryReport.length).toBe(5);
    expect(report.departmentReport.length).toBeGreaterThan(0);
    expect(report.resolutionReport.resolutionRate).toBe(100);

    // Export existing complaint to CSV, append 1 valid new row + 1 invalid short row
    const exportedCsv = complaintsToCsv(allBefore);
    const augmentedCsv =
      exportedCsv +
      '\nCMP-CSV-9001,"2026-11-01T10:00:00.000Z","Student","English","Hostel Block B","Hostel and Food","Hostel Office","Pending","Medium","Medium","Negative","","","Hostel mess dinner chapati is uncooked and cold","hostel mess dinner chapati is uncooked and cold","No","0","0","",""\n' +
      'CMP-BAD-01,"2026-11-01T10:00:00.000Z","Student","English","Hostel Block B","Hostel and Food","Hostel Office","Pending","Medium","Medium","Negative","","","short","short","No","0","0","",""';

    const importRes = await importComplaintsFromCsv(augmentedCsv, 'Administrator');
    expect(importRes.importedCount).toBe(1);
    expect(importRes.skippedDuplicateIds).toContain(existing.id);
    expect(importRes.errors.length).toBe(1);

    // Ensure existing record was NOT overwritten
    const preserved = await db.complaints.get(existing.id);
    expect(preserved?.status).toBe('Resolved');

    // Ensure newly imported CSV row received full local NLP processing
    const importedRow = await db.complaints.get('CMP-CSV-9001');
    expect(importedRow).toBeDefined();
    expect(importedRow?.processingResult.topTfIdfTerms?.length).toBeGreaterThan(0);

    // Verify settings category & lexicon updates persist cleanly
    await updateCategory('cat-infrastructure', { slaHours: 16 });
    const updatedCat = await db.categories.get('cat-infrastructure');
    expect(updatedCat?.slaHours).toBe(16);

    await updateSentimentLexicon([
      {
        term: 'uncooked',
        polarity: 'negative',
        weight: 2,
        language: 'English',
      },
    ]);
    const lexicon = await db.languageResources.get('sentiment_lexicon');
    expect(lexicon?.id).toBe('sentiment_lexicon');
  });
});
