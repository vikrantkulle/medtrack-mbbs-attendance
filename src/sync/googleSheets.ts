import {
  DEFAULT_GOOGLE_SHEET_KEY,
  resolveBackendSheetUrl,
} from '../config/backend';
import { computeAllBucketStats } from '../domain/attendance';
import { DAY_NAMES_SHORT } from '../domain/dates';
import {
  computeProfileKey,
  fastDigest,
  hashPin,
} from '../domain/security';
import type { AppState, BucketStats } from '../domain/types';
import { exportStateAsJson, importStateFromJson } from '../storage/db';

export interface GoogleSheetSyncResponse {
  ok: boolean;
  syncedAt?: string;
  summaryCount?: number;
  logsCount?: number;
  error?: string;
}

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname.includes('script.google.com') ||
        parsed.hostname.includes('script.googleusercontent.com'))
    );
  } catch {
    return false;
  }
}

function formatShortStat(stat: BucketStats | undefined): string {
  if (!stat || stat.conducted === 0 || stat.pct === null) return '—';
  return `${stat.pct.toFixed(1)}% (${stat.attended}/${stat.conducted})`;
}

export function buildGoogleSheetSyncPayload(
  state: AppState,
  todayKey: string
) {
  const studentName = state.settings.studentName.trim() || 'Student';
  const batchTag = state.settings.batchTag.trim();
  const pinHash = state.settings.pinHash;
  const studentId =
    state.settings.studentId.trim() || computeProfileKey(studentName, pinHash);
  const stats = computeAllBucketStats(state, todayKey);
  const bucketMap = new Map(state.buckets.map((b) => [b.id, b]));
  const statsMap = new Map(stats.map((s) => [s.bucket.id, s]));
  const syncedLabel = new Date().toLocaleString();

  const sumByKind = (kind: 'theory' | 'practical') => {
    const list = stats.filter((s) => s.bucket.kind === kind);
    const att = list.reduce((a, x) => a + x.attended, 0);
    const cond = list.reduce((a, x) => a + x.conducted, 0);
    return cond > 0 ? `${((att * 100) / cond).toFixed(1)}%` : '—';
  };

  const atRiskCount = stats.filter(
    (s) => s.statusZone === 'danger' || s.statusZone === 'critical-impossible'
  ).length;
  const bufferCount = stats.filter((s) => s.statusZone === 'buffer').length;
  const eligibility =
    atRiskCount > 0
      ? `${atRiskCount} AT RISK`
      : bufferCount > 0
      ? 'BORDERLINE'
      : 'ALL CLEAR';

  const masterRow = [
    studentId,
    studentName,
    batchTag || '—',
    eligibility,
    sumByKind('theory'),
    sumByKind('practical'),
    formatShortStat(statsMap.get('anat-theory')),
    formatShortStat(statsMap.get('anat-prac')),
    formatShortStat(statsMap.get('phys-theory')),
    formatShortStat(statsMap.get('phys-prac')),
    formatShortStat(statsMap.get('bioc-theory')),
    formatShortStat(statsMap.get('bioc-prac')),
    state.logs.length,
    syncedLabel,
  ];

  const summaryRows = stats.map((s) => [
    studentId,
    studentName,
    batchTag,
    s.bucket.subjectName,
    s.bucket.kind === 'theory' ? 'Theory' : 'Practical',
    s.attended,
    s.conducted,
    s.dutyCount,
    s.pct !== null ? `${s.pct.toFixed(2)}%` : 'N/A',
    `${s.bucket.targetPct}%`,
    s.statusZone,
    s.safeBunks,
    Number.isFinite(s.recoveryNeeded) ? s.recoveryNeeded : 'Impossible',
    syncedLabel,
  ]);

  const sortedLogs = state.logs
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  const logRows = sortedLogs.map((log) => {
    const bucket = bucketMap.get(log.bucketId);
    return [
      studentId,
      studentName,
      log.date,
      bucket?.subjectName ?? log.bucketId,
      bucket ? (bucket.kind === 'theory' ? 'Theory' : 'Practical') : '',
      log.label,
      log.weight,
      log.status,
      log.slotId ? 'Scheduled' : 'Extra Class',
    ];
  });

  const scheduleRows = [
    ...state.timetable.map((slot) => {
      const b = bucketMap.get(slot.bucketId);
      return [
        studentId,
        studentName,
        'Timetable',
        `${DAY_NAMES_SHORT[slot.dayOfWeek]} ${slot.startTime}`,
        b ? `${b.subjectName} (${b.kind})` : slot.bucketId,
        slot.label,
        `Weight ${slot.weight}`,
      ];
    }),
    ...state.holidays.map((h) => [
      studentId,
      studentName,
      'Holiday',
      h.startDate === h.endDate ? h.startDate : `${h.startDate} to ${h.endDate}`,
      h.title,
      'College Off',
      '',
    ]),
  ];

  const logsDigest = fastDigest(JSON.stringify(logRows));
  const scheduleDigest = fastDigest(
    JSON.stringify([scheduleRows, state.settings.saturdayRule])
  );

  const cleanSnapshot: AppState = {
    ...state,
    settings: {
      ...state.settings,
      studentId,
      syncPending: false,
      pendingOpsCount: 0,
      lastSyncError: null,
    },
  };

  return {
    action: 'sync',
    clientKey: DEFAULT_GOOGLE_SHEET_KEY,
    studentId,
    profileKey: studentId,
    studentName,
    batchTag,
    pinHash,
    masterRow,
    summaryRows,
    logRows,
    scheduleRows,
    logsDigest,
    scheduleDigest,
    backupStateJson: exportStateAsJson(cleanSnapshot),
    syncedAtClient: new Date().toISOString(),
  };
}

