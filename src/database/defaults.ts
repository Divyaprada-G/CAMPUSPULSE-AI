import {
  ApplicationSettingsRecord,
  CategoryRecord,
  DepartmentRecord,
  LocationRecord,
} from '../types';
import { CURRENT_SCHEMA_VERSION } from './db';

export const DEFAULT_CATEGORIES: CategoryRecord[] = [
  {
    id: 'cat-infrastructure',
    name: 'Infrastructure',
    description:
      'Classrooms, campus buildings, Wi-Fi connectivity, washrooms, water coolers, streetlights, CCTV, and campus transport.',
    defaultDepartment: 'Campus Estates & IT',
    slaHours: 36,
    active: true,
  },
  {
    id: 'cat-academics',
    name: 'Academics',
    description:
      'Timetables, hall tickets, internal marks, revaluation, attendance, syllabus, and examination scheduling.',
    defaultDepartment: 'Examination & Academic Cell',
    slaHours: 48,
    active: true,
  },
  {
    id: 'cat-hostel',
    name: 'Hostel and Food',
    description:
      'Hostel water supply, mess food hygiene and quality, room maintenance, geysers, laundry, and residential welfare.',
    defaultDepartment: 'Hostel & Mess Administration',
    slaHours: 24,
    active: true,
  },
  {
    id: 'cat-lab',
    name: 'Laboratory and Equipment',
    description:
      'Computer labs, projectors, oscilloscopes, lab software, workshop machinery, audio equipment, and lab safety gear.',
    defaultDepartment: 'Campus Estates & IT',
    slaHours: 24,
    active: true,
  },
  {
    id: 'cat-placement-admin',
    name: 'Placement and Administration',
    description:
      'Tuition fee receipts, scholarships, bonafide certificates, ID cards, placement drives, internship NOCs, and registrar records.',
    defaultDepartment: 'Accounts & Registrar Office',
    slaHours: 48,
    active: true,
  },
];

export const DEFAULT_DEPARTMENTS: DepartmentRecord[] = [
  {
    id: 'dept-exam',
    name: 'Examination & Academic Cell',
    headTitle: 'Controller of Examinations',
    email: 'academics-cell@campus.edu.in',
    active: true,
  },
  {
    id: 'dept-hostel',
    name: 'Hostel & Mess Administration',
    headTitle: 'Chief Warden',
    email: 'hostel-office@campus.edu.in',
    active: true,
  },
  {
    id: 'dept-estates',
    name: 'Campus Estates & IT',
    headTitle: 'Facilities & Network Director',
    email: 'estates-it@campus.edu.in',
    active: true,
  },
  {
    id: 'dept-accounts',
    name: 'Accounts & Registrar Office',
    headTitle: 'Senior Registrar',
    email: 'accounts-registrar@campus.edu.in',
    active: true,
  },
  {
    id: 'dept-placement',
    name: 'Training & Placement Cell',
    headTitle: 'Placement Director',
    email: 'placements@campus.edu.in',
    active: true,
  },
  {
    id: 'dept-welfare',
    name: 'Student Welfare & Security',
    headTitle: 'Dean of Student Welfare',
    email: 'welfare-security@campus.edu.in',
    active: true,
  },
  {
    id: 'dept-transport',
    name: 'Transport & Logistics',
    headTitle: 'Transport Coordinator',
    email: 'transport@campus.edu.in',
    active: true,
  },
];

export const DEFAULT_LOCATIONS: LocationRecord[] = [
  { id: 'loc-block-a', name: 'Academic Block A', zone: 'Central Campus', active: true },
  { id: 'loc-block-b', name: 'Academic Block B', zone: 'Central Campus', active: true },
  { id: 'loc-library', name: 'Central Library', zone: 'Central Campus', active: true },
  { id: 'loc-cs-labs', name: 'Computer Science Labs', zone: 'Technology Wing', active: true },
  { id: 'loc-exam-hall', name: 'Examination Hall Complex', zone: 'Central Campus', active: true },
  { id: 'loc-boys-hostel', name: 'Boys Hostel - Block 1 & 2', zone: 'Residential North', active: true },
  { id: 'loc-girls-hostel', name: 'Girls Hostel - Cauvery Wing', zone: 'Residential South', active: true },
  { id: 'loc-mess', name: 'Central Dining & Mess Hall', zone: 'Residential Zone', active: true },
  { id: 'loc-admin', name: 'Administrative Building', zone: 'Main Gate', active: true },
  { id: 'loc-gate', name: 'Main Gate & Bus Bay', zone: 'Perimeter', active: true },
  { id: 'loc-sports', name: 'Sports Ground & Auditorium', zone: 'East Campus', active: true },
];

export const DEFAULT_PRIORITY_THRESHOLDS = {
  emergency: 82,
  high: 54,
  medium: 32,
};

export const DEFAULT_SETTINGS: ApplicationSettingsRecord = {
  id: 'default',
  duplicateSimilarityThreshold: 0.38,
  priorityThresholds: DEFAULT_PRIORITY_THRESHOLDS,
  autoAssignDepartment: true,
  defaultStudentLanguage: 'Auto-detect',
  requireConsentBeforeSubmit: true,
  anonymizeByDefault: false,
  ngramMax: 2,
  schemaVersion: CURRENT_SCHEMA_VERSION,
  updatedAt: new Date().toISOString(),
};
