import { addDays, toLocalDateKey } from './dates';
import {
  APP_SCHEMA_VERSION,
  type AppState,
  type HolidayEntry,
  type SubjectBucket,
  type TimetableSlot,
} from './types';

export function createMbbs1stYearBuckets(): SubjectBucket[] {
  return [
    {
      id: 'anat-theory',
      subjectName: 'Anatomy',
      shortCode: 'ANAT',
      kind: 'theory',
      targetPct: 80,
      color: 'teal',
      baselineAttended: 0,
      baselineConducted: 0,
      baselineDuty: 0,
    },
    {
      id: 'anat-prac',
      subjectName: 'Anatomy',
      shortCode: 'ANAT',
      kind: 'practical',
      targetPct: 75,
      color: 'cyan',
      baselineAttended: 0,
      baselineConducted: 0,
      baselineDuty: 0,
    },
    {
      id: 'phys-theory',
      subjectName: 'Physiology',
      shortCode: 'PHYS',
      kind: 'theory',
      targetPct: 80,
      color: 'indigo',
      baselineAttended: 0,
      baselineConducted: 0,
      baselineDuty: 0,
    },
    {
      id: 'phys-prac',
      subjectName: 'Physiology',
      shortCode: 'PHYS',
      kind: 'practical',
      targetPct: 75,
      color: 'violet',
      baselineAttended: 0,
      baselineConducted: 0,
      baselineDuty: 0,
    },
    {
      id: 'bioc-theory',
      subjectName: 'Biochemistry',
      shortCode: 'BIOC',
      kind: 'theory',
      targetPct: 80,
      color: 'amber',
      baselineAttended: 0,
      baselineConducted: 0,
      baselineDuty: 0,
    },
    {
      id: 'bioc-prac',
      subjectName: 'Biochemistry',
      shortCode: 'BIOC',
      kind: 'practical',
      targetPct: 75,
      color: 'orange',
      baselineAttended: 0,
      baselineConducted: 0,
      baselineDuty: 0,
    },
  ];
}

/**
 * Default 1st-year MBBS schedule matching:
 * - Anatomy Practical: daily (Mon-Sat, 6/wk)
 * - Anatomy Theory: 4 + 3 = 7 lectures/wk
 * - Physiology Theory: 4 lectures/wk | Practical: 2/wk
 * - Biochemistry Theory: 4 lectures/wk | Practical: 2/wk
 */
export function createMbbs1stYearTimetable(): TimetableSlot[] {
  return [
    // Monday: 2 Anat Lec, 1 Physio Lec, 1 Biochem Lec, 1 Anat DH
    { id: 'mon-anat-t1', dayOfWeek: 1, bucketId: 'anat-theory', label: 'Gross Anatomy Lec', startTime: '08:00', weight: 1 },
    { id: 'mon-phys-t1', dayOfWeek: 1, bucketId: 'phys-theory', label: 'Physiology Lec', startTime: '09:00', weight: 1 },
    { id: 'mon-anat-p1', dayOfWeek: 1, bucketId: 'anat-prac', label: 'Dissection Hall', startTime: '10:00', weight: 1 },
    { id: 'mon-bioc-t1', dayOfWeek: 1, bucketId: 'bioc-theory', label: 'Biochemistry Lec', startTime: '14:00', weight: 1 },
    { id: 'mon-anat-t2', dayOfWeek: 1, bucketId: 'anat-theory', label: 'Histology / Embryo Lec', startTime: '15:00', weight: 1 },

    // Tuesday: 1 Anat Lec, 1 Physio Lec, 1 Anat DH, 1 Physio Lab
    { id: 'tue-anat-t1', dayOfWeek: 2, bucketId: 'anat-theory', label: 'Gross Anatomy Lec', startTime: '08:00', weight: 1 },
    { id: 'tue-phys-t1', dayOfWeek: 2, bucketId: 'phys-theory', label: 'Physiology Lec', startTime: '09:00', weight: 1 },
    { id: 'tue-anat-p1', dayOfWeek: 2, bucketId: 'anat-prac', label: 'Dissection Hall', startTime: '10:00', weight: 1 },
    { id: 'tue-phys-p1', dayOfWeek: 2, bucketId: 'phys-prac', label: 'Physiology Lab', startTime: '14:00', weight: 1 },

    // Wednesday: 1 Anat Lec, 1 Biochem Lec, 1 Anat DH, 1 Biochem Lab
    { id: 'wed-anat-t1', dayOfWeek: 3, bucketId: 'anat-theory', label: 'Histology / Embryo Lec', startTime: '08:00', weight: 1 },
    { id: 'wed-bioc-t1', dayOfWeek: 3, bucketId: 'bioc-theory', label: 'Biochemistry Lec', startTime: '09:00', weight: 1 },
    { id: 'wed-anat-p1', dayOfWeek: 3, bucketId: 'anat-prac', label: 'Dissection Hall', startTime: '10:00', weight: 1 },
    { id: 'wed-bioc-p1', dayOfWeek: 3, bucketId: 'bioc-prac', label: 'Biochemistry Lab', startTime: '14:00', weight: 1 },

    // Thursday: 1 Anat Lec, 1 Physio Lec, 1 Biochem Lec, 1 Anat DH
    { id: 'thu-anat-t1', dayOfWeek: 4, bucketId: 'anat-theory', label: 'Gross Anatomy Lec', startTime: '08:00', weight: 1 },
    { id: 'thu-phys-t1', dayOfWeek: 4, bucketId: 'phys-theory', label: 'Physiology Lec', startTime: '09:00', weight: 1 },
    { id: 'thu-anat-p1', dayOfWeek: 4, bucketId: 'anat-prac', label: 'Dissection Hall', startTime: '10:00', weight: 1 },
    { id: 'thu-bioc-t1', dayOfWeek: 4, bucketId: 'bioc-theory', label: 'Biochemistry Lec', startTime: '14:00', weight: 1 },

    // Friday: 1 Anat Lec, 1 Physio Lec, 1 Anat DH, 1 Physio Lab
    { id: 'fri-anat-t1', dayOfWeek: 5, bucketId: 'anat-theory', label: 'Gross Anatomy Lec', startTime: '08:00', weight: 1 },
    { id: 'fri-phys-t1', dayOfWeek: 5, bucketId: 'phys-theory', label: 'Physiology Lec', startTime: '09:00', weight: 1 },
    { id: 'fri-anat-p1', dayOfWeek: 5, bucketId: 'anat-prac', label: 'Dissection Hall', startTime: '10:00', weight: 1 },
    { id: 'fri-phys-p1', dayOfWeek: 5, bucketId: 'phys-prac', label: 'Physiology Lab', startTime: '14:00', weight: 1 },

    // Saturday: 1 Anat Lec, 1 Biochem Lec, 1 Anat DH, 1 Biochem Lab
    { id: 'sat-anat-t1', dayOfWeek: 6, bucketId: 'anat-theory', label: 'Histology / Embryo Lec', startTime: '08:00', weight: 1 },
    { id: 'sat-bioc-t1', dayOfWeek: 6, bucketId: 'bioc-theory', label: 'Biochemistry Lec', startTime: '09:00', weight: 1 },
    { id: 'sat-anat-p1', dayOfWeek: 6, bucketId: 'anat-prac', label: 'Dissection Hall', startTime: '10:00', weight: 1 },
    { id: 'sat-bioc-p1', dayOfWeek: 6, bucketId: 'bioc-prac', label: 'Biochemistry Lab', startTime: '11:30', weight: 1 },
  ];
}

