import { describe, expect, it } from 'vitest';
import { createDefaultAppState } from '../src/domain/presets';
import {
  calcConsecutiveFullDaysOff,
  simulateLeaveRange,
} from '../src/domain/simulator';

describe('leave simulator & consecutive full days off', () => {
  it('skips holidays and Sundays during multi-day leave simulation', () => {
    const state = createDefaultAppState('2026-11-30');
    state.settings.baselineDate = '2026-11-29';
    for (const b of state.buckets) {
      b.baselineAttended = 85;
      b.baselineConducted = 100;
    }
    // Dec 2 (Wed) is a holiday; Dec 6 (Sun) has no classes.
    // Range: Dec 1 (Tue) to Dec 6 (Sun) = 6 calendar days: Tue, Thu, Fri, Sat working = 4 working days; 2 off-days (Wed holiday + Sun)
    state.holidays = [
      { id: 'h1', startDate: '2026-12-02', endDate: '2026-12-02', title: 'Break' },
    ];

    const sim = simulateLeaveRange(state, '2026-12-01', '2026-12-06', '2026-11-30');
    expect(sim.totalCalendarDays).toBe(6);
    expect(sim.workingDaysCount).toBe(4);
    // Dec 2 is holiday; Dec 6 (Sun) is not a holiday/off-Sat -> wait: getOffDayReason only flags holidays & off-Saturdays!
    expect(sim.holidayDaysSkipped).toBe(1);

    // Biochem Prac normally happens Wed & Sat. Since Wed Dec 2 is a holiday, only Sat Dec 5 is skipped (+1)!
    const biocPracComp = sim.comparisons.find((c) => c.bucket.id === 'bioc-prac')!;
    expect(biocPracComp.simulatedAddedConducted).toBe(1);
    expect(biocPracComp.after.attended).toBe(85);
    expect(biocPracComp.after.conducted).toBe(101);
  });

  it('supports per-class overrides inside leave range to rescue a bottleneck subject', () => {
    const state = createDefaultAppState('2026-11-30');
    state.settings.baselineDate = '2026-11-29';
    for (const b of state.buckets) {
      b.baselineAttended = 90;
      b.baselineConducted = 100;
    }
    // Put Biochem Practical right on the 75% edge: 15 / 20 = 75.0%
    const biocPrac = state.buckets.find((b) => b.id === 'bioc-prac')!;
    biocPrac.baselineAttended = 15;
    biocPrac.baselineConducted = 20;

    // Simulate Tue Dec 1 - Thu Dec 3 (includes Wed Dec 2 Biochem Prac!)
    const riskSim = simulateLeaveRange(state, '2026-12-01', '2026-12-03', '2026-11-30');
    expect(riskSim.verdict).toBe('detention-risk');
    const bpRisk = riskSim.comparisons.find((c) => c.bucket.id === 'bioc-prac')!;
    expect(bpRisk.crossesBelowTarget).toBe(true); // 15/21 = 71.4%

    // Override: attend ONLY Wed Dec 2 Biochem Prac! (16/21 = 76.19%, inside +2% safety buffer -> 'tight', no longer detention-risk)
    const attendOnlyLab = new Set(['2026-12-02|wed-bioc-p1']);
    const safeSim = simulateLeaveRange(
      state,
      '2026-12-01',
      '2026-12-03',
      '2026-11-30',
      attendOnlyLab
    );
    expect(safeSim.verdict).toBe('tight');
    const bpSafe = safeSim.comparisons.find((c) => c.bucket.id === 'bioc-prac')!;
    expect(bpSafe.after.attended).toBe(16);
    expect(bpSafe.after.conducted).toBe(21);
    expect(bpSafe.after.meetsOfficialTarget).toBe(true);

    // With buffer 0, 76.19% is strictly 'safe'
    state.settings.safetyBufferPct = 0;
    const strictlySafe = simulateLeaveRange(
      state,
      '2026-12-01',
      '2026-12-03',
      '2026-11-30',
      attendOnlyLab
    );
    expect(strictlySafe.verdict).toBe('safe');
  });

  it('calculates consecutive full working days off and identifies the exact bottleneck day', () => {
    const state = createDefaultAppState('2026-11-30'); // Mon Nov 30
    state.settings.baselineDate = '2026-11-29';
    for (const b of state.buckets) {
      b.baselineAttended = 90;
      b.baselineConducted = 100;
    }
    // Physio Prac: 16 / 20 = 80% -> can survive 1 miss (16/21 = 76.2%), breaks on 2nd miss (16/22 = 72.7% < 75%)
    // Physio Prac occurs on Tue (Dec 1) and Fri (Dec 4).
    const physPrac = state.buckets.find((b) => b.id === 'phys-prac')!;
    physPrac.baselineAttended = 16;
    physPrac.baselineConducted = 20;

    // Mon Nov 30 (safe), Tue Dec 1 (1st Physio Prac - safe), Wed Dec 2 (safe), Thu Dec 3 (safe), Fri Dec 4 (2nd Physio Prac - BREAKS!)
    const res = calcConsecutiveFullDaysOff(state, '2026-11-30');
    expect(res.safeWorkingDays).toBe(4); // Mon, Tue, Wed, Thu
    expect(res.lastSafeDate).toBe('2026-12-03');
    expect(res.bottleneck?.date).toBe('2026-12-04');
    expect(res.bottleneck?.bucket.id).toBe('phys-prac');
    expect(res.bottleneck?.projectedPct).toBeCloseTo((16 * 100) / 22, 2);
  });
});
