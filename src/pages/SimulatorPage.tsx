import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import { getAccentClasses, KindTag } from '../components/BucketBadge';
import { addDays, formatDisplayDate } from '../domain/dates';
import { simulateLeaveRange } from '../domain/simulator';
import { useAppState } from '../state/AppStateContext';

export const SimulatorPage: React.FC = () => {
  const { state, todayKey } = useAppState();
  const [startDate, setStartDate] = useState(() => addDays(todayKey, 1));
  const [endDate, setEndDate] = useState(() => addDays(todayKey, 4));
  const [attendKeys, setAttendKeys] = useState<Set<string>>(() => new Set());
  const [showSessions, setShowSessions] = useState(true);

  const normalizedRange = useMemo(() => {
    if (startDate <= endDate) return { start: startDate, end: endDate };
    return { start: endDate, end: startDate };
  }, [startDate, endDate]);

  const simulation = useMemo(
    () =>
      simulateLeaveRange(
        state,
        normalizedRange.start,
        normalizedRange.end,
        todayKey,
        attendKeys
      ),
    [state, normalizedRange, todayKey, attendKeys]
  );

  const toggleAttendSession = (key: string) => {
    setAttendKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const applyQuickPreset = (daysForward: number) => {
    const start = addDays(todayKey, 1);
    const end = addDays(todayKey, daysForward);
    setStartDate(start);
    setEndDate(end);
    setAttendKeys(new Set());
  };

  const pendingSessions = useMemo(
    () => simulation.sessions.filter((s) => s.alreadyLoggedStatus === null),
    [simulation.sessions]
  );

  return (
    <div className="space-y-4">
      <div className="clay-sky p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="clay-orb flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#56CCF2] to-[#0EA5E9] text-[#062338]">
            <CalendarRange className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-display text-base font-extrabold text-[#14192C] dark:text-white">
              Leave &amp; Bunk Simulator
            </h2>
            <p className="text-xs font-medium text-[#075985]/90 dark:text-[#BAE6FD]">
              Preview attendance before taking leave. Holidays &amp; Sundays are
              automatically skipped.
            </p>
          </div>
        </div>

        {/* Quick preset chips */}
        <div className="mt-3.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => applyQuickPreset(1)}
            className="clay-btn clay-btn-soft min-h-[40px] rounded-full px-3.5 text-xs font-extrabold"
          >
            Tomorrow
          </button>
          <button
            type="button"
            onClick={() => applyQuickPreset(3)}
            className="clay-btn clay-btn-soft min-h-[40px] rounded-full px-3.5 text-xs font-extrabold"
          >
            Next 3 Days
          </button>
          <button
            type="button"
            onClick={() => applyQuickPreset(7)}
            className="clay-btn clay-btn-soft min-h-[40px] rounded-full px-3.5 text-xs font-extrabold"
          >
            Next 7 Days
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="mb-1 block font-bold text-[#075985] dark:text-[#BAE6FD]">
              From Date
            </span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="clay-well min-h-[48px] w-full px-3 text-base font-bold text-[#14192C] dark:text-white"
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-bold text-[#075985] dark:text-[#BAE6FD]">
              To Date
            </span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="clay-well min-h-[48px] w-full px-3 text-base font-bold text-[#14192C] dark:text-white"
            />
          </label>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2 text-xs font-semibold text-[#075985] dark:text-[#BAE6FD]">
          <span className="rounded-full bg-white/75 px-3 py-1 dark:bg-black/25">
            Working days: <strong>{simulation.workingDaysCount}</strong>
          </span>
          <span className="rounded-full bg-white/75 px-3 py-1 dark:bg-black/25">
            Off-days skipped: <strong>{simulation.holidayDaysSkipped}</strong>
          </span>
          <span className="rounded-full bg-white/75 px-3 py-1 dark:bg-black/25">
            Classes affected: <strong>{pendingSessions.length}</strong>
          </span>
        </div>
      </div>

      {/* Verdict Banner */}
      <div
        className={`flex items-start gap-3 p-4 ${
          simulation.verdict === 'safe'
            ? 'clay-mint text-[#065F46] dark:text-[#A7F3D0]'
            : simulation.verdict === 'tight'
            ? 'clay-mango text-[#78350F] dark:text-[#FDE68A]'
            : 'clay-coral text-[#9F1239] dark:text-[#FDA4AF]'
        }`}
      >
        <span className="clay-orb flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/85 dark:bg-black/25">
          {simulation.verdict === 'safe' ? (
            <CheckCircle2 className="h-5 w-5 text-[#16A34A] dark:text-[#34D399]" />
          ) : simulation.verdict === 'tight' ? (
            <AlertTriangle className="h-5 w-5 text-[#D97706] dark:text-[#FBBF24]" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-[#E11D48] dark:text-[#FB7185]" />
          )}
        </span>
        <div className="text-xs">
          <p className="font-display text-sm font-extrabold">
            {simulation.verdict === 'safe'
              ? 'Safe to take this leave!'
              : simulation.verdict === 'tight'
              ? 'Survivable, but borderline'
              : 'Detention Risk — some buckets drop below minimum'}
          </p>
          <p className="mt-0.5 font-medium opacity-90">
            {simulation.verdict === 'detention-risk'
              ? 'Toggle key practicals or lectures below to "Attend" and see how to keep all 6 buckets safe.'
              : 'All 6 subject buckets stay above official Theory (80%) and Practical (75%) thresholds.'}
          </p>
        </div>
      </div>

      {/* Before -> After Breakdown */}
      <div className="clay-card p-4">
        <h3 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
          Projected Impact
        </h3>
        <div className="mt-3 space-y-2.5">
          {simulation.comparisons.map((c) => {
            const accent = getAccentClasses(c.bucket.color);
            return (
              <div
                key={c.bucket.id}
                className="clay-card-sm flex items-center justify-between gap-2 px-3.5 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${accent.pill}`}
                    >
                      {c.bucket.shortCode}
                    </span>
                    <KindTag kind={c.bucket.kind} />
                  </div>
                  <p className="mt-1 text-xs font-medium text-[#55607A] dark:text-[#A5B4CB]">
                    {c.simulatedAddedConducted === 0
                      ? 'No classes in range'
                      : `Skipping ${
                          c.simulatedAddedConducted - c.simulatedAddedAttended
                        } / Attending ${c.simulatedAddedAttended} units`}
                  </p>
                </div>

                <div className="text-right">
                  <div className="flex items-center justify-end gap-1.5 text-sm font-extrabold tabular-nums">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">
                      {c.before.pct !== null
                        ? `${c.before.pct.toFixed(1)}%`
                        : '—'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8]" />
                    <span
                      className={
                        !c.after.meetsOfficialTarget
                          ? 'text-[#E11D48] dark:text-[#FB7185]'
                          : c.after.statusZone === 'buffer'
                          ? 'text-[#D97706] dark:text-[#FBBF24]'
                          : 'text-[#16A34A] dark:text-[#34D399]'
                      }
                    >
                      {c.after.pct !== null
                        ? `${c.after.pct.toFixed(1)}%`
                        : '—'}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {c.crossesBelowTarget
                      ? `Drops below ${c.bucket.targetPct}%!`
                      : c.deltaPct !== null && c.deltaPct !== 0
                      ? `${c.deltaPct.toFixed(1)}% change`
                      : 'Unchanged'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tactical Override Toggles */}
      {pendingSessions.length > 0 && (
        <div className="clay-card p-4">
          <button
            type="button"
            onClick={() => setShowSessions((v) => !v)}
            className="flex min-h-[42px] w-full items-center justify-between text-left"
          >
            <span className="font-display flex items-center gap-2 text-sm font-extrabold text-[#14192C] dark:text-white">
              <SlidersHorizontal className="h-4 w-4 text-[#7C5CFF] dark:text-[#A78BFA]" />
              What-If: Attend Specific Classes ({pendingSessions.length})
            </span>
            <span className="clay-pill rounded-full bg-violet-500/15 px-3 py-1 text-xs font-extrabold text-[#5B21B6] dark:text-[#C4B5FD]">
              {showSessions ? 'Hide' : 'Show'}
            </span>
          </button>

          {showSessions && (
            <div className="mt-3 space-y-2.5">
              {pendingSessions.map((session) => {
                const attending = attendKeys.has(session.key);
                return (
                  <div
                    key={session.key}
                    className="clay-card-sm flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#14192C] dark:text-slate-100">
                        {formatDisplayDate(session.date)} • {session.slot.label}
                      </p>
                      <p className="text-[11px] font-medium text-[#55607A] dark:text-[#A5B4CB]">
                        {session.bucket.subjectName} ({session.bucket.kind})
                        {session.slot.weight > 1
                          ? ` • ${session.slot.weight}h`
                          : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleAttendSession(session.key)}
                      className={`clay-btn min-h-[40px] shrink-0 rounded-full px-3.5 text-xs font-extrabold ${
                        attending ? 'clay-btn-mint' : 'clay-btn-coral'
                      }`}
                    >
                      {attending ? 'Attend' : 'Skip'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
