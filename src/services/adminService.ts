import { DEFAULT_SETTINGS, db } from '../database';
import {
  cosineSimilarity,
  evaluateClassifierOnDataset,
  fitTfIdfVocabulary,
  normalizeText,
  trainLogisticRegression,
  trainNaiveBayes,
  transformToTfIdfVector,
} from '../nlp';
import {
  ComplaintRecord,
  ComplaintStatus,
  DuplicateGroupRecord,
  DuplicateGroupStatus,
  GrievanceCategoryName,
  NlpModelRecord,
  PriorityLevel,
  TrainingExampleRecord,
} from '../types';
import { generateRecordId, sanitizeUserText } from '../utilities';

export async function updateComplaintStatus(
  complaintId: string,
  newStatus: ComplaintStatus,
  actor: string = 'Administrator',
  note?: string,
  resolutionNotes?: string
): Promise<void> {
  const nowIso = new Date().toISOString();

  await db.transaction('rw', [db.complaints, db.activityLogs], async () => {
    const complaint = await db.complaints.get(complaintId);
    if (!complaint) {
      throw new Error(`Complaint ${complaintId} not found.`);
    }
    const cleanNote = note ? sanitizeUserText(note, 1000) : '';
    const cleanResolution =
      resolutionNotes !== undefined
        ? sanitizeUserText(resolutionNotes, 2000)
        : undefined;
    if (complaint.status === newStatus && !cleanNote && !cleanResolution) return;

    const combinedNote = cleanResolution
      ? cleanNote
        ? `${cleanNote} — Resolution: ${cleanResolution}`
        : `Resolution: ${cleanResolution}`
      : cleanNote;

    const historyEntry = {
      id: generateRecordId('HIST'),
      fromStatus: complaint.status,
      toStatus: newStatus,
      changedBy: actor,
      note: combinedNote || undefined,
      timestamp: nowIso,
    };

    const nextResolvedAt =
      newStatus === 'Resolved'
        ? complaint.resolvedAt ?? nowIso
        : newStatus === 'Pending' ||
            newStatus === 'Under Review' ||
            newStatus === 'In Progress'
          ? null
          : complaint.resolvedAt ?? null;

    await db.complaints.update(complaintId, {
      status: newStatus,
      updatedAt: nowIso,
      resolvedAt: nextResolvedAt,
      resolutionNotes:
        cleanResolution !== undefined
          ? cleanResolution || complaint.resolutionNotes
          : complaint.resolutionNotes,
      statusHistory: [...complaint.statusHistory, historyEntry],
    });

    await db.activityLogs.put({
      id: generateRecordId('LOG'),
      complaintId,
      action: 'STATUS_CHANGED',
      actor,
      summary: `Status updated for ${complaintId}: ${complaint.status} -> ${newStatus}`,
      details: combinedNote || undefined,
      timestamp: nowIso,
      isSample: complaint.isSample,
    });
  });
}

export async function assignComplaintDepartment(
  complaintId: string,
  newDepartment: string,
  actor: string = 'Administrator'
): Promise<void> {
  const nowIso = new Date().toISOString();

  await db.transaction('rw', [db.complaints, db.activityLogs], async () => {
    const complaint = await db.complaints.get(complaintId);
    if (!complaint) {
      throw new Error(`Complaint ${complaintId} not found.`);
    }

    const cleanDept = sanitizeUserText(newDepartment, 120);
    if (!cleanDept) {
      throw new Error('Department name cannot be empty.');
    }
    const previous = complaint.department;
    await db.complaints.update(complaintId, {
      department: cleanDept,
      updatedAt: nowIso,
    });

    await db.activityLogs.put({
      id: generateRecordId('LOG'),
      complaintId,
      action: 'DEPARTMENT_ASSIGNED',
      actor,
      summary: `Department reassigned for ${complaintId}: ${previous} -> ${newDepartment}`,
      timestamp: nowIso,
      isSample: complaint.isSample,
    });
  });
}

