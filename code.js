/**
 * ============================================================================
 * Google Apps Script Backend for "EmployeeData" Sheet
 * ============================================================================
 * HOW TO DEPLOY:
 * 1. Open your Google Sheet containing the "EmployeeData" tab.
 * 2. Go to Extensions -> Apps Script.
 * 3. Delete any default code in Code.gs and paste this entire file.
 * 4. Click "Save" (Ctrl+S).
 * 5. Click "Deploy" -> "New deployment".
 * 6. Click the gear icon next to "Select type" and choose "Web app".
 * 7. Set:
 *    - Description: EmployeeData Portal API
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 8. Click "Deploy", authorize permissions if prompted, and copy the Web App URL
 *    (it ends with /exec).
 * 9. Paste that URL into: src/config/appsScriptUrl.ts
 * ============================================================================
 */

var SHEET_NAME = 'EmployeeData';
var STATUS_SHEET_NAME = 'Status';

/**
 * Developer / Admin passcode required for ?action=list (Admin Sheet Navigation).
 * Reads ADMIN_PASSCODE from Script Properties if set, otherwise defaults to 'ADMIN@2026'.
 */
function getAdminPasscode_() {
  var propKey = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE');
  if (propKey && String(propKey).trim() !== '') {
    return String(propKey).trim();
  }
  return 'ADMIN@2026';
}

/**
 * Exact 43-column mapping (A = 0 through AQ = 42) matching "EmployeeData" sheet
 * with "कार्मिक क्रम संख्या" before "कर्मचारी का EHRMS कोड".
 */
var COLUMNS = [
  'employeeSerialNo',       // A (0): कार्मिक क्रम संख्या (Not editable)
  'ehrmsCode',              // B (1): कर्मचारी का EHRMS कोड
  'employeeNameEn',         // C (2): EMPLOYEE NAME
  'employeeNameHi',         // D (3): कर्मचारी का नाम (हिन्दी में)
  'designation',            // E (4): पदनाम
  'workplaceName',          // F (5): कार्यरत स्थल का नाम
  'nyayPanchayat',          // G (6): न्याय पंचायत
  'mobileNo',               // H (7): मोबाईल नं०
  'gender',                 // I (8): लिंग (पुरूष / महिला / तृतीय लिंग)
  'employeeType',           // J (9): कर्मचारी का प्रकार (P-स्थाई, T-अस्थाई, C-संविदा)
  'gazetted',               // K (10): राजपत्रित (हाँ / नहीं)
  'category',               // L (11): श्रेणी (I, II, III या IV)
  'payBand6th',             // M (12): वर्तमान पे बैंड (छठा वेतन आयोग)
  'gradePay6th',            // N (13): वर्तमान ग्रेड पे (छठा वेतन आयोग)
  'payScale6th',            // O (14): पे स्केल (छठा वेतन आयोग)
  'postGradePay6th',        // P (15): पद का ग्रेड पे (छठा वेतन आयोग)
  'totalServiceYears',      // Q (16): कुल सेवा अवधि (वर्ष में)
  'basicPay6th',            // R (17): मूल वेतन (छठा वेतन आयोग)
  'currentGradePay',        // S (18): वर्तमान ग्रेड पे
  'yearsInCurrentGradePay', // T (19): वर्तमान ग्रेड पे में कितने समय से कार्यरत (वर्ष में)
  'level7th',               // U (20): लेवल नंबर (सातवाँ वेतन आयोग)
  'index7th',               // V (21): इंडेक्स नंबर (सातवाँ वेतन आयोग)
  'basicPay7th',            // W (22): मूल वेतन (सातवाँ वेतन आयोग)
  'workAssembly',           // X (23): विधान सभा क्षेत्र का नाम जहाँ वह वर्तमान में कार्यरत हैं
  'residenceAssembly',      // Y (24): विधान सभा क्षेत्र का नाम जहाँ वह वर्तमान में निवास करता है
  'nativeAssembly',         // Z (25): विधान सभा क्षेत्र का नाम जहाँ का मूल निवासी है
  'homeDistrict',           // AA (26): गृह जनपद का नाम
  'retirementDate',         // AB (27): सेवानिवृत्ति का दिनांक (31.05.2027 तक और पूर्व)
  'teacherCategory',        // AC (28): अध्यापक किस श्रेणी में आता है
  'threeYearsInDistrict',   // AD (29): क्या पिछले 04 वर्षों में 03 वर्ष या अधिक समय से इस जनपद में कार्यरत है?
  'remarks',                // AE (30): अभ्युक्ति (गर्भवती महिला, दिव्यांग, बी०एल०ओ०, आदि)
  'epicNumber',             // AF (31): EPIC (वोटर कार्ड नंबर)
  'epicAssemblyNo',         // AG (32): EPIC विधान सभा क्षेत्र संख्या
  'epicAssemblyName',       // AH (33): EPIC विधान सभा क्षेत्र का नाम
  'boothNumber',            // AI (34): बूथ संख्या
  'voterSerialNo',          // AJ (35): मतदाता क्रमांक
  'epicFromPostingDistrict',// AK (36): यदि EPIC वर्तमान तैनाती जनपद से निर्गत (हाँ / नहीं)
  'bankName',               // AL (37): बैंक का नाम
  'branchName',             // AM (38): शाखा का नाम
  'accountNumber',          // AN (39): खाता संख्या
  'ifscCode',               // AO (40): IFSC
  'bankAccountHolderName',  // AP (41): Name (As per Bank Passbook in English)
  'timestamp'               // AQ (42): Timestamp
];

