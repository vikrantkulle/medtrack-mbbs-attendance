import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { resolveBackendSheetUrl } from '../config/backend';
import { computeAllBucketStats, getUnmarkedPastDates } from '../domain/attendance';
import {
  addDays,
  findHolidayForDate,
  getScheduledSlotsForDate,
  toLocalDateKey,
} from '../domain/dates';
import { createDefaultAppState } from '../domain/presets';
import { createUniqueStudentId, hashPin } from '../domain/security';
import { calcConsecutiveFullDaysOff } from '../domain/simulator';
import type {
  AppSettings,
  AppState,
  AttendanceStatus,
  BucketStats,
  ConsecutiveDaysOffResult,
  HolidayEntry,
  LogEntry,
  SubjectBucket,
  TimetableSlot,
} from '../domain/types';
import {
  clearAllStorage,
  loadAppState,
  requestPersistentStorage,
  saveAppState,
} from '../storage/db';
import { isValidAppsScriptUrl, syncToGoogleSheet } from '../sync/googleSheets';

interface ToastState {
  id: number;
  message: string;
  undo?: () => void;
}

interface AppStateContextValue {
  state: AppState;
  loading: boolean;
  todayKey: string;
  isOnline: boolean;
  isSyncing: boolean;
  isUnlocked: boolean;
  bucketStats: BucketStats[];
  unmarkedPastDates: string[];
  consecutiveDaysOff: ConsecutiveDaysOffResult;
  toast: ToastState | null;
  dismissToast: () => void;
  showToast: (message: string, undo?: () => void) => void;
  beginSetupProfile: (
    studentName: string,
    pin: string,
    batchTag: string,
    pinLockEnabled: boolean
  ) => void;
  unlockWithPin: (pin: string) => boolean;
  lockApp: () => void;
  completeOnboarding: (
    buckets: SubjectBucket[],
    timetable: TimetableSlot[],
    settings: AppSettings
  ) => void;
  setSlotStatus: (
    date: string,
    slot: TimetableSlot,
    status: AttendanceStatus
  ) => void;
  clearSlotLog: (date: string, slotId: string) => void;
  markAllScheduledForDay: (
    date: string,
    status: AttendanceStatus
  ) => void;
  cancelRemainingForDay: (date: string) => void;
  addExtraClass: (
    date: string,
    bucketId: string,
    label: string,
    weight: number,
    status: AttendanceStatus
  ) => void;
  deleteLogEntry: (entryId: string) => void;
  addHoliday: (startDate: string, endDate: string, title: string) => void;
  removeHoliday: (holidayId: string) => void;
  toggleSingleDayHoliday: (date: string, title?: string) => void;
  updateBuckets: (buckets: SubjectBucket[]) => void;
  updateTimetable: (timetable: TimetableSlot[]) => void;
  updateSettings: (patch: Partial<AppSettings>, markSyncDirty?: boolean) => void;
  triggerGoogleSync: (manual?: boolean) => Promise<boolean>;
  replaceEntireState: (nextState: AppState, message?: string) => void;
  resetAllData: () => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function markStateDirty(next: AppState): AppState {
  return {
    ...next,
    settings: {
      ...next.settings,
      syncPending: true,
      pendingOpsCount: (next.settings.pendingOpsCount ?? 0) + 1,
      lastSyncError: null,
    },
  };
}

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<AppState>(() => createDefaultAppState());
  const stateRef = useRef(state);
  stateRef.current = state;
  const [loading, setLoading] = useState(true);
  const [todayKey, setTodayKey] = useState(() => toLocalDateKey(new Date()));
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);
  const hydratedRef = useRef(false);
  const syncingRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, undo?: () => void) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    setToast({ id, message, undo });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 5000);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  // Load initial persisted state from IndexedDB
  useEffect(() => {
    let mounted = true;
    loadAppState().then((loaded) => {
      if (!mounted) return;
      setState(loaded);
      if (
        loaded.settings.onboardingComplete &&
        loaded.settings.pinLockEnabled &&
        loaded.settings.pinHash
      ) {
        setIsUnlocked(false);
      }
      hydratedRef.current = true;
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Persist every state change after initial hydration
  useEffect(() => {
    if (!hydratedRef.current) return;
    void saveAppState(state);
  }, [state]);

  // Apply dark/light/system theme to document root
  useEffect(() => {
    const root = document.documentElement;
    const apply = (isDark: boolean) => {
      root.classList.toggle('dark', isDark);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', isDark ? '#0D1226' : '#FFF6EC');
      }
    };

    if (state.settings.theme === 'dark') {
      apply(true);
      return;
    }
    if (state.settings.theme === 'light') {
      apply(false);
      return;
    }

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) {
      apply(true);
      return;
    }
    apply(mq.matches);
    const listener = (e: MediaQueryListEvent) => apply(e.matches);
    mq.addEventListener?.('change', listener);
    return () => mq.removeEventListener?.('change', listener);
  }, [state.settings.theme]);

  // Refresh todayKey on focus/visibility or every 60s and monitor online status
  useEffect(() => {
    const syncDate = () => {
      const next = toLocalDateKey(new Date());
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    const interval = window.setInterval(syncDate, 60_000);
    window.addEventListener('focus', syncDate);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', syncDate);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', syncDate);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', syncDate);
    };
  }, []);

  const triggerGoogleSync = useCallback(
    async (manual = false): Promise<boolean> => {
      const current = stateRef.current;
      const effectiveUrl = resolveBackendSheetUrl(current.settings);
      if (!isValidAppsScriptUrl(effectiveUrl)) {
        if (manual) {
          showToast('Central Google Sheet URL is not configured yet.');
        }
        return false;
      }
      if (!isOnline) {
        if (manual) {
          showToast('You are offline — changes stay queued and will sync automatically.');
        }
        return false;
      }
      if (syncingRef.current) return false;

      syncingRef.current = true;
      setIsSyncing(true);
      const snapshotTime = Date.now();
      const snapshotOps = current.settings.pendingOpsCount;

      try {
        await syncToGoogleSheet(current, todayKey);
        setState((latest) => {
          // If the user made new edits *while* the network request was in flight,
          // keep syncPending true so the delta syncs on the next cycle!
          const editedDuringSync =
            latest.settings.pendingOpsCount > snapshotOps;
          return {
            ...latest,
            settings: {
              ...latest.settings,
              syncPending: editedDuringSync,
              pendingOpsCount: editedDuringSync
                ? latest.settings.pendingOpsCount - snapshotOps
                : 0,
              lastSyncedAt: snapshotTime,
              lastSyncError: null,
            },
          };
        });
        if (manual) {
          showToast('Synced cleanly to Google Sheet.');
        }
        return true;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Google Sheet sync failed.';
        setState((latest) => ({
          ...latest,
          settings: {
            ...latest.settings,
            syncPending: true,
            lastSyncError: msg,
          },
        }));
        if (manual) {
          showToast(`Sync failed (${msg}) — queued for retry.`);
        }
        return false;
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [isOnline, showToast, todayKey]
  );

  // Debounced + jittered auto-flush of offline sync queue when online
  useEffect(() => {
    if (!hydratedRef.current) return;
    const { onboardingComplete, googleSyncEnabled, syncPending } =
      state.settings;
    const effectiveUrl = resolveBackendSheetUrl(state.settings);
    if (
      !onboardingComplete ||
      !googleSyncEnabled ||
      !syncPending ||
      !isOnline ||
      !isValidAppsScriptUrl(effectiveUrl)
    ) {
      return;
    }

    // Sync immediately on initial account creation (never synced yet);
    // otherwise debounce 3.5s + jitter to batch rapid taps and avoid lock contention
    const delayMs =
      state.settings.lastSyncedAt === null
        ? 0
        : 3500 + Math.floor(Math.random() * 1000);
    const timer = window.setTimeout(() => {
      void triggerGoogleSync(false);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    isOnline,
    state.settings.onboardingComplete,
    state.settings.googleSyncEnabled,
    state.settings.googleSheetUrl,
    state.settings.syncPending,
    state.settings.pendingOpsCount,
    triggerGoogleSync,
  ]);

  const updateWithUndo = useCallback(
    (updater: (prev: AppState) => AppState, toastMessage?: string) => {
      const prev = stateRef.current;
      const next = updater(prev);
      if (next !== prev) {
        setState(markStateDirty(next));
        if (toastMessage) {
          showToast(toastMessage, () => setState(markStateDirty(prev)));
        }
      }
    },
    [showToast]
  );

  const beginSetupProfile = useCallback(
    (
      studentName: string,
      pin: string,
      batchTag: string,
      pinLockEnabled: boolean
    ) => {
      const trimmed = studentName.trim();
      const hashed = hashPin(trimmed, pin);
      setIsUnlocked(true);
      setState((prev) =>
        markStateDirty({
          ...prev,
          settings: {
            ...prev.settings,
            studentId:
              prev.settings.studentId || createUniqueStudentId(trimmed),
            studentName: trimmed,
            batchTag: batchTag.trim(),
            pinHash: hashed,
            pinLockEnabled,
          },
        })
      );
    },
    []
  );

  const unlockWithPin = useCallback((pin: string): boolean => {
    const current = stateRef.current;
    const candidate = hashPin(current.settings.studentName, pin);
    if (candidate === current.settings.pinHash) {
      setIsUnlocked(true);
      return true;
    }
    return false;
  }, []);

  const lockApp = useCallback(() => {
    if (stateRef.current.settings.pinHash) {
      setIsUnlocked(false);
    }
  }, []);

  const completeOnboarding = useCallback(
    (
      buckets: SubjectBucket[],
      timetable: TimetableSlot[],
      settings: AppSettings
    ) => {
      void requestPersistentStorage();
      setState((prev) =>
        markStateDirty({
          ...prev,
          buckets,
          timetable,
          settings: { ...settings, onboardingComplete: true },
        })
      );
      showToast(
        `Welcome, ${settings.studentName || 'Doctor'}! Start marking your classes.`
      );
    },
    [showToast]
  );

  const setSlotStatus = useCallback(
    (date: string, slot: TimetableSlot, status: AttendanceStatus) => {
      const prev = stateRef.current;
      if (date <= prev.settings.baselineDate) {
        showToast(
          'Dates up to your baseline cutoff are locked to baseline totals.'
        );
        return;
      }
      const existingIdx = prev.logs.findIndex(
        (l) => l.date === date && l.slotId === slot.id
      );
      const now = Date.now();
      const nextLogs = [...prev.logs];
      if (existingIdx >= 0) {
        nextLogs[existingIdx] = {
          ...nextLogs[existingIdx],
          status,
          updatedAt: now,
        };
      } else {
        nextLogs.push({
          id: makeId('log'),
          date,
          bucketId: slot.bucketId,
          slotId: slot.id,
          label: slot.label,
          weight: slot.weight,
          status,
          updatedAt: now,
        });
      }
      setState(markStateDirty({ ...prev, logs: nextLogs }));
    },
    [showToast]
  );

  const clearSlotLog = useCallback((date: string, slotId: string) => {
    setState((prev) =>
      markStateDirty({
        ...prev,
        logs: prev.logs.filter(
          (l) => !(l.date === date && l.slotId === slotId)
        ),
      })
    );
  }, []);

  const markAllScheduledForDay = useCallback(
    (date: string, status: AttendanceStatus) => {
      updateWithUndo((prev) => {
        if (date <= prev.settings.baselineDate) {
          showToast('Cannot edit dates on or before baseline cutoff.');
          return prev;
        }
        const slots = getScheduledSlotsForDate(
          date,
          prev.timetable,
          prev.holidays,
          prev.settings.saturdayRule
        );
        if (slots.length === 0) return prev;

        const now = Date.now();
        const slotIdSet = new Set(slots.map((s) => s.id));
        const keptLogs = prev.logs.filter(
          (l) => !(l.date === date && l.slotId && slotIdSet.has(l.slotId))
        );
        const newEntries: LogEntry[] = slots.map((slot) => ({
          id: makeId('log'),
          date,
          bucketId: slot.bucketId,
          slotId: slot.id,
          label: slot.label,
          weight: slot.weight,
          status,
          updatedAt: now,
        }));
        return { ...prev, logs: [...keptLogs, ...newEntries] };
      }, `Marked all classes ${status}`);
    },
    [showToast, updateWithUndo]
  );

  const cancelRemainingForDay = useCallback(
    (date: string) => {
      updateWithUndo((prev) => {
        if (date <= prev.settings.baselineDate) return prev;
        const slots = getScheduledSlotsForDate(
          date,
          prev.timetable,
          prev.holidays,
          prev.settings.saturdayRule
        );
        const loggedIds = new Set(
          prev.logs
            .filter((l) => l.date === date && l.slotId !== null)
            .map((l) => l.slotId as string)
        );
        const unlogged = slots.filter((s) => !loggedIds.has(s.id));
        if (unlogged.length === 0) return prev;

        const now = Date.now();
        const cancelled: LogEntry[] = unlogged.map((slot) => ({
          id: makeId('log'),
          date,
          bucketId: slot.bucketId,
          slotId: slot.id,
          label: slot.label,
          weight: slot.weight,
          status: 'cancelled',
          updatedAt: now,
        }));
        return { ...prev, logs: [...prev.logs, ...cancelled] };
      }, 'Cancelled remaining classes (Half-day)');
    },
    [updateWithUndo]
  );

  const addExtraClass = useCallback(
    (
      date: string,
      bucketId: string,
      label: string,
      weight: number,
      status: AttendanceStatus
    ) => {
      updateWithUndo((prev) => {
        if (date <= prev.settings.baselineDate) {
          showToast(
            'Dates up to baseline cutoff are locked to baseline totals.'
          );
          return prev;
        }
        const entry: LogEntry = {
          id: makeId('extra'),
          date,
          bucketId,
          slotId: null,
          label: label.trim() || 'Extra Class',
          weight: Math.max(1, Math.min(6, Math.round(weight))),
          status,
          updatedAt: Date.now(),
        };
        return { ...prev, logs: [...prev.logs, entry] };
      }, 'Added extra class');
    },
    [showToast, updateWithUndo]
  );

  const deleteLogEntry = useCallback(
    (entryId: string) => {
      updateWithUndo(
        (prev) => ({
          ...prev,
          logs: prev.logs.filter((l) => l.id !== entryId),
        }),
        'Removed class log'
      );
    },
    [updateWithUndo]
  );

  const addHoliday = useCallback(
    (startDate: string, endDate: string, title: string) => {
      const normalizedStart = startDate <= endDate ? startDate : endDate;
      const normalizedEnd = startDate <= endDate ? endDate : startDate;
      updateWithUndo((prev) => {
        const entry: HolidayEntry = {
          id: makeId('hol'),
          startDate: normalizedStart,
          endDate: normalizedEnd,
          title: title.trim() || 'College Holiday',
        };
        const nextLogs = prev.logs.filter(
          (l) =>
            l.slotId === null ||
            l.date < normalizedStart ||
            l.date > normalizedEnd
        );
        return {
          ...prev,
          holidays: [...prev.holidays, entry],
          logs: nextLogs,
        };
      }, `Marked holiday: ${title.trim() || 'College Holiday'}`);
    },
    [updateWithUndo]
  );

  const removeHoliday = useCallback(
    (holidayId: string) => {
      updateWithUndo(
        (prev) => ({
          ...prev,
          holidays: prev.holidays.filter((h) => h.id !== holidayId),
        }),
        'Removed holiday'
      );
    },
    [updateWithUndo]
  );

  const toggleSingleDayHoliday = useCallback(
    (date: string, title = 'Declared Holiday') => {
      updateWithUndo((prev) => {
        const existing = findHolidayForDate(date, prev.holidays);
        if (!existing) {
          const entry: HolidayEntry = {
            id: makeId('hol'),
            startDate: date,
            endDate: date,
            title,
          };
          const nextLogs = prev.logs.filter(
            (l) => l.date !== date || l.slotId === null
          );
          return {
            ...prev,
            holidays: [...prev.holidays, entry],
            logs: nextLogs,
          };
        }

        const remainingHolidays: HolidayEntry[] = [];
        for (const h of prev.holidays) {
          if (h.id !== existing.id) {
            remainingHolidays.push(h);
            continue;
          }
          if (h.startDate === date && h.endDate === date) {
            continue;
          }
          if (h.startDate === date) {
            remainingHolidays.push({ ...h, startDate: addDays(date, 1) });
          } else if (h.endDate === date) {
            remainingHolidays.push({ ...h, endDate: addDays(date, -1) });
          } else {
            remainingHolidays.push({
              ...h,
              endDate: addDays(date, -1),
            });
            remainingHolidays.push({
              ...h,
              id: makeId('hol'),
              startDate: addDays(date, 1),
            });
          }
        }
        return { ...prev, holidays: remainingHolidays };
      });
    },
    [updateWithUndo]
  );

  const updateBuckets = useCallback((buckets: SubjectBucket[]) => {
    setState((prev) => markStateDirty({ ...prev, buckets }));
  }, []);

  const updateTimetable = useCallback((timetable: TimetableSlot[]) => {
    setState((prev) => markStateDirty({ ...prev, timetable }));
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>, markSyncDirty = true) => {
      setState((prev) => {
        const next: AppState = {
          ...prev,
          settings: { ...prev.settings, ...patch },
        };
        return markSyncDirty ? markStateDirty(next) : next;
      });
    },
    []
  );

  const replaceEntireState = useCallback(
    (nextState: AppState, message = 'Backup restored successfully') => {
      setIsUnlocked(true);
      setState(nextState);
      showToast(message);
    },
    [showToast]
  );

  const resetAllData = useCallback(async () => {
    await clearAllStorage();
    setIsUnlocked(true);
    setState(createDefaultAppState(toLocalDateKey(new Date())));
    showToast('App data reset');
  }, [showToast]);

  const bucketStats = useMemo(
    () => computeAllBucketStats(state, todayKey),
    [state, todayKey]
  );

  const unmarkedPastDates = useMemo(
    () =>
      state.settings.onboardingComplete
        ? getUnmarkedPastDates(
            state.settings.baselineDate,
            todayKey,
            state.timetable,
            state.holidays,
            state.settings.saturdayRule,
            state.logs
          )
        : [],
    [state, todayKey]
  );

  const consecutiveDaysOff = useMemo(
    () => calcConsecutiveFullDaysOff(state, todayKey),
    [state, todayKey]
  );

  const value: AppStateContextValue = {
    state,
    loading,
    todayKey,
    isOnline,
    isSyncing,
    isUnlocked,
    bucketStats,
    unmarkedPastDates,
    consecutiveDaysOff,
    toast,
    dismissToast,
    showToast,
    beginSetupProfile,
    unlockWithPin,
    lockApp,
    completeOnboarding,
    setSlotStatus,
    clearSlotLog,
    markAllScheduledForDay,
    cancelRemainingForDay,
    addExtraClass,
    deleteLogEntry,
    addHoliday,
    removeHoliday,
    toggleSingleDayHoliday,
    updateBuckets,
    updateTimetable,
    updateSettings,
    triggerGoogleSync,
    replaceEntireState,
    resetAllData,
  };

  return (
    <AppStateContext.Provider value={value}>
      {children}
    </AppStateContext.Provider>
  );
};

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}
