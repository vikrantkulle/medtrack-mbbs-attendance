import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarOff,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { getAccentClasses, KindTag } from '../components/BucketBadge';
import { DAY_NAMES_SHORT, formatDisplayDate } from '../domain/dates';
import {
  getIndiaPublicHolidayPresets,
  getWeeklyUnitsMap,
} from '../domain/presets';
import { hashPin, isValidFourDigitPin } from '../domain/security';
import type {
  BucketAccent,
  BucketKind,
  DayOfWeek,
  RoundingMode,
  SaturdayRule,
  SubjectBucket,
  ThemePreference,
  TimetableSlot,
} from '../domain/types';
import { downloadExcelBackup } from '../reports/excelBackup';
import {
  downloadPdfReport,
  shareOrDownloadPdfReport,
} from '../reports/pdfReport';
import { useAppState } from '../state/AppStateContext';
import {
  exportStateAsJson,
  exportSummaryAsCsv,
  importStateFromJson,
} from '../storage/db';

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

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const SettingsPage: React.FC = () => {
  const {
    state,
    todayKey,
    bucketStats,
    addHoliday,
    removeHoliday,
    updateBuckets,
    updateTimetable,
    updateSettings,
    replaceEntireState,
    resetAllData,
    showToast,
  } = useAppState();

  const [section, setSection] = useState<
    'baseline' | 'timetable' | 'holidays' | 'rules'
  >('baseline');

  // Local draft for baseline edits
  const [draftBuckets, setDraftBuckets] = useState<SubjectBucket[]>(
    state.buckets
  );
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjKind, setNewSubjKind] = useState<BucketKind>('theory');
  const [newSubjTarget, setNewSubjTarget] = useState(80);

  // Profile & PIN editor
  const [profileName, setProfileName] = useState(state.settings.studentName);
  const [profileBatch, setProfileBatch] = useState(state.settings.batchTag);
  const [profilePin, setProfilePin] = useState('');

  // Export UI state
  const [exportBusy, setExportBusy] = useState(false);

  // Timetable draft state
  const [activeDay, setActiveDay] = useState<DayOfWeek>(1);
  const [slotBucketId, setSlotBucketId] = useState(
    state.buckets[0]?.id ?? 'anat-theory'
  );
  const [slotLabel, setSlotLabel] = useState('');
  const [slotTime, setSlotTime] = useState('09:00');
  const [slotWeight, setSlotWeight] = useState(1);

  // Holiday form state
  const [holStart, setHolStart] = useState(todayKey);
  const [holEnd, setHolEnd] = useState(todayKey);
  const [holTitle, setHolTitle] = useState('');

  // Confirm reset
  const [confirmReset, setConfirmReset] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const weeklyMap = useMemo(
    () => getWeeklyUnitsMap(state.timetable),
    [state.timetable]
  );

  const handleSaveBaselines = () => {
    for (const b of draftBuckets) {
      if (b.baselineAttended > b.baselineConducted) {
        showToast(
          `${b.subjectName} (${b.kind}): Attended cannot exceed Total Held.`
        );
        return;
      }
    }
    updateBuckets(draftBuckets);
    showToast('Baseline totals updated');
  };

  const handleAddBucket = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newSubjName.trim();
    if (!name) return;
    const code = name.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase() || 'SUBJ';
    const next: SubjectBucket = {
      id: `${code.toLowerCase()}-${newSubjKind}-${Date.now().toString(36)}`,
      subjectName: name,
      shortCode: code,
      kind: newSubjKind,
      targetPct: Math.max(50, Math.min(99, newSubjTarget)),
      color: ACCENTS[draftBuckets.length % ACCENTS.length],
      baselineAttended: 0,
      baselineConducted: 0,
      baselineDuty: 0,
    };
    const updated = [...draftBuckets, next];
    setDraftBuckets(updated);
    updateBuckets(updated);
    setNewSubjName('');
    showToast(`Added ${name} (${newSubjKind})`);
  };

  const handleAddTimetableSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const bucket = state.buckets.find((b) => b.id === slotBucketId);
    if (!bucket) return;
    const slot: TimetableSlot = {
      id: `slot-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 5)}`,
      dayOfWeek: activeDay,
      bucketId: slotBucketId,
      label:
        slotLabel.trim() ||
        `${bucket.subjectName} ${bucket.kind === 'theory' ? 'Lec' : 'Prac'}`,
      startTime: slotTime || '09:00',
      weight: Math.max(1, Math.min(4, slotWeight)),
    };
    updateTimetable([...state.timetable, slot]);
    setSlotLabel('');
    showToast('Added class to weekly timetable');
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holStart) return;
    addHoliday(holStart, holEnd || holStart, holTitle || 'College Holiday');
    setHolTitle('');
  };

  const handleImportPublicHolidays = () => {
    const year = Number(todayKey.slice(0, 4));
    const presets = getIndiaPublicHolidayPresets(year);
    let added = 0;
    for (const p of presets) {
      const exists = state.holidays.some(
        (h) => h.startDate === p.startDate && h.endDate === p.endDate
      );
      if (!exists) {
        addHoliday(p.startDate, p.endDate, p.title);
        added++;
      }
    }
    showToast(
      added > 0
        ? `Added ${added} national holidays for ${year}`
        : `National holidays for ${year} are already present`
    );
  };

  const handleExportJson = () => {
    const json = exportStateAsJson(state);
    triggerDownload(
      json,
      `medtrack-backup-${todayKey}.json`,
      'application/json'
    );
    updateSettings({ lastBackupAt: Date.now() });
    showToast('JSON backup downloaded');
  };

  const handleExportCsv = () => {
    const csv = exportSummaryAsCsv(
      bucketStats.map((s) => ({
        subject: s.bucket.subjectName,
        type: s.bucket.kind,
        attended: s.attended,
        conducted: s.conducted,
        pct: s.pct,
        targetPct: s.bucket.targetPct,
        safeBunks: s.safeBunks,
        recoveryNeeded: s.recoveryNeeded,
      }))
    );
    triggerDownload(csv, `medtrack-summary-${todayKey}.csv`, 'text/csv');
    showToast('CSV summary downloaded');
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = importStateFromJson(text);
      replaceEntireState(restored);
      setDraftBuckets(restored.buckets);
      setProfileName(restored.settings.studentName);
      setProfileBatch(restored.settings.batchTag);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid JSON backup');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = profileName.trim();
    if (cleanName.length < 2) {
      showToast('Enter a valid name (at least 2 characters).');
      return;
    }
    if (profilePin && !isValidFourDigitPin(profilePin)) {
      showToast('PIN must be exactly 4 digits.');
      return;
    }
    const nameChanged =
      cleanName.toLowerCase() !== state.settings.studentName.trim().toLowerCase();
    if (nameChanged && !profilePin && state.settings.pinHash) {
      showToast('Enter your 4-digit PIN to update your profile name.');
      return;
    }
    const nextPinHash = profilePin
      ? hashPin(cleanName, profilePin)
      : state.settings.pinHash;

    updateSettings({
      studentName: cleanName,
      batchTag: profileBatch.trim(),
      pinHash: nextPinHash,
    });
    setProfilePin('');
    showToast('Profile updated');
  };

  const handleExportExcel = async () => {
    setExportBusy(true);
    try {
      const file = await downloadExcelBackup(state, todayKey);
      updateSettings({ lastBackupAt: Date.now() }, false);
      showToast(`Downloaded ${file}`);
    } catch {
      showToast('Excel backup failed.');
    } finally {
      setExportBusy(false);
    }
  };

  const handleSharePdf = async () => {
    setExportBusy(true);
    try {
      const res = await shareOrDownloadPdfReport(state, todayKey);
      showToast(
        res.outcome === 'shared'
          ? 'KPI PDF Report shared!'
          : `Downloaded ${res.filename}`
      );
    } catch {
      showToast('Could not generate KPI PDF.');
    } finally {
      setExportBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    setExportBusy(true);
    try {
      const file = await downloadPdfReport(state, todayKey);
      showToast(`Downloaded ${file}`);
    } catch {
      showToast('Could not generate KPI PDF.');
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation Clay Pill Dock */}
      <div className="clay-well grid grid-cols-2 gap-1.5 p-1.5 sm:grid-cols-4">
        {(
          [
            ['baseline', 'Baseline'],
            ['timetable', 'Timetable'],
            ['holidays', 'Holidays'],
            ['rules', 'Rules & Data'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`clay-btn min-h-[42px] rounded-[14px] px-2 text-xs font-extrabold ${
              section === key
                ? 'clay-btn-violet'
                : 'text-[#55607A] hover:text-[#14192C] dark:text-[#94A3B8] dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* SECTION 1: BASELINE & SUBJECTS */}
      {section === 'baseline' && (
        <div className="space-y-4">
          <div className="clay-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
                  2–3 Month Baseline Totals
                </h2>
                <p className="text-xs font-medium text-[#55607A] dark:text-[#A5B4CB]">
                  Update starting totals or target % without losing daily logs.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveBaselines}
                className="clay-btn clay-btn-mint inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-extrabold"
              >
                <Save className="h-3.5 w-3.5" /> Save
              </button>
            </div>

            <label className="clay-well mt-3.5 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
              <span className="font-bold text-[#334155] dark:text-[#CBD5E1]">
                Baseline Cutoff Date (logs after this date add on top):
              </span>
              <input
                type="date"
                value={state.settings.baselineDate}
                onChange={(e) =>
                  updateSettings({ baselineDate: e.target.value })
                }
                className="clay-card-sm min-h-[40px] px-2.5 text-sm font-bold dark:text-white"
              />
            </label>

            <div className="mt-3.5 space-y-2.5">
              {draftBuckets.map((b) => {
                const accent = getAccentClasses(b.color);
                return (
                  <div key={b.id} className="clay-card-sm p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${accent.pill}`}
                        >
                          {b.shortCode}
                        </span>
                        <span className="truncate text-sm font-extrabold text-[#14192C] dark:text-white">
                          {b.subjectName}
                        </span>
                        <KindTag kind={b.kind} />
                      </div>
                      <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs">
                        <span className="font-semibold text-[#55607A] dark:text-[#94A3B8]">
                          Target %
                        </span>
                        <input
                          type="number"
                          min={50}
                          max={99}
                          value={b.targetPct}
                          onChange={(e) => {
                            const val = Math.max(
                              50,
                              Math.min(99, Number(e.target.value) || 75)
                            );
                            setDraftBuckets((prev) =>
                              prev.map((x) =>
                                x.id === b.id ? { ...x, targetPct: val } : x
                              )
                            );
                          }}
                          className="clay-well min-h-[40px] w-16 px-2 text-center text-sm font-extrabold"
                        />
                      </label>
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-2">
                      <label className="text-[11px]">
                        <span className="font-semibold text-[#55607A] dark:text-[#94A3B8]">
                          Attended
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={b.baselineAttended}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Number(e.target.value) || 0
                            );
                            setDraftBuckets((prev) =>
                              prev.map((x) =>
                                x.id === b.id
                                  ? { ...x, baselineAttended: val }
                                  : x
                              )
                            );
                          }}
                          className="clay-well mt-1 min-h-[42px] w-full px-2 text-base font-extrabold"
                        />
                      </label>
                      <label className="text-[11px]">
                        <span className="font-semibold text-[#55607A] dark:text-[#94A3B8]">
                          Total Held
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={b.baselineConducted}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Number(e.target.value) || 0
                            );
                            setDraftBuckets((prev) =>
                              prev.map((x) =>
                                x.id === b.id
                                  ? { ...x, baselineConducted: val }
                                  : x
                              )
                            );
                          }}
                          className="clay-well mt-1 min-h-[42px] w-full px-2 text-base font-extrabold"
                        />
                      </label>
                      <label className="text-[11px]">
                        <span className="font-semibold text-[#55607A] dark:text-[#94A3B8]">
                          Past OD/Med
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={b.baselineDuty}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Number(e.target.value) || 0
                            );
                            setDraftBuckets((prev) =>
                              prev.map((x) =>
                                x.id === b.id ? { ...x, baselineDuty: val } : x
                              )
                            );
                          }}
                          className="clay-well mt-1 min-h-[42px] w-full px-2 text-base font-extrabold"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add Custom Subject Bucket */}
          <form onSubmit={handleAddBucket} className="clay-violet p-4 sm:p-5">
            <h3 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
              Add Custom Subject Bucket
            </h3>
            <p className="mt-0.5 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
              Useful for Community Medicine, 2nd Year MBBS, or Clinical Postings.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={newSubjName}
                onChange={(e) => setNewSubjName(e.target.value)}
                placeholder="Subject name (e.g. Pathology)"
                className="clay-well min-h-[44px] px-3 text-base sm:col-span-5"
              />
              <select
                value={newSubjKind}
                onChange={(e) => setNewSubjKind(e.target.value as BucketKind)}
                className="clay-well min-h-[44px] px-3 text-xs font-bold sm:col-span-3"
              >
                <option value="theory">Theory</option>
                <option value="practical">Practical</option>
              </select>
              <input
                type="number"
                min={50}
                max={99}
                value={newSubjTarget}
                onChange={(e) => setNewSubjTarget(Number(e.target.value) || 80)}
                className="clay-well min-h-[44px] px-3 text-base font-bold sm:col-span-2"
              />
              <button
                type="submit"
                className="clay-btn clay-btn-mint inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[16px] px-3 text-xs font-extrabold sm:col-span-2"
              >
                <Plus className="h-4 w-4" /> Add
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECTION 2: TIMETABLE */}
      {section === 'timetable' && (
        <div className="clay-card space-y-4 p-4 sm:p-5">
          <div>
            <h2 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
              Weekly Timetable Editor
            </h2>
            <p className="text-xs font-medium text-[#55607A] dark:text-[#A5B4CB]">
              Changes only affect upcoming unlogged days. Past attendance logs
              remain untouched.
            </p>
          </div>

          <label className="block text-xs">
            <span className="mb-1.5 block font-bold text-[#334155] dark:text-[#CBD5E1]">
              Saturday Rule
            </span>
            <select
              value={state.settings.saturdayRule}
              onChange={(e) =>
                updateSettings({
                  saturdayRule: e.target.value as SaturdayRule,
                })
              }
              className="clay-well min-h-[48px] w-full px-3 text-sm font-bold text-[#14192C] dark:text-white"
            >
              <option value="all">Every Saturday is Working</option>
              <option value="odd-only">2nd &amp; 4th Saturday Off</option>
              <option value="none">All Saturdays Off</option>
            </select>
          </label>

          <div className="flex flex-wrap gap-1.5">
            {state.buckets.map((b) => (
              <span
                key={b.id}
                className="clay-well rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#334155] dark:text-[#CBD5E1]"
              >
                {b.shortCode} {b.kind === 'theory' ? 'Th' : 'Pr'}:{' '}
                <strong>{weeklyMap[b.id] ?? 0}/wk</strong>
              </span>
            ))}
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {WEEKDAYS.map((dow) => (
              <button
                key={dow}
                type="button"
                onClick={() => setActiveDay(dow)}
                className={`clay-btn min-h-[44px] rounded-[16px] text-xs font-extrabold ${
                  activeDay === dow ? 'clay-btn-violet' : 'clay-btn-soft'
                }`}
              >
                {DAY_NAMES_SHORT[dow]}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {state.timetable
              .filter((s) => s.dayOfWeek === activeDay)
              .sort((a, b) => a.startTime.localeCompare(b.startTime))
              .map((slot) => {
                const b = state.buckets.find((x) => x.id === slot.bucketId);
                if (!b) return null;
                const accent = getAccentClasses(b.color);
                return (
                  <div
                    key={slot.id}
                    className="clay-card-sm flex items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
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
                      <p className="mt-1 truncate text-xs font-bold text-[#14192C] dark:text-white">
                        {slot.label}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={slot.weight}
                        onChange={(e) => {
                          const w = Number(e.target.value) || 1;
                          updateTimetable(
                            state.timetable.map((x) =>
                              x.id === slot.id ? { ...x, weight: w } : x
                            )
                          );
                        }}
                        className="clay-well min-h-[40px] px-2 text-xs font-bold"
                      >
                        <option value={1}>1x</option>
                        <option value={2}>2h</option>
                        <option value={3}>3h</option>
                        <option value={4}>4h</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          updateTimetable(
                            state.timetable.filter((x) => x.id !== slot.id)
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

          <form
            onSubmit={handleAddTimetableSlot}
            className="clay-well grid grid-cols-1 gap-2 p-3.5 sm:grid-cols-12"
          >
            <select
              value={slotBucketId}
              onChange={(e) => setSlotBucketId(e.target.value)}
              className="clay-card-sm min-h-[44px] px-2.5 text-xs font-bold sm:col-span-4"
            >
              {state.buckets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.shortCode} {b.kind === 'theory' ? 'Theory' : 'Practical'}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={slotLabel}
              onChange={(e) => setSlotLabel(e.target.value)}
              placeholder="Slot label"
              className="clay-card-sm min-h-[44px] px-2.5 text-base sm:col-span-3"
            />
            <input
              type="time"
              value={slotTime}
              onChange={(e) => setSlotTime(e.target.value)}
              className="clay-card-sm min-h-[44px] px-2 text-sm sm:col-span-2"
            />
            <select
              value={slotWeight}
              onChange={(e) => setSlotWeight(Number(e.target.value) || 1)}
              className="clay-card-sm min-h-[44px] px-2 text-xs font-bold sm:col-span-1"
            >
              <option value={1}>1x</option>
              <option value={2}>2h</option>
              <option value={3}>3h</option>
              <option value={4}>4h</option>
            </select>
            <button
              type="submit"
              className="clay-btn clay-btn-mint inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[16px] px-3 text-xs font-extrabold sm:col-span-2"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </form>
        </div>
      )}

      {/* SECTION 3: HOLIDAYS & VACATIONS */}
      {section === 'holidays' && (
        <div className="space-y-4">
          <form onSubmit={handleAddHoliday} className="clay-sky space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
                  Add Holiday or Vacation Range
                </h2>
                <p className="text-xs font-medium text-[#075985]/90 dark:text-[#BAE6FD]">
                  Excluded from Today, Unmarked Days, and the Leave Simulator.
                </p>
              </div>
              <button
                type="button"
                onClick={handleImportPublicHolidays}
                className="clay-btn clay-btn-soft min-h-[40px] shrink-0 rounded-full px-3.5 text-[11px] font-extrabold"
              >
                + Gazette Preset
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="text-xs">
                <span className="mb-1 block font-bold text-[#075985] dark:text-[#BAE6FD]">
                  Start Date
                </span>
                <input
                  type="date"
                  value={holStart}
                  onChange={(e) => {
                    setHolStart(e.target.value);
                    if (holEnd < e.target.value) setHolEnd(e.target.value);
                  }}
                  className="clay-well min-h-[46px] w-full px-3 text-base font-bold"
                />
              </label>
              <label className="text-xs">
                <span className="mb-1 block font-bold text-[#075985] dark:text-[#BAE6FD]">
                  End Date
                </span>
                <input
                  type="date"
                  value={holEnd}
                  onChange={(e) => setHolEnd(e.target.value)}
                  className="clay-well min-h-[46px] w-full px-3 text-base font-bold"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={holTitle}
                onChange={(e) => setHolTitle(e.target.value)}
                placeholder="e.g., Diwali Break, College Fest, Winter Vacation"
                className="clay-well min-h-[48px] flex-1 px-3.5 text-base"
              />
              <button
                type="submit"
                className="clay-btn clay-btn-mint min-h-[48px] rounded-[18px] px-5 text-xs font-extrabold"
              >
                Add
              </button>
            </div>
          </form>

          <div className="clay-card p-4 sm:p-5">
            <h3 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
              Saved Holidays ({state.holidays.length})
            </h3>
            {state.holidays.length === 0 ? (
              <p className="mt-2 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                No holidays configured yet.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {state.holidays
                  .slice()
                  .sort((a, b) => a.startDate.localeCompare(b.startDate))
                  .map((h) => (
                    <div
                      key={h.id}
                      className="clay-card-sm flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="clay-orb flex h-8 w-8 items-center justify-center rounded-full bg-[#DCF2FF] text-[#0284C7] dark:bg-[#133854] dark:text-[#7DD3FC]">
                          <CalendarOff className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="font-extrabold text-[#14192C] dark:text-white">
                            {h.title}
                          </p>
                          <p className="text-[11px] font-medium text-[#55607A] dark:text-[#A5B4CB]">
                            {h.startDate === h.endDate
                              ? formatDisplayDate(h.startDate)
                              : `${formatDisplayDate(
                                  h.startDate
                                )} → ${formatDisplayDate(h.endDate)}`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeHoliday(h.id)}
                        aria-label="Remove holiday"
                        className="clay-btn clay-btn-soft flex h-9 w-9 items-center justify-center rounded-full text-[#64748B] hover:text-[#EE4556]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: PROFILE, PDF, RULES & BACKUP */}
      {section === 'rules' && (
        <div className="space-y-4">
          {/* Student Profile & PIN */}
          <form onSubmit={handleSaveProfile} className="clay-violet space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
                Student Profile &amp; 4-Digit PIN
              </h2>
              <button
                type="submit"
                className="clay-btn clay-btn-mint inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold"
              >
                <Save className="h-3.5 w-3.5" /> Save Profile
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <label className="text-xs">
                <span className="mb-1 block font-bold text-[#475569] dark:text-[#CBD5E1]">
                  Full Name
                </span>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Student Name"
                  className="clay-well min-h-[46px] w-full px-3 text-base"
                />
              </label>

              <label className="text-xs">
                <span className="mb-1 block font-bold text-[#475569] dark:text-[#CBD5E1]">
                  Batch / Roll No
                </span>
                <input
                  type="text"
                  value={profileBatch}
                  onChange={(e) => setProfileBatch(e.target.value)}
                  placeholder="e.g. Batch A"
                  className="clay-well min-h-[46px] w-full px-3 text-base"
                />
              </label>

              <label className="text-xs">
                <span className="mb-1 flex items-center gap-1 font-bold text-[#475569] dark:text-[#CBD5E1]">
                  <KeyRound className="h-3 w-3 text-[#7C5CFF] dark:text-[#A78BFA]" />
                  {state.settings.pinHash ? 'Change / Verify PIN' : 'Set 4-Digit PIN'}
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={profilePin}
                  onChange={(e) =>
                    setProfilePin(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="4 digits"
                  className="clay-well min-h-[46px] w-full px-3 font-mono text-base tracking-widest"
                />
              </label>
            </div>

            <label className="clay-card-sm flex min-h-[48px] items-center justify-between gap-2 px-3.5 py-2 text-xs">
              <span className="font-semibold text-[#14192C] dark:text-white">
                Require 4-Digit PIN when opening app
              </span>
              <input
                type="checkbox"
                disabled={!state.settings.pinHash && !isValidFourDigitPin(profilePin)}
                checked={state.settings.pinLockEnabled}
                onChange={(e) =>
                  updateSettings({ pinLockEnabled: e.target.checked }, false)
                }
                className="h-5 w-5 accent-[#7C5CFF]"
              />
            </label>
          </form>

          {/* 1-Page KPI PDF Report */}
          <div className="clay-berry space-y-3 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="clay-orb flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F9A8D4] to-[#EC4899] text-[#500724]">
                <FileText className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
                  1-Page KPI PDF Attendance Report
                </h3>
                <p className="text-xs font-medium text-[#831843]/85 dark:text-[#FBCFE8]">
                  Generates a clean single-page A4 vector PDF with overall KPIs,
                  6 subject cards, and a full lecture breakdown table.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={exportBusy}
                onClick={handleSharePdf}
                className="clay-btn clay-btn-mint inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[18px] px-3 text-xs font-extrabold disabled:opacity-50"
              >
                <Share2 className="h-4 w-4" />
                Share Report PDF
              </button>
              <button
                type="button"
                disabled={exportBusy}
                onClick={handleDownloadPdf}
                className="clay-btn clay-btn-soft inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[18px] px-3 text-xs font-extrabold disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                Download PDF
              </button>
            </div>
          </div>

          {/* Calculation & Display Rules */}
          <div className="clay-card space-y-3 p-4 sm:p-5">
            <h2 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
              Calculation &amp; Display Rules
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs">
                <span className="mb-1 block font-bold text-[#55607A] dark:text-[#A5B4CB]">
                  Threshold Rounding Mode
                </span>
                <select
                  value={state.settings.roundingMode}
                  onChange={(e) =>
                    updateSettings({
                      roundingMode: e.target.value as RoundingMode,
                    })
                  }
                  className="clay-well min-h-[46px] w-full px-3 text-xs font-bold"
                >
                  <option value="strict">
                    Strict (e.g. ≥ 80.00% required)
                  </option>
                  <option value="round-half-up">
                    Nearest Integer (79.5% rounds to 80%)
                  </option>
                </select>
              </label>

              <label className="text-xs">
                <span className="mb-1 block font-bold text-[#55607A] dark:text-[#A5B4CB]">
                  Safety Buffer Warning (+%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={state.settings.safetyBufferPct}
                  onChange={(e) =>
                    updateSettings({
                      safetyBufferPct: Math.max(
                        0,
                        Math.min(10, Number(e.target.value) || 0)
                      ),
                    })
                  }
                  className="clay-well min-h-[46px] w-full px-3 text-base font-bold"
                />
              </label>

              <label className="text-xs">
                <span className="mb-1 block font-bold text-[#55607A] dark:text-[#A5B4CB]">
                  Term / Exam Cutoff Date (Feasibility check)
                </span>
                <input
                  type="date"
                  value={state.settings.termEndDate ?? ''}
                  onChange={(e) =>
                    updateSettings({ termEndDate: e.target.value || null })
                  }
                  className="clay-well min-h-[46px] w-full px-3 text-base font-bold"
                />
              </label>

              <label className="text-xs">
                <span className="mb-1 block font-bold text-[#55607A] dark:text-[#A5B4CB]">
                  App Theme
                </span>
                <select
                  value={state.settings.theme}
                  onChange={(e) =>
                    updateSettings({ theme: e.target.value as ThemePreference })
                  }
                  className="clay-well min-h-[46px] w-full px-3 text-xs font-bold"
                >
                  <option value="dark">Dark (Default)</option>
                  <option value="light">Light</option>
                  <option value="system">Match Device</option>
                </select>
              </label>
            </div>

            <label className="clay-card-sm flex min-h-[48px] items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-[#14192C] dark:text-white">
                Count On-Duty / Medical Leave as Present
              </span>
              <input
                type="checkbox"
                checked={state.settings.includeDutyAsPresent}
                onChange={(e) =>
                  updateSettings({ includeDutyAsPresent: e.target.checked })
                }
                className="h-5 w-5 accent-[#12D6A0]"
              />
            </label>
          </div>

          {/* Backup & Portability */}
          <div className="clay-sky space-y-3 p-4 sm:p-5">
            <div>
              <h3 className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
                Backup &amp; Portability
              </h3>
              <p className="text-xs font-medium text-[#075985]/90 dark:text-[#BAE6FD]">
                All data lives offline on your device. Export a JSON backup
                periodically so clearing browser data never loses logs.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                disabled={exportBusy}
                onClick={handleExportExcel}
                className="clay-btn clay-btn-mint inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[18px] px-3 text-xs font-extrabold disabled:opacity-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Excel (.xlsx)
              </button>

              <button
                type="button"
                onClick={handleExportJson}
                className="clay-btn clay-btn-violet inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[18px] px-3 text-xs font-extrabold"
              >
                <Download className="h-4 w-4" />
                Export JSON
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleRestoreJson}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="clay-btn clay-btn-soft inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[18px] px-3 text-xs font-extrabold"
              >
                <Upload className="h-4 w-4" />
                Restore JSON
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="clay-btn clay-btn-soft inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[18px] px-3 text-xs font-extrabold"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export CSV
              </button>
            </div>

            {state.settings.lastBackupAt && (
              <p className="text-[11px] font-semibold text-[#075985]/80 dark:text-[#BAE6FD]/80">
                Last backed up:{' '}
                {new Date(state.settings.lastBackupAt).toLocaleString()}
              </p>
            )}
          </div>

          {/* Reset Danger Zone */}
          <div className="clay-coral p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-extrabold text-[#9F1239] dark:text-[#FDA4AF]">
                  Reset All Data
                </h3>
                <p className="text-xs font-medium text-[#9F1239]/80 dark:text-[#FDA4AF]/80">
                  Clears logs, holidays, and resets to onboarding.
                </p>
              </div>
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="clay-btn clay-btn-soft inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-extrabold text-[#E11D48] dark:text-[#FB7185]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="clay-btn clay-btn-soft min-h-[42px] rounded-full px-3.5 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setConfirmReset(false);
                      await resetAllData();
                    }}
                    className="clay-btn clay-btn-coral min-h-[42px] rounded-full px-4 text-xs font-extrabold"
                  >
                    Confirm Reset
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