export async function updateComplaintPriority(
  complaintId: string,
  newPriority: PriorityLevel,
  actor: string = 'Administrator'
): Promise<void> {
  const nowIso = new Date().toISOString();

  await db.transaction('rw', [db.complaints, db.activityLogs], async () => {
    const complaint = await db.complaints.get(complaintId);
    if (!complaint) {
      throw new Error(`Complaint ${complaintId} not found.`);
    }

    const previous = complaint.priority;
    await db.complaints.update(complaintId, {
      priority: newPriority,
      priorityOverridden: true,
      updatedAt: nowIso,
    });

    await db.activityLogs.put({
      id: generateRecordId('LOG'),
      complaintId,
      action: 'PRIORITY_CHANGED',
      actor,
      summary: `Priority overridden for ${complaintId}: ${previous} -> ${newPriority}`,
      timestamp: nowIso,
      isSample: complaint.isSample,
    });
  });
}

export async function addAdminRemark(
  complaintId: string,
  remarkText: string,
  actor: string = 'Administrator'
): Promise<void> {
  const trimmed = sanitizeUserText(remarkText, 2000);
  if (!trimmed) {
    throw new Error('Remark cannot be empty.');
  }

  const nowIso = new Date().toISOString();

  await db.transaction('rw', [db.complaints, db.activityLogs], async () => {
    const complaint = await db.complaints.get(complaintId);
    if (!complaint) {
      throw new Error(`Complaint ${complaintId} not found.`);
    }

    const newRemark = {
      id: generateRecordId('REM'),
      author: actor,
      remark: trimmed,
      timestamp: nowIso,
    };

    await db.complaints.update(complaintId, {
      adminRemarks: [...complaint.adminRemarks, newRemark],
      updatedAt: nowIso,
    });

    await db.activityLogs.put({
      id: generateRecordId('LOG'),
      complaintId,
      action: 'REMARK_ADDED',
      actor,
      summary: `Administrator remark added on ${complaintId}`,
      details: trimmed,
      timestamp: nowIso,
      isSample: complaint.isSample,
    });
  });
}

function nextPatchVersion(currentVersion: string | undefined, prefix: string): string {
  const match = currentVersion?.match(/v(\d+)\.(\d+)\.(\d+)/);
  if (!match) return `${prefix}-v2.0.1`;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]) + 1;
  return `${prefix}-v${major}.${minor}.${patch}`;
}

export async function retrainNlpModels(
  actor: string = 'Administrator'
): Promise<NlpModelRecord> {
  const [examples, phraseRes, existingModel] = await Promise.all([
    db.trainingExamples.toArray(),
    db.languageResources.get('phrase_mappings'),
    db.nlpModels.get('active'),
  ]);

  if (examples.length === 0) {
    throw new Error('No training examples found in IndexedDB.');
  }

  const phraseMappings =
    phraseRes && phraseRes.id === 'phrase_mappings' ? phraseRes.entries : undefined;
  const nbVersion = nextPatchVersion(existingModel?.version, 'nb');
  const lrVersion = nextPatchVersion(existingModel?.logisticRegression?.version, 'lr');

  const nbModel = trainNaiveBayes(examples, {
    version: nbVersion,
    phraseMappings,
  });
  const lrModel = trainLogisticRegression(examples, {
    version: lrVersion,
    phraseMappings,
  });
  const metrics = evaluateClassifierOnDataset(
    nbModel,
    examples,
    lrModel,
    phraseMappings
  );

  const adminCorrectionCount = examples.filter(
    (e) => e.source === 'admin_correction'
  ).length;
  const nowIso = new Date().toISOString();

  const updatedModel: NlpModelRecord = {
    id: 'active',
    version: nbVersion,
    naiveBayes: nbModel,
    logisticRegression: lrModel,
    trainingSampleCount: examples.length,
    adminCorrectionCount,
    naiveBayesAccuracy: metrics.naiveBayesAccuracy,
    logisticRegressionAccuracy: metrics.logisticRegressionAccuracy ?? undefined,
    updatedAt: nowIso,
  };

  await db.transaction('rw', [db.nlpModels, db.activityLogs], async () => {
    await db.nlpModels.put(updatedModel);
    await db.activityLogs.put({
      id: generateRecordId('LOG'),
      action: 'MODEL_RETRAINED',
      actor,
      summary: `Retrained Naive Bayes (${nbVersion}, ${metrics.naiveBayesAccuracy}% accuracy) and Logistic Regression (${metrics.logisticRegressionAccuracy ?? 0}%) on ${examples.length} labeled examples`,
      timestamp: nowIso,
      isSample: false,
    });
  });

  return updatedModel;
}