var LEGACY_COLUMNS = COLUMNS.slice(1);

/**
 * Columns whose presence indicates the user has already submitted data in the sheet
 * (beyond pre-filled master columns).
 */
var SUBMISSION_INDICATOR_KEYS = [
  'timestamp',
  'mobileNo',
  'workAssembly',
  'residenceAssembly',
  'nativeAssembly',
  'homeDistrict',
  'retirementDate',
  'epicNumber',
  'bankName',
  'accountNumber',
  'ifscCode',
  'bankAccountHolderName'
];

/**
 * Columns stored as explicit text format ('@') so leading zeros are preserved.
 */
var TEXT_COLUMN_KEYS = [
  'employeeSerialNo',
  'ehrmsCode',
  'mobileNo',
  'retirementDate',
  'epicNumber',
  'epicAssemblyNo',
  'boothNumber',
  'voterSerialNo',
  'accountNumber',
  'ifscCode'
];

function getEmployeeSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    throw new Error('Sheet "' + SHEET_NAME + '" was not found in this spreadsheet.');
  }
  return sheet;
}

function getSheetColumnLayout_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol >= 1) {
    var firstHeader = normalizeCell_(sheet.getRange(1, 1).getValue()).toLowerCase();
    if (firstHeader.indexOf('ehrms') !== -1) {
      return {
        columns: LEGACY_COLUMNS,
        hasSerialCol: false,
        ehrmsIdx: 0,
        mobileIdx: LEGACY_COLUMNS.indexOf('mobileNo')
      };
    }
  }
  return {
    columns: COLUMNS,
    hasSerialCol: true,
    ehrmsIdx: 1,
    mobileIdx: COLUMNS.indexOf('mobileNo')
  };
}

function normalizeCell_(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm:ss');
  }
  return String(val).trim();
}

function rowToObject_(row, layout) {
  var cols = layout ? layout.columns : COLUMNS;
  var obj = {
    employeeSerialNo: ''
  };
  for (var i = 0; i < cols.length; i++) {
    obj[cols[i]] = normalizeCell_(row[i]);
  }
  return obj;
}

