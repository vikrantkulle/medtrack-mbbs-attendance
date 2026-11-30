import type { DayOfWeek, HolidayEntry, SaturdayRule, TimetableSlot } from './types';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Formats a Date into a strictly local YYYY-MM-DD calendar key.
 * Never uses `.toISOString()` to avoid UTC midnight shift bugs (e.g. IST +05:30).
 */
export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Validates both YYYY-MM-DD syntax and real calendar validity (rejects e.g. 2026-02-30).
 */
export function isValidDateKey(key: string): boolean {
  if (!DATE_KEY_REGEX.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const parsed = new Date(y, m - 1, d, 12, 0, 0, 0);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d
  );
}

/**
 * Parses a local YYYY-MM-DD key at local noon (12:00:00) to stay immune to DST jumps.
 */
export function parseLocalDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/**
 * Returns a local YYYY-MM-DD key shifted by `delta` calendar days.
 */
export function addDays(key: string, delta: number): string {
  const dt = parseLocalDateKey(key);
  dt.setDate(dt.getDate() + delta);
  return toLocalDateKey(dt);
}

export function getDayOfWeek(key: string): DayOfWeek {
  return parseLocalDateKey(key).getDay() as DayOfWeek;
}

/**
 * Returns 1-based weekday occurrence within the month (e.g. 2 for 2nd Saturday).
 */
export function getNthWeekdayOfMonth(key: string): number {
  const dayOfMonth = Number(key.slice(8, 10));
  return Math.floor((dayOfMonth - 1) / 7) + 1;
}

export function isOffSaturday(key: string, saturdayRule: SaturdayRule): boolean {
  if (getDayOfWeek(key) !== 6) return false;
  if (saturdayRule === 'none') return true;
  if (saturdayRule === 'odd-only') {
    return getNthWeekdayOfMonth(key) % 2 === 0; // 2nd and 4th Saturdays are off
  }
  return false;
}

export function findHolidayForDate(
  key: string,
  holidays: HolidayEntry[]
): HolidayEntry | null {
  for (const h of holidays) {
    if (key >= h.startDate && key <= h.endDate) {
      return h;
    }
  }
  return null;
}

export type OffDayReason =
  | { type: 'holiday'; holiday: HolidayEntry }
  | { type: 'off-saturday' };

export function getOffDayReason(
  key: string,
  holidays: HolidayEntry[],
  saturdayRule: SaturdayRule
): OffDayReason | null {
  const holiday = findHolidayForDate(key, holidays);
  if (holiday) return { type: 'holiday', holiday };
  if (isOffSaturday(key, saturdayRule)) return { type: 'off-saturday' };
  return null;
}

export function getScheduledSlotsForDate(
  key: string,
  timetable: TimetableSlot[],
  holidays: HolidayEntry[],
  saturdayRule: SaturdayRule
): TimetableSlot[] {
  if (getOffDayReason(key, holidays, saturdayRule)) return [];
  const dow = getDayOfWeek(key);
  return timetable
    .filter((slot) => slot.dayOfWeek === dow)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export function enumerateDateRange(
  startKey: string,
  endKey: string,
  maxDays = 730
): string[] {
  if (!isValidDateKey(startKey) || !isValidDateKey(endKey) || startKey > endKey) {
    return [];
  }
  const dates: string[] = [];
  let current = startKey;
  let guard = 0;
  while (current <= endKey && guard < maxDays) {
    dates.push(current);
    current = addDays(current, 1);
    guard++;
  }
  return dates;
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export function formatDisplayDate(key: string): string {
  if (!isValidDateKey(key)) return key;
  const dt = parseLocalDateKey(key);
  const dow = SHORT_DAYS[dt.getDay()];
  const day = dt.getDate();
  const mon = SHORT_MONTHS[dt.getMonth()];
  return `${dow}, ${day} ${mon}`;
}

export function formatShortDate(key: string): string {
  if (!isValidDateKey(key)) return key;
  const dt = parseLocalDateKey(key);
  return `${dt.getDate()} ${SHORT_MONTHS[dt.getMonth()]}`;
}

export const DAY_NAMES_SHORT = SHORT_DAYS;