export async function correctComplaintClassification(
  complaintId: string,
  correctedCategory: GrievanceCategoryName,
  actor: string = 'Administrator'
): Promise<NlpModelRecord> {
  const nowIso = new Date().toISOString();

  await db.transaction(
    'rw',
    [db.complaints, db.trainingExamples, db.activityLogs],
    async () => {
      const complaint = await db.complaints.get(complaintId);
      if (!complaint) {
        throw new Error(`Complaint ${complaintId} not found.`);
      }

      const previousCategory = complaint.category;
      await db.complaints.update(complaintId, {
        category: correctedCategory,
        classificationCorrected: true,
        updatedAt: nowIso,
      });

      const exampleId = `CORR-${complaintId}`;
      const trainingRecord: TrainingExampleRecord = {
        id: exampleId,
        text: complaint.originalText,
        category: correctedCategory,
        language: complaint.language,
        source: 'admin_correction',
        complaintId,
        createdAt: nowIso,
      };
      await db.trainingExamples.put(trainingRecord);

      await db.activityLogs.put({
        id: generateRecordId('LOG'),
        complaintId,
        action: 'CLASSIFICATION_CORRECTED',
        actor,
        summary: `Category corrected for ${complaintId}: ${previousCategory} -> ${correctedCategory} (saved to training corpus)`,
        timestamp: nowIso,
        isSample: complaint.isSample,
      });
    }
  );

  return retrainNlpModels(actor);
}

export async function updateDuplicateGroupStatus(
  groupId: string,
  status: DuplicateGroupStatus,
  syncMemberComplaintStatus?: ComplaintStatus,
  actor: string = 'Administrator'
): Promise<void> {
  const nowIso = new Date().toISOString();

  await db.transaction(
    'rw',
    [db.duplicateGroups, db.complaints, db.activityLogs],
    async () => {
      const group = await db.duplicateGroups.get(groupId);
      if (!group) {
        throw new Error(`Duplicate group ${groupId} not found.`);
      }

      await db.duplicateGroups.update(groupId, {
        status,
        updatedAt: nowIso,
      });

      if (syncMemberComplaintStatus) {
        for (const memberId of group.complaintIds) {
          const member = await db.complaints.get(memberId);
          if (member && member.status !== syncMemberComplaintStatus) {
            await db.complaints.update(memberId, {
              status: syncMemberComplaintStatus,
              updatedAt: nowIso,
              resolvedAt:
                syncMemberComplaintStatus === 'Resolved'
                  ? member.resolvedAt ?? nowIso
                  : member.resolvedAt,
              statusHistory: [
                ...member.statusHistory,
                {
                  id: generateRecordId('HIST'),
                  fromStatus: member.status,
                  toStatus: syncMemberComplaintStatus,
                  changedBy: actor,
                  note: `Updated via Duplicate Group ${groupId}`,
                  timestamp: nowIso,
                },
              ],
            });
          }
        }
      }

      await db.activityLogs.put({
        id: generateRecordId('LOG'),
        complaintId: group.primaryComplaintId,
        action: 'DUPLICATE_GROUP_UPDATED',
        actor,
        summary: `Duplicate group ${groupId} marked ${status}${syncMemberComplaintStatus ? ` (members set to ${syncMemberComplaintStatus})` : ''}`,
        timestamp: nowIso,
        isSample: group.isSample,
      });
    }
  );
}

