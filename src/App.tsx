import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  Download,
  KeyRound,
  Lock,
  Moon,
  RefreshCw,
  Settings,
  Stethoscope,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { LandingPage } from './components/LandingPage';
import { OnboardingWizard } from './components/OnboardingWizard';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { TodayPage } from './pages/TodayPage';
import { AppStateProvider, useAppState } from './state/AppStateContext';

type TabKey = 'today' | 'dashboard' | 'simulator' | 'history' | 'settings';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const TAB_ITEMS: Array<{
  key: TabKey;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  activeClass: string;
}> = [
  {
    key: 'today',
    label: 'Today',
    Icon: CheckSquare,
    activeClass:
      'bg-[#CCF7E6] text-[#065F46] shadow-[0_6px_14px_-6px_rgba(16,185,129,0.45),inset_1.5px_1.5px_4px_rgba(255,255,255,0.9)] dark:bg-[#14463A] dark:text-[#5EEAD4] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.7),inset_1px_1px_3px_rgba(167,243,208,0.2)]',
  },
  {
    key: 'dashboard',
    label: 'Status',
    Icon: BarChart3,
    activeClass:
      'bg-[#EAE3FF] text-[#5B21B6] shadow-[0_6px_14px_-6px_rgba(124,92,255,0.42),inset_1.5px_1.5px_4px_rgba(255,255,255,0.9)] dark:bg-[#2B2259] dark:text-[#C4B5FD] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.7),inset_1px_1px_3px_rgba(221,214,254,0.2)]',
  },
  {
    key: 'simulator',
    label: 'Leave',
    Icon: CalendarRange,
    activeClass:
      'bg-[#D8F1FF] text-[#0369A1] shadow-[0_6px_14px_-6px_rgba(14,165,233,0.42),inset_1.5px_1.5px_4px_rgba(255,255,255,0.9)] dark:bg-[#153559] dark:text-[#7DD3FC] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.7),inset_1px_1px_3px_rgba(186,230,253,0.2)]',
  },
  {
    key: 'history',
    label: 'Calendar',
    Icon: CalendarDays,
    activeClass:
      'bg-[#FFF0C2] text-[#92400E] shadow-[0_6px_14px_-6px_rgba(245,158,11,0.42),inset_1.5px_1.5px_4px_rgba(255,255,255,0.9)] dark:bg-[#442E10] dark:text-[#FCD34D] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.7),inset_1px_1px_3px_rgba(254,243,199,0.2)]',
  },
  {
    key: 'settings',
    label: 'Setup',
    Icon: Settings,
    activeClass:
      'bg-[#FFE3F2] text-[#9D174D] shadow-[0_6px_14px_-6px_rgba(236,72,153,0.42),inset_1.5px_1.5px_4px_rgba(255,255,255,0.9)] dark:bg-[#421B3D] dark:text-[#F9A8D4] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.7),inset_1px_1px_3px_rgba(251,207,232,0.2)]',
  },
];

const PinLockScreen: React.FC = () => {
  const { state, unlockWithPin, resetAllData } = useAppState();
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockWithPin(pinInput)) {
      setError(true);
      setPinInput('');
    }
  };

  return (
    <div className="clay-canvas flex min-h-screen items-center justify-center px-4 text-[#14192C] dark:text-[#F8FAFC]">
      <form
        onSubmit={handleSubmit}
        className="clay-card w-full max-w-sm p-6 text-center"
      >
        <div className="clay-orb mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-white">
          <KeyRound className="h-7 w-7" />
        </div>
        <h1 className="font-display mt-4 text-xl font-extrabold">
          Welcome back, {state.settings.studentName || 'Student'}
        </h1>
        <p className="mt-1 text-xs text-[#55607A] dark:text-[#A5B4CB]">
          Enter your 4-digit PIN to unlock your offline attendance tracker.
        </p>

        <input
          type="password"
          inputMode="numeric"
          maxLength={4}
          autoFocus
          value={pinInput}
          onChange={(e) => {
            setError(false);
            setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
          }}
          placeholder="••••"
          className="clay-well mt-5 min-h-[54px] w-full py-3 text-center font-mono text-2xl tracking-[0.5em] text-[#14192C] focus:outline-none dark:text-white"
        />

        {error && (
          <p className="mt-2.5 text-xs font-bold text-[#EE4556]">
            Incorrect 4-digit PIN. Try again.
          </p>
        )}

        <button
          type="submit"
          disabled={pinInput.length !== 4}
          className="clay-btn clay-btn-mint mt-5 min-h-[52px] w-full rounded-[20px] text-base font-extrabold disabled:opacity-50"
        >
          Unlock MedTrack
        </button>

        <button
          type="button"
          onClick={() => void resetAllData()}
          className="mt-4 min-h-[44px] px-3 text-xs font-semibold text-[#64748B] underline hover:text-[#EE4556] dark:text-[#94A3B8]"
        >
          Forgot PIN? Reset local app data
        </button>
      </form>
    </div>
  );
};

