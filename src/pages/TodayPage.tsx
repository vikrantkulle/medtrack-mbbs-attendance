import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarOff,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Sparkles,
} from 'lucide-react';
import { DaySessionList } from '../components/DaySessionList';
import {
  formatDisplayDate,
  formatShortDate,
  getOffDayReason,
  getScheduledSlotsForDate,
} from '../domain/dates';
import { useAppState } from '../state/AppStateContext';

interface TodayPageProps {
  onNavigateToDateInHistory: (dateKey: string) => void;
}

export const TodayPage: React.FC<TodayPageProps> = ({
  onNavigateToDateInHistory,
}) => {
  const {
    state,
    todayKey,
    unmarkedPastDates,
    consecutiveDaysOff,
    markAllScheduledForDay,
    cancelRemainingForDay,
    toggleSingleDayHoliday,
  } = useAppState();

  const [showUnmarkedDrawer, setShowUnmarkedDrawer] = useState(false);

  const todayOffReason = useMemo(
    () =>
      getOffDayReason(
        todayKey,
        state.holidays,
        state.settings.saturdayRule
      ),
    [todayKey, state.holidays, state.settings.saturdayRule]
  );

  const todayScheduled = useMemo(
    () =>
      getScheduledSlotsForDate(
        todayKey,
        state.timetable,
        state.holidays,
        state.settings.saturdayRule
      ),
    [todayKey, state.timetable, state.holidays, state.settings.saturdayRule]
  );

  const todayLoggedCount = useMemo(() => {
    const slotIds = new Set(todayScheduled.map((s) => s.id));
    return state.logs.filter(
      (l) => l.date === todayKey && l.slotId && slotIds.has(l.slotId)
    ).length;
  }, [state.logs, todayKey, todayScheduled]);

  const hasRemainingUnlogged =
    todayScheduled.length > 0 && todayLoggedCount < todayScheduled.length;

  return (
    <div className="space-y-4">
      {/* Date Greeting Header + Leave Budget Clay Card */}
      <div className="clay-card relative overflow-hidden p-4 sm:p-5">
        <div
          className="pointer-events-none -right-6 -top-6 absolute h-24 w-24 rounded-full bg-[#12D6A0]/15 blur-xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-start justify-between gap-3">
          <div>
            <span className="clay-violet inline-block rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#5B21B6] dark:text-[#C4B5FD]">
              {state.settings.studentName
                ? `Hi, ${state.settings.studentName} • `
                : 'Today • '}
              {formatDisplayDate(todayKey)}
            </span>
            <h2 className="font-display mt-2 text-lg font-extrabold text-[#14192C] dark:text-white">
              {todayOffReason
                ? 'College Off Today'
                : todayScheduled.length === 0
                ? 'No Scheduled Classes'
                : `${todayLoggedCount} of ${todayScheduled.length} classes logged`}
            </h2>
          </div>

          {!todayOffReason && todayScheduled.length > 0 && (
            <button
              type="button"
              onClick={() => toggleSingleDayHoliday(todayKey, 'Declared Holiday')}
              className="clay-btn clay-btn-soft inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold"
            >
              <CalendarOff className="h-3.5 w-3.5 text-[#0EA5E9]" />
              Holiday
            </button>
          )}
        </div>

        {/* Consecutive days off prediction clay banner */}
        <div
          className={`relative z-10 mt-3.5 px-3.5 py-2.5 text-xs ${
            consecutiveDaysOff.alreadyInDangerBuckets.length > 0
              ? 'clay-coral'
              : consecutiveDaysOff.safeWorkingDays > 0
              ? 'clay-mint'
              : 'clay-mango'
          }`}
        >
          {consecutiveDaysOff.alreadyInDangerBuckets.length > 0 ? (
            <div className="flex items-start gap-2 font-bold text-[#9F1239] dark:text-[#FDA4AF]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Below threshold in{' '}
                <strong>
                  {consecutiveDaysOff.alreadyInDangerBuckets
                    .map(
                      (b) =>
                        `${b.shortCode} ${b.kind === 'theory' ? 'Th' : 'Pr'}`
                    )
                    .join(', ')}
                </strong>{' '}
                — avoid skipping classes today.
              </span>
            </div>
          ) : consecutiveDaysOff.safeWorkingDays > 0 ? (
            <div className="flex items-start gap-2 font-bold text-[#065F46] dark:text-[#6EE7B7]">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Safe leave budget:{' '}
                <strong>
                  {consecutiveDaysOff.safeWorkingDays} working{' '}
                  {consecutiveDaysOff.safeWorkingDays === 1 ? 'day' : 'days'}
                </strong>{' '}
                off
                {consecutiveDaysOff.bottleneck && (
                  <span className="font-medium opacity-85">
                    {' '}
                    • Next risk on{' '}
                    {formatShortDate(consecutiveDaysOff.bottleneck.date)} (
                    {consecutiveDaysOff.bottleneck.bucket.shortCode}{' '}
                    {consecutiveDaysOff.bottleneck.bucket.kind === 'theory'
                      ? 'Th'
                      : 'Pr'}{' '}
                    → {consecutiveDaysOff.bottleneck.projectedPct.toFixed(1)}%)
                  </span>
                )}
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2 font-bold text-[#92400E] dark:text-[#FCD34D]">
              <Coffee className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>0 full days off buffer</strong>
                {consecutiveDaysOff.bottleneck && (
                  <span className="font-medium opacity-85">
                    {' '}
                    — skipping{' '}
                    {formatShortDate(consecutiveDaysOff.bottleneck.date)} drops{' '}
                    {consecutiveDaysOff.bottleneck.bucket.shortCode}{' '}
                    {consecutiveDaysOff.bottleneck.bucket.kind === 'theory'
                      ? 'Th'
                      : 'Pr'}{' '}
                    to {consecutiveDaysOff.bottleneck.projectedPct.toFixed(1)}%
                  </span>
                )}
              </span>
            </div>
          )}
        </div>

        {/* Batch quick actions for Today */}
        {!todayOffReason && todayScheduled.length > 0 && (
          <div className="relative z-10 mt-3.5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => markAllScheduledForDay(todayKey, 'present')}
              className="clay-btn clay-btn-mint inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-[18px] px-4 text-xs font-extrabold"
            >
              <CheckCheck className="h-4 w-4" />
              All Present
            </button>
            {hasRemainingUnlogged && todayLoggedCount > 0 && (
              <button
                type="button"
                onClick={() => cancelRemainingForDay(todayKey)}
                className="clay-btn clay-btn-soft inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[18px] px-4 text-xs font-bold"
              >
                Cancel Rest (Half-Day)
              </button>
            )}
          </div>
        )}
      </div>

      {/* Unmarked past days banner */}
      {unmarkedPastDates.length > 0 && (
        <div className="clay-mango p-4">
          <button
            type="button"
            onClick={() => setShowUnmarkedDrawer((v) => !v)}
            className="flex min-h-[44px] w-full items-center justify-between text-left"
          >
            <div className="flex items-center gap-2.5">
              <span className="clay-orb flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#D97706] dark:bg-black/25 dark:text-[#FCD34D]">
                <Clock className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-[#78350F] dark:text-[#FDE68A]">
                  {unmarkedPastDates.length} unmarked past{' '}
                  {unmarkedPastDates.length === 1 ? 'day' : 'days'}
                </p>
                <p className="text-[11px] font-medium text-[#92400E]/85 dark:text-[#FDE68A]/80">
                  Unmarked days aren't penalized until logged. Tap to resolve.
                </p>
              </div>
            </div>
            {showUnmarkedDrawer ? (
              <ChevronUp className="h-5 w-5 text-[#92400E] dark:text-[#FDE68A]" />
            ) : (
              <ChevronDown className="h-5 w-5 text-[#92400E] dark:text-[#FDE68A]" />
            )}
          </button>

          {showUnmarkedDrawer && (
            <div className="mt-3 space-y-2 border-t border-amber-500/20 pt-3">
              {unmarkedPastDates.slice(-7).map((dateKey) => (
                <div
                  key={dateKey}
                  className="clay-card-sm flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-bold text-[#14192C] dark:text-slate-100">
                    {formatDisplayDate(dateKey)}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => markAllScheduledForDay(dateKey, 'present')}
                      className="clay-btn clay-btn-mint min-h-[34px] rounded-full px-2.5 text-[11px] font-extrabold"
                    >
                      All P
                    </button>
                    <button
                      type="button"
                      onClick={() => markAllScheduledForDay(dateKey, 'absent')}
                      className="clay-btn clay-btn-coral min-h-[34px] rounded-full px-2.5 text-[11px] font-extrabold"
                    >
                      All A
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        toggleSingleDayHoliday(dateKey, 'College Holiday')
                      }
                      className="clay-btn clay-btn-sky min-h-[34px] rounded-full px-2.5 text-[11px] font-extrabold"
                    >
                      Holiday
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateToDateInHistory(dateKey)}
                      className="clay-btn clay-btn-soft min-h-[34px] rounded-full px-2.5 text-[11px] font-bold"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Today's scheduled classes + extra class option */}
      <DaySessionList dateKey={todayKey} showImpactHints />
    </div>
  );
};
