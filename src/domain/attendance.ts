import {
  addDays,
  enumerateDateRange,
  getDayOfWeek,
  getScheduledSlotsForDate,
} from './dates';
import type {
  AppSettings,
  AppState,
  BucketStats,
  HolidayEntry,
  LectureBreakdownRow,
  LogEntry,
  RoundingMode,
  SaturdayRule,
  StatusZone,
  SubjectBucket,
  TimetableSlot,
} from './types';

/**
 * Checks whether (attended / conducted) meets targetPct using exact integer cross-multiplication.
 * Avoids IEEE-754 floating point traps (e.g. 0.8 * 35 or 32/40).
 */
export function meetsTarget(
  attended: number,
  conducted: number,
  targetPct: number,
  roundingMode: RoundingMode
): boolean {
  if (conducted <= 0) return true;
  if (roundingMode === 'round-half-up') {
    // Math.round((attended * 100) / conducted) >= targetPct
    return 200 * attended + conducted >= 2 * targetPct * conducted;
  }
  return attended * 100 >= targetPct * conducted;
}

export function calcPct(attended: number, conducted: number): number | null {
  if (conducted <= 0) return null;
  return (attended * 100) / conducted;
}

/**
 * Exact maximum additional missed units (conducted += B, attended += 0) while staying >= targetPct.
 */
export function calcSafeBunks(
  attended: number,
  conducted: number,
  targetPct: number,
  roundingMode: RoundingMode = 'strict'
): number {
  if (conducted <= 0 || targetPct <= 0) return 0;
  if (roundingMode === 'round-half-up') {
    const effTarget = 2 * targetPct - 1;
    const surplus = 200 * attended - effTarget * conducted;
    if (surplus < 0) return 0;
    return Math.floor(surplus / effTarget);
  }
  const surplus = 100 * attended - targetPct * conducted;
  if (surplus < 0) return 0;
  return Math.floor(surplus / targetPct);
}

/**
 * Exact minimum consecutive attended units (conducted += R, attended += R) required to reach targetPct.
 */
export function calcRecoveryClasses(
  attended: number,
  conducted: number,
  targetPct: number,
  roundingMode: RoundingMode = 'strict'
): number {
  if (conducted <= 0) return 0;
  if (meetsTarget(attended, conducted, targetPct, roundingMode)) return 0;
  if (targetPct >= 100) return Number.POSITIVE_INFINITY;

  if (roundingMode === 'round-half-up') {
    const deficit = (2 * targetPct - 1) * conducted - 200 * attended;
    if (deficit <= 0) return 0;
    const denom = 201 - 2 * targetPct;
    return Math.ceil(deficit / denom);
  }

  const deficit = targetPct * conducted - 100 * attended;
  if (deficit <= 0) return 0;
  const denom = 100 - targetPct;
  return Math.ceil(deficit / denom);
}

export function computeBucketTotals(
  bucket: SubjectBucket,
  logs: LogEntry[],
  baselineDate: string,
  includeDutyAsPresent: boolean
): { attended: number; conducted: number; dutyCount: number } {
  let attended = bucket.baselineAttended;
  let conducted = bucket.baselineConducted;
  let dutyCount = bucket.baselineDuty;

  if (includeDutyAsPresent && bucket.baselineDuty > 0) {
    attended += bucket.baselineDuty;
    conducted += bucket.baselineDuty;
  } else if (!includeDutyAsPresent && bucket.baselineDuty > 0) {
    conducted += bucket.baselineDuty;
  }

  for (const log of logs) {
    if (log.bucketId !== bucket.id) continue;
    // Timeline guard: logs on or before baselineDate are already reflected in baseline counts.
    if (log.date <= baselineDate) continue;

    if (log.status === 'present') {
      attended += log.weight;
      conducted += log.weight;
    } else if (log.status === 'absent') {
      conducted += log.weight;
    } else if (log.status === 'duty') {
      dutyCount += log.weight;
      conducted += log.weight;
      if (includeDutyAsPresent) {
        attended += log.weight;
      }
    }
    // 'cancelled' adds +0 attended and +0 conducted.
  }

  return { attended, conducted, dutyCount };
}

export function countRemainingScheduledUnits(
  bucketId: string,
  fromDateExclusive: string,
  termEndDateInclusive: string,
  timetable: TimetableSlot[],
  holidays: HolidayEntry[],
  saturdayRule: SaturdayRule,
  logs: LogEntry[]
): number {
  const startKey = addDays(fromDateExclusive, 1);
  if (startKey > termEndDateInclusive) return 0;

  const days = enumerateDateRange(startKey, termEndDateInclusive, 400);
  const logsByDateSlot = new Map<string, LogEntry>();
  for (const log of logs) {
    if (log.slotId && log.date >= startKey && log.date <= termEndDateInclusive) {
      logsByDateSlot.set(`${log.date}|${log.slotId}`, log);
    }
  }

  let total = 0;
  for (const d of days) {
    const slots = getScheduledSlotsForDate(d, timetable, holidays, saturdayRule);
    for (const slot of slots) {
      if (slot.bucketId !== bucketId) continue;
      const existing = logsByDateSlot.get(`${d}|${slot.id}`);
      if (existing) {
        // Already marked present/absent/cancelled/duty -> not remaining future unlogged units
        continue;
      }
      total += slot.weight;
    }
  }
  return total;
}