export async function confirmDuplicateGroup(
  groupId: string,
  actor: string = 'Administrator'
): Promise<void> {
  const nowIso = new Date().toISOString();

  await db.transaction('rw', [db.duplicateGroups, db.activityLogs], async () => {
    const group = await db.duplicateGroups.get(groupId);
    if (!group) {
      throw new Error(`Duplicate group ${groupId} not found.`);
    }

    await db.duplicateGroups.update(groupId, {
      confirmed: true,
      status: group.status === 'Active' ? 'Under Review' : group.status,
      updatedAt: nowIso,
    });

    await db.activityLogs.put({
      id: generateRecordId('LOG'),
      complaintId: group.primaryComplaintId,
      action: 'DUPLICATE_CONFIRMED',
      actor,
      summary: `Confirmed duplicate relationship for cluster ${groupId} (${group.complaintIds.length} complaints)`,
      timestamp: nowIso,
      isSample: group.isSample,
    });
  });
}

function computeMemberSimilarityMap(
  anchor: ComplaintRecord,
  members: ComplaintRecord[],
  phraseMappings: ReturnType<typeof Array.prototype.slice> | undefined,
  ngramMax: 1 | 2
): {
  memberSimilarities: Record<string, number>;
  maxSim: number;
} {
  const termLists = members.map((m) => {
    const norm = normalizeText(m.originalText, {
      phraseMappings,
      ngramMax,
    });
    return norm.ngrams.length > 0 ? norm.ngrams : norm.filteredTokens;
  });
  const vocab = fitTfIdfVocabulary(termLists);
  const vectors = termLists.map((terms) => transformToTfIdfVector(terms, vocab));
  const anchorIndex = Math.max(
    0,
    members.findIndex((m) => m.id === anchor.id)
  );
  const anchorVec = vectors[anchorIndex];

  const memberSimilarities: Record<string, number> = {};
  let maxSim = 0;

  for (let i = 0; i < members.length; i++) {
    const member = members[i];
    if (member.id === anchor.id) {
      memberSimilarities[member.id] = 1;
      continue;
    }
    let sim = cosineSimilarity(anchorVec, vectors[i]);
    if (sim > 0.12 && anchor.category === member.category) sim += 0.03;
    if (
      sim > 0.12 &&
      anchor.location &&
      member.location &&
      anchor.location.toLowerCase() === member.location.toLowerCase()
    ) {
      sim += 0.05;
    }
    sim = Math.min(0.99, Number(sim.toFixed(3)));
    memberSimilarities[member.id] = sim;
    if (sim > maxSim) maxSim = sim;
  }

  return { memberSimilarities, maxSim };
}