async function postAppsScript(
  url: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  // text/plain avoids CORS OPTIONS preflight (which Apps Script Web Apps do not serve)
  const response = await fetch(url.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ clientKey: DEFAULT_GOOGLE_SHEET_KEY, ...body }),
  });

  if (!response.ok) {
    throw new Error(`Google Sheet HTTP ${response.status}`);
  }
  const text = await response.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('Unexpected response from Google Apps Script URL.');
  }
}

export async function pingGoogleSheetBridge(
  url: string
): Promise<GoogleSheetSyncResponse> {
  if (!isValidAppsScriptUrl(url)) {
    throw new Error(
      'Enter a valid https://script.google.com/macros/s/.../exec URL.'
    );
  }
  const data = await postAppsScript(url, { action: 'ping' });
  if (!data.ok) {
    throw new Error(
      typeof data.error === 'string' ? data.error : 'Ping failed.'
    );
  }
  return {
    ok: true,
    syncedAt: typeof data.syncedAt === 'string' ? data.syncedAt : undefined,
  };
}

export async function syncToGoogleSheet(
  state: AppState,
  todayKey: string
): Promise<GoogleSheetSyncResponse> {
  const url = resolveBackendSheetUrl(state.settings);
  if (!isValidAppsScriptUrl(url)) {
    throw new Error('Google Sheet backend URL is not configured.');
  }
  const payload = buildGoogleSheetSyncPayload(state, todayKey);
  const data = await postAppsScript(url, payload);
  if (!data.ok) {
    throw new Error(
      typeof data.error === 'string' ? data.error : 'Google Sheet sync failed.'
    );
  }
  return {
    ok: true,
    syncedAt: typeof data.syncedAt === 'string' ? data.syncedAt : undefined,
    summaryCount:
      typeof data.summaryCount === 'number' ? data.summaryCount : undefined,
    logsCount: typeof data.logsCount === 'number' ? data.logsCount : undefined,
  };
}

export async function restoreFromGoogleSheet(
  url: string,
  studentName: string,
  pin: string,
  batchTag = ''
): Promise<AppState> {
  if (!isValidAppsScriptUrl(url)) {
    throw new Error('Google Sheet backend URL is not valid.');
  }
  const pinHash = hashPin(studentName, pin);
  const data = await postAppsScript(url, {
    action: 'restore',
    studentName: studentName.trim(),
    pinHash,
    batchTag: batchTag.trim(),
  });

  if (!data.ok || typeof data.backupJson !== 'string') {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Could not restore backup from Google Sheet.'
    );
  }

  const restored = importStateFromJson(data.backupJson);
  return {
    ...restored,
    settings: {
      ...restored.settings,
      googleSheetUrl:
        url.trim() === resolveBackendSheetUrl({ googleSheetUrl: '' })
          ? ''
          : url.trim(),
      syncPending: false,
      pendingOpsCount: 0,
      lastSyncError: null,
    },
  };
}