export function computeBucketStatsFromCounts(
  bucket: SubjectBucket,
  attended: number,
  conducted: number,
  dutyCount: number,
  settings: AppSettings,
  remainingUnitsToTermEnd: number | null = null,
  singleMissWeight = 1
): BucketStats {
  const pct = calcPct(attended, conducted);
  const meetsOfficialTarget = meetsTarget(
    attended,
    conducted,
    bucket.targetPct,
    settings.roundingMode
  );
  const safeBunks = calcSafeBunks(
    attended,
    conducted,
    bucket.targetPct,
    settings.roundingMode
  );
  const recoveryNeeded = calcRecoveryClasses(
    attended,
    conducted,
    bucket.targetPct,
    settings.roundingMode
  );

  const nextMissPct = calcPct(attended, conducted + singleMissWeight);
  const nextMissDelta =
    pct !== null && nextMissPct !== null ? nextMissPct - pct : null;

  let maxAchievablePct: number | null = null;
  let isRecoveryImpossible = false;

  if (remainingUnitsToTermEnd !== null) {
    const maxAttended = attended + remainingUnitsToTermEnd;
    const maxConducted = conducted + remainingUnitsToTermEnd;
    maxAchievablePct = calcPct(maxAttended, maxConducted);
    if (
      !meetsOfficialTarget &&
      !meetsTarget(maxAttended, maxConducted, bucket.targetPct, settings.roundingMode)
    ) {
      isRecoveryImpossible = true;
    }
  }

  let statusZone: StatusZone = 'safe';
  if (conducted === 0) {
    statusZone = 'empty';
  } else if (isRecoveryImpossible) {
    statusZone = 'critical-impossible';
  } else if (!meetsOfficialTarget) {
    statusZone = 'danger';
  } else if (
    pct !== null &&
    pct < bucket.targetPct + Math.max(0, settings.safetyBufferPct)
  ) {
    statusZone = 'buffer';
  }

  return {
    bucket,
    attended,
    conducted,
    dutyCount,
    pct,
    meetsOfficialTarget,
    statusZone,
    safeBunks,
    recoveryNeeded,
    nextMissPct,
    nextMissDelta,
    remainingUnitsToTermEnd,
    maxAchievablePct,
    isRecoveryImpossible,
  };
}

export function computeAllBucketStats(
  state: AppState,
  todayKey: string
): BucketStats[] {
  return state.buckets.map((bucket) => {
    const { attended, conducted, dutyCount } = computeBucketTotals(
      bucket,
      state.logs,
      state.settings.baselineDate,
      state.settings.includeDutyAsPresent
    );

    const remainingUnitsToTermEnd =
      state.settings.termEndDate && state.settings.termEndDate > todayKey
        ? countRemainingScheduledUnits(
            bucket.id,
            todayKey,
            state.settings.termEndDate,
            state.timetable,
            state.holidays,
            state.settings.saturdayRule,
            state.logs
          )
        : null;

    const defaultWeight =
      state.timetable.find((s) => s.bucketId === bucket.id)?.weight ?? 1;

    return computeBucketStatsFromCounts(
      bucket,
      attended,
      conducted,
      dutyCount,
      state.settings,
      remainingUnitsToTermEnd,
      defaultWeight
    );
  });
}

/**
 * Finds past working days strictly after baselineDate and strictly before todayKey
 * that had scheduled timetable slots but zero recorded logs.
 */
export function getUnmarkedPastDates(
  baselineDate: string,
  todayKey: string,
  timetable: TimetableSlot[],
  holidays: HolidayEntry[],
  saturdayRule: SaturdayRule,
  logs: LogEntry[],
  maxLookbackDays = 90
): string[] {
  const yesterdayKey = addDays(todayKey, -1);
  const earliestAllowed = addDays(todayKey, -maxLookbackDays);
  const afterBaseline = addDays(baselineDate, 1);
  const startKey = afterBaseline > earliestAllowed ? afterBaseline : earliestAllowed;

  if (startKey > yesterdayKey) return [];

  const datesWithAnyLog = new Set<string>();
  for (const log of logs) {
    datesWithAnyLog.add(log.date);
  }

  const allDates = enumerateDateRange(startKey, yesterdayKey, maxLookbackDays + 1);
  const unmarked: string[] = [];

  for (const dateKey of allDates) {
    if (datesWithAnyLog.has(dateKey)) continue;
    const slots = getScheduledSlotsForDate(dateKey, timetable, holidays, saturdayRule);
    if (slots.length > 0) {
      unmarked.push(dateKey);
    }
  }

  return unmarked;
}