export async function removeComplaintFromDuplicateGroup(
  groupId: string,
  complaintId: string,
  actor: string = 'Administrator'
): Promise<{ groupDissolved: boolean }> {
  const nowIso = new Date().toISOString();
  let groupDissolved = false;

  const [settingsRecord, phraseRes] = await Promise.all([
    db.applicationSettings.get('default'),
    db.languageResources.get('phrase_mappings'),
  ]);
  const settings = settingsRecord ?? DEFAULT_SETTINGS;
  const phraseMappings =
    phraseRes && phraseRes.id === 'phrase_mappings' ? phraseRes.entries : undefined;

  await db.transaction(
    'rw',
    [db.duplicateGroups, db.complaints, db.activityLogs],
    async () => {
      const group = await db.duplicateGroups.get(groupId);
      if (!group) {
        throw new Error(`Duplicate group ${groupId} not found.`);
      }

      const remainingIds = group.complaintIds.filter((id) => id !== complaintId);
      await db.complaints.update(complaintId, {
        duplicateGroupId: null,
        updatedAt: nowIso,
      });

      if (remainingIds.length < 2) {
        groupDissolved = true;
        await db.duplicateGroups.delete(groupId);
        for (const remId of remainingIds) {
          await db.complaints.update(remId, {
            duplicateGroupId: null,
            updatedAt: nowIso,
          });
        }
      } else {
        const members = (
          await Promise.all(remainingIds.map((id) => db.complaints.get(id)))
        ).filter((c): c is ComplaintRecord => Boolean(c));

        const nextPrimary =
          members.find((m) => m.id === group.primaryComplaintId) ?? members[0];
        const { memberSimilarities, maxSim } = nextPrimary
          ? computeMemberSimilarityMap(
              nextPrimary,
              members,
              phraseMappings,
              settings.ngramMax ?? 2
            )
          : { memberSimilarities: {}, maxSim: group.similarityScore };

        await db.duplicateGroups.update(groupId, {
          primaryComplaintId: nextPrimary?.id ?? remainingIds[0],
          complaintIds: remainingIds,
          memberSimilarities,
          similarityScore: maxSim || group.similarityScore,
          mainIssueSummary:
            nextPrimary?.processingResult.extractiveSummary ??
            nextPrimary?.originalText.slice(0, 160),
          updatedAt: nowIso,
        });
      }

      await db.activityLogs.put({
        id: generateRecordId('LOG'),
        complaintId,
        action: 'DUPLICATE_MEMBER_REMOVED',
        actor,
        summary: groupDissolved
          ? `Removed ${complaintId} from ${groupId} and dissolved cluster (< 2 records remaining); original records preserved`
          : `Removed ${complaintId} from duplicate cluster ${groupId}; original complaint record preserved`,
        timestamp: nowIso,
        isSample: group.isSample,
      });
    }
  );

  return { groupDissolved };
}

export async function mergeDuplicateGroups(
  sourceGroupId: string,
  targetGroupId: string,
  actor: string = 'Administrator'
): Promise<DuplicateGroupRecord> {
  if (sourceGroupId === targetGroupId) {
    throw new Error('Select two different duplicate groups to merge.');
  }

  const nowIso = new Date().toISOString();
  const [settingsRecord, phraseRes] = await Promise.all([
    db.applicationSettings.get('default'),
    db.languageResources.get('phrase_mappings'),
  ]);
  const settings = settingsRecord ?? DEFAULT_SETTINGS;
  const phraseMappings =
    phraseRes && phraseRes.id === 'phrase_mappings' ? phraseRes.entries : undefined;

  let mergedResult: DuplicateGroupRecord | null = null;

  await db.transaction(
    'rw',
    [db.duplicateGroups, db.complaints, db.activityLogs],
    async () => {
      const [source, target] = await Promise.all([
        db.duplicateGroups.get(sourceGroupId),
        db.duplicateGroups.get(targetGroupId),
      ]);

      if (!source || !target) {
        throw new Error('Both duplicate groups must exist to merge.');
      }

      const combinedIds = Array.from(
        new Set([...target.complaintIds, ...source.complaintIds])
      );
      const members = (
        await Promise.all(combinedIds.map((id) => db.complaints.get(id)))
      ).filter((c): c is ComplaintRecord => Boolean(c));

      const primary =
        members.find((m) => m.id === target.primaryComplaintId) ?? members[0];
      const { memberSimilarities, maxSim } = primary
        ? computeMemberSimilarityMap(
            primary,
            members,
            phraseMappings,
            settings.ngramMax ?? 2
          )
        : {
            memberSimilarities: {
              ...(target.memberSimilarities ?? {}),
              ...(source.memberSimilarities ?? {}),
            },
            maxSim: Math.max(target.similarityScore, source.similarityScore),
          };

      const updatedTarget: DuplicateGroupRecord = {
        ...target,
        complaintIds: combinedIds,
        similarityScore: Math.max(
          target.similarityScore,
          source.similarityScore,
          maxSim
        ),
        memberSimilarities,
        mainIssueSummary:
          primary?.processingResult.extractiveSummary ??
          target.mainIssueSummary ??
          primary?.originalText.slice(0, 160),
        confirmed: Boolean(target.confirmed || source.confirmed),
        isSample: target.isSample && source.isSample,
        updatedAt: nowIso,
      };

      await db.duplicateGroups.put(updatedTarget);
      await db.duplicateGroups.delete(sourceGroupId);

      for (const memberId of combinedIds) {
        await db.complaints.update(memberId, {
          duplicateGroupId: targetGroupId,
          updatedAt: nowIso,
        });
      }

      await db.activityLogs.put({
        id: generateRecordId('LOG'),
        complaintId: target.primaryComplaintId,
        action: 'DUPLICATE_GROUPS_MERGED',
        actor,
        summary: `Merged duplicate cluster ${sourceGroupId} into ${targetGroupId} (${combinedIds.length} complaints total)`,
        timestamp: nowIso,
        isSample: updatedTarget.isSample,
      });

      mergedResult = updatedTarget;
    }
  );

  if (!mergedResult) {
    throw new Error('Failed to merge duplicate groups.');
  }
  return mergedResult;
}

