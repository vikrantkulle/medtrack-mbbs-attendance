import { computeAllBucketStats } from '../domain/attendance';
import { DAY_NAMES_SHORT } from '../domain/dates';
import type { AppState } from '../domain/types';

type ExcelCell = {
  value?: string | number | boolean;
  fontWeight?: 'bold';
  color?: string;
  backgroundColor?: string;
};

function sanitizeFilenamePart(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'student'
  );
}

export async function buildExcelBackupBlob(
  state: AppState,
  todayKey: string
): Promise<{ blob: Blob; filename: string }> {
  const { default: writeXlsxFile } = await import('write-excel-file/universal');
  const stats = computeAllBucketStats(state, todayKey);
  const bucketMap = new Map(state.buckets.map((b) => [b.id, b]));
  const studentName = state.settings.studentName.trim() || 'Student';

  const headerStyle = {
    fontWeight: 'bold' as const,
    color: '#FFFFFF',
    backgroundColor: '#0F172A',
  };

  // Sheet 1: Summary
  const summarySheetData: ExcelCell[][] = [
    [
      { value: 'Student Name', fontWeight: 'bold' },
      { value: studentName },
      { value: 'Batch / Roll', fontWeight: 'bold' },
      { value: state.settings.batchTag || '—' },
      { value: 'Exported Date', fontWeight: 'bold' },
      { value: todayKey },
    ],
    [
      { value: 'Baseline Cutoff', fontWeight: 'bold' },
      { value: state.settings.baselineDate },
      { value: 'Rounding Mode', fontWeight: 'bold' },
      { value: state.settings.roundingMode },
      { value: 'OD Counted', fontWeight: 'bold' },
      { value: state.settings.includeDutyAsPresent ? 'Yes' : 'No' },
    ],
    [],
    [
      { value: 'Subject', ...headerStyle },
      { value: 'Component', ...headerStyle },
      { value: 'Attended', ...headerStyle },
      { value: 'Total Held', ...headerStyle },
      { value: 'OD / Med', ...headerStyle },
      { value: 'Percentage (%)', ...headerStyle },
      { value: 'Target (%)', ...headerStyle },
      { value: 'Status Zone', ...headerStyle },
      { value: 'Safe Bunks Left', ...headerStyle },
      { value: 'Classes Needed', ...headerStyle },
    ],
    ...stats.map((s): ExcelCell[] => [
      { value: s.bucket.subjectName },
      { value: s.bucket.kind === 'theory' ? 'Theory' : 'Practical' },
      { value: s.attended },
      { value: s.conducted },
      { value: s.dutyCount },
      { value: s.pct !== null ? Number(s.pct.toFixed(2)) : undefined },
      { value: s.bucket.targetPct },
      { value: s.statusZone },
      { value: s.safeBunks },
      {
        value: Number.isFinite(s.recoveryNeeded)
          ? s.recoveryNeeded
          : 'Impossible',
      },
    ]),
  ];

  // Sheet 2: Daily Logs
  const logsSheetData: ExcelCell[][] = [
    [
      { value: 'Date', ...headerStyle },
      { value: 'Subject', ...headerStyle },
      { value: 'Component', ...headerStyle },
      { value: 'Class Label', ...headerStyle },
      { value: 'Weight / Hours', ...headerStyle },
      { value: 'Status', ...headerStyle },
      { value: 'Source', ...headerStyle },
    ],
    ...state.logs
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((log): ExcelCell[] => {
        const b = bucketMap.get(log.bucketId);
        return [
          { value: log.date },
          { value: b?.subjectName ?? log.bucketId },
          { value: b ? (b.kind === 'theory' ? 'Theory' : 'Practical') : '' },
          { value: log.label },
          { value: log.weight },
          { value: log.status },
          { value: log.slotId ? 'Scheduled' : 'Extra Class' },
        ];
      }),
  ];

  // Sheet 3: Timetable & Holidays
  const scheduleSheetData: ExcelCell[][] = [
    [
      { value: 'Type', ...headerStyle },
      { value: 'Day / Date Range', ...headerStyle },
      { value: 'Subject / Holiday Title', ...headerStyle },
      { value: 'Label / Note', ...headerStyle },
      { value: 'Weight / Time', ...headerStyle },
    ],
    ...state.timetable.map((slot): ExcelCell[] => {
      const b = bucketMap.get(slot.bucketId);
      return [
        { value: 'Timetable Slot' },
        { value: DAY_NAMES_SHORT[slot.dayOfWeek] },
        { value: b ? `${b.subjectName} (${b.kind})` : slot.bucketId },
        { value: slot.label },
        { value: `${slot.startTime} • ${slot.weight}x` },
      ];
    }),
    ...state.holidays.map((h): ExcelCell[] => [
      { value: 'Holiday / Break' },
      {
        value:
          h.startDate === h.endDate
            ? h.startDate
            : `${h.startDate} to ${h.endDate}`,
      },
      { value: h.title },
      { value: 'Excluded from classes & simulator' },
      { value: '—' },
    ]),
  ];

  const { toBlob } = writeXlsxFile([
    { sheet: 'Summary', data: summarySheetData },
    { sheet: 'Daily_Logs', data: logsSheetData },
    { sheet: 'Timetable_Holidays', data: scheduleSheetData },
  ]);

  const blob = await toBlob();
  const filename = `medtrack-${sanitizeFilenamePart(studentName)}-${todayKey}.xlsx`;
  return { blob, filename };
}

export async function downloadExcelBackup(
  state: AppState,
  todayKey: string
): Promise<string> {
  const { blob, filename } = await buildExcelBackupBlob(state, todayKey);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return filename;
}
