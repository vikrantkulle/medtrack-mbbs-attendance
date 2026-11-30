import { openDB, type IDBPDatabase } from 'idb';
import { isValidDateKey } from '../domain/dates';
import { createDefaultAppState } from '../domain/presets';
import { computeProfileKey } from '../domain/security';
import {
  APP_SCHEMA_VERSION,
  type AppState,
  type AttendanceStatus,
  type HolidayEntry,
  type LogEntry,
  type SubjectBucket,
  type TimetableSlot,
} from '../domain/types';

const DB_NAME = 'medtrack-db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const STATE_KEY = 'primary';
const LS_BACKUP_KEY = 'medtrack_fallback_state_v1';

const VALID_STATUSES = new Set<AttendanceStatus>([
  'present',
  'absent',
  'cancelled',
  'duty',
]);

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      },
    });
  }
  return dbPromise;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Non-fatal in private tabs or unsupported browsers
  }
  return false;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function validateBucket(raw: unknown): raw is SubjectBucket {
  if (!isObject(raw)) return false;
  if (typeof raw.id !== 'string' || !raw.id) return false;
  if (typeof raw.subjectName !== 'string' || !raw.subjectName) return false;
  if (typeof raw.shortCode !== 'string' || !raw.shortCode) return false;
  if (raw.kind !== 'theory' && raw.kind !== 'practical') return false;
  if (typeof raw.targetPct !== 'number' || raw.targetPct < 1 || raw.targetPct > 100) {
    return false;
  }
  if (typeof raw.baselineAttended !== 'number' || raw.baselineAttended < 0) return false;
  if (typeof raw.baselineConducted !== 'number' || raw.baselineConducted < 0) return false;
  if (raw.baselineAttended > raw.baselineConducted) return false;
  if (typeof raw.baselineDuty !== 'number' || raw.baselineDuty < 0) return false;
  return true;
}

function validateSlot(raw: unknown, bucketIds: Set<string>): raw is TimetableSlot {
  if (!isObject(raw)) return false;
  if (typeof raw.id !== 'string' || !raw.id) return false;
  if (
    typeof raw.dayOfWeek !== 'number' ||
    !Number.isInteger(raw.dayOfWeek) ||
    raw.dayOfWeek < 0 ||
    raw.dayOfWeek > 6
  ) {
    return false;
  }
  if (typeof raw.bucketId !== 'string' || !bucketIds.has(raw.bucketId)) return false;
  if (typeof raw.label !== 'string') return false;
  if (typeof raw.startTime !== 'string') return false;
  if (
    typeof raw.weight !== 'number' ||
    !Number.isInteger(raw.weight) ||
    raw.weight < 1 ||
    raw.weight > 12
  ) {
    return false;
  }
  return true;
}

function validateHoliday(raw: unknown): raw is HolidayEntry {
  if (!isObject(raw)) return false;
  if (typeof raw.id !== 'string' || !raw.id) return false;
  if (typeof raw.startDate !== 'string' || !isValidDateKey(raw.startDate)) return false;
  if (typeof raw.endDate !== 'string' || !isValidDateKey(raw.endDate)) return false;
  if (raw.startDate > raw.endDate) return false;
  if (typeof raw.title !== 'string') return false;
  return true;
}

function validateLog(raw: unknown, bucketIds: Set<string>): raw is LogEntry {
  if (!isObject(raw)) return false;
  if (typeof raw.id !== 'string' || !raw.id) return false;
  if (typeof raw.date !== 'string' || !isValidDateKey(raw.date)) return false;
  if (typeof raw.bucketId !== 'string' || !bucketIds.has(raw.bucketId)) return false;
  if (raw.slotId !== null && typeof raw.slotId !== 'string') return false;
  if (typeof raw.label !== 'string') return false;
  if (typeof raw.weight !== 'number' || !Number.isInteger(raw.weight) || raw.weight < 1) {
    return false;
  }
  if (
    typeof raw.status !== 'string' ||
    !VALID_STATUSES.has(raw.status as AttendanceStatus)
  ) {
    return false;
  }
  if (typeof raw.updatedAt !== 'number') return false;
  return true;
}

/**
 * Validates and parses untrusted AppState JSON (from storage or user backup restore).
 * Throws a human-readable Error on invalid/corrupt payloads.
 */