export async function recalculateDuplicateGroupSimilarity(
  groupId: string,
  actor: string = 'Administrator'
): Promise<number> {
  const nowIso = new Date().toISOString();
  const [settingsRecord, phraseRes, group] = await Promise.all([
    db.applicationSettings.get('default'),
    db.languageResources.get('phrase_mappings'),
    db.duplicateGroups.get(groupId),
  ]);

  if (!group) {
    throw new Error(`Duplicate group ${groupId} not found.`);
  }

  const settings = settingsRecord ?? DEFAULT_SETTINGS;
  const phraseMappings =
    phraseRes && phraseRes.id === 'phrase_mappings' ? phraseRes.entries : undefined;

  const members = (
    await Promise.all(group.complaintIds.map((id) => db.complaints.get(id)))
  ).filter((c): c is ComplaintRecord => Boolean(c));

  if (members.length < 2) {
    return group.similarityScore;
  }

  const primary =
    members.find((m) => m.id === group.primaryComplaintId) ?? members[0];
  const { memberSimilarities, maxSim } = computeMemberSimilarityMap(
    primary,
    members,
    phraseMappings,
    settings.ngramMax ?? 2
  );

  await db.transaction('rw', [db.duplicateGroups, db.activityLogs], async () => {
    await db.duplicateGroups.update(groupId, {
      similarityScore: maxSim,
      memberSimilarities,
      mainIssueSummary:
        primary.processingResult.extractiveSummary ??
        primary.originalText.slice(0, 160),
      updatedAt: nowIso,
    });

    await db.activityLogs.put({
      id: generateRecordId('LOG'),
      complaintId: primary.id,
      action: 'DUPLICATE_GROUP_UPDATED',
      actor,
      summary: `Recalculated TF-IDF cosine similarity for ${groupId}: peak ${Math.round(maxSim * 100)}%`,
      timestamp: nowIso,
      isSample: group.isSample,
    });
  });

  return maxSim;
}

