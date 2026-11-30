export const APP_SCHEMA_VERSION = 1;

export type BucketKind = 'theory' | 'practical';
export type AttendanceStatus = 'present' | 'absent' | 'cancelled' | 'duty';
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sun ... 6 = Sat
export type SaturdayRule = 'all' | 'odd-only' | 'none';
export type RoundingMode = 'strict' | 'round-half-up';
export type ThemePreference = 'dark' | 'light' | 'system';

export type StatusZone =
  | 'empty'
  | 'safe'
  | 'buffer'
  | 'danger'
  | 'critical-impossible';

export type BucketAccent =
  | 'teal'
  | 'cyan'
  | 'indigo'
  | 'violet'
  | 'amber'
  | 'orange'
  | 'emerald'
  | 'rose';

export interface SubjectBucket {
  id: string;
  subjectName: string;
  shortCode: string;
  kind: BucketKind;
  targetPct: number;
  color: BucketAccent;
  baselineAttended: number;
  baselineConducted: number;
  baselineDuty: number;
}

export interface TimetableSlot {
  id: string;
  dayOfWeek: DayOfWeek;
  bucketId: string;
  label: string;
  startTime: string;
  weight: number;
}

export interface HolidayEntry {
  id: string;
  startDate: string;
  endDate: string;
  title: string;
}

export interface LogEntry {
  id: string;
  date: string;
  bucketId: string;
  slotId: string | null;
  label: string;
  weight: number;
  status: AttendanceStatus;
  updatedAt: number;
}

export interface AppSettings {
  onboardingComplete: boolean;
  studentId: string;
  studentName: string;
  batchTag: string;
  pinHash: string;
  pinLockEnabled: boolean;
  baselineDate: string;
  termEndDate: string | null;
  saturdayRule: SaturdayRule;
  roundingMode: RoundingMode;
  includeDutyAsPresent: boolean;
  safetyBufferPct: number;
  theme: ThemePreference;
  lastBackupAt: number | null;
  googleSheetUrl: string;
  googleSyncEnabled: boolean;
  syncPending: boolean;
  pendingOpsCount: number;
  lastSyncedAt: number | null;
  lastSyncError: string | null;
}

export interface LectureBreakdownRow {
  key: string;
  label: string;
  bucketId: string;
  subjectName: string;
  shortCode: string;
  kind: BucketKind;
  weeklyScheduledUnits: number;
  presentUnits: number;
  absentUnits: number;
  dutyUnits: number;
  cancelledUnits: number;
  conductedUnits: number;
  loggedPct: number | null;
  isExtra: boolean;
}

export interface AppState {
  schemaVersion: number;
  buckets: SubjectBucket[];
  timetable: TimetableSlot[];
  holidays: HolidayEntry[];
  logs: LogEntry[];
  settings: AppSettings;
}

export interface BucketStats {
  bucket: SubjectBucket;
  attended: number;
  conducted: number;
  dutyCount: number;
  pct: number | null;
  meetsOfficialTarget: boolean;
  statusZone: StatusZone;
  safeBunks: number;
  recoveryNeeded: number;
  nextMissPct: number | null;
  nextMissDelta: number | null;
  remainingUnitsToTermEnd: number | null;
  maxAchievablePct: number | null;
  isRecoveryImpossible: boolean;
}

export interface SimulatedSession {
  key: string; // `${date}|${slotId}`
  date: string;
  slot: TimetableSlot;
  bucket: SubjectBucket;
  alreadyLoggedStatus: AttendanceStatus | null;
}

export interface LeaveBucketComparison {
  bucket: SubjectBucket;
  before: BucketStats;
  after: BucketStats;
  simulatedAddedConducted: number;
  simulatedAddedAttended: number;
  deltaPct: number | null;
  crossesBelowTarget: boolean;
}

export interface LeaveSimulationResult {
  startDate: string;
  endDate: string;
  totalCalendarDays: number;
  workingDaysCount: number;
  holidayDaysSkipped: number;
  sessions: SimulatedSession[];
  comparisons: LeaveBucketComparison[];
  verdict: 'safe' | 'tight' | 'detention-risk';
}

export interface ConsecutiveDaysOffResult {
  safeWorkingDays: number;
  calendarSpanDays: number;
  lastSafeDate: string | null;
  alreadyInDangerBuckets: SubjectBucket[];
  bottleneck: {
    date: string;
    bucket: SubjectBucket;
    projectedPct: number;
  } | null;
}
