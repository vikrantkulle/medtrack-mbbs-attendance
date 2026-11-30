import React, { useMemo, useState } from 'react';
import { CalendarOff, ChevronLeft, ChevronRight } from 'lucide-react';
import { DaySessionList } from '../components/DaySessionList';
import { getDayCalendarBadge } from '../domain/attendance';
import {
  formatDisplayDate,
  getOffDayReason,
  toLocalDateKey,
} from '../domain/dates';
import { useAppState } from '../state/AppStateContext';

interface HistoryPageProps {
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const BADGE_DOT: Record<string, string> = {
  'all-present': 'bg-emerald-500',
  partial: 'bg-amber-500',
  'all-absent': 'bg-rose-500',
  unmarked: 'bg-amber-400 ring-2 ring-amber-400/35',
  holiday: 'bg-sky-400',
  cancelled: 'bg-slate-400',
  baseline: 'bg-slate-500/40',
  'no-class': 'bg-transparent',
};

export const HistoryPage: React.FC<HistoryPageProps> = ({
  selectedDate,
  onSelectDate,
}) => {
  const { state, todayKey, toggleSingleDayHoliday } = useAppState();
  const [viewYear, setViewYear] = useState(() => Number(selectedDate.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(
    () => Number(selectedDate.slice(5, 7)) - 1
  );

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1, 12, 0, 0);
    const startWeekday = firstDay.getDay(); // 0 = Sun
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0, 12, 0, 0).getDate();

    const cells: Array<{ dateKey: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateKey: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = toLocalDateKey(new Date(viewYear, viewMonth, d, 12, 0, 0));
      cells.push({ dateKey: key, dayNum: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1, 12, 0, 0);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const selectedOffReason = useMemo(
    () =>
      getOffDayReason(
        selectedDate,
        state.holidays,
        state.settings.saturdayRule
      ),
    [selectedDate, state.holidays, state.settings.saturdayRule]
  );

  const canToggleHoliday =
    selectedDate > state.settings.baselineDate &&
    selectedOffReason?.type !== 'off-saturday';

  return (
    <div className="space-y-4">
      <div className="clay-card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="clay-btn clay-btn-soft flex h-11 w-11 items-center justify-center rounded-full"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="clay-mango rounded-full px-4 py-1.5 font-display text-sm font-extrabold text-[#78350F] dark:text-[#FDE68A]">
            {MONTH_NAMES[viewMonth]} {viewYear}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="clay-btn clay-btn-soft flex h-11 w-11 items-center justify-center rounded-full"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-7 gap-1.5 text-center text-[10px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="mt-1 grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell.dateKey) {
              return <div key={`empty-${idx}`} className="h-11" />;
            }
            const badge = getDayCalendarBadge(cell.dateKey, todayKey, state);
            const isSelected = cell.dateKey === selectedDate;
            const isToday = cell.dateKey === todayKey;

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => onSelectDate(cell.dateKey!)}
                className={`clay-btn flex min-h-[44px] flex-col items-center justify-center rounded-[15px] text-xs font-extrabold ${
                  isSelected
                    ? 'clay-btn-mint'
                    : isToday
                    ? 'clay-violet text-[#5B21B6] dark:text-[#DDD6FE]'
                    : 'clay-well text-[#334155] hover:brightness-105 dark:text-slate-200'
                }`}
              >
                <span>{cell.dayNum}</span>
                <span
                  className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                    isSelected ? 'bg-[#06281E]' : BADGE_DOT[badge]
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-4 flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-slate-200/70 pt-3 text-[11px] font-semibold text-[#55607A] dark:border-white/10 dark:text-[#A5B4CB]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> All Present
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Partial
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Full Absent
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Holiday
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500/50" /> Baseline
          </span>
        </div>
      </div>

      {/* Selected Day Header & Editor */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h3 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
          {formatDisplayDate(selectedDate)}
          {selectedDate === todayKey && (
            <span className="ml-1.5 text-xs font-extrabold text-[#0B9E75] dark:text-[#29EBB4]">
              (Today)
            </span>
          )}
        </h3>
        {canToggleHoliday && (
          <button
            type="button"
            onClick={() => toggleSingleDayHoliday(selectedDate, 'College Holiday')}
            className={`clay-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold ${
              selectedOffReason?.type === 'holiday'
                ? 'clay-btn-sky'
                : 'clay-btn-soft'
            }`}
          >
            <CalendarOff className="h-3.5 w-3.5" />
            {selectedOffReason?.type === 'holiday'
              ? 'Unmark Holiday'
              : 'Mark Holiday'}
          </button>
        )}
      </div>

      <DaySessionList dateKey={selectedDate} />
    </div>
  );
};
