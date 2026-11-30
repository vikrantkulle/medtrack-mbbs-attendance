import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Share2,
  ShieldCheck,
  TrendingDown,
} from 'lucide-react';
import { getAccentClasses, KindTag } from '../components/BucketBadge';
import type { BucketStats } from '../domain/types';
import {
  downloadPdfReport,
  shareOrDownloadPdfReport,
} from '../reports/pdfReport';
import { useAppState } from '../state/AppStateContext';

const RadialGauge: React.FC<{
  pct: number | null;
  targetPct: number;
  zone: BucketStats['statusZone'];
}> = ({ pct, targetPct, zone }) => {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const clamped = pct === null ? 0 : Math.min(100, Math.max(0, pct));
  const dashOffset = circumference * (1 - clamped / 100);

  const strokeClass =
    zone === 'danger' || zone === 'critical-impossible'
      ? 'stroke-[#EE4556]'
      : zone === 'buffer'
      ? 'stroke-[#F59E0B]'
      : zone === 'empty'
      ? 'stroke-slate-400'
      : 'stroke-[#12D6A0]';

  // Target tick mark angle
  const angleRad = ((targetPct / 100) * 360 - 90) * (Math.PI / 180);
  const tx1 = 34 + (radius - 5) * Math.cos(angleRad);
  const ty1 = 34 + (radius - 5) * Math.sin(angleRad);
  const tx2 = 34 + (radius + 5) * Math.cos(angleRad);
  const ty2 = 34 + (radius + 5) * Math.sin(angleRad);

  return (
    <div className="clay-orb relative flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full bg-white/90 dark:bg-[#0D1328]">
      <svg className="h-[68px] w-[68px]" viewBox="0 0 68 68">
        <circle
          cx="34"
          cy="34"
          r={radius}
          fill="none"
          className="stroke-slate-200 dark:stroke-white/10"
          strokeWidth="6"
        />
        <circle
          cx="34"
          cy="34"
          r={radius}
          fill="none"
          className={`${strokeClass} motion-safe-animate transition-all duration-300`}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 34 34)"
        />
        <line
          x1={tx1}
          y1={ty1}
          x2={tx2}
          y2={ty2}
          className="stroke-slate-500 dark:stroke-slate-300"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-xs font-extrabold tabular-nums text-[#14192C] dark:text-white">
        {pct === null ? '—' : `${pct.toFixed(0)}%`}
      </span>
    </div>
  );
};

