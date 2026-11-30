import {
  computeBucketStatsFromCounts,
  computeBucketTotals,
  meetsTarget,
} from './attendance';
import {
  addDays,
  enumerateDateRange,
  getOffDayReason,
  getScheduledSlotsForDate,
} from './dates';
import type {
  AppState,
  ConsecutiveDaysOffResult,
  LeaveBucketComparison,
  LeaveSimulationResult,
  SimulatedSession,
  SubjectBucket,
} from './types';

/**
 * Simulates taking leave over [startDate, endDate] inclusive.
 * - Automatically excludes holidays and off-Saturdays.
 * - Respects any already-logged classes inside the range (unless not yet logged).
 * - Allows per-session overrides via `attendSessionKeys` (`${date}|${slotId}`) to preview
 *   attending specific high-impact classes (e.g., Biochemistry Practical) during a break.
 */
export function simulateLeaveRange(
  state: AppState,
  startDate: string,
  endDate: string,
  todayKey: string,
  attendSessionKeys: Set<string> = new Set()
): LeaveSimulationResult {
  const allDates = enumerateDateRange(startDate, endDate, 180);
  const bucketMap = new Map(state.buckets.map((b) => [b.id, b]));
  const logsByDateSlot = new Map(
    state.logs
      .filter((l) => l.slotId !== null)
      .map((l) => [`${l.date}|${l.slotId}`, l])
  );

  let workingDaysCount = 0;
  let holidayDaysSkipped = 0;
  const sessions: SimulatedSession[] = [];

  for (const dateKey of allDates) {
    const offReason = getOffDayReason(
      dateKey,
      state.holidays,
      state.settings.saturdayRule
    );
    if (offReason) {
      holidayDaysSkipped++;
      continue;
    }

    const slots = getScheduledSlotsForDate(
      dateKey,
      state.timetable,
      state.holidays,
      state.settings.saturdayRule
    );

    if (slots.length > 0) {
      workingDaysCount++;
    }

    for (const slot of slots) {
      const bucket = bucketMap.get(slot.bucketId);
      if (!bucket) continue;
      const key = `${dateKey}|${slot.id}`;
      const existing = logsByDateSlot.get(key);
      sessions.push({
        key,
        date: dateKey,
        slot,
        bucket,
        alreadyLoggedStatus: existing ? existing.status : null,
      });
    }
  }

  // Aggregate simulated delta per bucket
  const addedAttended = new Map<string, number>();
  const addedConducted = new Map<string, number>();

  for (const session of sessions) {
    // Do not double-count dates <= baselineDate or already-logged non-pending entries
    if (session.date <= state.settings.baselineDate) continue;

    if (session.alreadyLoggedStatus !== null) {
      // Already accounted for in current totals unless user explicitly toggles override
      continue;
    }

    const willAttend = attendSessionKeys.has(session.key);
    const prevCond = addedConducted.get(session.bucket.id) ?? 0;
    addedConducted.set(session.bucket.id, prevCond + session.slot.weight);

    if (willAttend) {
      const prevAtt = addedAttended.get(session.bucket.id) ?? 0;
      addedAttended.set(session.bucket.id, prevAtt + session.slot.weight);
    }
  }

  const comparisons: LeaveBucketComparison[] = state.buckets.map((bucket) => {
    const totals = computeBucketTotals(
      bucket,
      state.logs,
      state.settings.baselineDate,
      state.settings.includeDutyAsPresent
    );

    const before = computeBucketStatsFromCounts(
      bucket,
      totals.attended,
      totals.conducted,
      totals.dutyCount,
      state.settings,
      null,
      state.timetable.find((s) => s.bucketId === bucket.id)?.weight ?? 1
    );

    const addAtt = addedAttended.get(bucket.id) ?? 0;
    const addCond = addedConducted.get(bucket.id) ?? 0;

    const after = computeBucketStatsFromCounts(
      bucket,
      totals.attended + addAtt,
      totals.conducted + addCond,
      totals.dutyCount,
      state.settings,
      null,
      state.timetable.find((s) => s.bucketId === bucket.id)?.weight ?? 1
    );

    const deltaPct =
      before.pct !== null && after.pct !== null ? after.pct - before.pct : null;

    const crossesBelowTarget =
      before.meetsOfficialTarget && !after.meetsOfficialTarget;

    return {
      bucket,
      before,
      after,
      simulatedAddedConducted: addCond,
      simulatedAddedAttended: addAtt,
      deltaPct,
      crossesBelowTarget,
    };
  });

  // Ignore todayKey unused warning if not needed directly (reserved for future clamping)
  void todayKey;

  const anyDanger = comparisons.some((c) => !c.after.meetsOfficialTarget);
  const anyTight = comparisons.some((c) => c.after.statusZone === 'buffer');

  const verdict: LeaveSimulationResult['verdict'] = anyDanger
    ? 'detention-risk'
    : anyTight
    ? 'tight'
    : 'safe';

  return {
    startDate,
    endDate,
    totalCalendarDays: allDates.length,
    workingDaysCount,
    holidayDaysSkipped,
    sessions,
    comparisons,
    verdict,
  };
}

