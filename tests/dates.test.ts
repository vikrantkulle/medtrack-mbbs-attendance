import { describe, expect, it } from 'vitest';
import {
  addDays,
  enumerateDateRange,
  findHolidayForDate,
  getDayOfWeek,
  getNthWeekdayOfMonth,
  getScheduledSlotsForDate,
  isOffSaturday,
  isValidDateKey,
  toLocalDateKey,
} from '../src/domain/dates';
import { createMbbs1stYearTimetable } from '../src/domain/presets';
import type { HolidayEntry } from '../src/domain/types';

describe('dates domain helpers', () => {
  it('formats local date keys without UTC drift near midnight', () => {
    const lateNight = new Date(2026, 10, 30, 0, 15, 0); // 12:15 AM local Nov 30
    expect(toLocalDateKey(lateNight)).toBe('2026-11-30');
    const beforeMidnight = new Date(2026, 10, 30, 23, 59, 59);
    expect(toLocalDateKey(beforeMidnight)).toBe('2026-11-30');
  });

  it('validates real calendar dates and rejects invalid ones', () => {
    expect(isValidDateKey('2026-11-30')).toBe(true);
    expect(isValidDateKey('2024-02-29')).toBe(true); // leap year
    expect(isValidDateKey('2026-02-29')).toBe(false); // non-leap year
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(isValidDateKey('not-a-date')).toBe(false);
  });

  it('adds days across month and year boundaries accurately', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('identifies 2nd and 4th Saturdays for odd-only Saturday rule', () => {
    // Nov 2026: Nov 7 (1st Sat), Nov 14 (2nd Sat), Nov 21 (3rd Sat), Nov 28 (4th Sat)
    expect(getDayOfWeek('2026-11-07')).toBe(6);
    expect(getNthWeekdayOfMonth('2026-11-07')).toBe(1);
    expect(getNthWeekdayOfMonth('2026-11-14')).toBe(2);
    expect(getNthWeekdayOfMonth('2026-11-21')).toBe(3);
    expect(getNthWeekdayOfMonth('2026-11-28')).toBe(4);

    expect(isOffSaturday('2026-11-07', 'odd-only')).toBe(false);
    expect(isOffSaturday('2026-11-14', 'odd-only')).toBe(true);
    expect(isOffSaturday('2026-11-21', 'odd-only')).toBe(false);
    expect(isOffSaturday('2026-11-28', 'odd-only')).toBe(true);

    expect(isOffSaturday('2026-11-14', 'all')).toBe(false);
    expect(isOffSaturday('2026-11-07', 'none')).toBe(true);
  });

  it('excludes holidays and off-Saturdays from scheduled slots', () => {
    const timetable = createMbbs1stYearTimetable();
    const holidays: HolidayEntry[] = [
      { id: 'h1', startDate: '2026-12-24', endDate: '2026-12-26', title: 'Winter Break' },
    ];

    expect(findHolidayForDate('2026-12-25', holidays)?.title).toBe('Winter Break');
    // Dec 25, 2026 is a Friday (normally has classes), must return []
    expect(getScheduledSlotsForDate('2026-12-25', timetable, holidays, 'all')).toEqual([]);
    // Nov 14, 2026 is 2nd Saturday
    expect(getScheduledSlotsForDate('2026-11-14', timetable, [], 'odd-only')).toEqual([]);
    expect(getScheduledSlotsForDate('2026-11-14', timetable, [], 'all').length).toBeGreaterThan(0);
  });

  it('enumerates inclusive date ranges safely', () => {
    expect(enumerateDateRange('2026-11-28', '2026-12-01')).toEqual([
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
    ]);
    expect(enumerateDateRange('2026-12-05', '2026-12-01')).toEqual([]);
  });
});
