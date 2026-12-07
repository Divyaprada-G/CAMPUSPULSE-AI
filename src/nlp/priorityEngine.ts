import {
  ClassificationResult,
  NormalizationResult,
  PriorityEvaluationResult,
  PriorityLevel,
  SentimentAnalysisResult,
  UrgencyLevel,
} from '../types';

const EMERGENCY_PHRASES: Array<{ phrase: string; reason: string }> = [
  { phrase: 'electric shock', reason: 'Electrical shock hazard reported' },
  { phrase: 'short circuit', reason: 'Electrical short circuit risk' },
  { phrase: 'live wire', reason: 'Exposed live wiring hazard' },
  { phrase: 'fire', reason: 'Fire hazard indicator' },
  { phrase: 'smoke', reason: 'Smoke or burning hazard indicator' },
  { phrase: 'gas leak', reason: 'Gas leak hazard indicator' },
  { phrase: 'ragging', reason: 'Anti-ragging safety report' },
  { phrase: 'harassment', reason: 'Harassment safety report' },
  { phrase: 'assault', reason: 'Physical safety / assault indicator' },
  { phrase: 'threat', reason: 'Safety threat reported' },
  { phrase: 'stalking', reason: 'Stalking / personal safety report' },
  { phrase: 'fainted', reason: 'Medical emergency (student fainted)' },
  { phrase: 'unconscious', reason: 'Medical emergency (unconscious)' },
  { phrase: 'bleeding', reason: 'Medical injury / bleeding reported' },
  { phrase: 'ambulance', reason: 'Emergency medical transport referenced' },
  { phrase: 'food poisoning', reason: 'Suspected food poisoning outbreak' },
  { phrase: 'collapse', reason: 'Structural or medical collapse indicator' },
  { phrase: 'ಕಿರುಕುಳ', reason: 'Kannada harassment safety signal (ಕಿರುಕುಳ)' },
  { phrase: 'ರ‍್ಯಾಗಿಂಗ್', reason: 'Kannada anti-ragging signal (ರ‍್ಯಾಗಿಂಗ್)' },
  { phrase: 'ದೌರ್ಜನ್ಯ', reason: 'Kannada abuse/safety signal (ದೌರ್ಜನ್ಯ)' },
  { phrase: 'ಅಪಾಯ', reason: 'Kannada danger indicator (ಅಪಾಯ)' },
  { phrase: 'ತುರ್ತು', reason: 'Kannada emergency indicator (ತುರ್ತು)' },
  { phrase: 'kirukula', reason: 'Roman Kannada harassment signal (kirukula)' },
  { phrase: 'apaya', reason: 'Roman Kannada danger indicator (apaya)' },
];

const SAFETY_AND_SEVERITY_INDICATORS: Array<{ phrase: string; points: number; reason: string }> = [
  { phrase: 'unsafe', points: 24, reason: 'Unsafe environment indicator' },
  { phrase: 'dark', points: 14, reason: 'Poor lighting / dark pathway visibility' },
  { phrase: 'streetlights', points: 12, reason: 'Campus lighting outage' },
  { phrase: 'stray dog', points: 18, reason: 'Stray animal safety hazard' },
  { phrase: 'stray dogs', points: 18, reason: 'Stray animal safety hazard' },
  { phrase: 'bhaya', points: 18, reason: 'Roman Kannada fear/safety concern (bhaya)' },
  { phrase: 'ಭಯ', points: 18, reason: 'Kannada fear/safety concern (ಭಯ)' },
  { phrase: 'no water', points: 20, reason: 'Essential water supply disruption' },
  { phrase: 'water not available', points: 20, reason: 'Essential water supply disruption' },
  { phrase: 'water not coming', points: 20, reason: 'Essential water supply disruption' },
  { phrase: 'neeru not available', points: 20, reason: 'Essential water supply disruption' },
  { phrase: 'power outage', points: 16, reason: 'Power supply outage' },
  { phrase: 'blackout', points: 18, reason: 'Campus blackout reported' },
  { phrase: 'hall ticket', points: 18, reason: 'Time-sensitive examination hall ticket issue' },
  { phrase: 'stomach upset', points: 18, reason: 'Student health impact reported' },
  { phrase: 'overflow', points: 15, reason: 'Sanitation/water overflow severity' },
  { phrase: 'clogged', points: 12, reason: 'Facility blockage severity' },
];