export function parseAndValidateAppState(raw: unknown): AppState {
  if (!isObject(raw)) {
    throw new Error('Backup file is not a valid JSON object.');
  }
  if (!Array.isArray(raw.buckets) || raw.buckets.length === 0) {
    throw new Error('Backup contains no subject buckets.');
  }
  for (const b of raw.buckets) {
    if (!validateBucket(b)) {
      throw new Error('Backup contains an invalid subject bucket or baseline count (attended > held).');
    }
  }
  const bucketIds = new Set(raw.buckets.map((b) => b.id));

  if (!Array.isArray(raw.timetable)) {
    throw new Error('Backup is missing timetable data.');
  }
  for (const s of raw.timetable) {
    if (!validateSlot(s, bucketIds)) {
      throw new Error('Backup contains an invalid timetable slot.');
    }
  }

  const holidays = Array.isArray(raw.holidays) ? raw.holidays : [];
  for (const h of holidays) {
    if (!validateHoliday(h)) {
      throw new Error('Backup contains an invalid holiday date range.');
    }
  }

  if (!Array.isArray(raw.logs)) {
    throw new Error('Backup is missing attendance logs.');
  }
  for (const l of raw.logs) {
    if (!validateLog(l, bucketIds)) {
      throw new Error('Backup contains a malformed attendance log entry.');
    }
  }

  if (!isObject(raw.settings)) {
    throw new Error('Backup is missing settings.');
  }
  const s = raw.settings;
  if (typeof s.baselineDate !== 'string' || !isValidDateKey(s.baselineDate)) {
    throw new Error('Backup contains an invalid baseline cutoff date.');
  }
  if (
    s.termEndDate !== null &&
    s.termEndDate !== undefined &&
    (typeof s.termEndDate !== 'string' || !isValidDateKey(s.termEndDate))
  ) {
    throw new Error('Backup contains an invalid term end date.');
  }

  return {
    schemaVersion:
      typeof raw.schemaVersion === 'number' ? raw.schemaVersion : APP_SCHEMA_VERSION,
    buckets: raw.buckets,
    timetable: raw.timetable,
    holidays,
    logs: raw.logs,
    settings: {
      onboardingComplete: Boolean(s.onboardingComplete),
      studentId:
        typeof s.studentId === 'string' && s.studentId
          ? s.studentId
          : typeof s.studentName === 'string' && s.studentName
          ? computeProfileKey(
              s.studentName,
              typeof s.pinHash === 'string' ? s.pinHash : ''
            )
          : '',
      studentName: typeof s.studentName === 'string' ? s.studentName : '',
      batchTag: typeof s.batchTag === 'string' ? s.batchTag : '',
      pinHash: typeof s.pinHash === 'string' ? s.pinHash : '',
      pinLockEnabled: Boolean(s.pinLockEnabled),
      baselineDate: s.baselineDate,
      termEndDate: typeof s.termEndDate === 'string' ? s.termEndDate : null,
      saturdayRule:
        s.saturdayRule === 'odd-only' || s.saturdayRule === 'none'
          ? s.saturdayRule
          : 'all',
      roundingMode:
        s.roundingMode === 'round-half-up' ? 'round-half-up' : 'strict',
      includeDutyAsPresent:
        typeof s.includeDutyAsPresent === 'boolean' ? s.includeDutyAsPresent : true,
      safetyBufferPct:
        typeof s.safetyBufferPct === 'number' && s.safetyBufferPct >= 0
          ? s.safetyBufferPct
          : 2,
      theme:
        s.theme === 'light' || s.theme === 'system' ? s.theme : 'dark',
      lastBackupAt: typeof s.lastBackupAt === 'number' ? s.lastBackupAt : null,
      googleSheetUrl:
        typeof s.googleSheetUrl === 'string' ? s.googleSheetUrl : '',
      googleSyncEnabled:
        typeof s.googleSyncEnabled === 'boolean' ? s.googleSyncEnabled : true,
      syncPending: Boolean(s.syncPending),
      pendingOpsCount:
        typeof s.pendingOpsCount === 'number' && s.pendingOpsCount >= 0
          ? s.pendingOpsCount
          : 0,
      lastSyncedAt: typeof s.lastSyncedAt === 'number' ? s.lastSyncedAt : null,
      lastSyncError:
        typeof s.lastSyncError === 'string' ? s.lastSyncError : null,
    },
  };
}

export async function loadAppState(): Promise<AppState> {
  try {
    const db = await getDb();
    const stored = await db.get(STORE_NAME, STATE_KEY);
    if (stored) {
      return parseAndValidateAppState(stored);
    }
  } catch {
    // Fallback to localStorage mirror if IndexedDB is temporarily unavailable
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LS_BACKUP_KEY);
      if (raw) {
        return parseAndValidateAppState(JSON.parse(raw));
      }
    }
  } catch {
    // Ignore corrupt local fallback and initialize clean default state
  }

  return createDefaultAppState();
}

export async function saveAppState(state: AppState): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(state));
    }
  } catch {
    // Quota error or restricted storage
  }

  try {
    const db = await getDb();
    await db.put(STORE_NAME, state, STATE_KEY);
  } catch {
    // IndexedDB unavailable in non-browser/test environments without IDB shim
  }
}

export async function clearAllStorage(): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(LS_BACKUP_KEY);
    }
  } catch {
    // ignore
  }
  try {
    const db = await getDb();
    await db.delete(STORE_NAME, STATE_KEY);
  } catch {
    // ignore
  }
}

export function exportStateAsJson(state: AppState): string {
  return JSON.stringify(
    {
      ...state,
      exportedAt: new Date().toISOString(),
    },
    null,
    2
  );
}

export function importStateFromJson(jsonText: string): AppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }
  return parseAndValidateAppState(parsed);
}

export function exportSummaryAsCsv(
  rows: Array<{
    subject: string;
    type: string;
    attended: number;
    conducted: number;
    pct: number | null;
    targetPct: number;
    safeBunks: number;
    recoveryNeeded: number;
  }>
): string {
  const header = [
    'Subject',
    'Component',
    'Attended',
    'Conducted',
    'Percentage',
    'Target %',
    'Safe Bunks',
    'Classes Needed',
  ].join(',');

  const lines = rows.map((r) =>
    [
      `"${r.subject.replaceAll('"', '""')}"`,
      r.type,
      r.attended,
      r.conducted,
      r.pct !== null ? r.pct.toFixed(2) : 'N/A',
      r.targetPct,
      r.safeBunks,
      Number.isFinite(r.recoveryNeeded) ? r.recoveryNeeded : 'Impossible',
    ].join(',')
  );
  return [header, ...lines].join('\n');
}
