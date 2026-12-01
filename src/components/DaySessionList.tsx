import React, { useMemo, useState } from 'react';
import {
  Ban,
  CalendarOff,
  Check,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { calcPct, meetsTarget } from '../domain/attendance';
import { getOffDayReason, getScheduledSlotsForDate } from '../domain/dates';
import type {
  AttendanceStatus,
  BucketAccent,
  BucketKind,
  SubjectBucket,
  TimetableSlot,
} from '../domain/types';
import { useAppState } from '../state/AppStateContext';
import { getAccentClasses, KindTag } from './BucketBadge';

const CUSTOM_BUCKET_VALUE = '__custom__';
const ACCENTS: BucketAccent[] = [
  'teal',
  'cyan',
  'indigo',
  'violet',
  'amber',
  'orange',
  'emerald',
  'rose',
];

interface DaySessionListProps {
  dateKey: string;
  showImpactHints?: boolean;
}

const STATUS_OPTIONS: Array<{
  status: AttendanceStatus;
  short: string;
  label: string;
  activeClass: string;
}> = [
  {
    status: 'present',
    short: 'P',
    label: 'Present',
    activeClass: 'clay-btn-mint',
  },
  {
    status: 'absent',
    short: 'A',
    label: 'Absent',
    activeClass: 'clay-btn-coral',
  },
  {
    status: 'duty',
    short: 'OD',
    label: 'On-Duty / Med',
    activeClass: 'clay-btn-sky',
  },
  {
    status: 'cancelled',
    short: 'Off',
    label: 'Cancelled',
    activeClass: 'clay-btn-violet',
  },
];

export const DaySessionList: React.FC<DaySessionListProps> = ({
  dateKey,
  showImpactHints = false,
}) => {
  const {
    state,
    bucketStats,
    setSlotStatus,
    clearSlotLog,
    addExtraClass,
    deleteLogEntry,
    toggleSingleDayHoliday,
    updateBuckets,
    showToast,
  } = useAppState();

  const [showExtraModal, setShowExtraModal] = useState(false);
  const [extraBucketId, setExtraBucketId] = useState(
    state.buckets[0]?.id ?? 'anat-theory'
  );
  const [customSubjectName, setCustomSubjectName] = useState('');
  const [customSubjectKind, setCustomSubjectKind] =
    useState<BucketKind>('theory');
  const [extraLabel, setExtraLabel] = useState('Extra / Makeup Class');
  const [extraWeight, setExtraWeight] = useState(1);
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>('present');

  const isLockedBaseline = dateKey <= state.settings.baselineDate;
  const offReason = useMemo(
    () =>
      getOffDayReason(dateKey, state.holidays, state.settings.saturdayRule),
    [dateKey, state.holidays, state.settings.saturdayRule]
  );

  const scheduledSlots = useMemo(
    () =>
      getScheduledSlotsForDate(
        dateKey,
        state.timetable,
        state.holidays,
        state.settings.saturdayRule
      ),
    [dateKey, state.timetable, state.holidays, state.settings.saturdayRule]
  );

  const dayLogs = useMemo(
    () => state.logs.filter((l) => l.date === dateKey),
    [state.logs, dateKey]
  );

  const extraLogs = useMemo(
    () => dayLogs.filter((l) => l.slotId === null),
    [dayLogs]
  );

  const bucketMap = useMemo(
    () => new Map(state.buckets.map((b) => [b.id, b])),
    [state.buckets]
  );
  const statsMap = useMemo(
    () => new Map(bucketStats.map((s) => [s.bucket.id, s])),
    [bucketStats]
  );

  const handleSlotTap = (slot: TimetableSlot, status: AttendanceStatus) => {
    const existing = dayLogs.find((l) => l.slotId === slot.id);
    if (existing?.status === status) {
      clearSlotLog(dateKey, slot.id);
    } else {
      setSlotStatus(dateKey, slot, status);
    }
  };

  const handleAddExtra = (e: React.FormEvent) => {
    e.preventDefault();
    let targetBucketId = extraBucketId;

    if (extraBucketId === CUSTOM_BUCKET_VALUE) {
      const name = customSubjectName.trim();
      if (!name) {
        showToast('Enter a custom subject name.');
        return;
      }
      const existing = state.buckets.find(
        (b) =>
          b.subjectName.trim().toLowerCase() === name.toLowerCase() &&
          b.kind === customSubjectKind
      );
      if (existing) {
        targetBucketId = existing.id;
      } else {
        const code =
          name
            .replace(/[^a-zA-Z]/g, '')
            .slice(0, 4)
            .toUpperCase() || 'SUBJ';
        const nextBucket: SubjectBucket = {
          id: `${code.toLowerCase()}-${customSubjectKind}-${Date.now().toString(36)}`,
          subjectName: name,
          shortCode: code,
          kind: customSubjectKind,
          targetPct: customSubjectKind === 'theory' ? 80 : 75,
          color: ACCENTS[state.buckets.length % ACCENTS.length],
          baselineAttended: 0,
          baselineConducted: 0,
          baselineDuty: 0,
        };
        updateBuckets([...state.buckets, nextBucket]);
        targetBucketId = nextBucket.id;
      }
      setExtraBucketId(targetBucketId);
      setCustomSubjectName('');
    }

    addExtraClass(dateKey, targetBucketId, extraLabel, extraWeight, extraStatus);
    setShowExtraModal(false);
  };

  if (isLockedBaseline) {
    return (
      <div className="clay-mango p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="clay-orb flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#D97706] dark:bg-black/25 dark:text-[#FCD34D]">
            <Lock className="h-4 w-4" />
          </span>
          <div>
            <p className="font-extrabold text-[#78350F] dark:text-[#FDE68A]">
              Included in Historical Baseline
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#92400E]/85 dark:text-[#FDE68A]/80">
              This date is on or before your baseline cutoff (
              <span className="font-mono">{state.settings.baselineDate}</span>
              ). To adjust older attendance, edit your Baseline Counts in
              Settings.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {offReason && (
        <div className="clay-sky flex items-center justify-between gap-3 p-4">
          <div className="flex items-start gap-3">
            <span className="clay-orb flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/85 text-[#0284C7] dark:bg-black/25 dark:text-[#7DD3FC]">
              <CalendarOff className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-extrabold text-[#075985] dark:text-[#BAE6FD]">
                {offReason.type === 'holiday'
                  ? offReason.holiday.title
                  : 'Off Saturday (2nd / 4th / Off Rule)'}
              </p>
              <p className="text-xs font-medium text-[#0369A1]/85 dark:text-[#7DD3FC]/80">
                Regular classes excluded (+0 attended, +0 held). You can still
                add an extra class if held.
              </p>
            </div>
          </div>
          {offReason.type === 'holiday' && (
            <button
              type="button"
              onClick={() => toggleSingleDayHoliday(dateKey)}
              className="clay-btn clay-btn-soft min-h-[38px] shrink-0 rounded-full px-3 text-xs font-bold"
            >
              Unmark
            </button>
          )}
        </div>
      )}

      {!offReason && scheduledSlots.length === 0 && extraLogs.length === 0 && (
        <div className="clay-well p-6 text-center">
          <p className="text-sm font-bold text-[#334155] dark:text-slate-200">
            No scheduled classes on this day.
          </p>
          <p className="mt-1 text-xs font-medium text-[#64748B] dark:text-slate-400">
            Use &quot;+ Extra Class&quot; below if a makeup lecture or practical was held.
          </p>
        </div>
      )}

      {scheduledSlots.map((slot) => {
        const bucket = bucketMap.get(slot.bucketId);
        const stat = statsMap.get(slot.bucketId);
        if (!bucket) return null;
        const accent = getAccentClasses(bucket.color);
        const existing = dayLogs.find((l) => l.slotId === slot.id);
        const currentStatus = existing?.status ?? null;

        let skipPreview: { nextPct: number; breaks: boolean } | null = null;
        if (showImpactHints && currentStatus === null && stat) {
          const nextPct = calcPct(stat.attended, stat.conducted + slot.weight);
          if (nextPct !== null) {
            const breaks =
              stat.meetsOfficialTarget &&
              !meetsTarget(
                stat.attended,
                stat.conducted + slot.weight,
                bucket.targetPct,
                state.settings.roundingMode
              );
            skipPreview = { nextPct, breaks };
          }
        }

        return (
          <div key={slot.id} className="clay-card-sm p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-extrabold tracking-wider ${accent.pill}`}
                  >
                    {bucket.shortCode}
                  </span>
                  <KindTag kind={bucket.kind} />
                  {slot.weight > 1 && (
                    <span className="clay-well rounded-full px-2 py-0.5 text-[10px] font-bold text-[#475569] dark:text-slate-300">
                      {slot.weight} hrs
                    </span>
                  )}
                  <span className="font-mono text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {slot.startTime}
                  </span>
                </div>
                <p className="mt-1.5 truncate text-sm font-extrabold text-[#14192C] dark:text-slate-100">
                  {slot.label}
                </p>
                {stat && (
                  <p className="mt-0.5 text-xs font-medium text-[#55607A] dark:text-[#A5B4CB]">
                    Now:{' '}
                    <span className="font-extrabold text-[#14192C] dark:text-white">
                      {stat.pct !== null ? `${stat.pct.toFixed(1)}%` : '—'}
                    </span>{' '}
                    ({stat.attended}/{stat.conducted})
                    {skipPreview && (
                      <span
                        className={`ml-1.5 ${
                          skipPreview.breaks
                            ? 'font-extrabold text-[#E11D48] dark:text-[#FB7185]'
                            : 'text-[#64748B] dark:text-[#94A3B8]'
                        }`}
                      >
                        • Skip → {skipPreview.nextPct.toFixed(1)}%
                        {skipPreview.breaks ? ' ⚠️ Drops below!' : ''}
                      </span>
                    )}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-4 gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const active = currentStatus === opt.status;
                return (
                  <button
                    key={opt.status}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSlotTap(slot, opt.status)}
                    aria-label={`${slot.label}: ${opt.label}`}
                    className={`clay-btn flex min-h-[46px] items-center justify-center gap-1 rounded-[16px] text-xs font-extrabold ${
                      active ? opt.activeClass : 'clay-btn-soft'
                    }`}
                  >
                    {opt.status === 'present' && <Check className="h-3.5 w-3.5" />}
                    {opt.status === 'absent' && <X className="h-3.5 w-3.5" />}
                    {opt.status === 'duty' && <ShieldCheck className="h-3.5 w-3.5" />}
                    {opt.status === 'cancelled' && <Ban className="h-3.5 w-3.5" />}
                    <span>{opt.short}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {extraLogs.map((entry) => {
        const bucket = bucketMap.get(entry.bucketId);
        if (!bucket) return null;
        const accent = getAccentClasses(bucket.color);
        return (
          <div
            key={entry.id}
            className="clay-violet flex items-center justify-between gap-3 p-4"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${accent.pill}`}
                >
                  {bucket.shortCode}
                </span>
                <KindTag kind={bucket.kind} />
                <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-extrabold text-[#5B21B6] dark:bg-black/25 dark:text-[#C4B5FD]">
                  Extra +{entry.weight}
                </span>
              </div>
              <p className="mt-1 truncate text-sm font-extrabold text-[#14192C] dark:text-slate-100">
                {entry.label}
              </p>
              <p className="text-xs font-medium capitalize text-[#475569] dark:text-[#CBD5E1]">
                Marked: <span className="font-bold">{entry.status}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => deleteLogEntry(entry.id)}
              aria-label="Delete extra class"
              className="clay-btn clay-btn-soft flex h-10 w-10 items-center justify-center rounded-full text-[#64748B] hover:text-[#EE4556]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        );
      })}

      {!showExtraModal ? (
        <button
          type="button"
          onClick={() => setShowExtraModal(true)}
          className="clay-btn clay-btn-soft flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-[20px] text-xs font-extrabold"
        >
          <Plus className="h-4 w-4 text-[#7C5CFF] dark:text-[#A78BFA]" />
          Add Extra / Swapped Class
        </button>
      ) : (
        <form onSubmit={handleAddExtra} className="clay-card space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-extrabold text-[#14192C] dark:text-slate-100">
              Log Extra Class ({dateKey})
            </h4>
            <button
              type="button"
              onClick={() => setShowExtraModal(false)}
              className="clay-btn clay-btn-soft min-h-[36px] rounded-full px-3 text-xs font-bold"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="mb-1 block font-bold text-[#55607A] dark:text-[#A5B4CB]">
                Subject &amp; Type
              </span>
              <select
                value={extraBucketId}
                onChange={(e) => setExtraBucketId(e.target.value)}
                className="clay-well min-h-[46px] w-full px-3 text-sm font-semibold text-[#14192C] dark:text-slate-100"
              >
                {state.buckets.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.subjectName} — {b.kind === 'theory' ? 'Theory' : 'Practical'}
                  </option>
                ))}
                <option value={CUSTOM_BUCKET_VALUE}>+ Custom Subject...</option>
              </select>
            </label>

            {extraBucketId === CUSTOM_BUCKET_VALUE && (
              <>
                <label className="block text-xs">
                  <span className="mb-1 block font-bold text-[#55607A] dark:text-[#A5B4CB]">
                    Custom Subject Name
                  </span>
                  <input
                    type="text"
                    value={customSubjectName}
                    onChange={(e) => setCustomSubjectName(e.target.value)}
                    placeholder="e.g., Community Medicine"
                    className="clay-well min-h-[46px] w-full px-3 text-base text-[#14192C] dark:text-slate-100"
                    required
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-bold text-[#55607A] dark:text-[#A5B4CB]">
                    Custom Subject Type
                  </span>
                  <select
                    value={customSubjectKind}
                    onChange={(e) =>
                      setCustomSubjectKind(e.target.value as BucketKind)
                    }
                    className="clay-well min-h-[46px] w-full px-3 text-sm font-semibold text-[#14192C] dark:text-slate-100"
                  >
                    <option value="theory">Theory (80% target)</option>
                    <option value="practical">Practical (75% target)</option>
                  </select>
                </label>
              </>
            )}

            <label className="block text-xs">
              <span className="mb-1 block font-bold text-[#55607A] dark:text-[#A5B4CB]">
                Label
              </span>
              <input
                type="text"
                value={extraLabel}
                onChange={(e) => setExtraLabel(e.target.value)}
                placeholder="e.g., Extra Revision Lec"
                className="clay-well min-h-[46px] w-full px-3 text-base text-[#14192C] dark:text-slate-100"
              />
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-bold text-[#55607A] dark:text-[#A5B4CB]">
                Status
              </span>
              <select
                value={extraStatus}
                onChange={(e) => setExtraStatus(e.target.value as AttendanceStatus)}
                className="clay-well min-h-[46px] w-full px-3 text-sm font-semibold text-[#14192C] dark:text-slate-100"
              >
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="duty">On-Duty / Medical</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-bold text-[#55607A] dark:text-[#A5B4CB]">
                Count / Hours Weight
              </span>
              <input
                type="number"
                min={1}
                max={4}
                value={extraWeight}
                onChange={(e) => setExtraWeight(Number(e.target.value) || 1)}
                className="clay-well min-h-[46px] w-full px-3 text-base font-bold text-[#14192C] dark:text-slate-100"
              />
            </label>
          </div>

          <button
            type="submit"
            className="clay-btn clay-btn-mint min-h-[48px] w-full rounded-[18px] text-sm font-extrabold"
          >
            Save Extra Class
          </button>
        </form>
      )}
    </div>
  );
};
