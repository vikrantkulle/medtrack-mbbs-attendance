import type { AppSettings } from '../domain/types';

export const DEFAULT_GOOGLE_SHEET_URL = (
  import.meta.env.VITE_GOOGLE_SHEET_URL ?? ''
).trim();

export const DEFAULT_GOOGLE_SHEET_KEY = (
  import.meta.env.VITE_GOOGLE_SHEET_KEY ?? ''
).trim();

export function resolveBackendSheetUrl(settings: Pick<AppSettings, 'googleSheetUrl'>): string {
  return settings.googleSheetUrl.trim() || DEFAULT_GOOGLE_SHEET_URL;
}

export function isUsingPreconfiguredBackend(
  settings: Pick<AppSettings, 'googleSheetUrl'>
): boolean {
  return Boolean(DEFAULT_GOOGLE_SHEET_URL) && !settings.googleSheetUrl.trim();
}