function hasSubmittedData_(employeeObj) {
  for (var i = 0; i < SUBMISSION_INDICATOR_KEYS.length; i++) {
    var key = SUBMISSION_INDICATOR_KEYS[i];
    if (employeeObj[key] && String(employeeObj[key]).trim() !== '') {
      return true;
    }
  }
  return false;
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Auto-fills the "Status" column in the "Status" sheet with:
 * - "Complete" if the row's EHRMS code has a mobile number in "EmployeeData"
 * - "Pending" otherwise
 */
function syncStatusSheet_(throwIfMissing) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var statusSheet = ss.getSheetByName(STATUS_SHEET_NAME);
  if (!statusSheet) {
    if (throwIfMissing) {
      throw new Error('Sheet "' + STATUS_SHEET_NAME + '" was not found in this spreadsheet.');
    }
    return { updated: 0, complete: 0, pending: 0, skipped: true };
  }

  var employeeSheet = getEmployeeSheet_();
  var statusLastRow = statusSheet.getLastRow();
  var statusLastCol = statusSheet.getLastColumn();
  if (statusLastRow < 2 || statusLastCol < 1) {
    return { updated: 0, complete: 0, pending: 0, skipped: false };
  }

  var headers = statusSheet.getRange(1, 1, 1, statusLastCol).getValues()[0];
  var statusColIdx = -1;
  var ehrmsColIdx = -1;

  for (var c = 0; c < headers.length; c++) {
    var h = normalizeCell_(headers[c]).toLowerCase();
    if (h === 'status' && statusColIdx === -1) {
      statusColIdx = c;
    }
    if (ehrmsColIdx === -1 && h.indexOf('ehrms') !== -1) {
      ehrmsColIdx = c;
    }
  }

  if (ehrmsColIdx === -1) {
    for (var c2 = 0; c2 < headers.length; c2++) {
      var h2 = normalizeCell_(headers[c2]).toLowerCase();
      if (h2 !== 'status' && h2.indexOf('code') !== -1) {
        ehrmsColIdx = c2;
        break;
      }
    }
  }
  if (ehrmsColIdx === -1) {
    ehrmsColIdx = 0;
  }

  if (statusColIdx === -1) {
    if (throwIfMissing) {
      throw new Error('Header column named "Status" was not found in sheet "' + STATUS_SHEET_NAME + '".');
    }
    return { updated: 0, complete: 0, pending: 0, skipped: true };
  }

  // Build set of EHRMS codes in "EmployeeData" that have a non-empty mobile number
  var empLayout = getSheetColumnLayout_(employeeSheet);
  var employeeEhrmsMap = {};
  var mobileColIdx = empLayout.mobileIdx;
  var empEhrmsColIdx = empLayout.ehrmsIdx;
  var empLastRow = employeeSheet.getLastRow();
  if (empLastRow >= 2) {
    var empRows = employeeSheet.getRange(2, 1, empLastRow - 1, mobileColIdx + 1).getValues();
    for (var i = 0; i < empRows.length; i++) {
      var code = normalizeCell_(empRows[i][empEhrmsColIdx]).toUpperCase();
      var mobile = normalizeCell_(empRows[i][mobileColIdx]);
      if (code && mobile !== '') {
        employeeEhrmsMap[code] = true;
      }
    }
  }

  var rowCount = statusLastRow - 1;
  var statusEhrmsValues = statusSheet.getRange(2, ehrmsColIdx + 1, rowCount, 1).getValues();
  var existingStatusValues = statusSheet.getRange(2, statusColIdx + 1, rowCount, 1).getValues();
  var outputStatuses = [];
  var outputBackgrounds = [];
  var outputFontColors = [];
  var completeCount = 0;
  var pendingCount = 0;

  for (var r = 0; r < rowCount; r++) {
    var rowCode = normalizeCell_(statusEhrmsValues[r][0]).toUpperCase();
    if (!rowCode) {
      outputStatuses.push([existingStatusValues[r][0]]);
      outputBackgrounds.push([null]);
      outputFontColors.push([null]);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(employeeEhrmsMap, rowCode)) {
      outputStatuses.push(['Complete']);
      outputBackgrounds.push(['#dcfce7']);
      outputFontColors.push(['#166534']);
      completeCount++;
    } else {
      outputStatuses.push(['Pending']);
      outputBackgrounds.push(['#fee2e2']);
      outputFontColors.push(['#991b1b']);
      pendingCount++;
    }
  }

  var statusRange = statusSheet.getRange(2, statusColIdx + 1, rowCount, 1);
  statusRange.setValues(outputStatuses);
  statusRange.setBackgrounds(outputBackgrounds);
  statusRange.setFontColors(outputFontColors);
  return {
    updated: completeCount + pendingCount,
    complete: completeCount,
    pending: pendingCount,
    skipped: false
  };
}