export async function rescanAllDuplicates(): Promise<number> {
  const [settingsRecord, phraseRes, complaints] = await Promise.all([
    db.applicationSettings.get('default'),
    db.languageResources.get('phrase_mappings'),
    db.complaints.orderBy('createdAt').toArray(),
  ]);

  const settings = settingsRecord ?? DEFAULT_SETTINGS;
  const threshold = settings.duplicateSimilarityThreshold;
  const phraseMappings =
    phraseRes && phraseRes.id === 'phrase_mappings' ? phraseRes.entries : undefined;

  if (complaints.length < 2) {
    return 0;
  }

  const nowIso = new Date().toISOString();
  const termLists = complaints.map((c) => {
    const norm = normalizeText(c.originalText, {
      phraseMappings,
      ngramMax: settings.ngramMax ?? 2,
    });
    return norm.ngrams.length > 0 ? norm.ngrams : norm.filteredTokens;
  });

  const vocab = fitTfIdfVocabulary(termLists);
  const vectors = termLists.map((terms) => transformToTfIdfVector(terms, vocab));

  const visited = new Set<string>();
  const clusters: Array<{
    primary: ComplaintRecord;
    members: ComplaintRecord[];
    memberSimilarities: Record<string, number>;
    maxSim: number;
  }> = [];

  for (let i = 0; i < complaints.length; i++) {
    const anchor = complaints[i];
    if (visited.has(anchor.id)) continue;

    const anchorVec = vectors[i];
    const members: ComplaintRecord[] = [anchor];
    const memberSimilarities: Record<string, number> = { [anchor.id]: 1 };
    let maxSim = 0;

    for (let j = i + 1; j < complaints.length; j++) {
      const candidate = complaints[j];
      if (visited.has(candidate.id)) continue;

      let sim = cosineSimilarity(anchorVec, vectors[j]);
      if (sim > 0.12 && anchor.category === candidate.category) sim += 0.03;
      if (
        sim > 0.12 &&
        anchor.location &&
        candidate.location &&
        anchor.location.toLowerCase() === candidate.location.toLowerCase()
      ) {
        sim += 0.05;
      }
      sim = Math.min(0.99, Number(sim.toFixed(3)));

      if (sim >= threshold) {
        members.push(candidate);
        memberSimilarities[candidate.id] = sim;
        visited.add(candidate.id);
        if (sim > maxSim) maxSim = sim;
      }
    }

    if (members.length > 1) {
      visited.add(anchor.id);
      clusters.push({ primary: anchor, members, memberSimilarities, maxSim });
    }
  }

  await db.transaction(
    'rw',
    [db.duplicateGroups, db.complaints, db.activityLogs],
    async () => {
      await db.duplicateGroups.clear();

      for (const c of complaints) {
        if (c.duplicateGroupId !== null) {
          await db.complaints.update(c.id, { duplicateGroupId: null });
        }
      }

      for (const cluster of clusters) {
        const groupId = generateRecordId('DUP');
        const allSample = cluster.members.every((m) => m.isSample);
        const allResolved = cluster.members.every((m) => m.status === 'Resolved');

        const groupRecord: DuplicateGroupRecord = {
          id: groupId,
          title: `${cluster.primary.category} — ${cluster.primary.location}`,
          category: cluster.primary.category,
          primaryComplaintId: cluster.primary.id,
          complaintIds: cluster.members.map((m) => m.id),
          similarityScore: cluster.maxSim,
          memberSimilarities: cluster.memberSimilarities,
          mainIssueSummary:
            cluster.primary.processingResult.extractiveSummary ??
            cluster.primary.originalText.slice(0, 160),
          confirmed: false,
          status: allResolved ? 'Resolved' : 'Active',
          createdAt: nowIso,
          updatedAt: nowIso,
          isSample: allSample,
        };

        await db.duplicateGroups.put(groupRecord);

        for (const member of cluster.members) {
          await db.complaints.update(member.id, {
            duplicateGroupId: groupId,
          });
        }
      }

      await db.activityLogs.put({
        id: generateRecordId('LOG'),
        action: 'DUPLICATE_LINKED',
        actor: 'Local Similarity Engine',
        summary: `Full duplicate scan completed using TF-IDF + Cosine Similarity: ${clusters.length} cluster(s) identified at threshold ${Math.round(threshold * 100)}%`,
        timestamp: nowIso,
        isSample: false,
      });
    }
  );

  return clusters.length;
}
