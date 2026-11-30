import { describe, expect, it } from 'vitest';
import {
  calcRecoveryClasses,
  calcSafeBunks,
  computeAllBucketStats,
  computeBucketStatsFromCounts,
  getUnmarkedPastDates,
  meetsTarget,
} from '../src/domain/attendance';
import { createDefaultAppState } from '../src/domain/presets';

describe('attendance math & edge cases', () => {
  it('avoids floating point errors on 80% and 75% boundary fractions', () => {
    // Classic repeating-binary fractions for 0.8
    expect(meetsTarget(4, 5, 80, 'strict')).toBe(true);
    expect(meetsTarget(28, 35, 80, 'strict')).toBe(true);
    expect(meetsTarget(36, 45, 80, 'strict')).toBe(true);
    expect(meetsTarget(40, 50, 80, 'strict')).toBe(true);
    expect(meetsTarget(39, 50, 80, 'strict')).toBe(false);

    // 795 / 1000 = 79.5% -> fails strict 80%, passes round-half-up 80%
    expect(meetsTarget(795, 1000, 80, 'strict')).toBe(false);
    expect(meetsTarget(795, 1000, 80, 'round-half-up')).toBe(true);

    // 794 / 1000 = 79.4% -> fails both
    expect(meetsTarget(794, 1000, 80, 'round-half-up')).toBe(false);
  });

  it('handles 0/0 safely without NaN', () => {
    const state = createDefaultAppState('2026-11-30');
    const stats = computeBucketStatsFromCounts(
      state.buckets[0],
      0,
      0,
      0,
      state.settings
    );
    expect(stats.pct).toBeNull();
    expect(stats.statusZone).toBe('empty');
    expect(stats.safeBunks).toBe(0);
    expect(stats.recoveryNeeded).toBe(0);
    expect(stats.meetsOfficialTarget).toBe(true);
  });

  it('computes exact safe bunks & recovery across strict and rounded boundaries', () => {
    const cases: Array<[number, number, number]> = [
      [40, 50, 80],
      [45, 50, 80],
      [39, 50, 80],
      [26, 36, 80], // needs 14 -> (26+14)/(36+14) = 40/50 = 80%
      [11, 15, 75],
      [15, 18, 75],
      [79, 100, 80],
    ];

    for (const mode of ['strict', 'round-half-up'] as const) {
      for (const [a, c, target] of cases) {
        if (meetsTarget(a, c, target, mode)) {
          const b = calcSafeBunks(a, c, target, mode);
          expect(meetsTarget(a, c + b, target, mode)).toBe(true);
          expect(meetsTarget(a, c + b + 1, target, mode)).toBe(false);
        } else {
          const r = calcRecoveryClasses(a, c, target, mode);
          expect(r).toBeGreaterThan(0);
          expect(meetsTarget(a + r, c + r, target, mode)).toBe(true);
          expect(meetsTarget(a + r - 1, c + r - 1, target, mode)).toBe(false);
        }
      }
    }
  });

  it('protects baseline cutoff date from double-counting and respects weights/status', () => {
    const state = createDefaultAppState('2026-11-30');
    state.settings.baselineDate = '2026-11-25';
    const anatTheory = state.buckets[0];
    anatTheory.baselineAttended = 40;
    anatTheory.baselineConducted = 50;

    state.logs = [
      // On baseline date -> MUST NOT be double-counted
      {
        id: 'old-1',
        date: '2026-11-25',
        bucketId: 'anat-theory',
        slotId: 'wed-anat-t1',
        label: 'Histo',
        weight: 1,
        status: 'absent',
        updatedAt: 1,
      },
      // After baseline date: 1 weighted (2h) present, 1 cancelled, 1 duty
      {
        id: 'new-1',
        date: '2026-11-26',
        bucketId: 'anat-theory',
        slotId: 'thu-anat-t1',
        label: 'Gross',
        weight: 2,
        status: 'present',
        updatedAt: 2,
      },
      {
        id: 'new-2',
        date: '2026-11-27',
        bucketId: 'anat-theory',
        slotId: 'fri-anat-t1',
        label: 'Gross',
        weight: 1,
        status: 'cancelled',
        updatedAt: 3,
      },
      {
        id: 'new-3',
        date: '2026-11-28',
        bucketId: 'anat-theory',
        slotId: 'sat-anat-t1',
        label: 'Histo',
        weight: 1,
        status: 'duty',
        updatedAt: 4,
      },
    ];

    // With duty counted as present: attended = 40 + 2 + 1 = 43; conducted = 50 + 2 + 1 = 53
    state.settings.includeDutyAsPresent = true;
    let stats = computeAllBucketStats(state, '2026-11-30');
    expect(stats[0].attended).toBe(43);
    expect(stats[0].conducted).toBe(53);

    // Without duty counted as present: attended = 42; conducted = 53
    state.settings.includeDutyAsPresent = false;
    stats = computeAllBucketStats(state, '2026-11-30');
    expect(stats[0].attended).toBe(42);
    expect(stats[0].conducted).toBe(53);
  });

  it('detects impossible recovery before termEndDate while excluding holidays', () => {
    const state = createDefaultAppState('2026-11-30'); // Monday
    state.settings.baselineDate = '2026-11-29';
    state.settings.termEndDate = '2026-12-06'; // 1 week ahead
    const biocPrac = state.buckets.find((b) => b.id === 'bioc-prac')!;
    // Needs 75%. Currently 5 / 10 = 50% -> needs 10 consecutive practicals!
    // In 1 week (Dec 1..Dec 6), Biochem Prac is only on Wed Dec 2 & Sat Dec 5 = 2 slots.
    // Even if Dec 2 is a holiday -> only 1 left! Max achievable = (5+1)/(10+1) = 6/11 = 54.5%
    biocPrac.baselineAttended = 5;
    biocPrac.baselineConducted = 10;
    state.holidays = [
      { id: 'h1', startDate: '2026-12-02', endDate: '2026-12-02', title: 'Fest' },
    ];

    const stats = computeAllBucketStats(state, '2026-11-30');
    const biocStats = stats.find((s) => s.bucket.id === 'bioc-prac')!;
    expect(biocStats.remainingUnitsToTermEnd).toBe(1);
    expect(biocStats.isRecoveryImpossible).toBe(true);
    expect(biocStats.statusZone).toBe('critical-impossible');
    expect(biocStats.maxAchievablePct).toBeCloseTo((6 * 100) / 11, 2);
  });

  it('identifies unmarked past working days while skipping Sundays, holidays & off-Saturdays', () => {
    const state = createDefaultAppState('2026-11-30'); // Monday Nov 30
    state.settings.baselineDate = '2026-11-24'; // Tue Nov 24
    state.settings.saturdayRule = 'odd-only'; // Nov 28 is 4th Sat -> OFF!
    // Dates between Nov 25 and Nov 29:
    // Nov 25 (Wed - working), Nov 26 (Thu - holiday), Nov 27 (Fri - logged), Nov 28 (4th Sat - off), Nov 29 (Sun - off)
    state.holidays = [
      { id: 'h1', startDate: '2026-11-26', endDate: '2026-11-26', title: 'College Day' },
    ];
    state.logs = [
      {
        id: 'l1',
        date: '2026-11-27',
        bucketId: 'anat-theory',
        slotId: 'fri-anat-t1',
        label: 'Gross',
        weight: 1,
        status: 'present',
        updatedAt: 1,
      },
    ];

    const unmarked = getUnmarkedPastDates(
      state.settings.baselineDate,
      '2026-11-30',
      state.timetable,
      state.holidays,
      state.settings.saturdayRule,
      state.logs
    );
    expect(unmarked).toEqual(['2026-11-25']);
  });

  it('counts ad-hoc extra classes logged on a Sunday or declared holiday', () => {
    const state = createDefaultAppState('2026-11-30');
    state.settings.baselineDate = '2026-11-28';
    state.holidays = [
      { id: 'h1', startDate: '2026-11-29', endDate: '2026-11-29', title: 'Sunday' },
    ];
    state.logs = [
      {
        id: 'extra-1',
        date: '2026-11-29',
        bucketId: 'bioc-theory',
        slotId: null,
        label: 'Sunday Revision',
        weight: 1,
        status: 'present',
        updatedAt: 100,
      },
    ];
    const stats = computeAllBucketStats(state, '2026-11-30');
    const biocTheory = stats.find((s) => s.bucket.id === 'bioc-theory')!;
    expect(biocTheory.attended).toBe(1);
    expect(biocTheory.conducted).toBe(1);
    expect(biocTheory.pct).toBe(100);
  });
});
