import { ExtractedEntitiesSummary, NormalizationResult } from '../types';

const KNOWN_CAMPUS_LOCATIONS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(boys hostel|ಬಾಲಕರ ಹಾಸ್ಟೆಲ್)\b/i, label: 'Boys Hostel - Block 1 & 2' },
  { pattern: /\b(girls hostel|cauvery wing|ಕಾವೇರಿ ಹಾಸ್ಟೆಲ್|ಮಹಿಳಾ ವಿದ್ಯಾರ್ಥಿನಿಲಯ)\b/i, label: 'Girls Hostel - Cauvery Wing' },
  { pattern: /\b(central library|library|granthalaya|ಗ್ರಂಥಾಲಯ)\b/i, label: 'Central Library' },
  { pattern: /\b(computer science lab|cs lab|computer lab|ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್)\b/i, label: 'Computer Science Labs' },
  { pattern: /\b(electronics lab|chemistry lab|biotechnology lab|mechanical workshop)\b/i, label: 'Department Laboratories' },
  { pattern: /\b(mess hall|central dining|mess|canteen|ಮೆಸ್)\b/i, label: 'Central Dining & Mess Hall' },
  { pattern: /\b(exam hall|examination hall)\b/i, label: 'Examination Hall Complex' },
  { pattern: /\b(main gate|bus bay|bus stand|ಮುಖ್ಯ ದ್ವಾರ)\b/i, label: 'Main Gate & Bus Bay' },
  { pattern: /\b(sports ground|auditorium|seminar hall|ಕ್ರೀಡಾಂಗಣ|ಸೆಮಿನಾರ್ ಹಾಲ್)\b/i, label: 'Sports Ground & Auditorium' },
  { pattern: /\b(administrative building|admin block|registrar office|accounts section|ಕಚೇರಿ)\b/i, label: 'Administrative Building' },
  { pattern: /\b(academic block a|block a)\b/i, label: 'Academic Block A' },
  { pattern: /\b(academic block b|block b)\b/i, label: 'Academic Block B' },
];

const KNOWN_DEPARTMENTS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(computer science|cse|cs)\b/i, label: 'Computer Science & Engineering' },
  { pattern: /\b(electronics|ece)\b/i, label: 'Electronics & Communication' },
  { pattern: /\b(chemistry|biotechnology|mechanical|mathematics)\b/i, label: 'Applied Sciences & Engineering' },
  { pattern: /\b(examination|exam cell|controller of examinations|board of examiners)\b/i, label: 'Examination & Academic Cell' },
  { pattern: /\b(hostel|warden|mess committee)\b/i, label: 'Hostel & Mess Administration' },
  { pattern: /\b(accounts|registrar|scholarship|chalan|fee)\b/i, label: 'Accounts & Registrar Office' },
  { pattern: /\b(placement|internship|recruitment)\b/i, label: 'Training & Placement Cell' },
  { pattern: /\b(it|network|erp|wifi|router)\b/i, label: 'Campus Estates & IT' },
  { pattern: /\b(security|anti-ragging|medical|counseling)\b/i, label: 'Student Welfare & Security' },
  { pattern: /\b(transport|bus|shuttle)\b/i, label: 'Transport & Logistics' },
];

