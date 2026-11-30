import {
  buildLectureBreakdownRows,
  computeAllBucketStats,
} from '../domain/attendance';
import { formatDisplayDate } from '../domain/dates';
import { calcConsecutiveFullDaysOff } from '../domain/simulator';
import type { AppState, BucketAccent, BucketStats } from '../domain/types';

type RGB = [number, number, number];

const ACCENT_RGB: Record<BucketAccent, RGB> = {
  teal: [13, 148, 136],
  cyan: [8, 145, 178],
  indigo: [79, 70, 229],
  violet: [124, 58, 237],
  amber: [217, 119, 6],
  orange: [234, 88, 12],
  emerald: [5, 150, 105],
  rose: [225, 29, 72],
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

function zoneColor(zone: BucketStats['statusZone']): RGB {
  if (zone === 'danger' || zone === 'critical-impossible') return [225, 29, 72];
  if (zone === 'buffer') return [217, 119, 6];
  if (zone === 'empty') return [100, 116, 139];
  return [5, 150, 105];
}

function formatActionLabel(stat: BucketStats): string {
  if (stat.statusZone === 'empty') return 'No classes yet';
  if (stat.statusZone === 'critical-impossible') {
    return `Max: ${stat.maxAchievablePct?.toFixed(1) ?? '—'}% (Impossible)`;
  }
  if (stat.statusZone === 'danger') {
    return `Attend next ${
      Number.isFinite(stat.recoveryNeeded) ? stat.recoveryNeeded : '∞'
    } classes`;
  }
  if (stat.safeBunks > 0) {
    return `Safe: ${stat.safeBunks} ${stat.safeBunks === 1 ? 'bunk' : 'bunks'} left`;
  }
  return '0 bunks buffer';
}

/**
 * Generates a high-end, strictly single-page A4 vector KPI PDF report offline.
 */
export async function generateAttendanceKpiPdfBlob(
  state: AppState,
  todayKey: string
): Promise<{ blob: Blob; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const bucketStats = computeAllBucketStats(state, todayKey);
  const daysOff = calcConsecutiveFullDaysOff(state, todayKey);
  const lectureRows = buildLectureBreakdownRows(state);

  const studentName = state.settings.studentName.trim() || 'Medical Student';
  const batchTag = state.settings.batchTag.trim();

  const theoryBuckets = bucketStats.filter((s) => s.bucket.kind === 'theory');
  const pracBuckets = bucketStats.filter((s) => s.bucket.kind === 'practical');
  const sumKind = (list: BucketStats[]) => {
    const att = list.reduce((a, x) => a + x.attended, 0);
    const cond = list.reduce((a, x) => a + x.conducted, 0);
    return { att, cond, pct: cond > 0 ? (att * 100) / cond : null };
  };
  const theorySum = sumKind(theoryBuckets);
  const pracSum = sumKind(pracBuckets);

  const atRiskCount = bucketStats.filter(
    (s) => s.statusZone === 'danger' || s.statusZone === 'critical-impossible'
  ).length;
  const bufferCount = bucketStats.filter(
    (s) => s.statusZone === 'buffer'
  ).length;
  const safeCount = bucketStats.filter((s) => s.meetsOfficialTarget).length;

  // =========================================================
  // 1. HERO HEADER (0..32mm)
  // =========================================================
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 31, 'F');
  doc.setFillColor(20, 184, 166); // teal-500 strip
  doc.rect(0, 31, 210, 1.5, 'F');

  doc.setTextColor(45, 212, 191);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('MEDTRACK  •  MBBS ATTENDANCE KPI REPORT', 12, 9.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text(studentName, 12, 18);

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const metaParts = [
    batchTag ? `Batch/ID: ${batchTag}` : null,
    `Generated: ${formatDisplayDate(todayKey)}`,
    `Baseline Cutoff: ${state.settings.baselineDate}`,
  ].filter(Boolean);
  doc.text(metaParts.join('   •   '), 12, 25.5);

  // Overall status badge on right
  const badgeColor: RGB =
    atRiskCount > 0
      ? [225, 29, 72]
      : bufferCount > 0
      ? [217, 119, 6]
      : [5, 150, 105];
  const badgeLabel =
    atRiskCount > 0
      ? `${atRiskCount} AT RISK`
      : bufferCount > 0
      ? 'BORDERLINE'
      : 'ALL CLEAR';

  doc.setFillColor(...badgeColor);
  doc.roundedRect(156, 8.5, 42, 9.5, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(badgeLabel, 177, 14.6, { align: 'center' });

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(
    `OD: ${state.settings.includeDutyAsPresent ? 'Included' : 'Excluded'} • ${
      state.settings.roundingMode === 'strict' ? 'Strict' : 'Rounded'
    }`,
    198,
    25.5,
    { align: 'right' }
  );

  // =========================================================
  // 2. EXECUTIVE KPI STRIP (36.5..58.5mm)
  // =========================================================
  const kpiCards = [
    {
      title: 'THEORY OVERALL',
      value: theorySum.pct !== null ? `${theorySum.pct.toFixed(1)}%` : '—',
      sub: `${theorySum.att} / ${theorySum.cond} held • Min 80%`,
      rgb:
        theorySum.pct !== null && theorySum.pct < 80
          ? ([225, 29, 72] as RGB)
          : ([13, 148, 136] as RGB),
    },
    {
      title: 'PRACTICAL OVERALL',
      value: pracSum.pct !== null ? `${pracSum.pct.toFixed(1)}%` : '—',
      sub: `${pracSum.att} / ${pracSum.cond} held • Min 75%`,
      rgb:
        pracSum.pct !== null && pracSum.pct < 75
          ? ([225, 29, 72] as RGB)
          : ([124, 58, 237] as RGB),
    },
    {
      title: 'SAFE LEAVE BUDGET',
      value:
        daysOff.alreadyInDangerBuckets.length > 0
          ? '0 Days'
          : `${daysOff.safeWorkingDays} ${
              daysOff.safeWorkingDays === 1 ? 'Day' : 'Days'
            }`,
      sub:
        daysOff.alreadyInDangerBuckets.length > 0
          ? 'Recovery mode active'
          : daysOff.bottleneck
          ? `Limit: ${daysOff.bottleneck.bucket.shortCode} ${
              daysOff.bottleneck.bucket.kind === 'theory' ? 'Th' : 'Pr'
            }`
          : '60+ working days safe',
      rgb:
        daysOff.alreadyInDangerBuckets.length > 0
          ? ([225, 29, 72] as RGB)
          : ([5, 150, 105] as RGB),
    },
    {
      title: 'ELIGIBILITY SCORE',
      value: `${safeCount} / ${bucketStats.length} Safe`,
      sub: `${state.logs.length} logs • ${state.holidays.length} holidays`,
      rgb: atRiskCount > 0 ? ([217, 119, 6] as RGB) : ([15, 23, 42] as RGB),
    },
  ];

  const kpiW = 43.5;
  const kpiGap = 4;
  kpiCards.forEach((k, idx) => {
    const x = 12 + idx * (kpiW + kpiGap);
    const y = 36.5;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, kpiW, 21.5, 2.5, 2.5, 'FD');

    // Subtle top accent
    doc.setFillColor(...k.rgb);
    doc.rect(x + 2, y, kpiW - 4, 1.1, 'F');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(k.title, x + 3, y + 5.8);

    doc.setTextColor(...k.rgb);
    doc.setFontSize(13.5);
    doc.text(k.value, x + 3, y + 13.5);

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text(k.sub, x + 3, y + 18.6);
  });

  // =========================================================
  // 3. SUBJECT & PRACTICAL BUCKET KPI CARDS (63..146mm)
  // =========================================================
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('SUBJECT & PRACTICAL PERFORMANCE (INDEPENDENT THRESHOLDS)', 12, 64.5);

  const visibleBuckets = bucketStats.slice(0, 8);
  const gridRows = Math.ceil(visibleBuckets.length / 2);
  const availGridH = 82; // 67..149
  const cardGapY = 2.8;
  const cardH = Math.min(
    25.2,
    (availGridH - (gridRows - 1) * cardGapY) / Math.max(1, gridRows)
  );
  const cardW = 91;

  visibleBuckets.forEach((stat, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 12 + col * (cardW + 4);
    const y = 67.5 + row * (cardH + cardGapY);

    const isDanger =
      stat.statusZone === 'danger' || stat.statusZone === 'critical-impossible';
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...(isDanger ? ([253, 164, 175] as RGB) : ([203, 213, 225] as RGB)));
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');

    // Left accent strip
    const accentRgb = ACCENT_RGB[stat.bucket.color] ?? ACCENT_RGB.teal;
    doc.setFillColor(...accentRgb);
    doc.rect(x, y + 2, 1.8, cardH - 4, 'F');

    // Title + Type
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(stat.bucket.subjectName, x + 4.5, y + 6.5);

    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${stat.bucket.kind === 'theory' ? 'THEORY' : 'PRACTICAL'} • MIN ${stat.bucket.targetPct}%`,
      x + 4.5,
      y + 10.6
    );

    // Big percentage top-right
    const zRgb = zoneColor(stat.statusZone);
    doc.setTextColor(...zRgb);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(
      stat.pct !== null ? `${stat.pct.toFixed(1)}%` : '—',
      x + cardW - 3.5,
      y + 8.5,
      { align: 'right' }
    );

    // Progress bar with target tick
    const barX = x + 4.5;
    const barY = y + cardH - 10.2;
    const barW = cardW - 8;
    const barH = 2.4;
    doc.setFillColor(226, 232, 240);
    doc.roundedRect(barX, barY, barW, barH, 1, 1, 'F');

    const clampedPct = stat.pct === null ? 0 : Math.min(100, Math.max(0, stat.pct));
    if (clampedPct > 0) {
      doc.setFillColor(...zRgb);
      doc.roundedRect(barX, barY, (barW * clampedPct) / 100, barH, 1, 1, 'F');
    }

    // Target threshold tick
    const tickX = barX + (barW * stat.bucket.targetPct) / 100;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.5);
    doc.line(tickX, barY - 0.9, tickX, barY + barH + 0.9);
    doc.setLineWidth(0.2);

    // Bottom counts + action pill text
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    const odNote = stat.dutyCount > 0 ? ` (${stat.dutyCount} OD)` : '';
    doc.text(`${stat.attended} / ${stat.conducted}${odNote}`, x + 4.5, y + cardH - 3.2);

    doc.setTextColor(...zRgb);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    const missNote =
      stat.nextMissDelta !== null ? `  |  1 miss: ${stat.nextMissDelta.toFixed(1)}%` : '';
    doc.text(
      `${formatActionLabel(stat)}${missNote}`,
      x + cardW - 3.5,
      y + cardH - 3.2,
      { align: 'right' }
    );
  });

  // =========================================================
  // 4. ALL LECTURES & PRACTICALS TABLE (154..262mm)
  // =========================================================
  const tableTop = 154.5;
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('ALL LECTURES & PRACTICALS BREAKDOWN', 12, tableTop);

  const headerY = tableTop + 2.8;
  doc.setFillColor(30, 41, 59);
  doc.rect(12, headerY, 186, 6.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  const hy = headerY + 4.4;
  doc.text('LECTURE / PRACTICAL', 14.5, hy);
  doc.text('SUBJ', 75, hy);
  doc.text('TYPE', 91, hy);
  doc.text('WK', 114, hy, { align: 'right' });
  doc.text('P', 126, hy, { align: 'right' });
  doc.text('A', 137, hy, { align: 'right' });
  doc.text('OD', 149, hy, { align: 'right' });
  doc.text('OFF', 161, hy, { align: 'right' });
  doc.text('HELD', 175, hy, { align: 'right' });
  doc.text('LOGGED %', 195.5, hy, { align: 'right' });

  const maxRows = 14;
  const shownRows = lectureRows.slice(0, maxRows);
  const rowH = 6.2;

  if (shownRows.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('No timetable slots or lecture entries configured.', 14.5, headerY + 13);
  } else {
    shownRows.forEach((r, idx) => {
      const ry = headerY + 6.5 + idx * rowH;
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(12, ry, 186, rowH, 'F');
      }
      doc.setDrawColor(241, 245, 249);
      doc.line(12, ry + rowH, 198, ry + rowH);

      const textY = ry + 4.2;
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      const label =
        r.label.length > 31 ? `${r.label.slice(0, 30)}…` : r.label;
      doc.text(label, 14.5, textY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(r.shortCode, 75, textY);
      doc.text(r.kind === 'theory' ? 'Theory' : 'Prac', 91, textY);
      doc.text(r.isExtra ? 'Extra' : `${r.weeklyScheduledUnits}/wk`, 114, textY, {
        align: 'right',
      });
      doc.text(String(r.presentUnits), 126, textY, { align: 'right' });
      doc.text(String(r.absentUnits), 137, textY, { align: 'right' });
      doc.text(String(r.dutyUnits), 149, textY, { align: 'right' });
      doc.text(String(r.cancelledUnits), 161, textY, { align: 'right' });
      doc.text(String(r.conductedUnits), 175, textY, { align: 'right' });

      if (r.loggedPct !== null) {
        const target = r.kind === 'theory' ? 80 : 75;
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(
          ...(r.loggedPct >= target ? ([5, 150, 105] as RGB) : ([225, 29, 72] as RGB))
        );
        doc.text(`${r.loggedPct.toFixed(1)}%`, 195.5, textY, { align: 'right' });
      } else {
        doc.setTextColor(148, 163, 184);
        doc.text('Baseline', 195.5, textY, { align: 'right' });
      }
    });
  }

  // =========================================================
  // 5. SUMMARY & NOTES STRIP (257..278mm)
  // =========================================================
  const notesY = 259;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(12, notesY, 186, 19, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('REPORT NOTES & HOLIDAY SUMMARY', 15, notesY + 5.5);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);

  const baselineSum = state.buckets.reduce(
    (sum, b) => sum + b.baselineConducted,
    0
  );
  const satLabel =
    state.settings.saturdayRule === 'odd-only'
      ? '2nd & 4th Sat Off'
      : state.settings.saturdayRule === 'none'
      ? 'All Saturdays Off'
      : 'Every Saturday Working';
  const holidayTitles = state.holidays
    .slice(0, 3)
    .map((h) => h.title)
    .join(', ');
  const holidayNote =
    state.holidays.length > 0
      ? `${state.holidays.length} holiday entries (${holidayTitles}${
          state.holidays.length > 3 ? '…' : ''
        })`
      : '0 custom holidays recorded';

  doc.text(
    `• Historical Baseline: ${baselineSum} pre-cutoff held classes rolled into Subject KPI cards (since ${state.settings.baselineDate}).`,
    15,
    notesY + 10.5
  );
  doc.text(
    `• Calendar Rules: ${satLabel}  •  ${holidayNote}${
      state.settings.termEndDate ? `  •  Term End: ${state.settings.termEndDate}` : ''
    }`,
    15,
    notesY + 15.2
  );

  // =========================================================
  // 6. FOOTER (285..293mm)
  // =========================================================
  doc.setDrawColor(203, 213, 225);
  doc.line(12, 284, 198, 284);

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.2);
  doc.text(
    'Generated offline by MedTrack PWA • Integer-verified MBBS Attendance Engine',
    12,
    289
  );
  doc.text('Page 1 of 1', 198, 289, { align: 'right' });

  const blob = doc.output('blob');
  const filename = `medtrack-kpi-${sanitizeFilenamePart(studentName)}-${todayKey}.pdf`;
  return { blob, filename };
}

export async function downloadPdfReport(
  state: AppState,
  todayKey: string
): Promise<string> {
  const { blob, filename } = await generateAttendanceKpiPdfBlob(state, todayKey);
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

export async function shareOrDownloadPdfReport(
  state: AppState,
  todayKey: string
): Promise<{ outcome: 'shared' | 'downloaded' | 'cancelled'; filename: string }> {
  const { blob, filename } = await generateAttendanceKpiPdfBlob(state, todayKey);
  const studentName = state.settings.studentName.trim() || 'Student';

  try {
    if (typeof navigator !== 'undefined' && typeof File !== 'undefined') {
      const file = new File([blob], filename, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({
          title: `${studentName} — MBBS Attendance KPI Report`,
          text: `Attendance KPI summary generated on ${formatDisplayDate(todayKey)}.`,
          files: [file],
        });
        return { outcome: 'shared', filename };
      }
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { outcome: 'cancelled', filename };
    }
    // Fall back to direct file download if Web Share rejects
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return { outcome: 'downloaded', filename };
}