/**
 * Run this manually from the Apps Script editor or Spreadsheet menu to backfill "Status".
 */
function syncStatusSheet() {
  return syncStatusSheet_(true);
}

/**
 * Adds a custom menu in Google Sheets to sync the "Status" sheet anytime.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('EmployeeData Tools')
    .addItem('Sync Status Sheet (Complete / Pending)', 'syncStatusSheet')
    .addToUi();
}

/**
 * Auto-syncs the "Status" sheet whenever edits occur in "EmployeeData" or "Status".
 */
function onEdit(e) {
  try {
    if (!e || !e.range) return;
    var editedSheetName = e.range.getSheet().getName();
    if (editedSheetName === SHEET_NAME || editedSheetName === STATUS_SHEET_NAME) {
      syncStatusSheet_(false);
    }
  } catch (err) {
    // Ignore transient trigger errors during manual edits
  }
}

/**
 * GET Handler:
 * - ?action=lookup&ehrms=6494
 * - ?action=health
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = (params.action || 'lookup').toLowerCase();
    var sheet = getEmployeeSheet_();

    if (action === 'health') {
      return jsonResponse_({
        success: true,
        sheet: SHEET_NAME,
        totalRows: Math.max(0, sheet.getLastRow() - 1)
      });
    }

    if (action === 'list') {
      var expectedPasscode = getAdminPasscode_();
      var providedKey = String(params.adminKey || '').trim();
      if (!expectedPasscode || !providedKey || providedKey !== expectedPasscode) {
        return jsonResponse_({
          success: false,
          error: 'Unauthorized: Invalid admin passcode.'
        });
      }

      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var spreadsheetUrl = ss.getUrl();
      var tabUrl = spreadsheetUrl + '#gid=' + sheet.getSheetId();
      var totalLastRow = sheet.getLastRow();
      var allRows = [];

      var listLayout = getSheetColumnLayout_(sheet);
      if (totalLastRow >= 2) {
        var rawGrid = sheet.getRange(2, 1, totalLastRow - 1, listLayout.columns.length).getValues();
        for (var idx = 0; idx < rawGrid.length; idx++) {
          var empObj = rowToObject_(rawGrid[idx], listLayout);
          if (empObj.ehrmsCode) {
            allRows.push({
              rowNumber: idx + 2,
              hasExistingData: hasSubmittedData_(empObj),
              employee: empObj
            });
          }
        }
      }

      return jsonResponse_({
        success: true,
        sheetName: SHEET_NAME,
        sheetUrl: tabUrl,
        tabUrl: tabUrl,
        spreadsheetUrl: spreadsheetUrl,
        totalRows: allRows.length,
        rows: allRows
      });
    }

    if (action === 'syncstatus') {
      var expectedSyncKey = getAdminPasscode_();
      var providedSyncKey = String(params.adminKey || '').trim();
      if (!expectedSyncKey || !providedSyncKey || providedSyncKey !== expectedSyncKey) {
        return jsonResponse_({
          success: false,
          error: 'Unauthorized: Invalid admin passcode.'
        });
      }
      var syncResult = syncStatusSheet_(true);
      return jsonResponse_({
        success: true,
        sheet: STATUS_SHEET_NAME,
        updated: syncResult.updated,
        complete: syncResult.complete,
        pending: syncResult.pending
      });
    }

    var ehrms = String(params.ehrms || params.ehrmsCode || '').trim();
    if (!ehrms) {
      return jsonResponse_({
        success: false,
        error: 'EHRMS code is required.'
      });
    }

    var lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return jsonResponse_({
        success: true,
        found: false,
        message: 'No employee records found in "' + SHEET_NAME + '".'
      });
    }

    var lookupLayout = getSheetColumnLayout_(sheet);
    var data = sheet.getRange(2, 1, lastRow - 1, lookupLayout.columns.length).getValues();
    var targetNormalized = ehrms.toUpperCase();

    for (var r = 0; r < data.length; r++) {
      var cellEhrms = normalizeCell_(data[r][lookupLayout.ehrmsIdx]).toUpperCase();
      if (cellEhrms === targetNormalized) {
        var employee = rowToObject_(data[r], lookupLayout);
        return jsonResponse_({
          success: true,
          found: true,
          rowNumber: r + 2,
          hasExistingData: hasSubmittedData_(employee),
          employee: employee
        });
      }
    }

    return jsonResponse_({
      success: true,
      found: false,
      message: 'EHRMS Code "' + ehrms + '" was not found in the "' + SHEET_NAME + '" sheet.'
    });
  } catch (err) {
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : 'Unexpected server error.'
    });
  }
}

/**
 * POST Handler:
 * Receives JSON payload (sent with Content-Type: text/plain;charset=utf-8 to avoid CORS preflight)
 * Updates the matching EHRMS row in "EmployeeData" and sets Timestamp.
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);
    var input = payload.employee || payload;

    var ehrms = String(input.ehrmsCode || '').trim();
    if (!ehrms) {
      return jsonResponse_({
        success: false,
        error: 'EHRMS code is required to save or update data.'
      });
    }

    var sheet = getEmployeeSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return jsonResponse_({
        success: false,
        error: 'EmployeeData sheet has no employee rows.'
      });
    }

    var postLayout = getSheetColumnLayout_(sheet);
    var ehrmsRange = sheet.getRange(2, postLayout.ehrmsIdx + 1, lastRow - 1, 1).getValues();
    var targetRowNumber = -1;
    var targetNormalized = ehrms.toUpperCase();

    for (var r = 0; r < ehrmsRange.length; r++) {
      if (normalizeCell_(ehrmsRange[r][0]).toUpperCase() === targetNormalized) {
        targetRowNumber = r + 2;
        break;
      }
    }

    if (targetRowNumber === -1) {
      return jsonResponse_({
        success: false,
        error: 'EHRMS Code "' + ehrms + '" not found in "' + SHEET_NAME + '". Only listed employees can submit data.'
      });
    }

    var rowRange = sheet.getRange(targetRowNumber, 1, 1, postLayout.columns.length);
    var existingValues = rowRange.getValues()[0];
    var existingObj = rowToObject_(existingValues, postLayout);
    var wasAlreadySubmitted = hasSubmittedData_(existingObj);

    var nowFormatted = Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone(),
      'dd/MM/yyyy HH:mm:ss'
    );

    var updatedRow = [];
    for (var c = 0; c < postLayout.columns.length; c++) {
      var key = postLayout.columns[c];
      if (key === 'employeeSerialNo' || key === 'ehrmsCode') {
        // Always preserve exact कार्मिक क्रम संख्या and EHRMS code from sheet (not editable)
        updatedRow.push(existingValues[c]);
      } else if (key === 'timestamp') {
        updatedRow.push(nowFormatted);
      } else if (Object.prototype.hasOwnProperty.call(input, key)) {
        var val = input[key] === null || input[key] === undefined ? '' : String(input[key]).trim();
        updatedRow.push(val);
      } else {
        updatedRow.push(existingValues[c]);
      }
    }

    // Preserve leading zeros for text-sensitive columns (Serial No, EHRMS, Mobile, Account No, Booth, EPIC, etc.)
    for (var t = 0; t < TEXT_COLUMN_KEYS.length; t++) {
      var textColIdx = postLayout.columns.indexOf(TEXT_COLUMN_KEYS[t]);
      if (textColIdx !== -1) {
        sheet.getRange(targetRowNumber, textColIdx + 1).setNumberFormat('@');
      }
    }

    rowRange.setValues([updatedRow]);
    SpreadsheetApp.flush();
    syncStatusSheet_(false);

    var savedObj = rowToObject_(updatedRow, postLayout);

    return jsonResponse_({
      success: true,
      mode: wasAlreadySubmitted ? 'updated' : 'saved',
      message: wasAlreadySubmitted
        ? 'Employee data updated successfully!'
        : 'Employee data saved successfully!',
      rowNumber: targetRowNumber,
      hasExistingData: true,
      employee: savedObj
    });
  } catch (err) {
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : 'Failed to save data to Google Sheet.'
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (releaseErr) {
      // Ignore if lock was not acquired
    }
  }
}
