import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  FileText,
  KeyRound,
  Lock,
  Moon,
  ShieldCheck,
  Stethoscope,
  Sun,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import {
  DEFAULT_GOOGLE_SHEET_URL,
  resolveBackendSheetUrl,
} from '../config/backend';
import { isValidFourDigitPin } from '../domain/security';
import { useAppState } from '../state/AppStateContext';
import { importStateFromJson } from '../storage/db';
import {
  isValidAppsScriptUrl,
  restoreFromGoogleSheet,
} from '../sync/googleSheets';

interface LandingPageProps {
  onStartSetup: () => void;
}

const EcgDivider: React.FC = () => (
  <div className="my-7 flex items-center justify-center opacity-55" aria-hidden="true">
    <svg
      viewBox="0 0 320 28"
      className="h-5 w-56 text-[#12D6A0]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M0 14 H102 L114 14 L122 5 L132 23 L142 3 L152 21 L160 14 H320" />
    </svg>
  </div>
);

interface SampleRingProps {
  subject: string;
  kind: 'Theory' | 'Practical';
  pct: number;
  clayClass: string;
  colorHex: string;
  badgeText: string;
  pillClass: string;
  message: string;
  animate: boolean;
}

const SampleRingRow: React.FC<SampleRingProps> = ({
  subject,
  kind,
  pct,
  clayClass,
  colorHex,
  badgeText,
  pillClass,
  message,
  animate,
}) => {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const targetPct = animate ? pct : 0;
  const dashOffset = circumference * (1 - targetPct / 100);

  return (
    <div className={`${clayClass} flex items-center gap-3.5 p-3.5`}>
      <div className="clay-orb relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/85 dark:bg-[#0D1328]">
        <svg className="h-14 w-14" viewBox="0 0 56 56" aria-hidden="true">
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            className="stroke-slate-200/80 dark:stroke-white/10"
            strokeWidth="5"
          />
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke={colorHex}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 28 28)"
            className="motion-safe-animate transition-all duration-700 ease-out"
          />
        </svg>
        <span
          className="absolute text-xs font-extrabold tabular-nums"
          style={{ color: colorHex }}
        >
          {pct}%
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-extrabold text-[#14192C] dark:text-[#F8FAFC]">
            {subject}
          </span>
          <span className="rounded-full bg-white/75 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#475569] dark:bg-white/10 dark:text-[#CBD5E1]">
            {kind}
          </span>
          <span
            className={`ml-auto rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${pillClass}`}
          >
            {badgeText}
          </span>
        </div>
        <p className="mt-1 text-xs leading-snug font-medium text-[#334155] dark:text-[#CBD5E1]">
          {message}
        </p>
      </div>
    </div>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({ onStartSetup }) => {
  const {
    state,
    beginSetupProfile,
    replaceEntireState,
    updateSettings,
    showToast,
  } = useAppState();

  const [showStartModal, setShowStartModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);

  // Start form state
  const [studentName, setStudentName] = useState(state.settings.studentName);
  const [pin, setPin] = useState('');
  const [batchTag, setBatchTag] = useState(state.settings.batchTag);
  const [pinLockEnabled, setPinLockEnabled] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Restore state
  const preconfiguredUrl = Boolean(DEFAULT_GOOGLE_SHEET_URL);
  const [restoreUrl, setRestoreUrl] = useState(() =>
    resolveBackendSheetUrl(state.settings)
  );
  const [restoreName, setRestoreName] = useState('');
  const [restorePin, setRestorePin] = useState('');
  const [restoreBatch, setRestoreBatch] = useState('');
  const [restoring, setRestoring] = useState(false);

  // Interactive demo state ("What if I skip tomorrow's Physiology lab?")
  const [demoChoice, setDemoChoice] = useState<'neutral' | 'attend' | 'skip'>(
    'attend'
  );
  const [demoAutoShuffle, setDemoAutoShuffle] = useState(true);

  // Scroll animations & sticky mobile CTA visibility
  const [ringsAnimated, setRingsAnimated] = useState(() => {
    if (typeof window === 'undefined') return true;
    return (
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) ||
      typeof IntersectionObserver === 'undefined'
    );
  });
  const [showStickyCta, setShowStickyCta] = useState(false);

  const heroCtaRef = useRef<HTMLButtonElement | null>(null);
  const sampleCardRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      setRingsAnimated(true);
      return;
    }

    const heroEl = heroCtaRef.current;
    const sampleEl = sampleCardRef.current;

    const stickyObserver = heroEl
      ? new IntersectionObserver(
          ([entry]) => {
            setShowStickyCta(!entry.isIntersecting);
          },
          { threshold: 0.1 }
        )
      : null;

    if (heroEl && stickyObserver) {
      stickyObserver.observe(heroEl);
    }

    const ringObserver = sampleEl
      ? new IntersectionObserver(
          ([entry]) => {
            if (entry.isIntersecting) {
              setRingsAnimated(true);
              ringObserver?.disconnect();
            }
          },
          { threshold: 0.2 }
        )
      : null;

    if (sampleEl && ringObserver && !ringsAnimated) {
      ringObserver.observe(sampleEl);
    }

    return () => {
      stickyObserver?.disconnect();
      ringObserver?.disconnect();
    };
  }, [ringsAnimated]);

  useEffect(() => {
    if (!demoAutoShuffle) return;
    const interval = window.setInterval(() => {
      setDemoChoice((prev) => (prev === 'skip' ? 'attend' : 'skip'));
    }, 2000);
    return () => window.clearInterval(interval);
  }, [demoAutoShuffle]);

  const handleOpenStart = () => {
    setShowStartModal(true);
    setShowRestoreModal(false);
    window.setTimeout(() => nameInputRef.current?.focus(), 60);
  };

  const handleStartSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = studentName.trim();
    if (cleanName.length < 2) {
      setFormError('Please enter your name (at least 2 letters).');
      return;
    }
    if (!isValidFourDigitPin(pin)) {
      setFormError('Please enter a 4-digit PIN using numbers only (e.g. 4821).');
      return;
    }
    setFormError(null);
    beginSetupProfile(cleanName, pin, batchTag, pinLockEnabled);
    onStartSetup();
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = importStateFromJson(text);
      replaceEntireState(restored, 'Backup restored! Welcome back.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRestoreSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUrl = restoreUrl.trim() || DEFAULT_GOOGLE_SHEET_URL;
    if (!isValidAppsScriptUrl(targetUrl)) {
      showToast('Restore link is not configured yet.');
      return;
    }
    if (!restoreName.trim() || !isValidFourDigitPin(restorePin)) {
      showToast('Enter your Name and 4-digit PIN.');
      return;
    }
    setRestoring(true);
    try {
      const restored = await restoreFromGoogleSheet(
        targetUrl,
        restoreName,
        restorePin,
        restoreBatch
      );
      replaceEntireState(restored, 'Backup restored!');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not restore backup.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const isDark = state.settings.theme !== 'light';

  const demoStats =
    demoChoice === 'attend'
      ? {
          fraction: '15 / 19 labs',
          pct: '78.9%',
          clayClass: 'clay-mint',
          color: '#16A34A',
          darkColor: '#34D399',
          status: 'Safe',
          msg: 'You stay above 75%. You can even skip 1 lab later.',
        }
      : demoChoice === 'skip'
      ? {
          fraction: '14 / 19 labs',
          pct: '73.7%',
          clayClass: 'clay-coral',
          color: '#E11D48',
          darkColor: '#FB7185',
          status: 'Shortage Risk',
          msg: 'Drops below 75%. Attend the next Physiology lab to get back.',
        }
      : {
          fraction: '14 / 18 labs',
          pct: '77.8%',
          clayClass: 'clay-mango',
          color: '#D97706',
          darkColor: '#FBBF24',
          status: 'Careful',
          msg: 'You are just above 75%. Tap below to see what one lab changes.',
        };

  return (
    <div className="clay-canvas relative min-h-screen overflow-x-clip text-[#14192C] dark:text-[#F8FAFC]">
      <div className="mx-auto max-w-2xl px-4 pb-28 safe-top">
        {/* 1. TOP BAR */}
        <header className="flex items-center justify-between gap-2 py-2">
          <div className="flex items-center gap-2.5">
            <div className="clay-orb flex h-11 w-11 items-center justify-center rounded-[16px] bg-gradient-to-br from-[#29EBB4] to-[#10CE99] text-[#06281E]">
              <Stethoscope className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="font-display block text-lg font-extrabold leading-none tracking-tight">
                MedTrack
              </span>
              <p className="text-[11px] font-semibold text-[#55607A] dark:text-[#A5B4CB]">
                MBBS Attendance
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                updateSettings({ theme: isDark ? 'light' : 'dark' }, false)
              }
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="clay-btn clay-btn-soft flex h-12 w-12 items-center justify-center rounded-full"
            >
              {isDark ? (
                <Sun className="h-5 w-5 text-[#FACC15]" />
              ) : (
                <Moon className="h-5 w-5 text-[#7C5CFF]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowRestoreModal(true);
                setShowStartModal(false);
              }}
              className="clay-btn clay-btn-soft inline-flex min-h-[48px] items-center gap-1.5 rounded-full px-4 text-xs font-extrabold"
            >
              <Upload className="h-3.5 w-3.5 text-[#7C5CFF] dark:text-[#A78BFA]" />
              Restore
            </button>
          </div>
        </header>

        {/* 2. PROBLEM & SOLUTION HERO */}
        <section className="clay-card relative mt-2 overflow-hidden p-5 sm:p-7">
          <div
            className="pointer-events-none -right-8 -top-8 absolute h-32 w-32 rounded-full bg-[#12D6A0]/15 blur-2xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none -bottom-8 -left-6 absolute h-28 w-28 rounded-full bg-[#8B5CF6]/15 blur-2xl"
            aria-hidden="true"
          />

          <div className="relative z-10">
            <div className="clay-mint inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold text-[#065F46] dark:text-[#5EEAD4]">
              80% Theory • 75% Practical
            </div>

            <h1 className="font-display mt-3.5 text-[clamp(1.7rem,5vw,2.45rem)] font-extrabold leading-[1.12] tracking-tight text-[#14192C] dark:text-white">
              Know how many classes you can skip,{' '}
              <span className="text-[#0B9E75] dark:text-[#29EBB4]">
                before you skip them.
              </span>
            </h1>

            <p className="mt-2.5 text-base leading-[1.55] text-[#475569] dark:text-[#CBD5E1]">
              Missing one lab drops your percentage fast. Add your attendance once,
              tap Present or Absent daily, and stay updated on every subject.
            </p>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
              <button
                ref={heroCtaRef}
                type="button"
                onClick={handleOpenStart}
                className="clay-btn clay-btn-mint inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[20px] px-6 text-base font-extrabold sm:w-auto"
              >
                Start in 30 seconds
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowRestoreModal(true);
                  setShowStartModal(false);
                }}
                className="clay-btn clay-btn-soft inline-flex min-h-[48px] w-full items-center justify-center rounded-[20px] px-5 text-sm font-bold sm:w-auto"
              >
                I already have a backup
              </button>
            </div>
          </div>
        </section>

        {/* 3. LIVE SAMPLE CARD (Sculpted Multi-Color Clay Phone Mockup) */}
        <section
          ref={sampleCardRef}
          aria-label="Sample attendance preview"
          className="relative mt-6"
        >
          <div className="clay-card relative z-10 p-4 sm:p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <span className="flex gap-1" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FFB020]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FF5C5C]" />
                </span>
                <span className="text-sm font-extrabold text-[#14192C] dark:text-white">
                  Riya • 1st Year MBBS
                </span>
              </div>
              <span className="clay-violet rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#5B21B6] dark:text-[#C4B5FD]">
                Sample
              </span>
            </div>

            <div className="space-y-3">
              <SampleRingRow
                subject="Anatomy"
                kind="Theory"
                pct={82}
                clayClass="clay-mint"
                colorHex="#16A34A"
                pillClass="bg-white/80 text-[#065F46] dark:bg-[#0D2E25] dark:text-[#6EE7B7]"
                badgeText="Safe"
                message="You can skip 3 more Anatomy classes safely."
                animate={ringsAnimated}
              />
              <SampleRingRow
                subject="Physiology"
                kind="Practical"
                pct={78}
                clayClass="clay-mango"
                colorHex="#D97706"
                pillClass="bg-white/80 text-[#92400E] dark:bg-[#2E1E0A] dark:text-[#FCD34D]"
                badgeText="Careful"
                message="Careful. Don't skip the next lab."
                animate={ringsAnimated}
              />
              <SampleRingRow
                subject="Biochemistry"
                kind="Theory"
                pct={74}
                clayClass="clay-coral"
                colorHex="#E11D48"
                pillClass="bg-white/80 text-[#9F1239] dark:bg-[#330F1A] dark:text-[#FDA4AF]"
                badgeText="Shortage Risk"
                message="Attend the next 4 Biochemistry classes to be safe again."
                animate={ringsAnimated}
              />
            </div>
          </div>
        </section>

        <EcgDivider />

        {/* 4. HOW IT HELPS YOU STAY UPDATED DAILY (3 Colorful Clay Steps) */}
        <section aria-labelledby="how-it-works-heading">
          <h2
            id="how-it-works-heading"
            className="font-display px-1 text-2xl font-extrabold tracking-tight"
          >
            How you stay updated in 10 seconds a day
          </h2>
          <div className="mt-4 space-y-3">
            {[
              {
                step: '1',
                emoji: '📝',
                title: 'Add your attendance so far',
                desc: 'Enter totals from the last 2–3 months once.',
                cardClay: 'clay-violet',
                orbClass:
                  'bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-white',
              },
              {
                step: '2',
                emoji: '👆',
                title: 'Tap Present or Absent after class',
                desc: 'Your timetable appears each day. Cancelled classes count as zero.',
                cardClay: 'clay-sky',
                orbClass:
                  'bg-gradient-to-br from-[#56CCF2] to-[#0EA5E9] text-[#062338]',
              },
              {
                step: '3',
                emoji: '🎯',
                title: 'Check before skipping or taking leave',
                desc: 'See exact safe skips left or classes needed to reach 80% / 75%.',
                cardClay: 'clay-mint',
                orbClass:
                  'bg-gradient-to-br from-[#29EBB4] to-[#10CE99] text-[#06281E]',
              },
            ].map((item) => (
              <div
                key={item.step}
                className={`${item.cardClay} flex items-start gap-3.5 p-4`}
              >
                <div
                  className={`clay-orb flex h-12 w-12 shrink-0 items-center justify-center rounded-[18px] text-xl font-extrabold ${item.orbClass}`}
                  aria-hidden="true"
                >
                  {item.emoji}
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#14192C] dark:text-white">
                    {item.step}. {item.title}
                  </h3>
                  <p className="mt-0.5 text-sm font-medium text-[#334155] dark:text-[#CBD5E1]">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <EcgDivider />

        {/* 5. PROBLEM & SOLUTION AUTO-SHUFFLE DEMO */}
        <section
          aria-labelledby="try-it-heading"
          className="clay-card p-5 sm:p-6"
        >
          <span className="clay-berry inline-block rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#9D174D] dark:text-[#F9A8D4]">
            Test how one lab changes your percentage
          </span>
          <h2
            id="try-it-heading"
            className="font-display mt-2 text-xl font-extrabold text-[#14192C] dark:text-white"
          >
            What if I skip tomorrow&apos;s Physiology lab?
          </h2>

          <div className={`${demoStats.clayClass} mt-4 p-4 transition-all duration-300`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Physiology Practical ({demoStats.fraction})
                </span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span
                    className="font-display text-3xl font-extrabold tabular-nums"
                    style={{ color: isDark ? demoStats.darkColor : demoStats.color }}
                  >
                    {demoStats.pct}
                  </span>
                  <span
                    className="rounded-full bg-white/80 px-3 py-0.5 text-xs font-extrabold dark:bg-black/25"
                    style={{ color: isDark ? demoStats.darkColor : demoStats.color }}
                  >
                    {demoStats.status}
                  </span>
                </div>
              </div>
              <div
                className="clay-orb flex h-12 w-12 items-center justify-center rounded-2xl bg-white/85 text-2xl dark:bg-[#0D1328]"
                aria-hidden="true"
              >
                🔬
              </div>
            </div>
            <p className="mt-2 text-sm font-semibold text-[#14192C] dark:text-[#F8FAFC]">
              {demoStats.msg}
            </p>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              aria-pressed={demoChoice === 'attend'}
              onClick={() => {
                setDemoAutoShuffle(false);
                setDemoChoice('attend');
              }}
              className={`clay-btn min-h-[50px] rounded-[20px] px-4 text-sm font-extrabold ${
                demoChoice === 'attend'
                  ? 'clay-btn-mint'
                  : 'clay-btn-soft'
              }`}
            >
              Attend tomorrow&apos;s lab
            </button>
            <button
              type="button"
              aria-pressed={demoChoice === 'skip'}
              onClick={() => {
                setDemoAutoShuffle(false);
                setDemoChoice('skip');
              }}
              className={`clay-btn min-h-[50px] rounded-[20px] px-4 text-sm font-extrabold ${
                demoChoice === 'skip'
                  ? 'clay-btn-coral'
                  : 'clay-btn-soft'
              }`}
            >
              Skip tomorrow&apos;s lab
            </button>
          </div>
        </section>

        <EcgDivider />

        {/* 6. MULTI-COLOR CLAY FEATURE CARDS (Mobile Snap Carousel) */}
        <section aria-labelledby="features-heading">
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h2
              id="features-heading"
              className="font-display text-2xl font-extrabold tracking-tight"
            >
              Problems it solves for you
            </h2>
            <span className="text-xs font-bold text-[#64748B] sm:hidden dark:text-[#94A3B8]">
              Swipe →
            </span>
          </div>

          <div className="mt-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-3 no-scrollbar sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0">
            {/* Card 1: Violet Clay */}
            <article className="clay-violet min-w-[84%] snap-center p-5 sm:min-w-0">
              <div className="flex items-center justify-between">
                <span className="clay-orb inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-lg text-white">
                  🧮
                </span>
                <svg className="h-11 w-11" viewBox="0 0 40 40" aria-hidden="true">
                  <circle cx="20" cy="20" r="15" fill="none" stroke="#8B5CF6" strokeOpacity="0.22" strokeWidth="4.5" />
                  <circle
                    cx="20"
                    cy="20"
                    r="15"
                    fill="none"
                    stroke="#7C3AED"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray="94"
                    strokeDashoffset="18"
                    transform="rotate(-90 20 20)"
                  />
                </svg>
              </div>
              <h3 className="font-display mt-3 text-base font-extrabold text-[#14192C] dark:text-white">
                Theory and Practical tracked separately
              </h3>
              <p className="mt-1 text-sm font-medium text-[#334155] dark:text-[#CBD5E1]">
                Exact numbers, no rounding mistakes. Check safe skips for each one.
              </p>
            </article>

            {/* Card 2: Sky Clay */}
            <article className="clay-sky min-w-[84%] snap-center p-5 sm:min-w-0">
              <div className="flex items-center justify-between">
                <span className="clay-orb inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#56CCF2] to-[#0EA5E9] text-[#062338]">
                  <Calendar className="h-5 w-5" aria-hidden="true" />
                </span>
                <svg className="h-10 w-14" viewBox="0 0 56 40" aria-hidden="true">
                  <rect x="2" y="4" width="52" height="34" rx="8" fill="#0EA5E9" fillOpacity="0.14" stroke="#0EA5E9" strokeOpacity="0.45" />
                  <rect x="8" y="12" width="8" height="7" rx="2" fill="#0EA5E9" />
                  <rect x="19" y="12" width="8" height="7" rx="2" fill="#0EA5E9" />
                  <rect x="30" y="12" width="8" height="7" rx="2" fill="#94A3B8" fillOpacity="0.45" />
                  <rect x="41" y="12" width="8" height="7" rx="2" fill="#94A3B8" fillOpacity="0.45" />
                  <rect x="8" y="23" width="8" height="7" rx="2" fill="#22C55E" />
                  <rect x="19" y="23" width="8" height="7" rx="2" fill="#22C55E" />
                  <rect x="30" y="23" width="8" height="7" rx="2" fill="#0EA5E9" />
                  <rect x="41" y="23" width="8" height="7" rx="2" fill="#94A3B8" fillOpacity="0.45" />
                </svg>
              </div>
              <h3 className="font-display mt-3 text-base font-extrabold text-[#14192C] dark:text-white">
                Planning a trip? Check before you leave
              </h3>
              <p className="mt-1 text-sm font-medium text-[#334155] dark:text-[#CBD5E1]">
                Skips Sundays, holidays, and 2nd/4th Saturdays on its own.
              </p>
            </article>

            {/* Card 3: Mango Clay */}
            <article className="clay-mango min-w-[84%] snap-center p-5 sm:min-w-0">
              <div className="flex items-center justify-between">
                <span className="clay-orb inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FCD34D] to-[#F59E0B] text-[#451A03]">
                  <WifiOff className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="clay-orb flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-[#B45309] dark:bg-black/25 dark:text-[#FCD34D]">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <h3 className="font-display mt-3 text-base font-extrabold text-[#14192C] dark:text-white">
                Works in the basement lecture hall
              </h3>
              <p className="mt-1 text-sm font-medium text-[#334155] dark:text-[#CBD5E1]">
                Needs no internet after opening. Everything stays saved on your device.
              </p>
            </article>

            {/* Card 4: Berry Clay */}
            <article className="clay-berry min-w-[84%] snap-center p-5 sm:min-w-0">
              <div className="flex items-center justify-between">
                <span className="clay-orb inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F9A8D4] to-[#EC4899] text-[#500724]">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </span>
                <svg className="h-11 w-9" viewBox="0 0 36 44" aria-hidden="true">
                  <rect x="2" y="2" width="32" height="40" rx="6" fill="#EC4899" fillOpacity="0.14" stroke="#EC4899" strokeOpacity="0.5" />
                  <rect x="2" y="2" width="32" height="8" rx="4" fill="#EC4899" fillOpacity="0.85" />
                  <rect x="7" y="15" width="22" height="3" rx="1.5" fill="#94A3B8" fillOpacity="0.65" />
                  <rect x="7" y="21" width="16" height="3" rx="1.5" fill="#22C55E" />
                  <rect x="7" y="27" width="19" height="3" rx="1.5" fill="#FFB020" />
                  <rect x="7" y="33" width="14" height="3" rx="1.5" fill="#FF5C5C" />
                </svg>
              </div>
              <h3 className="font-display mt-3 text-base font-extrabold text-[#14192C] dark:text-white">
                One-page attendance report (PDF)
              </h3>
              <p className="mt-1 text-sm font-medium text-[#334155] dark:text-[#CBD5E1]">
                Download a clean one-page PDF summary of all your lectures anytime.
              </p>
            </article>
          </div>
        </section>

        <EcgDivider />

        {/* 7. LOCAL STORAGE & PRIVACY */}
        <section
          aria-labelledby="safety-heading"
          className="clay-mint p-5 sm:p-6"
        >
          <div className="flex items-center gap-3">
            <div className="clay-orb flex h-11 w-11 items-center justify-center rounded-[16px] bg-gradient-to-br from-[#29EBB4] to-[#10CE99] text-[#06281E]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              id="safety-heading"
              className="font-display text-xl font-extrabold text-[#14192C] dark:text-white"
            >
              Everything stays on your device
            </h2>
          </div>

          <ul className="mt-4 space-y-2.5 text-sm">
            <li className="clay-card-sm flex items-start gap-2.5 px-3.5 py-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A] dark:text-[#34D399]" aria-hidden="true" />
              <span>
                <strong>Stored locally in your browser:</strong> Your attendance
                stays on your own device and works completely offline.
              </span>
            </li>
            <li className="clay-card-sm flex items-start gap-2.5 px-3.5 py-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A] dark:text-[#34D399]" aria-hidden="true" />
              <span>
                <strong>Just your name and a 4-digit PIN:</strong> No email,
                no phone number, and no account sign-up.
              </span>
            </li>
            <li className="clay-card-sm flex items-start gap-2.5 px-3.5 py-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A] dark:text-[#34D399]" aria-hidden="true" />
              <span>
                <strong>Download backups anytime:</strong> Export a backup file
                or PDF directly to your phone whenever you want.
              </span>
            </li>
          </ul>
        </section>
      </div>

      {/* 10. STICKY FLOATING MOBILE BUTTON */}
      {showStickyCta && !showStartModal && !showRestoreModal && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
          <div className="clay-dock pointer-events-auto rounded-[24px] p-1.5 backdrop-blur-md">
            <button
              type="button"
              onClick={handleOpenStart}
              className="clay-btn clay-btn-mint flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[18px] text-base font-extrabold"
            >
              Start now
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* START MODAL (Name + Create 4-Digit PIN) */}
      {showStartModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="start-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="clay-card w-full max-w-lg rounded-b-none rounded-t-[32px] p-5 pb-7 sm:rounded-[30px]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="start-modal-title"
                  className="font-display text-xl font-extrabold text-[#14192C] dark:text-white"
                >
                  Enter your Name &amp; Create a 4-Digit PIN
                </h2>
                <p className="mt-1 text-xs font-medium text-[#55607A] dark:text-[#A5B4CB]">
                  Everything stays saved locally on your device.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStartModal(false)}
                aria-label="Close start form"
                className="clay-btn clay-btn-soft flex h-11 w-11 items-center justify-center rounded-full"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleStartSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block text-xs sm:col-span-2">
                  <span className="mb-1.5 block font-bold text-[#14192C] dark:text-[#F8FAFC]">
                    Your Full Name *
                  </span>
                  <input
                    ref={nameInputRef}
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g., Aarav Sharma"
                    className="clay-well min-h-[48px] w-full px-3.5 text-base font-semibold text-[#14192C] focus:outline-none dark:text-white"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1.5 flex items-center gap-1 font-bold text-[#14192C] dark:text-[#F8FAFC]">
                    <KeyRound className="h-3.5 w-3.5 text-[#12D6A0]" />
                    4-Digit PIN *
                  </span>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={pin}
                    onChange={(e) =>
                      setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    placeholder="4 digits"
                    className="clay-well min-h-[48px] w-full px-3.5 font-mono text-base font-bold tracking-widest text-[#14192C] focus:outline-none dark:text-white"
                  />
                </label>
              </div>

              <label className="block text-xs">
                <span className="mb-1.5 block font-semibold text-[#55607A] dark:text-[#A5B4CB]">
                  Batch / Roll No (Optional)
                </span>
                <input
                  type="text"
                  value={batchTag}
                  onChange={(e) => setBatchTag(e.target.value)}
                  placeholder="e.g., MBBS 2026 • Batch A"
                  className="clay-well min-h-[48px] w-full px-3.5 text-base font-medium text-[#14192C] focus:outline-none dark:text-white"
                />
              </label>

              <label className="clay-card-sm flex min-h-[50px] items-center justify-between gap-2 px-4 py-2 text-xs">
                <span className="font-semibold text-[#14192C] dark:text-[#F8FAFC]">
                  Ask for 4-digit PIN every time I open the app
                </span>
                <input
                  type="checkbox"
                  checked={pinLockEnabled}
                  onChange={(e) => setPinLockEnabled(e.target.checked)}
                  className="h-5 w-5 accent-[#12D6A0]"
                />
              </label>

              {formError && (
                <p className="text-xs font-bold text-[#EE4556]">{formError}</p>
              )}

              <button
                type="submit"
                className="clay-btn clay-btn-mint flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[20px] text-base font-extrabold"
              >
                Continue to Timetable
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* RESTORE MODAL */}
      {showRestoreModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="clay-card w-full max-w-lg rounded-b-none rounded-t-[32px] p-5 pb-7 sm:rounded-[30px]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="restore-modal-title"
                  className="font-display text-xl font-extrabold text-[#14192C] dark:text-white"
                >
                  Restore your attendance
                </h2>
                <p className="mt-1 text-xs font-medium text-[#55607A] dark:text-[#A5B4CB]">
                  Load your saved backup file or restore with your Name and 4-digit PIN.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRestoreModal(false)}
                aria-label="Close restore options"
                className="clay-btn clay-btn-soft flex h-11 w-11 items-center justify-center rounded-full"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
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
                className="clay-btn clay-btn-mint flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[20px] text-sm font-extrabold"
              >
                <Upload className="h-4 w-4" />
                Restore JSON Backup File
              </button>
            </div>

            <div className="my-4 flex items-center gap-3 text-xs font-semibold text-[#55607A] dark:text-[#A5B4CB]">
              <div className="h-px flex-1 bg-slate-300/70 dark:bg-white/10" />
              <span>or restore with Name &amp; PIN</span>
              <div className="h-px flex-1 bg-slate-300/70 dark:bg-white/10" />
            </div>

            <form onSubmit={handleRestoreSheet} className="space-y-3">
              {!preconfiguredUrl && (
                <input
                  type="url"
                  required
                  value={restoreUrl}
                  onChange={(e) => setRestoreUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="clay-well min-h-[48px] w-full px-3.5 text-sm"
                />
              )}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={restoreName}
                  onChange={(e) => setRestoreName(e.target.value)}
                  placeholder="Your Full Name"
                  className="clay-well min-h-[48px] px-3.5 text-base"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={restorePin}
                  onChange={(e) =>
                    setRestorePin(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="4-Digit PIN"
                  className="clay-well min-h-[48px] px-3.5 font-mono text-base"
                />
                <input
                  type="text"
                  value={restoreBatch}
                  onChange={(e) => setRestoreBatch(e.target.value)}
                  placeholder="Batch (optional)"
                  className="clay-well min-h-[48px] px-3.5 text-base"
                />
              </div>
              <button
                type="submit"
                disabled={restoring}
                className="clay-btn clay-btn-soft flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[20px] text-sm font-extrabold disabled:opacity-50"
              >
                {restoring ? 'Restoring…' : 'Restore'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
