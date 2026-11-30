import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildLectureBreakdownRows } from '../src/domain/attendance';
import { createDefaultAppState } from '../src/domain/presets';
import {
  computeProfileKey,
  createUniqueStudentId,
  hashPin,
  isValidFourDigitPin,
} from '../src/domain/security';
import { buildExcelBackupBlob } from '../src/reports/excelBackup';
import { generateAttendanceKpiPdfBlob } from '../src/reports/pdfReport';
import {
  buildGoogleSheetSyncPayload,
  isValidAppsScriptUrl,
  restoreFromGoogleSheet,
  syncToGoogleSheet,
} from '../src/sync/googleSheets';

describe('v2 features: PIN security, Google Sheets sync, PDF & Excel reports', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates 4-digit PINs and derives deterministic hashes & profile keys', () => {
    expect(isValidFourDigitPin('4821')).toBe(true);
    expect(isValidFourDigitPin('0007')).toBe(true);
    expect(isValidFourDigitPin('123')).toBe(false);
    expect(isValidFourDigitPin('12ab')).toBe(false);
    expect(isValidFourDigitPin('12345')).toBe(false);

    const h1 = hashPin('Aarav Sharma', '4821');
    const h2 = hashPin('  aarav   sharma ', '4821');
    const h3 = hashPin('Aarav Sharma', '9999');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);

    const k1 = computeProfileKey('Aarav Sharma', h1);
    const k2 = computeProfileKey('Aarav Sharma', h3);
    expect(k1.startsWith('aarav-sharma-')).toBe(true);
    expect(k1).not.toBe(k2);

    const idA = createUniqueStudentId('Rahul');
    const idB = createUniqueStudentId('Rahul');
    expect(idA).not.toBe(idB);
  });

  it('aggregates all lecture and practical types for KPI breakdown', () => {
    const state = createDefaultAppState('2026-11-30');
    state.settings.baselineDate = '2026-11-29';
    state.logs = [
      {
        id: 'l1',
        date: '2026-11-30',
        bucketId: 'anat-theory',
        slotId: 'mon-anat-t1',
        label: 'Gross Anatomy Lec',
        weight: 1,
        status: 'present',
        updatedAt: 1,
      },
      {
        id: 'l2',
        date: '2026-11-30',
        bucketId: 'anat-theory',
        slotId: 'mon-anat-t2',
        label: 'Histology / Embryo Lec',
        weight: 1,
        status: 'absent',
        updatedAt: 2,
      },
      {
        id: 'l3',
        date: '2026-11-30',
        bucketId: 'bioc-prac',
        slotId: null,
        label: 'Extra Revision Lab',
        weight: 2,
        status: 'present',
        updatedAt: 3,
      },
    ];

    const rows = buildLectureBreakdownRows(state);
    const gross = rows.find((r) => r.label === 'Gross Anatomy Lec')!;
    expect(gross.weeklyScheduledUnits).toBe(4);
    expect(gross.presentUnits).toBe(1);
    expect(gross.loggedPct).toBe(100);

    const histo = rows.find((r) => r.label === 'Histology / Embryo Lec')!;
    expect(histo.weeklyScheduledUnits).toBe(3);
    expect(histo.absentUnits).toBe(1);
    expect(histo.loggedPct).toBe(0);

    const extra = rows.find((r) => r.label === 'Extra Revision Lab')!;
    expect(extra.isExtra).toBe(true);
    expect(extra.presentUnits).toBe(2);
    expect(extra.loggedPct).toBe(100);
  });

  it('validates Google Apps Script URLs and executes CORS-safe text/plain sync & restore', async () => {
    expect(
      isValidAppsScriptUrl('https://script.google.com/macros/s/abc123/exec')
    ).toBe(true);
    expect(isValidAppsScriptUrl('http://evil.example.com/exec')).toBe(false);
    expect(isValidAppsScriptUrl('not-a-url')).toBe(false);

    const state = createDefaultAppState('2026-11-30');
    state.settings.onboardingComplete = true;
    state.settings.studentId = 'aarav-stu-01';
    state.settings.studentName = 'Aarav Sharma';
    state.settings.batchTag = 'Batch A';
    state.settings.pinHash = hashPin('Aarav Sharma', '4821');
    state.settings.googleSheetUrl =
      'https://script.google.com/macros/s/test-deploy-id/exec';

    const payload = buildGoogleSheetSyncPayload(state, '2026-11-30');
    expect(payload.studentId).toBe('aarav-stu-01');
    expect(payload.masterRow).toHaveLength(14);
    expect(payload.masterRow[0]).toBe('aarav-stu-01');
    expect(payload.masterRow[1]).toBe('Aarav Sharma');
    expect(payload.summaryRows).toHaveLength(6);
    expect(payload.scheduleRows.length).toBeGreaterThan(20);
    expect(payload.logsDigest).toBeTruthy();
    expect(payload.scheduleDigest).toBeTruthy();
    expect(payload.backupStateJson).toContain('Aarav Sharma');

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      text: async () =>
        JSON.stringify({ ok: true, syncedAt: '2026-11-30T12:00:00Z', summaryCount: 6 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const syncRes = await syncToGoogleSheet(state, '2026-11-30');
    expect(syncRes.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers['Content-Type']).toBe('text/plain;charset=utf-8');

    // Restore test
    fetchMock.mockResolvedValueOnce({
      ok: true,
      text: async () =>
        JSON.stringify({
          ok: true,
          backupJson: payload.backupStateJson,
          updatedAt: '2026-11-30T12:00:00Z',
        }),
    });
    const restored = await restoreFromGoogleSheet(
      state.settings.googleSheetUrl,
      'Aarav Sharma',
      '4821'
    );
    expect(restored.settings.studentName).toBe('Aarav Sharma');
    expect(restored.settings.syncPending).toBe(false);
  });

  it('generates a strictly single-page vector KPI PDF and a multi-sheet XLSX workbook', async () => {
    const state = createDefaultAppState('2026-11-30');
    state.settings.onboardingComplete = true;
    state.settings.studentName = 'Aarav Sharma';
    state.settings.batchTag = '2026-Batch-A';
    state.buckets[0].baselineAttended = 54;
    state.buckets[0].baselineConducted = 65;
    state.buckets[4].baselineAttended = 26;
    state.buckets[4].baselineConducted = 36;

    const { blob: pdfBlob, filename: pdfName } =
      await generateAttendanceKpiPdfBlob(state, '2026-11-30');
    expect(pdfName).toBe('medtrack-kpi-aarav-sharma-2026-11-30.pdf');
    expect(pdfBlob.size).toBeGreaterThan(1500);
    const pdfBytes = new Uint8Array(await pdfBlob.arrayBuffer());
    const pdfText = new TextDecoder('latin1').decode(pdfBytes);
    expect(pdfText.startsWith('%PDF-')).toBe(true);
    // Verify exactly 1 page object (/Count 1 in Pages dictionary)
    expect(pdfText).toMatch(/\/Count\s+1\b/);

    const { blob: xlsxBlob, filename: xlsxName } = await buildExcelBackupBlob(
      state,
      '2026-11-30'
    );
    expect(xlsxName).toBe('medtrack-aarav-sharma-2026-11-30.xlsx');
    expect(xlsxBlob.size).toBeGreaterThan(1500);
    const xlsxBytes = new Uint8Array(await xlsxBlob.arrayBuffer());
    // XLSX is a ZIP archive starting with 'PK'
    expect(xlsxBytes[0]).toBe(0x50);
    expect(xlsxBytes[1]).toBe(0x4b);
  });
});