export const DashboardPage: React.FC = () => {
  const { state, todayKey, bucketStats, updateSettings, showToast } =
    useAppState();
  const [filterKind, setFilterKind] = useState<'all' | 'theory' | 'practical'>(
    'all'
  );
  const [pdfBusy, setPdfBusy] = useState(false);

  const handleSharePdf = async () => {
    setPdfBusy(true);
    try {
      const res = await shareOrDownloadPdfReport(state, todayKey);
      if (res.outcome === 'shared') {
        showToast('Attendance KPI PDF shared!');
      } else if (res.outcome === 'downloaded') {
        showToast(`Downloaded ${res.filename}`);
      }
    } catch {
      showToast('Could not generate PDF report.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    try {
      const filename = await downloadPdfReport(state, todayKey);
      showToast(`Downloaded ${filename}`);
    } catch {
      showToast('Could not generate PDF report.');
    } finally {
      setPdfBusy(false);
    }
  };

  const summary = useMemo(() => {
    const theory = bucketStats.filter((s) => s.bucket.kind === 'theory');
    const prac = bucketStats.filter((s) => s.bucket.kind === 'practical');

    const avg = (list: BucketStats[]) => {
      const att = list.reduce((sum, s) => sum + s.attended, 0);
      const cond = list.reduce((sum, s) => sum + s.conducted, 0);
      return cond > 0 ? (att * 100) / cond : null;
    };

    const atRisk = bucketStats.filter(
      (s) =>
        s.statusZone === 'danger' || s.statusZone === 'critical-impossible'
    ).length;

    return {
      theoryPct: avg(theory),
      pracPct: avg(prac),
      atRisk,
    };
  }, [bucketStats]);

  const visibleStats = useMemo(
    () =>
      filterKind === 'all'
        ? bucketStats
        : bucketStats.filter((s) => s.bucket.kind === filterKind),
    [bucketStats, filterKind]
  );

  return (
    <div className="space-y-4">
      {/* Multi-color Bento KPI Strip (2-up + span on narrow phones) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="clay-sky p-3.5 sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#0369A1] dark:text-[#7DD3FC]">
            Theory Overall
          </p>
          <p className="font-display mt-1 text-2xl font-extrabold tabular-nums text-[#14192C] dark:text-white">
            {summary.theoryPct !== null
              ? `${summary.theoryPct.toFixed(1)}%`
              : '—'}
          </p>
          <p className="text-[11px] font-semibold text-[#0284C7]/80 dark:text-[#BAE6FD]/75">
            Target ≥ 80%
          </p>
        </div>

        <div className="clay-berry p-3.5 sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#9D174D] dark:text-[#F9A8D4]">
            Practical Overall
          </p>
          <p className="font-display mt-1 text-2xl font-extrabold tabular-nums text-[#14192C] dark:text-white">
            {summary.pracPct !== null ? `${summary.pracPct.toFixed(1)}%` : '—'}
          </p>
          <p className="text-[11px] font-semibold text-[#BE185D]/80 dark:text-[#FBCFE8]/75">
            Target ≥ 75%
          </p>
        </div>

        <div
          className={`col-span-2 p-3.5 sm:col-span-1 sm:p-4 ${
            summary.atRisk > 0 ? 'clay-coral' : 'clay-mint'
          }`}
        >
          <p
            className={`text-[11px] font-bold uppercase tracking-wide ${
              summary.atRisk > 0
                ? 'text-[#9F1239] dark:text-[#FDA4AF]'
                : 'text-[#065F46] dark:text-[#6EE7B7]'
            }`}
          >
            At-Risk Buckets
          </p>
          <div className="mt-1 flex items-baseline justify-between sm:block">
            <p
              className={`font-display text-2xl font-extrabold tabular-nums ${
                summary.atRisk > 0
                  ? 'text-[#E11D48] dark:text-[#FB7185]'
                  : 'text-[#15803D] dark:text-[#34D399]'
              }`}
            >
              {summary.atRisk} / {bucketStats.length}
            </p>
            <p className="text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1]">
              {summary.atRisk === 0 ? 'All Clear' : 'Action needed'}
            </p>
          </div>
        </div>
      </div>

      {/* Filter & OD toggle */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="clay-well grid w-full grid-cols-3 gap-1.5 p-1.5 sm:inline-flex sm:w-auto">
          {(['all', 'theory', 'practical'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterKind(k)}
              className={`clay-btn min-h-[42px] rounded-[14px] px-2 text-xs font-extrabold capitalize sm:px-4 ${
                filterKind === k
                  ? 'clay-btn-violet'
                  : 'text-[#55607A] hover:text-[#14192C] dark:text-[#94A3B8] dark:hover:text-white'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            updateSettings({
              includeDutyAsPresent: !state.settings.includeDutyAsPresent,
            })
          }
          className={`clay-btn inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full px-4 text-xs font-extrabold sm:w-auto ${
            state.settings.includeDutyAsPresent
              ? 'clay-btn-sky'
              : 'clay-btn-soft'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          OD / Med:{' '}
          {state.settings.includeDutyAsPresent ? 'Counted' : 'Excluded'}
        </button>
      </div>

      {/* 1-Page KPI PDF Report Strip */}
      <div className="clay-violet flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3 text-xs">
          <span className="clay-orb flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-white">
            <FileText className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display text-sm font-extrabold text-[#14192C] dark:text-white">
              1-Page Attendance KPI Report
            </p>
            <p className="text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
              Share or save a single-page A4 summary of all lectures &amp;
              practicals.
            </p>
          </div>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button
            type="button"
            disabled={pdfBusy}
            onClick={handleSharePdf}
            className="clay-btn clay-btn-mint inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[16px] px-4 text-xs font-extrabold disabled:opacity-50 sm:flex-none"
          >
            <Share2 className="h-3.5 w-3.5" />
            {pdfBusy ? 'Building…' : 'Share PDF'}
          </button>
          <button
            type="button"
            disabled={pdfBusy}
            onClick={handleDownloadPdf}
            aria-label="Download KPI PDF"
            className="clay-btn clay-btn-soft inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[16px] px-3 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Subject Bucket Clay Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {visibleStats.map((stat) => {
          const { bucket } = stat;
          const accent = getAccentClasses(bucket.color);

          return (
            <div key={bucket.id} className="clay-card p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${accent.pill}`}
                    >
                      {bucket.shortCode}
                    </span>
                    <KindTag kind={bucket.kind} />
                  </div>
                  <h3 className="font-display mt-2 truncate text-base font-extrabold text-[#14192C] dark:text-white">
                    {bucket.subjectName}
                  </h3>
                  <p className="text-xs font-medium text-[#55607A] dark:text-[#A5B4CB]">
                    <span className="font-extrabold text-[#14192C] dark:text-slate-100">
                      {stat.attended} / {stat.conducted}
                    </span>{' '}
                    classes • Min {bucket.targetPct}%
                    {stat.dutyCount > 0 && (
                      <span className="ml-1 font-bold text-[#0EA5E9]">
                        ({stat.dutyCount} OD)
                      </span>
                    )}
                  </p>
                  {stat.pct !== null && (
                    <p className="mt-0.5 font-mono text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      Exact: {stat.pct.toFixed(2)}%
                    </p>
                  )}
                </div>

                <RadialGauge
                  pct={stat.pct}
                  targetPct={bucket.targetPct}
                  zone={stat.statusZone}
                />
              </div>

              {/* Sculpted Status Pill Banner */}
              <div className="mt-3.5 space-y-2">
                {stat.statusZone === 'empty' && (
                  <div className="clay-well px-3.5 py-2.5 text-xs font-bold text-[#55607A] dark:text-slate-300">
                    No classes recorded yet.
                  </div>
                )}

                {stat.statusZone === 'safe' && (
                  <div className="clay-mint flex items-center gap-2 rounded-[18px] px-3.5 py-2.5 text-xs font-bold text-[#065F46] dark:text-[#6EE7B7]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Safe • Can bunk{' '}
                      <strong>
                        {stat.safeBunks}{' '}
                        {stat.safeBunks === 1 ? 'class' : 'classes'}
                      </strong>{' '}
                      right now
                    </span>
                  </div>
                )}

                {stat.statusZone === 'buffer' && (
                  <div className="clay-mango flex items-center gap-2 rounded-[18px] px-3.5 py-2.5 text-xs font-bold text-[#92400E] dark:text-[#FCD34D]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Tight margin •{' '}
                      {stat.safeBunks > 0
                        ? `Only ${stat.safeBunks} bunk left before ${bucket.targetPct}%`
                        : `0 bunks left — next miss drops below ${bucket.targetPct}%`}
                    </span>
                  </div>
                )}

                {stat.statusZone === 'danger' && (
                  <div className="clay-coral flex items-center gap-2 rounded-[18px] px-3.5 py-2.5 text-xs font-bold text-[#9F1239] dark:text-[#FDA4AF]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Below {bucket.targetPct}% • Attend next{' '}
                      <strong>
                        {Number.isFinite(stat.recoveryNeeded)
                          ? stat.recoveryNeeded
                          : '∞'}
                      </strong>{' '}
                      consecutive classes
                    </span>
                  </div>
                )}

                {stat.statusZone === 'critical-impossible' && (
                  <div className="clay-coral flex items-start gap-2 rounded-[18px] px-3.5 py-2.5 text-xs font-bold text-[#9F1239] dark:text-[#FDA4AF]">
                    <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Need {stat.recoveryNeeded} classes, but only{' '}
                      {stat.remainingUnitsToTermEnd} left before term end (Max
                      possible: {stat.maxAchievablePct?.toFixed(1)}%). Check
                      medical / extra classes.
                    </span>
                  </div>
                )}

                {/* 1-Miss Impact Indicator */}
                {stat.nextMissDelta !== null && (
                  <div className="flex items-center justify-between px-1 text-[11px] font-medium text-[#55607A] dark:text-[#A5B4CB]">
                    <span className="inline-flex items-center gap-1">
                      <TrendingDown className="h-3.5 w-3.5" />
                      If you miss next class:
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        Math.abs(stat.nextMissDelta) >= 2
                          ? 'text-[#D97706] dark:text-[#FBBF24]'
                          : ''
                      }`}
                    >
                      {stat.nextMissPct?.toFixed(1)}% (
                      {stat.nextMissDelta.toFixed(1)}%)
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