const EXPLICIT_URGENCY_EXPRESSIONS: Array<{ phrase: string; points: number; reason: string }> = [
  { phrase: 'immediately', points: 16, reason: 'Explicit immediacy requested' },
  { phrase: 'urgent', points: 16, reason: 'Explicit urgency expression' },
  { phrase: 'urgently', points: 16, reason: 'Explicit urgency expression' },
  { phrase: 'asap', points: 14, reason: 'Explicit urgency expression (ASAP)' },
  { phrase: 'exam tomorrow', points: 22, reason: 'Imminent examination deadline (tomorrow)' },
  { phrase: 'naale exam', points: 22, reason: 'Imminent examination deadline (naale)' },
  { phrase: 'naale pareekshe', points: 22, reason: 'Imminent examination deadline (naale)' },
  { phrase: 'ತಕ್ಷಣ', points: 16, reason: 'Kannada urgency expression (ತಕ್ಷಣ)' },
  { phrase: 'since yesterday', points: 10, reason: 'Ongoing multi-day disruption' },
  { phrase: 'two weeks', points: 12, reason: 'Prolonged unresolved duration' },
  { phrase: 'days', points: 8, reason: 'Multi-day persistence indicator' },
];

export function evaluatePriority(
  rawText: string,
  normalization: NormalizationResult,
  classification: ClassificationResult,
  sentiment: SentimentAnalysisResult,
  options?: {
    duplicateCount?: number;
    thresholds?: { emergency: number; high: number; medium: number };
  }
): PriorityEvaluationResult {
  const combined = `${rawText.toLowerCase()} ${normalization.normalizedText.toLowerCase()}`;
  const reasons: string[] = [];
  const triggers: string[] = [];
  const emergencyThreshold = options?.thresholds?.emergency ?? 82;
  const highThreshold = options?.thresholds?.high ?? 54;
  const mediumThreshold = options?.thresholds?.medium ?? 32;

  let score = 20;
  let hasEmergencySignal = false;

  // 1. Check strict Emergency / Safety-Critical phrases
  for (const item of EMERGENCY_PHRASES) {
    if (combined.includes(item.phrase)) {
      hasEmergencySignal = true;
      score += 45;
      reasons.push(item.reason);
      triggers.push(item.phrase);
    }
  }

  // 2. Check Safety & Severity indicators
  for (const item of SAFETY_AND_SEVERITY_INDICATORS) {
    if (combined.includes(item.phrase)) {
      score += item.points;
      reasons.push(item.reason);
      triggers.push(item.phrase);
    }
  }

  // 3. Check Explicit Urgency expressions
  for (const item of EXPLICIT_URGENCY_EXPRESSIONS) {
    if (combined.includes(item.phrase)) {
      score += item.points;
      reasons.push(item.reason);
      triggers.push(item.phrase);
    }
  }

  // 4. Repeated complaint escalation (when matching duplicate cluster exists)
  const dupCount = options?.duplicateCount ?? 0;
  if (dupCount >= 2) {
    const dupBoost = Math.min(20, dupCount * 6);
    score += dupBoost;
    reasons.push(`Repeated issue (${dupCount} related complaints reported)`);
    triggers.push(`repeated:${dupCount}`);
  }

  // 5. Category & Sentiment calibration (ordinary negative complaints stay Medium/High, NOT Emergency!)
  if (classification.category === 'Hostel and Food' && score >= 35) {
    score += 6;
  }
  if (sentiment.sentiment === 'Negative') {
    score += 10;
  } else if (sentiment.sentiment === 'Positive') {
    score = Math.max(10, score - 12);
    reasons.push('Positive / appreciative feedback');
  }

  const clampedScore = Math.max(5, Math.min(100, Math.round(score)));

  // Only classify as Emergency if true critical safety/health/hazard/severe multi-trigger threshold is met
  let urgency: UrgencyLevel = 'Low';
  let priority: PriorityLevel = 'Low';

  if (hasEmergencySignal || clampedScore >= emergencyThreshold) {
    urgency = 'Emergency';
    priority = 'Urgent';
  } else if (clampedScore >= highThreshold) {
    urgency = 'High';
    priority = 'High';
  } else if (clampedScore >= mediumThreshold) {
    urgency = 'Medium';
    priority = 'Medium';
  } else {
    urgency = 'Low';
    priority = 'Low';
  }

  if (reasons.length === 0) {
    reasons.push(
      urgency === 'Low'
        ? 'Standard routine grievance without critical urgency signals'
        : 'Elevated priority based on disruption severity and sentiment'
    );
  }

  return {
    urgency,
    priority,
    urgencyScore: clampedScore,
    reasons: Array.from(new Set(reasons)).slice(0, 5),
    triggers: Array.from(new Set(triggers)).slice(0, 6),
  };
}