const FACILITY_TERMS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(wifi|wi-fi|internet|router|ವೈಫೈ)\b/i, label: 'Wi-Fi / Network' },
  { pattern: /\b(water cooler|water purifier|drinking water|water|ನೀರು)\b/i, label: 'Water Supply' },
  { pattern: /\b(projector|smartboard|ಪ್ರೊಜೆಕ್ಟರ್)\b/i, label: 'Projector / Display' },
  { pattern: /\b(washroom|toilet|bathroom|sink|ಶೌಚಾಲಯ)\b/i, label: 'Washroom' },
  { pattern: /\b(geyser|solar water heater|hot water)\b/i, label: 'Hot Water / Geyser' },
  { pattern: /\b(computer|desktop|oscilloscope|centrifuge|microscope|printer|ಕಂಪ್ಯೂಟರ್)\b/i, label: 'Lab Equipment' },
  { pattern: /\b(air conditioning|ac|ceiling fan|fan)\b/i, label: 'HVAC / Fan' },
  { pattern: /\b(streetlight|streetlights|light|lights|ದೀಪ)\b/i, label: 'Lighting' },
  { pattern: /\b(cctv|camera|ಸಿಸಿಟಿವಿ)\b/i, label: 'CCTV Surveillance' },
  { pattern: /\b(bus|shuttle|ಬಸ್)\b/i, label: 'Campus Bus' },
  { pattern: /\b(elevator|lift|ಲಿಫ್ಟ್)\b/i, label: 'Elevator / Lift' },
  { pattern: /\b(washing machine|laundry)\b/i, label: 'Laundry Machine' },
  { pattern: /\b(bench|benches|desk|chair)\b/i, label: 'Classroom Furniture' },
  { pattern: /\b(fire extinguisher|ಅಗ್ನಿಶಾಮಕ)\b/i, label: 'Fire Safety Equipment' },
];

const BUILDING_OR_ROOM_PATTERNS: RegExp[] = [
  /\b(?:room|rm|hall|lab|classroom|taragati)\s*(?:no\.?\s*)?[a-z]?-?\d{1,4}[a-z]?\b/i,
  /\b[ab]-\d{3}\b/i,
  /\b(?:block|wing|floor)\s*(?:no\.?\s*)?(?:[1-9]|10|a|b|c|1st|2nd|3rd|4th|ground|top|cauvery)\b/i,
  /\b(?:1st|2nd|3rd|4th|ground|second|third|fourth)\s+floor\b/i,
];

const DATE_PATTERNS: RegExp[] = [
  /\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g,
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,\s*\d{4})?\b/gi,
  /\b(?:today|yesterday|tomorrow|naale|belagge|last night|this morning|this afternoon|this week|last week|last month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi,
  /\b(?:since|for)\s+(?:past\s+)?(?:\d+|two|three|four|five|ten)\s+(?:days?|weeks?|months?|hours?|nights?)\b/gi,
  /(?:ಬೆಳಗ್ಗೆ|ರಾತ್ರಿ|ನಾಳೆ|ನಿನ್ನೆ|ಇಂದು|ವಾರ)/g,
];

export function extractInformation(
  rawText: string,
  normalization: NormalizationResult
): ExtractedEntitiesSummary {
  const searchSpace = `${rawText} ${normalization.normalizedText}`;

  let campusLocation: string | null = null;
  for (const loc of KNOWN_CAMPUS_LOCATIONS) {
    if (loc.pattern.test(searchSpace)) {
      campusLocation = loc.label;
      break;
    }
  }

  let buildingOrRoom: string | null = null;
  for (const pat of BUILDING_OR_ROOM_PATTERNS) {
    const match = rawText.match(pat);
    if (match && match[0]) {
      buildingOrRoom = match[0].trim();
      break;
    }
  }

  let department: string | null = null;
  for (const dept of KNOWN_DEPARTMENTS) {
    if (dept.pattern.test(searchSpace)) {
      department = dept.label;
      break;
    }
  }

  const facilities: string[] = [];
  for (const fac of FACILITY_TERMS) {
    if (fac.pattern.test(searchSpace)) {
      facilities.push(fac.label);
    }
  }

  const mentionedDatesSet = new Set<string>();
  for (const dPat of DATE_PATTERNS) {
    const matches = rawText.match(dPat);
    if (matches) {
      for (const m of matches) {
        mentionedDatesSet.add(m.trim());
      }
    }
  }

  // Extract top salient non-stopword keywords by frequency
  const freq = new Map<string, number>();
  for (const tok of normalization.filteredTokens) {
    if (tok.length >= 3) {
      freq.set(tok, (freq.get(tok) ?? 0) + 1);
    }
  }
  const keywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 6)
    .map(([word]) => word);

  return {
    campusLocation,
    buildingOrRoom,
    department,
    facilities: Array.from(new Set(facilities)),
    mentionedDates: Array.from(mentionedDatesSet),
    keywords,
  };
}