export function getWeeklyUnitsMap(timetable: TimetableSlot[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const slot of timetable) {
    map[slot.bucketId] = (map[slot.bucketId] ?? 0) + slot.weight;
  }
  return map;
}

/**
 * Helper for mid-semester onboarding when a student only knows their rough percentage
 * and approximate weeks elapsed. Guarantees 0 <= attended <= conducted.
 */
export function estimateBaselineFromPercentage(
  weeklyUnits: number,
  weeksElapsed: number,
  approxPct: number
): { conducted: number; attended: number } {
  const conducted = Math.max(0, Math.round(weeklyUnits * weeksElapsed));
  if (conducted === 0) return { conducted: 0, attended: 0 };
  const clampedPct = Math.min(100, Math.max(0, approxPct));
  const attended = Math.min(conducted, Math.max(0, Math.round((conducted * clampedPct) / 100)));
  return { conducted, attended };
}

export function getIndiaPublicHolidayPresets(year: number): Omit<HolidayEntry, 'id'>[] {
  return [
    { startDate: `${year}-01-26`, endDate: `${year}-01-26`, title: 'Republic Day' },
    { startDate: `${year}-08-15`, endDate: `${year}-08-15`, title: 'Independence Day' },
    { startDate: `${year}-10-02`, endDate: `${year}-10-02`, title: 'Gandhi Jayanti' },
    { startDate: `${year}-12-25`, endDate: `${year}-12-25`, title: 'Christmas Day' },
  ];
}

export function createDefaultAppState(todayKey = toLocalDateKey(new Date())): AppState {
  const yesterdayKey = addDays(todayKey, -1);
  return {
    schemaVersion: APP_SCHEMA_VERSION,
    buckets: createMbbs1stYearBuckets(),
    timetable: createMbbs1stYearTimetable(),
    holidays: [],
    logs: [],
    settings: {
      onboardingComplete: false,
      studentId: '',
      studentName: '',
      batchTag: '',
      pinHash: '',
      pinLockEnabled: false,
      baselineDate: yesterdayKey,
      termEndDate: null,
      saturdayRule: 'all',
      roundingMode: 'strict',
      includeDutyAsPresent: true,
      safetyBufferPct: 2,
      theme: 'dark',
      lastBackupAt: null,
      googleSheetUrl: '',
      googleSyncEnabled: true,
      syncPending: false,
      pendingOpsCount: 0,
      lastSyncedAt: null,
      lastSyncError: null,
    },
  };
}
