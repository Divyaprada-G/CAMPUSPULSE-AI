import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildComprehensiveReport,
  computeDashboardKPIs,
  computeResolutionStatistics,
} from '../../analytics';
import {
  db,
  initializeDatabase,
  resetDatabaseInitializationCache,
} from '../../database';
import { searchComplaintsSemantic } from '../../nlp';
import {
  clearSampleDataOnly,
  filterComplaintsList,
  loadSampleDataset,
  restoreJsonBackup,
  submitStudentComplaint,
  updateComplaintStatus,
} from '../../services';
import {
  complaintsToCsv,
  parseCsvRecords,
  sanitizeUserText,
} from '../../utilities';

async function resetCleanDb() {
  resetDatabaseInitializationCache();
  await db.delete();
  await db.open();
  await initializeDatabase();
}

describe('CampusPulse AI — Phase 4 Security, Performance & Acceptance QA', () => {
  beforeEach(async () => {
    await resetCleanDb();
  });

  it('enforces input sanitization, CSV formula-injection neutralization, backup validation, and anonymous privacy', async () => {
    // 1. Control characters & zero-width spoofing stripped while Kannada Unicode preserved
    const dirty = 'Hostel\u0000 water\u200B ಕುಡಿಯುವ ನೀರು\u0007 barthilla';
    const cleaned = sanitizeUserText(dirty);
    expect(cleaned).not.toContain('\u0000');
    expect(cleaned).not.toContain('\u200B');
    expect(cleaned).toContain('ಕುಡಿಯುವ ನೀರು');

    // 2. Pure symbol payload rejected
    await expect(
      submitStudentComplaint({
        description: '!!! ??? ### $$$ %%% *** --- ===',
        preferredLanguage: 'Auto-detect',
        location: 'Academic Block A',
        isAnonymous: false,
        consentAccepted: true,
      })
    ).rejects.toThrow();

    // 3. Anonymous submission preserves privacy & avoids personal attribution
    const anonComplaint = await submitStudentComplaint({
      description: '=CMD|" /C calc"!A0 Hostel Block 1 bathroom pipe leaking badly.',
      preferredLanguage: 'Auto-detect',
      location: 'Boys Hostel - Block 1 & 2',
      isAnonymous: true,
      consentAccepted: true,
    });

    expect(anonComplaint.isAnonymous).toBe(true);
    expect(anonComplaint.statusHistory[0].changedBy).toBe('Anonymous Student');

    // 4. OWASP CSV formula-injection protection neutralizes leading '=', '+', '-', '@'
    const csv = complaintsToCsv([anonComplaint]);
    expect(csv).toContain("'=CMD|");
    const parsedBack = parseCsvRecords(csv);
    expect(parsedBack.rows[0]['Original Text'].startsWith("'=CMD")).toBe(true);

    // 5. Backup validation rejects malformed payloads & prototype pollution without clearing DB
    await expect(restoreJsonBackup('not valid json')).rejects.toThrow();
    await expect(
      restoreJsonBackup(
        JSON.stringify({ appName: 'OtherApp', schemaVersion: 3, tables: { complaints: [] } })
      )
    ).rejects.toThrow();
    await expect(
      restoreJsonBackup(
        JSON.stringify({
          appName: 'CampusPulse AI',
          schemaVersion: 3,
          tables: {
            complaints: [{ id: '', originalText: '' }],
          },
        })
      )
    ).rejects.toThrow();

    // Verify original record survived rejected restore attempts intact
    expect(await db.complaints.count()).toBe(1);

    // Prototype pollution keys stripped cleanly on valid backup
    const validBackupWithProto = JSON.stringify({
      appName: 'CampusPulse AI',
      schemaVersion: 3,
      tables: {
        complaints: [anonComplaint],
      },
      __proto__: { polluted: true },
    });
    const res = await restoreJsonBackup(validBackupWithProto);
    expect(res.complaintsRestored).toBe(1);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('persists original complaint safely even if local NLP processing throws an error', async () => {
    const saved = await submitStudentComplaint(
      {
        description:
          'Emergency pipe burst in Academic Block B ground floor corridor.',
        preferredLanguage: 'English',
        category: 'Infrastructure',
        location: 'Academic Block B',
        isAnonymous: false,
        consentAccepted: true,
      },
      () => {
        throw new Error('Simulated runtime tokenizer failure');
      }
    );

    expect(saved.id).toMatch(/^CMP-/);
    expect(saved.originalText).toContain('Emergency pipe burst');
    expect(saved.category).toBe('Infrastructure');
    expect(saved.processingResult.modelVersion).toBe('fallback-safe-v1');

    const persisted = await db.complaints.get(saved.id);
    expect(persisted).toBeDefined();

    const logs = await db.activityLogs.toArray();
    expect(
      logs.some((l) => l.summary.includes('fallback metadata'))
    ).toBe(true);
  });

  it('meets performance expectations across 155+ records for loading, filtering, search, analytics, and sample isolation', async () => {
    const loadStart = performance.now();
    const loaded = await loadSampleDataset();
    const loadMs = performance.now() - loadStart;

    expect(loaded.insertedCount).toBe(155);
    expect(loaded.clustersFound).toBeGreaterThan(0);

    // Submit a real student complaint alongside the 155 sample records
    const userGrievance = await submitStudentComplaint({
      description:
        'Central Library third floor wifi router drops connection during online coding test.',
      preferredLanguage: 'Auto-detect',
      location: 'Central Library',
      isAnonymous: false,
      consentAccepted: true,
    });

    const all = await db.complaints.toArray();
    expect(all.length).toBe(156);

    const queryStart = performance.now();
    const filtered = filterComplaintsList(all, {
      category: 'Infrastructure',
      sortBy: 'priority',
    });
    const semantic = searchComplaintsSemantic('library wifi router drops', all);
    const kpis = computeDashboardKPIs(all, await db.duplicateGroups.toArray());
    const queryMs = performance.now() - queryStart;

    expect(filtered.length).toBeGreaterThan(10);
    expect(semantic.length).toBeGreaterThan(0);
    expect(kpis.total).toBe(156);

    console.info(
      `\n=== PERFORMANCE METRICS ===\n155-record sample NLP batch + IndexedDB write: ${loadMs.toFixed(1)} ms\nFilter + TF-IDF Semantic Search + Analytics on 156 records: ${queryMs.toFixed(1)} ms\n`
    );

    expect(queryMs).toBeLessThan(2000);

    // Clearing sample data must keep the genuine user submission intact
    const cleared = await clearSampleDataOnly();
    expect(cleared.removedComplaints).toBe(155);
    expect(await db.complaints.count()).toBe(1);
    expect((await db.complaints.get(userGrievance.id))?.originalText).toBe(
      userGrievance.originalText
    );
  });

  it('passes complete Phase 4 Final Acceptance Workflow end-to-end across simulated reload', async () => {
    // 1. Seed one existing similar complaint
    await submitStudentComplaint({
      description:
        'Hostel Block A drinking water cooler is leaking and not dispensing clean water.',
      preferredLanguage: 'English',
      location: 'Boys Hostel - Block 1 & 2',
      isAnonymous: false,
      consentAccepted: true,
    });

    // 2. Student submits a new multilingual grievance
    const newSubmission = await submitStudentComplaint({
      description:
        'Boys hostel Block A drinking water cooler work agtilla clean neeru barthilla.',
      preferredLanguage: 'Auto-detect',
      location: 'Boys Hostel - Block 1 & 2',
      isAnonymous: false,
      consentAccepted: true,
    });

    expect(newSubmission.language).toBe('Mixed Kannada-English');
    expect(newSubmission.sentiment).toBe('Negative');
    expect(['Medium', 'High', 'Urgent']).toContain(newSubmission.priority);
    expect(newSubmission.category).toBe('Hostel and Food');

    // 3. Similar complaint / duplicate cluster detected
    expect(newSubmission.duplicateGroupId).toBeTruthy();

    // 4. Administrator updates status & resolution notes
    await updateComplaintStatus(
      newSubmission.id,
      'Resolved',
      'Administrator',
      'Water filter cartridge replaced',
      'Technician replaced RO membrane and sanitized cooler tank.'
    );

    // 5. Analytics & 7-section report reflect the updated record
    const allComplaints = await db.complaints.toArray();
    const allGroups = await db.duplicateGroups.toArray();
    const kpis = computeDashboardKPIs(allComplaints, allGroups);
    const resStats = computeResolutionStatistics(allComplaints);
    const report = buildComprehensiveReport(allComplaints, allGroups, {
      source: 'all',
      category: 'All',
      dateFrom: '',
      dateTo: '',
    });
    const csvOutput = complaintsToCsv(allComplaints);

    expect(kpis.total).toBe(2);
    expect(kpis.resolved).toBe(1);
    expect(resStats.resolutionRate).toBe(50);
    expect(report.duplicateReport.totalClusters).toBe(1);
    expect(csvOutput).toContain(newSubmission.id);
    expect(csvOutput).toContain('Technician replaced RO membrane');

    // 6. Simulate application refresh (close/reset init cache and re-initialize)
    resetDatabaseInitializationCache();
    db.close();
    await db.open();
    await initializeDatabase();

    const afterReload = await db.complaints.get(newSubmission.id);
    expect(afterReload).toBeDefined();
    expect(afterReload?.status).toBe('Resolved');
    expect(afterReload?.resolutionNotes).toContain('RO membrane');
  });
});
