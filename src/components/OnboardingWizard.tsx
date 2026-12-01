import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Calendar,
  CheckCircle2,
  Plus,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { calcPct } from '../domain/attendance';
import { DAY_NAMES_SHORT } from '../domain/dates';
import {
  estimateBaselineFromPercentage,
  getWeeklyUnitsMap,
} from '../domain/presets';
import type {
  AppSettings,
  BucketAccent,
  BucketKind,
  DayOfWeek,
  SaturdayRule,
  SubjectBucket,
  TimetableSlot,
} from '../domain/types';
import { useAppState } from '../state/AppStateContext';
import { getAccentClasses, KindTag } from './BucketBadge';

const WEEKDAYS: DayOfWeek[] = [1, 2, 3, 4, 5, 6];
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

interface OnboardingWizardProps {
  onBackToLanding?: () => void;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  onBackToLanding,
}) => {
  const { state, completeOnboarding, showToast } = useAppState();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [buckets, setBuckets] = useState<SubjectBucket[]>(state.buckets);
  const [timetable, setTimetable] = useState<TimetableSlot[]>(state.timetable);
  const [settings, setSettings] = useState<AppSettings>(state.settings);
  const [activeDay, setActiveDay] = useState<DayOfWeek>(1);

  // Estimator state for Step 3
  const [showEstimator, setShowEstimator] = useState(false);
  const [weeksElapsed, setWeeksElapsed] = useState(10);
  const [approxPcts, setApproxPcts] = useState<Record<string, number>>(() =>
    Object.fromEntries(state.buckets.map((b) => [b.id, 80]))
  );

  // Quick-add custom subject state for Step 1
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjKind, setNewSubjKind] = useState<BucketKind>('theory');
  const [newSubjTarget, setNewSubjTarget] = useState(80);

  // Quick-add slot state for Step 2
  const [newBucketId, setNewBucketId] = useState(
    state.buckets[0]?.id ?? 'anat-theory'
  );
  const [newLabel, setNewLabel] = useState('');
  const [newTime, setNewTime] = useState('09:00');
  const [newWeight, setNewWeight] = useState(1);

  const weeklyMap = useMemo(() => getWeeklyUnitsMap(timetable), [timetable]);

  const bucketValidationError = useMemo(() => {
    for (const b of buckets) {
      if (b.baselineAttended < 0 || b.baselineConducted < 0) {
        return `${b.subjectName} (${b.kind}): counts cannot be negative.`;
      }
      if (b.baselineAttended > b.baselineConducted) {
        return `${b.subjectName} (${b.kind}): Attended (${b.baselineAttended}) cannot exceed Total Held (${b.baselineConducted}).`;
      }
    }
    return null;
  }, [buckets]);

  const handleApplyEstimator = () => {
    setBuckets((prev) =>
      prev.map((b) => {
        const weekly = weeklyMap[b.id] ?? 0;
        const pct = approxPcts[b.id] ?? 80;
        const est = estimateBaselineFromPercentage(weekly, weeksElapsed, pct);
        return {
          ...b,
          baselineConducted: est.conducted,
          baselineAttended: est.attended,
        };
      })
    );
    setShowEstimator(false);
    showToast('Estimated counts applied! Tweak any number directly.');
  };

  const handleAddCustomSubject = () => {
    const name = newSubjName.trim();
    if (!name) {
      showToast('Enter a subject name first.');
      return;
    }
    const code =
      name
        .replace(/[^a-zA-Z]/g, '')
        .slice(0, 4)
        .toUpperCase() || 'SUBJ';
    const next: SubjectBucket = {
      id: `${code.toLowerCase()}-${newSubjKind}-${Date.now().toString(36)}`,
      subjectName: name,
      shortCode: code,
      kind: newSubjKind,
      targetPct: Math.max(50, Math.min(99, newSubjTarget || 75)),
      color: ACCENTS[buckets.length % ACCENTS.length],
      baselineAttended: 0,
      baselineConducted: 0,
      baselineDuty: 0,
    };
    setBuckets((prev) => [...prev, next]);
    setApproxPcts((prev) => ({ ...prev, [next.id]: next.targetPct }));
    setNewSubjName('');
    showToast(
      `Added ${name} (${newSubjKind === 'theory' ? 'Theory' : 'Practical'})`
    );
  };

  const handleRemoveBucket = (bucketId: string) => {
    if (buckets.length <= 1) {
      showToast('Keep at least one subject.');
      return;
    }
    const remaining = buckets.filter((b) => b.id !== bucketId);
    setBuckets(remaining);
    setTimetable((prev) => prev.filter((s) => s.bucketId !== bucketId));
    if (newBucketId === bucketId && remaining[0]) {
      setNewBucketId(remaining[0].id);
    }
  };

  const handleAddSlot = () => {
    const bucket = buckets.find((b) => b.id === newBucketId);
    if (!bucket) return;
    const slot: TimetableSlot = {
      id: `slot-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 5)}`,
      dayOfWeek: activeDay,
      bucketId: newBucketId,
      label:
        newLabel.trim() ||
        `${bucket.subjectName} ${
          bucket.kind === 'theory' ? 'Lec' : 'Prac'
        }`,
      startTime: newTime || '09:00',
      weight: Math.max(1, Math.min(4, newWeight)),
    };
    setTimetable((prev) => [...prev, slot]);
    setNewLabel('');
  };

  const handleFinish = () => {
    if (bucketValidationError) {
      showToast(bucketValidationError);
      return;
    }
    completeOnboarding(buckets, timetable, settings);
  };

  const stepBarColors = [
    'bg-gradient-to-r from-[#29EBB4] to-[#10CE99]',
    'bg-gradient-to-r from-[#A78BFA] to-[#7C3AED]',
    'bg-gradient-to-r from-[#56CCF2] to-[#0EA5E9]',
  ];

  return (
    <div className="mx-auto min-h-screen max-w-2xl px-4 py-6 pb-20 safe-top">
      {/* Header */}
      <div className="mb-5 flex items-center gap-3">
        <div className="clay-orb flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] bg-gradient-to-br from-[#29EBB4] to-[#10CE99] text-[#06281E]">
          <Stethoscope className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-display truncate text-lg font-extrabold tracking-tight text-[#14192C] dark:text-white">
            {settings.studentName
              ? `Welcome, ${settings.studentName}`
              : 'MedTrack Setup'}
          </h1>
          <p className="text-xs font-semibold text-[#55607A] dark:text-[#A5B4CB]">
            Step {step} of 3 • Offline MBBS Attendance Tracker
          </p>
        </div>
      </div>

      {/* Sculpted Clay Stepper Bar */}
      <div className="mb-6 grid grid-cols-3 gap-2.5">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className={`h-2.5 rounded-full transition-all ${
              step >= n
                ? `${stepBarColors[n - 1]} shadow-sm`
                : 'clay-well'
            }`}
          />
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-4">
          <div className="clay-card p-5">
            <h2 className="font-display text-base font-extrabold text-[#14192C] dark:text-white">
              1st Year MBBS Targets
            </h2>
            <p className="mt-1 text-xs font-medium text-[#55607A] dark:text-[#A5B4CB]">
              Theory &amp; Practical attendance are tracked separately. Default
              thresholds follow your college criteria (Theory 80%, Practical
              75%).
            </p>

            <div className="mt-4 space-y-2.5">
              {buckets.map((bucket) => {
                const accent = getAccentClasses(bucket.color);
                return (
                  <div
                    key={bucket.id}
                    className="clay-card-sm flex items-center justify-between gap-2 p-3.5"
                  >
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${accent.pill}`}
                      >
                        {bucket.shortCode}
                      </span>
                      <span className="truncate text-sm font-bold text-[#14192C] dark:text-slate-100">
                        {bucket.subjectName}
                      </span>
                      <KindTag kind={bucket.kind} />
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs">
                        <span className="font-semibold text-[#55607A] dark:text-[#94A3B8]">
                          Min %
                        </span>
                        <input
                          type="number"
                          min={50}
                          max={99}
                          value={bucket.targetPct}
                          onChange={(e) => {
                            const val = Math.max(
                              50,
                              Math.min(99, Number(e.target.value) || 75)
                            );
                            setBuckets((prev) =>
                              prev.map((b) =>
                                b.id === bucket.id ? { ...b, targetPct: val } : b
                              )
                            );
                          }}
                          className="clay-well min-h-[42px] w-16 px-2 text-center text-base font-extrabold text-[#14192C] focus:outline-none dark:text-white"
                        />
                      </label>
                      {buckets.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveBucket(bucket.id)}
                          aria-label={`Remove ${bucket.subjectName} ${bucket.kind}`}
                          className="clay-btn flex h-9 w-9 items-center justify-center rounded-full text-[#64748B] hover:bg-rose-500/15 hover:text-[#EE4556]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add Custom Subject */}
            <div className="clay-violet mt-4 p-4">
              <h3 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
                Add Custom Subject
              </h3>
              <p className="mt-0.5 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                Add 2nd/3rd/4th year subjects, Clinical Postings, or any custom
                subject.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={newSubjName}
                  onChange={(e) => setNewSubjName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomSubject();
                    }
                  }}
                  placeholder="Subject name (e.g. Pathology)"
                  aria-label="Custom subject name"
                  className="clay-well min-h-[44px] px-3 text-base text-[#14192C] placeholder:text-[#64748B] focus:outline-none sm:col-span-5 dark:text-white"
                />
                <select
                  aria-label="Custom subject type"
                  value={newSubjKind}
                  onChange={(e) => {
                    const nextKind = e.target.value as BucketKind;
                    setNewSubjKind(nextKind);
                    setNewSubjTarget(nextKind === 'theory' ? 80 : 75);
                  }}
                  className="clay-well min-h-[44px] px-3 text-xs font-bold text-[#14192C] focus:outline-none sm:col-span-3 dark:text-white"
                >
                  <option value="theory">Theory</option>
                  <option value="practical">Practical</option>
                </select>
                <input
                  type="number"
                  min={50}
                  max={99}
                  aria-label="Custom subject target percentage"
                  value={newSubjTarget}
                  onChange={(e) =>
                    setNewSubjTarget(
                      Math.max(50, Math.min(99, Number(e.target.value) || 75))
                    )
                  }
                  className="clay-well min-h-[44px] px-3 text-center text-base font-bold text-[#14192C] focus:outline-none sm:col-span-2 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSubject}
                  className="clay-btn clay-btn-mint inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[16px] px-3 text-xs font-extrabold sm:col-span-2"
                >
                  <Plus className="h-4 w-4" /> Add
                </button>
              </div>
            </div>
          </div>

          <div className="clay-sky p-5">
            <h3 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
              College Calendar Rules
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1.5 block font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Saturday Schedule
                </span>
                <select
                  value={settings.saturdayRule}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      saturdayRule: e.target.value as SaturdayRule,
                    }))
                  }
                  className="clay-well min-h-[48px] w-full px-3 text-sm font-semibold text-[#14192C] focus:outline-none dark:text-white"
                >
                  <option value="all">Every Saturday is Working</option>
                  <option value="odd-only">2nd &amp; 4th Saturday Off</option>
                  <option value="none">All Saturdays Off</option>
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Prelim / Term End Date (Optional)
                </span>
                <input
                  type="date"
                  value={settings.termEndDate ?? ''}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      termEndDate: e.target.value || null,
                    }))
                  }
                  className="clay-well min-h-[48px] w-full px-3 text-base font-semibold text-[#14192C] focus:outline-none dark:text-white"
                />
              </label>
            </div>
          </div>

          <div className="flex gap-2.5 pt-1">
            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="clay-btn clay-btn-soft flex min-h-[52px] items-center justify-center gap-1 rounded-[20px] px-4 text-sm font-bold"
              >
                <ArrowLeft className="h-4 w-4" /> Profile
              </button>
            )}
            <button
              type="button"
              onClick={() => setStep(2)}
              className="clay-btn clay-btn-mint flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-[20px] text-sm font-extrabold"
            >
              Next
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="clay-card p-5">
            <h2 className="font-display text-base font-extrabold text-[#14192C] dark:text-white">
              Weekly Timetable (Mon–Sat)
            </h2>
            <p className="mt-1 text-xs font-medium text-[#55607A] dark:text-[#A5B4CB]">
              Pre-filled with your schedule (Anat 7L+6P, Physio 4L+2P, Biochem
              4L+2P). Adjust days or set weight = 2 if your college marks
              practicals by hours.
            </p>

            {/* Weekly summary pills */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {buckets.map((b) => (
                <span
                  key={b.id}
                  className="clay-well rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#334155] dark:text-[#CBD5E1]"
                >
                  {b.shortCode} {b.kind === 'theory' ? 'Th' : 'Pr'}:{' '}
                  <strong>{weeklyMap[b.id] ?? 0}/wk</strong>
                </span>
              ))}
            </div>

            {/* Day selector tabs */}
            <div className="mt-4 grid grid-cols-6 gap-1.5">
              {WEEKDAYS.map((dow) => (
                <button
                  key={dow}
                  type="button"
                  onClick={() => setActiveDay(dow)}
                  className={`clay-btn min-h-[44px] rounded-[16px] text-xs font-extrabold ${
                    activeDay === dow
                      ? 'clay-btn-violet'
                      : 'clay-btn-soft'
                  }`}
                >
                  {DAY_NAMES_SHORT[dow]}
                </button>
              ))}
            </div>

            {/* Slots for activeDay */}
            <div className="mt-3.5 space-y-2.5">
              {timetable
                .filter((s) => s.dayOfWeek === activeDay)
                .sort((a, b) => a.startTime.localeCompare(b.startTime))
                .map((slot) => {
                  const b = buckets.find((x) => x.id === slot.bucketId);
                  if (!b) return null;
                  const accent = getAccentClasses(b.color);
                  return (
                    <div
                      key={slot.id}
                      className="clay-card-sm flex items-center justify-between gap-2 px-3.5 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${accent.pill}`}
                          >
                            {b.shortCode}
                          </span>
                          <KindTag kind={b.kind} />
                          <span className="font-mono text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                            {slot.startTime}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-bold text-[#14192C] dark:text-slate-100">
                          {slot.label}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <select
                          aria-label="Class weight"
                          value={slot.weight}
                          onChange={(e) => {
                            const w = Number(e.target.value) || 1;
                            setTimetable((prev) =>
                              prev.map((s) =>
                                s.id === slot.id ? { ...s, weight: w } : s
                              )
                            );
                          }}
                          className="clay-well min-h-[40px] px-2.5 text-xs font-bold text-[#14192C] dark:text-white"
                        >
                          <option value={1}>1x</option>
                          <option value={2}>2h</option>
                          <option value={3}>3h</option>
                          <option value={4}>4h</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setTimetable((prev) =>
                              prev.filter((s) => s.id !== slot.id)
                            )
                          }
                          aria-label="Remove slot"
                          className="clay-btn flex h-10 w-10 items-center justify-center rounded-full text-[#64748B] hover:bg-rose-500/15 hover:text-[#EE4556]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Add slot row */}
            <div className="clay-well mt-4 grid grid-cols-1 gap-2 p-3.5 sm:grid-cols-12">
              <select
                value={newBucketId}
                onChange={(e) => setNewBucketId(e.target.value)}
                className="clay-card-sm min-h-[44px] px-3 text-xs font-bold sm:col-span-4 dark:text-white"
              >
                {buckets.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.shortCode} {b.kind === 'theory' ? 'Theory' : 'Practical'}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Label (optional)"
                className="clay-card-sm min-h-[44px] px-3 text-base sm:col-span-3 dark:text-white"
              />
              <input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="clay-card-sm min-h-[44px] px-2.5 text-sm sm:col-span-2 dark:text-white"
              />
              <select
                aria-label="New slot weight"
                value={newWeight}
                onChange={(e) => setNewWeight(Number(e.target.value) || 1)}
                className="clay-card-sm min-h-[44px] px-2 text-xs font-bold sm:col-span-1 dark:text-white"
              >
                <option value={1}>1x</option>
                <option value={2}>2h</option>
                <option value={3}>3h</option>
                <option value={4}>4h</option>
              </select>
              <button
                type="button"
                onClick={handleAddSlot}
                className="clay-btn clay-btn-sky inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[16px] px-3 text-xs font-extrabold sm:col-span-2"
              >
                <Plus className="h-4 w-4" /> Add
              </button>
            </div>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="clay-btn clay-btn-soft flex min-h-[52px] items-center justify-center gap-1 rounded-[20px] px-4 text-sm font-bold"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="clay-btn clay-btn-mint flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-[20px] text-sm font-extrabold"
            >
              Next
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="clay-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <h2 className="font-display text-base font-extrabold text-[#14192C] dark:text-white">
                  Seed Your Current Attendance
                </h2>
                <p className="mt-1 text-xs font-medium text-[#55607A] dark:text-[#A5B4CB]">
                  Enter your total <strong>Attended</strong> and{' '}
                  <strong>Classes Held</strong> from the last 2–3 months (leave
                  at 0/0 if starting fresh on Day 1).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEstimator((v) => !v)}
                className="clay-btn clay-btn-violet inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold"
              >
                <Calculator className="h-3.5 w-3.5" />
                {showEstimator ? 'Hide Estimator' : 'Estimate from %'}
              </button>
            </div>

            {showEstimator && (
              <div className="clay-violet mt-4 space-y-3 p-4">
                <p className="text-xs font-bold text-[#4C1D95] dark:text-[#DDD6FE]">
                  Only remember your rough %? Enter weeks since classes started
                  and your approximate % per subject:
                </p>
                <label className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-[#334155] dark:text-[#CBD5E1]">
                    Weeks elapsed so far:
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={52}
                    value={weeksElapsed}
                    onChange={(e) =>
                      setWeeksElapsed(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="clay-well min-h-[42px] w-20 px-2.5 text-center text-base font-extrabold"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {buckets.map((b) => (
                    <label key={b.id} className="text-xs">
                      <span className="block font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        {b.shortCode} {b.kind === 'theory' ? 'Th' : 'Pr'} %
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={approxPcts[b.id] ?? 80}
                        onChange={(e) =>
                          setApproxPcts((p) => ({
                            ...p,
                            [b.id]: Number(e.target.value) || 0,
                          }))
                        }
                        className="clay-well mt-1 min-h-[42px] w-full px-2.5 text-base font-bold"
                      />
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleApplyEstimator}
                  className="clay-btn clay-btn-mint min-h-[44px] rounded-[16px] px-4 text-xs font-extrabold"
                >
                  Apply Estimated Counts
                </button>
              </div>
            )}

            <label className="clay-well mt-4 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[#334155] dark:text-[#CBD5E1]">
                <Calendar className="h-4 w-4 text-[#0EA5E9]" />
                Counts above are complete up to:
              </span>
              <input
                type="date"
                value={settings.baselineDate}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, baselineDate: e.target.value }))
                }
                className="clay-card-sm min-h-[40px] px-2.5 text-sm font-bold dark:text-white"
              />
            </label>

            <div className="mt-4 space-y-2.5">
              {buckets.map((bucket) => {
                const pct = calcPct(
                  bucket.baselineAttended,
                  bucket.baselineConducted
                );
                const invalid =
                  bucket.baselineAttended > bucket.baselineConducted;
                return (
                  <div
                    key={bucket.id}
                    className={`p-3.5 ${invalid ? 'clay-coral' : 'clay-card-sm'}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold text-[#14192C] dark:text-white">
                          {bucket.subjectName}
                        </span>
                        <KindTag kind={bucket.kind} />
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                          pct === null
                            ? 'clay-well text-[#64748B]'
                            : pct >= bucket.targetPct
                            ? 'bg-emerald-500/15 text-[#15803D] dark:text-[#4ADE80]'
                            : 'bg-rose-500/15 text-[#BE123C] dark:text-[#FB7185]'
                        }`}
                      >
                        {pct !== null ? `${pct.toFixed(1)}%` : 'Fresh (0/0)'}
                      </span>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                      <label className="text-xs">
                        <span className="font-semibold text-[#55607A] dark:text-[#94A3B8]">
                          Attended
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={bucket.baselineAttended}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setBuckets((prev) =>
                              prev.map((b) =>
                                b.id === bucket.id
                                  ? { ...b, baselineAttended: val }
                                  : b
                              )
                            );
                          }}
                          className="clay-well mt-1 min-h-[44px] w-full px-3 text-base font-extrabold"
                        />
                      </label>
                      <label className="text-xs">
                        <span className="font-semibold text-[#55607A] dark:text-[#94A3B8]">
                          Total Held
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={bucket.baselineConducted}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setBuckets((prev) =>
                              prev.map((b) =>
                                b.id === bucket.id
                                  ? { ...b, baselineConducted: val }
                                  : b
                              )
                            );
                          }}
                          className="clay-well mt-1 min-h-[44px] w-full px-3 text-base font-extrabold"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            {bucketValidationError && (
              <p className="mt-3 text-xs font-bold text-[#EE4556]">
                {bucketValidationError}
              </p>
            )}
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="clay-btn clay-btn-soft flex min-h-[52px] items-center justify-center gap-1 rounded-[20px] px-4 text-sm font-bold"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <button
              type="button"
              disabled={Boolean(bucketValidationError)}
              onClick={handleFinish}
              className="clay-btn clay-btn-mint flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-[20px] text-sm font-extrabold disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Launch MedTrack
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