export type DayCalendarBadge =
  | 'baseline'
  | 'holiday'
  | 'no-class'
  | 'unmarked'
  | 'all-present'
  | 'partial'
  | 'all-absent'
  | 'cancelled';

export function getDayCalendarBadge(
  dateKey: string,
  todayKey: string,
  state: AppState
): DayCalendarBadge {
  const { settings, timetable, holidays, logs } = state;
  if (dateKey <= settings.baselineDate) return 'baseline';

  const dayLogs = logs.filter((l) => l.date === dateKey);
  const scheduled = getScheduledSlotsForDate(
    dateKey,
    timetable,
    holidays,
    settings.saturdayRule
  );

  if (scheduled.length === 0 && dayLogs.length === 0) {
    // Check whether holiday/off-Saturday or just Sunday/no slots
    const dow = getDayOfWeek(dateKey);
    const hasRegularSlotsIfWorking = timetable.some(
      (s) => s.dayOfWeek === dow
    );
    const isHoliday = holidays.some(
      (h) => dateKey >= h.startDate && dateKey <= h.endDate
    );
    if (isHoliday || hasRegularSlotsIfWorking) return 'holiday';
    return 'no-class';
  }

  if (dayLogs.length === 0) {
    return dateKey < todayKey ? 'unmarked' : 'no-class';
  }

  const activeLogs = dayLogs.filter((l) => l.status !== 'cancelled');
  if (activeLogs.length === 0) return 'cancelled';

  const presentCount = activeLogs.filter(
    (l) =>
      l.status === 'present' ||
      (l.status === 'duty' && settings.includeDutyAsPresent)
  ).length;

  if (presentCount === activeLogs.length) return 'all-present';
  if (presentCount === 0) return 'all-absent';
  return 'partial';
}

/**
 * Aggregates every distinct lecture/practical type (from timetable and logs after baselineDate)
 * for the 1-page KPI PDF report and Excel breakdown.
 */
export function buildLectureBreakdownRows(
  state: AppState
): LectureBreakdownRow[] {
  const bucketMap = new Map(state.buckets.map((b) => [b.id, b]));
  const rowsMap = new Map<string, LectureBreakdownRow>();

  const ensureRow = (
    bucket: SubjectBucket,
    label: string,
    isExtra: boolean
  ): LectureBreakdownRow => {
    const normLabel = label.trim() || `${bucket.subjectName} ${bucket.kind}`;
    const key = `${bucket.id}::${normLabel.toLowerCase()}::${isExtra ? 'extra' : 'reg'}`;
    let row = rowsMap.get(key);
    if (!row) {
      row = {
        key,
        label: normLabel,
        bucketId: bucket.id,
        subjectName: bucket.subjectName,
        shortCode: bucket.shortCode,
        kind: bucket.kind,
        weeklyScheduledUnits: 0,
        presentUnits: 0,
        absentUnits: 0,
        dutyUnits: 0,
        cancelledUnits: 0,
        conductedUnits: 0,
        loggedPct: null,
        isExtra,
      };
      rowsMap.set(key, row);
    }
    return row;
  };

  for (const slot of state.timetable) {
    const bucket = bucketMap.get(slot.bucketId);
    if (!bucket) continue;
    const row = ensureRow(bucket, slot.label, false);
    row.weeklyScheduledUnits += slot.weight;
  }

  for (const log of state.logs) {
    if (log.date <= state.settings.baselineDate) continue;
    const bucket = bucketMap.get(log.bucketId);
    if (!bucket) continue;
    const isExtra = log.slotId === null;
    // If a scheduled slot's label matches an existing timetable row, roll into that row
    const matchingKey = `${bucket.id}::${log.label.trim().toLowerCase()}::reg`;
    const row =
      !isExtra && rowsMap.has(matchingKey)
        ? rowsMap.get(matchingKey)!
        : ensureRow(bucket, log.label, isExtra);

    if (log.status === 'present') {
      row.presentUnits += log.weight;
      row.conductedUnits += log.weight;
    } else if (log.status === 'absent') {
      row.absentUnits += log.weight;
      row.conductedUnits += log.weight;
    } else if (log.status === 'duty') {
      row.dutyUnits += log.weight;
      row.conductedUnits += log.weight;
    } else {
      row.cancelledUnits += log.weight;
    }
  }

  const rows = Array.from(rowsMap.values());
  for (const row of rows) {
    if (row.conductedUnits > 0) {
      const att =
        row.presentUnits +
        (state.settings.includeDutyAsPresent ? row.dutyUnits : 0);
      row.loggedPct = (att * 100) / row.conductedUnits;
    }
  }

  const bucketOrder = new Map(state.buckets.map((b, idx) => [b.id, idx]));
  return rows.sort((a, b) => {
    const bo = (bucketOrder.get(a.bucketId) ?? 99) - (bucketOrder.get(b.bucketId) ?? 99);
    if (bo !== 0) return bo;
    if (a.isExtra !== b.isExtra) return a.isExtra ? 1 : -1;
    return b.weeklyScheduledUnits - a.weeklyScheduledUnits;
  });
}