/**
 * Computes how many consecutive working days a student can take off starting at `startFromDate`
 * without ANY subject bucket falling below its official threshold.
 * Automatically leaps over Sundays, declared holidays, and off-Saturdays.
 */
export function calcConsecutiveFullDaysOff(
  state: AppState,
  startFromDate: string,
  maxSearchDays = 60
): ConsecutiveDaysOffResult {
  const bucketMap = new Map(state.buckets.map((b) => [b.id, b]));
  const runningAttended = new Map<string, number>();
  const runningConducted = new Map<string, number>();
  const alreadyInDangerBuckets: SubjectBucket[] = [];

  for (const bucket of state.buckets) {
    const totals = computeBucketTotals(
      bucket,
      state.logs,
      state.settings.baselineDate,
      state.settings.includeDutyAsPresent
    );
    runningAttended.set(bucket.id, totals.attended);
    runningConducted.set(bucket.id, totals.conducted);

    if (
      totals.conducted > 0 &&
      !meetsTarget(
        totals.attended,
        totals.conducted,
        bucket.targetPct,
        state.settings.roundingMode
      )
    ) {
      alreadyInDangerBuckets.push(bucket);
    }
  }

  if (alreadyInDangerBuckets.length > 0) {
    return {
      safeWorkingDays: 0,
      calendarSpanDays: 0,
      lastSafeDate: null,
      alreadyInDangerBuckets,
      bottleneck: null,
    };
  }

  const logsByDateSlot = new Map(
    state.logs
      .filter((l) => l.slotId !== null)
      .map((l) => [`${l.date}|${l.slotId}`, l])
  );

  let safeWorkingDays = 0;
  let lastSafeDate: string | null = null;
  let calendarSpanDays = 0;

  for (let offset = 0; offset < maxSearchDays; offset++) {
    const dateKey = addDays(startFromDate, offset);
    if (dateKey <= state.settings.baselineDate) continue;

    const slots = getScheduledSlotsForDate(
      dateKey,
      state.timetable,
      state.holidays,
      state.settings.saturdayRule
    );
    if (slots.length === 0) continue; // Skip Sundays, holidays, off-Saturdays

    // Tentatively skip all unlogged slots on this working day
    const dayAdditions = new Map<string, number>();
    for (const slot of slots) {
      const existing = logsByDateSlot.get(`${dateKey}|${slot.id}`);
      if (existing) continue;
      dayAdditions.set(
        slot.bucketId,
        (dayAdditions.get(slot.bucketId) ?? 0) + slot.weight
      );
    }
    if (dayAdditions.size === 0) continue; // Day already fully logged

    let dayBottleneck: ConsecutiveDaysOffResult['bottleneck'] = null;

    for (const [bucketId, addWeight] of dayAdditions.entries()) {
      const bucket = bucketMap.get(bucketId);
      if (!bucket) continue;
      const att = runningAttended.get(bucketId) ?? 0;
      const nextCond = (runningConducted.get(bucketId) ?? 0) + addWeight;

      if (
        !meetsTarget(att, nextCond, bucket.targetPct, state.settings.roundingMode)
      ) {
        const projectedPct = (att * 100) / nextCond;
        if (!dayBottleneck || projectedPct < dayBottleneck.projectedPct) {
          dayBottleneck = { date: dateKey, bucket, projectedPct };
        }
      }
    }

    if (dayBottleneck) {
      return {
        safeWorkingDays,
        calendarSpanDays,
        lastSafeDate,
        alreadyInDangerBuckets: [],
        bottleneck: dayBottleneck,
      };
    }

    // Commit this day as safely skippable
    for (const [bucketId, addWeight] of dayAdditions.entries()) {
      runningConducted.set(
        bucketId,
        (runningConducted.get(bucketId) ?? 0) + addWeight
      );
    }
    safeWorkingDays++;
    lastSafeDate = dateKey;
    calendarSpanDays = offset + 1;
  }

  return {
    safeWorkingDays,
    calendarSpanDays,
    lastSafeDate,
    alreadyInDangerBuckets: [],
    bottleneck: null,
  };
}