const AppShell: React.FC = () => {
  const {
    state,
    loading,
    todayKey,
    isUnlocked,
    bucketStats,
    toast,
    dismissToast,
    updateSettings,
    lockApp,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [historyDate, setHistoryDate] = useState(todayKey);
  const [showOnboardingSteps, setShowOnboardingSteps] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);

  useEffect(() => {
    try {
      window.scrollTo?.(0, 0);
    } catch {
      // JSDOM does not implement window.scrollTo
    }
  }, [activeTab]);

  // Reset landing view if user resets app data
  useEffect(() => {
    if (!state.settings.onboardingComplete && !state.settings.studentName) {
      setShowOnboardingSteps(false);
    }
  }, [state.settings.onboardingComplete, state.settings.studentName]);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    // Detect iOS Safari non-standalone mode for gentle A2HS tip
    const ua = navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    const isStandalone =
      Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches) ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isIos && !isStandalone) {
      setShowIosHint(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  if (loading) {
    return (
      <div className="clay-canvas flex min-h-screen items-center justify-center">
        <div className="clay-card px-7 py-6 text-center">
          <div className="clay-orb mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#29EBB4] to-[#10CE99] text-[#06281E]">
            <Stethoscope className="h-6 w-6 animate-pulse" />
          </div>
          <p className="mt-3 text-xs font-semibold text-[#55607A] dark:text-[#A5B4CB]">
            Loading offline database…
          </p>
        </div>
      </div>
    );
  }

  if (!state.settings.onboardingComplete) {
    const hasProfile = Boolean(
      state.settings.studentName && state.settings.pinHash
    );
    return (
      <div className="clay-canvas min-h-screen text-[#14192C] dark:text-[#F8FAFC]">
        {!showOnboardingSteps && !hasProfile ? (
          <LandingPage onStartSetup={() => setShowOnboardingSteps(true)} />
        ) : (
          <OnboardingWizard
            onBackToLanding={() => setShowOnboardingSteps(false)}
          />
        )}
      </div>
    );
  }

  if (!isUnlocked) {
    return <PinLockScreen />;
  }

  const atRiskCount = bucketStats.filter(
    (s) => s.statusZone === 'danger' || s.statusZone === 'critical-impossible'
  ).length;

  const isDark = state.settings.theme !== 'light';

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  return (
    <div className="clay-canvas min-h-screen text-[#14192C] dark:text-[#F8FAFC]">
      {/* Top App Bar */}
      <header className="sticky top-0 z-20 border-b border-white/60 bg-[#FFF6EC]/85 backdrop-blur-md safe-top dark:border-white/10 dark:bg-[#0D1226]/85">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="clay-orb flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] bg-gradient-to-br from-[#29EBB4] to-[#10CE99] text-[#06281E]">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display truncate text-sm font-extrabold tracking-tight sm:text-base">
                MedTrack
                {state.settings.studentName
                  ? ` • ${state.settings.studentName}`
                  : ''}
              </h1>
              <p className="truncate text-[11px] font-medium text-[#55607A] dark:text-[#A5B4CB]">
                {state.settings.batchTag || 'MBBS Attendance Tracker'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                updateSettings({ theme: isDark ? 'light' : 'dark' }, false)
              }
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="clay-btn clay-btn-soft flex h-10 w-10 items-center justify-center rounded-full"
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-[#FACC15]" />
              ) : (
                <Moon className="h-4 w-4 text-[#7C5CFF]" />
              )}
            </button>

            {state.settings.pinLockEnabled && state.settings.pinHash && (
              <button
                type="button"
                onClick={lockApp}
                aria-label="Lock app with PIN"
                className="clay-btn clay-btn-soft flex h-10 w-10 items-center justify-center rounded-full"
              >
                <Lock className="h-4 w-4 text-[#8B5CF6]" />
              </button>
            )}

            {installPrompt && (
              <button
                type="button"
                onClick={handleInstall}
                className="clay-btn clay-btn-sky inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-extrabold"
              >
                <Download className="h-3.5 w-3.5" />
                Install
              </button>
            )}

            {atRiskCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="clay-btn clay-btn-coral inline-flex min-h-[36px] items-center rounded-full px-3 text-xs font-extrabold"
              >
                {atRiskCount} Risk
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-3xl px-4 pt-4 pb-nav-safe">
        {needRefresh && (
          <div className="clay-mint mb-4 flex items-center justify-between gap-3 p-3.5 text-xs">
            <span className="font-bold text-[#065F46] dark:text-[#A7F3D0]">
              A new version of MedTrack is ready offline.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNeedRefresh(false)}
                className="min-h-[36px] px-2 font-semibold text-[#55607A] dark:text-[#A5B4CB]"
              >
                Later
              </button>
              <button
                type="button"
                onClick={() => updateServiceWorker(true)}
                className="clay-btn clay-btn-mint inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 font-extrabold"
              >
                <RefreshCw className="h-3 w-3" /> Reload
              </button>
            </div>
          </div>
        )}

        {showIosHint && (
          <div className="clay-sky mb-4 flex items-center justify-between gap-2 px-4 py-3 text-xs text-[#075985] dark:text-[#BAE6FD]">
            <span>
              Tip: Tap <strong>Share → Add to Home Screen</strong> on iOS so
              your offline data stays safe.
            </span>
            <button
              type="button"
              onClick={() => setShowIosHint(false)}
              aria-label="Dismiss iOS tip"
              className="clay-btn clay-btn-soft flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeTab === 'today' && (
          <TodayPage
            onNavigateToDateInHistory={(d) => {
              setHistoryDate(d);
              setActiveTab('history');
            }}
          />
        )}
        {activeTab === 'dashboard' && <DashboardPage />}
        {activeTab === 'simulator' && <SimulatorPage />}
        {activeTab === 'history' && (
          <HistoryPage
            selectedDate={historyDate}
            onSelectDate={setHistoryDate}
          />
        )}
        {activeTab === 'settings' && <SettingsPage />}
      </main>

      {/* Undo / Notification Toast */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
          <div className="clay-card-sm flex items-center justify-between gap-3 px-4 py-3 text-xs">
            <span className="font-bold text-[#14192C] dark:text-white">
              {toast.message}
            </span>
            <div className="flex items-center gap-2">
              {toast.undo && (
                <button
                  type="button"
                  onClick={() => {
                    toast.undo?.();
                    dismissToast();
                  }}
                  className="clay-btn clay-btn-mint inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-xs font-extrabold"
                >
                  <Undo2 className="h-3 w-3" /> Undo
                </button>
              )}
              <button
                type="button"
                onClick={dismissToast}
                aria-label="Close notification"
                className="clay-btn clay-btn-soft flex h-8 w-8 items-center justify-center rounded-full"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Clay Bottom Navigation Dock */}
      <nav
        aria-label="Primary navigation"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))]"
      >
        <div className="clay-dock pointer-events-auto mx-auto grid max-w-3xl grid-cols-5 gap-1 rounded-[28px] p-1.5 backdrop-blur-md">
          {TAB_ITEMS.map(({ key, label, Icon, activeClass }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                aria-current={active ? 'page' : undefined}
                className={`clay-btn flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-[22px] px-1 py-1.5 text-[11px] font-bold transition ${
                  active
                    ? activeClass
                    : 'text-[#55607A] hover:text-[#14192C] dark:text-[#94A3B8] dark:hover:text-white'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export function App() {
  return (
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  );
}

export default App;
