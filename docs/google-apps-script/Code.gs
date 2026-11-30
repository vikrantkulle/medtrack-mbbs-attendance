/**
 * MedTrack — Central Admin All-in-One Google Sheet Backend (Code.gs)
 *
 * SECURITY MODEL:
 * - Keep this Google Spreadsheet RESTRICTED ("Only you / Admin" in Drive Share settings).
 * - Students NEVER receive access to view or edit the Google Sheet itself.
 * - Deploy this Apps Script as a Web App ("Execute as: Me", "Who has access: Anyone")
 *   so students' PWAs securely push their own attendance into this master workbook.
 *
 * SETUP (30 seconds):
 * 1. Create ONE master Google Sheet at https://sheets.new (keep it Private/Restricted).
 * 2. Extensions -> Apps Script -> paste this entire Code.gs -> Save.
 * 3. Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone.
 * 4. Copy the Web App URL (.../exec) and set VITE_GOOGLE_SHEET_URL in .env before deploying,
 *    or configure it under Admin Sheet Backend in the app.
 */

// Optional client key matching VITE_GOOGLE_SHEET_KEY (leave '' if not using a custom key)
var APP_CLIENT_KEY = '';
var BACKUP_CHUNK_SIZE = 45000;

function doGet() {
  return jsonOut({
    ok: true,
    service: 'MedTrack Central Admin Google Sheet Backend',
    version: 3,
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    if (APP_CLIENT_KEY && payload.clientKey !== APP_CLIENT_KEY) {
      return jsonOut({ ok: false, error: 'Unauthorized client key.' });
    }

    var action = payload.action || 'sync';
    if (action === 'ping') {
      return jsonOut({
        ok: true,
        service: 'MedTrack Central Admin Google Sheet Backend',
        version: 3,
        syncedAt: new Date().toISOString(),
      });
    }

    if (action === 'restore') {
      return handleRestore(payload);
    }

    return handleSync(payload);
  } catch (err) {
    return jsonOut({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (ignore) {}
  }
}

function handleSync(payload) {
  var studentId = String(payload.studentId || payload.profileKey || '').trim();
  if (!studentId) {
    return jsonOut({ ok: false, error: 'Missing studentId.' });
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var nowIso = new Date().toISOString();

  // 1. Students_Master: 1 row per student for instant all-batch Admin overview (fast in-place update)
  var masterHeaders = [
    'StudentID',
    'Student Name',
    'Batch / Roll',
    'Eligibility',
    'Theory %',
    'Practical %',
    'Anat Th',
    'Anat Pr',
    'Phys Th',
    'Phys Pr',
    'Bioc Th',
    'Bioc Pr',
    'Total Logs',
    'Last Synced',
  ];
  var masterSheet = ensureSheet(ss, 'Students_Master', masterHeaders, false);
  if (payload.masterRow && payload.masterRow.length === masterHeaders.length) {
    upsertSingleRowById(masterSheet, studentId, payload.masterRow);
  }

  // 2. Summary: Per-subject breakdown rows across all students (in-place update when row count matches)
  var summaryHeaders = [
    'StudentID',
    'Student Name',
    'Batch / Roll',
    'Subject',
    'Type',
    'Attended',
    'Held',
    'OD / Med',
    'Percentage',
    'Target %',
    'Status',
    'Safe Bunks',
    'Classes Needed',
    'Last Synced',
  ];
  var summarySheet = ensureSheet(ss, 'Summary', summaryHeaders, false);
  upsertProfileRows(summarySheet, summaryHeaders, studentId, payload.summaryRows || []);

  // Check previous digests so unchanged logs / schedules aren't rewritten unnecessarily
  var backupHeaders = [
    'StudentID',
    'NormalizedName',
    'Batch',
    'PinHash',
    'UpdatedAtISO',
    'ChunkIndex',
    'TotalChunks',
    'BackupChunk',
    'LogsDigest',
    'ScheduleDigest',
  ];
  var backupSheet = ensureSheet(ss, '_MedTrack_Backups', backupHeaders, true);
  var prevDigests = readStudentDigests(backupSheet, studentId);

  var logsDigest = String(payload.logsDigest || '');
  var scheduleDigest = String(payload.scheduleDigest || '');

  // 3. Daily_Logs: Only rewrite student's log rows if logs actually changed
  if (!logsDigest || logsDigest !== prevDigests.logsDigest) {
    var logHeaders = [
      'StudentID',
      'Student Name',
      'Date',
      'Subject',
      'Type',
      'Class Label',
      'Weight',
      'Status',
      'Source',
    ];
    var logSheet = ensureSheet(ss, 'Daily_Logs', logHeaders, false);
    upsertProfileRows(logSheet, logHeaders, studentId, payload.logRows || []);
  }

  // 4. Timetable_Holidays: Only rewrite if timetable or holidays changed
  if (!scheduleDigest || scheduleDigest !== prevDigests.scheduleDigest) {
    var scheduleHeaders = [
      'StudentID',
      'Student Name',
      'Entry Type',
      'Day / Date Range',
      'Subject / Holiday Title',
      'Label / Detail',
      'Weight / Notes',
    ];
    var scheduleSheet = ensureSheet(ss, 'Timetable_Holidays', scheduleHeaders, false);
    upsertProfileRows(scheduleSheet, scheduleHeaders, studentId, payload.scheduleRows || []);
  }

  // 5. Hidden chunked JSON backup sheet
  var normName = String(payload.studentName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  var batchTag = String(payload.batchTag || '').trim();
  var pinHash = String(payload.pinHash || '').trim();
  var backupJson = String(payload.backupStateJson || '');
  var chunks = chunkString(backupJson, BACKUP_CHUNK_SIZE);
  var backupRows = [];
  for (var i = 0; i < chunks.length; i++) {
    backupRows.push([
      studentId,
      normName,
      batchTag,
      pinHash,
      nowIso,
      i,
      chunks.length,
      chunks[i],
      logsDigest,
      scheduleDigest,
    ]);
  }
  upsertProfileRows(backupSheet, backupHeaders, studentId, backupRows);

  return jsonOut({
    ok: true,
    syncedAt: nowIso,
    summaryCount: (payload.summaryRows || []).length,
    logsCount: (payload.logRows || []).length,
  });
}

function handleRestore(payload) {
  var normName = String(payload.studentName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  var pinHash = String(payload.pinHash || '').trim();
  var batchFilter = String(payload.batchTag || '').trim().toLowerCase();

  if (!normName || !pinHash) {
    return jsonOut({ ok: false, error: 'Name and 4-digit PIN are required.' });
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var backupSheet = ss.getSheetByName('_MedTrack_Backups');
  if (!backupSheet) {
    return jsonOut({ ok: false, error: 'No MedTrack backups found in this Google Sheet.' });
  }

  var values = backupSheet.getDataRange().getValues();
  var matchesByStudent = {};

  for (var r = 1; r < values.length; r++) {
    var rowId = String(values[r][0]);
    var rowName = String(values[r][1]).trim().toLowerCase().replace(/\s+/g, ' ');
    var rowBatch = String(values[r][2]).trim().toLowerCase();
    var rowPinHash = String(values[r][3]);

    if (rowName === normName && rowPinHash === pinHash) {
      if (batchFilter && rowBatch !== batchFilter) {
        continue;
      }
      if (!matchesByStudent[rowId]) {
        matchesByStudent[rowId] = [];
      }
      matchesByStudent[rowId].push(values[r]);
    }
  }

  var studentIds = Object.keys(matchesByStudent);
  if (studentIds.length === 0) {
    return jsonOut({ ok: false, error: 'No backup matched that Name and 4-digit PIN.' });
  }
  if (studentIds.length > 1) {
    return jsonOut({
      ok: false,
      error: 'Multiple students matched that Name & PIN. Enter your Batch / Roll No to select yours.',
    });
  }

  var rows = matchesByStudent[studentIds[0]];
  rows.sort(function (a, b) {
    return Number(a[5]) - Number(b[5]);
  });

  var combined = '';
  for (var i = 0; i < rows.length; i++) {
    combined += String(rows[i][7] || '');
  }

  return jsonOut({
    ok: true,
    updatedAt: String(rows[0][4] || ''),
    backupJson: combined,
  });
}

function ensureSheet(ss, name, headers, hideOnCreate) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet
      .getRange(1, 1, 1, headers.length)
      .setBackground('#0f172a')
      .setFontColor('#f8fafc')
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
    if (hideOnCreate) {
      sheet.hideSheet();
    }
  }
  return sheet;
}

function upsertSingleRowById(sheet, studentId, rowValues) {
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === studentId) {
        sheet.getRange(i + 2, 1, 1, rowValues.length).setValues([rowValues]);
        return;
      }
    }
  }
  sheet.appendRow(rowValues);
}

function upsertProfileRows(sheet, headers, studentId, newRows) {
  var lastRow = sheet.getLastRow();
  if (lastRow > 1 && newRows.length > 0) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var matchIndices = [];
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === studentId) {
        matchIndices.push(i + 2);
      }
    }
    // Fast path: exact contiguous in-place update when row count hasn't changed
    if (
      matchIndices.length === newRows.length &&
      matchIndices[matchIndices.length - 1] - matchIndices[0] === matchIndices.length - 1
    ) {
      sheet
        .getRange(matchIndices[0], 1, newRows.length, headers.length)
        .setValues(newRows);
      return;
    }
  }

  var keptRows = [headers];
  if (lastRow > 1) {
    var existing = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    for (var r = 0; r < existing.length; r++) {
      if (String(existing[r][0]) !== studentId) {
        keptRows.push(existing[r]);
      }
    }
  }

  for (var j = 0; j < newRows.length; j++) {
    keptRows.push(newRows[j]);
  }

  sheet.clearContents();
  sheet.getRange(1, 1, keptRows.length, headers.length).setValues(keptRows);
}

function readStudentDigests(backupSheet, studentId) {
  var lastRow = backupSheet.getLastRow();
  if (lastRow <= 1) return { logsDigest: '', scheduleDigest: '' };
  var data = backupSheet.getRange(2, 1, lastRow - 1, 10).getValues();
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][0]) === studentId) {
      return {
        logsDigest: String(data[i][8] || ''),
        scheduleDigest: String(data[i][9] || ''),
      };
    }
  }
  return { logsDigest: '', scheduleDigest: '' };
}

function chunkString(str, size) {
  if (!str) return [''];
  var out = [];
  for (var i = 0; i < str.length; i += size) {
    out.push(str.slice(i, i + size));
  }
  return out;
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
