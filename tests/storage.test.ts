import { describe, expect, it } from 'vitest';
import {
  createDefaultAppState,
  estimateBaselineFromPercentage,
} from '../src/domain/presets';
import { exportStateAsJson, importStateFromJson } from '../src/storage/db';

describe('storage backup & validation', () => {
  it('round-trips a valid AppState cleanly through JSON export and import', () => {
    const state = createDefaultAppState('2026-11-30');
    state.settings.onboardingComplete = true;
    state.buckets[0].baselineAttended = 44;
    state.buckets[0].baselineConducted = 55;
    state.holidays.push({
      id: 'h1',
      startDate: '2026-12-25',
      endDate: '2026-12-26',
      title: 'Winter Break',
    });
    state.logs.push({
      id: 'log-1',
      date: '2026-11-30',
      bucketId: 'anat-theory',
      slotId: 'mon-anat-t1',
      label: 'Gross Anatomy Lec',
      weight: 1,
      status: 'present',
      updatedAt: 1700000000000,
    });

    const json = exportStateAsJson(state);
    const restored = importStateFromJson(json);

    expect(restored.settings.onboardingComplete).toBe(true);
    expect(restored.buckets[0].baselineAttended).toBe(44);
    expect(restored.holidays).toHaveLength(1);
    expect(restored.logs).toHaveLength(1);
  });

  it('rejects corrupt backups where attended > conducted or dates are invalid', () => {
    const state = createDefaultAppState('2026-11-30');
    state.buckets[0].baselineAttended = 60;
    state.buckets[0].baselineConducted = 50; // impossible!

    expect(() => importStateFromJson(JSON.stringify(state))).toThrow(
      /attended > held/i
    );

    const badHoliday = createDefaultAppState('2026-11-30');
    badHoliday.holidays.push({
      id: 'h-bad',
      startDate: '2026-12-28',
      endDate: '2026-12-20',
      title: 'Reversed',
    });
    expect(() => importStateFromJson(JSON.stringify(badHoliday))).toThrow(
      /holiday/i
    );
  });

  it('clamps baseline estimation safely between 0 and conducted', () => {
    expect(estimateBaselineFromPercentage(7, 10, 80)).toEqual({
      conducted: 70,
      attended: 56,
    });
    expect(estimateBaselineFromPercentage(2, 10, 120)).toEqual({
      conducted: 20,
      attended: 20,
    });
    expect(estimateBaselineFromPercentage(0, 10, 80)).toEqual({
      conducted: 0,
      attended: 0,
    });
  });
});
