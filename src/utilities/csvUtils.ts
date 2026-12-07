import { ComplaintRecord } from '../types';
import { neutralizeCsvFormula, sanitizeUserText } from './sanitization';

function escapeCsvCell(value: unknown): string {
  const safe = neutralizeCsvFormula(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function complaintsToCsv(complaints: ComplaintRecord[]): string {
  const headers = [
    'Complaint ID',
    'Submitted At',
    'Source',
    'Language',
    'Category',
    'Sentiment',
    'Urgency',
    'Priority',
    'Status',
    'Location',
    'Department',
    'Anonymous',
    'Duplicate Group ID',
    'Original Text',
    'Normalized Text',
    'Resolution Notes',
    'Latest Remark',
  ];

  const rows = complaints.map((c) => {
    const latestRemark =
      c.adminRemarks.length > 0
        ? c.adminRemarks[c.adminRemarks.length - 1].remark
        : '';
    return [
      c.id,
      c.createdAt,
      c.source === 'sample' ? 'Sample' : 'Student Submission',
      c.language,
      c.category,
      c.sentiment,
      c.urgency,
      c.priority,
      c.status,
      c.location,
      c.department,
      c.isAnonymous ? 'Yes' : 'No',
      c.duplicateGroupId ?? '',
      c.originalText,
      c.normalizedText,
      c.resolutionNotes ?? '',
      latestRemark,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

export interface ParsedCsvData {
  headers: string[];
  rows: Array<Record<string, string>>;
}

export function parseCsvRecords(rawCsv: string): ParsedCsvData {
  if (rawCsv.length > 5_000_000) {
    throw new Error('CSV file exceeds maximum supported size (5 MB).');
  }
  const text = rawCsv.replace(/^\uFEFF/, '');
  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    throw new Error('Malformed CSV: unclosed quoted string.');
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    matrix.push(row);
  }

  const nonEmptyRows = matrix.filter((r) =>
    r.some((val) => val.trim().length > 0)
  );
  if (nonEmptyRows.length === 0) {
    throw new Error('CSV file is empty.');
  }

  const headers = nonEmptyRows[0].map((h) => sanitizeUserText(h, 120));
  if (nonEmptyRows.length > 5001) {
    throw new Error('CSV file exceeds maximum supported row limit (5000 rows).');
  }
  const rows: Array<Record<string, string>> = [];

  for (let r = 1; r < nonEmptyRows.length; r++) {
    const values = nonEmptyRows[r];
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      record[key] = sanitizeUserText(values[c] ?? '', 4000);
    }
    rows.push(record);
  }

  return { headers, rows };
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
