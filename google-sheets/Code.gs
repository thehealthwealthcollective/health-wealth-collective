/**
 * The Health & Wealth Collective: live guest list + vendor list
 * Built by Yoma.
 *
 * Paste this into Extensions > Apps Script on the Google Sheet, set SECRET below,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * Copy the web app URL into Netlify as SHEETS_WEBHOOK_URL and the same secret as SHEETS_SECRET.
 *
 * What it does:
 *  - Each event gets its own tab (e.g. "Mar 14 · Spring Reset"), one row per guest,
 *    with a "Checked in" checkbox column for the door. New bookings add rows automatically.
 *  - Vendor applications land on the "Vendors" tab with a Status dropdown.
 *  - You can edit, sort, filter and add columns or notes freely. New rows always go to the bottom.
 */
const SECRET = 'PASTE-YOUR-SHEETS_SECRET-HERE';
// If this script is not attached to the sheet (a standalone Apps Script project), put the sheet's ID here:
// the long code in the sheet's address between /d/ and /edit.
const SHEET_ID = '';
function book() { return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet(); }

const GUEST_HEADERS = ['Checked in', 'Confirmation #', 'Guest name', 'Adult / Child', 'Date of birth', 'Phone', 'Email', 'Pass',
  'Price', 'Paid', 'Booked by', 'Booker phone', 'Booker email', 'Heard about us', 'Booked at', 'Notes'];
const VENDOR_HEADERS = ['Submitted', 'Name', 'Business name', 'Phone', 'Email', 'Joining as', 'What they sell / offer',
  'Instagram / website', 'Event interest', 'Message', 'Status', 'Notes'];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.secret !== SECRET) return out({ ok: false, error: 'bad secret' });
    if (data.kind === 'guest') addGuests(data);
    else if (data.kind === 'vendor') addVendor(data.row);
    else return out({ ok: false, error: 'unknown kind' });
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function tabName(title, date) {
  const d = new Date(date + 'T12:00:00');
  const label = Utilities.formatDate(d, 'America/Los_Angeles', 'MMM d');
  const short = String(title).split(':')[0].trim();
  return (label + ' · ' + short).replace(/[\[\]\*\?\/\\:]/g, '').slice(0, 90);
}

function sheetFor(name, headers, color) {
  const ss = book();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground(color).setFontColor('#3D3227');
    sh.setFrozenRows(1);
    sh.setColumnWidths(1, headers.length, 140);
  }
  return sh;
}

function addGuests(data) {
  const sh = sheetFor(tabName(data.event, data.event_date), GUEST_HEADERS, '#E9DCC6');
  const rows = data.rows.map(function (r) {
    return [false, r.confirmation, r.name, r.type, r.dob, r.phone, r.email, r.pass, r.price, r.paid,
      r.booked_by, r.booked_by_phone, r.booked_by_email, r.referral, new Date(r.booked_at), ''];
  });
  const start = sh.getLastRow() + 1;
  sh.getRange(start, 1, rows.length, rows[0].length).setValues(rows);
  sh.getRange(start, 1, rows.length, 1).insertCheckboxes();
  sh.getRange(start, 9, rows.length, 1).setNumberFormat('$#,##0.00');
  sh.getRange(start, 15, rows.length, 1).setNumberFormat('mmm d, yyyy h:mm am/pm');
  sh.getRange(start, 5, rows.length, 1).setNumberFormat('@');
}

function addVendor(r) {
  const sh = sheetFor('Vendors', VENDOR_HEADERS, '#E4D4BA');
  const row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, VENDOR_HEADERS.length).setValues([[new Date(r.submitted_at), r.name, r.business, r.phone, r.email,
    r.type, r.category, r.link, r.event, r.message, 'New', '']]);
  sh.getRange(row, 1).setNumberFormat('mmm d, yyyy h:mm am/pm');
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(['New', 'Contacted', 'Confirmed', 'Declined'], true).build();
  sh.getRange(row, 11).setDataValidation(rule);
}

/** Run once from the editor to check the setup (adds a sample row to each list). */
function testSetup() {
  addGuests({ event: 'Test Event: Setup check', event_date: Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd'),
    rows: [{ confirmation: 'HWC-TEST01', name: 'Test Guest', type: 'Adult', dob: '1990-01-01', phone: '555-555-5555',
      email: 'test@example.com', pass: 'VIP Pass', price: 35, paid: 'Paid', booked_by: 'Test Guest', booked_by_phone: '555-555-5555',
      booked_by_email: 'test@example.com', referral: 'Instagram', booked_at: new Date().toISOString() }] });
  addVendor({ submitted_at: new Date().toISOString(), name: 'Test Vendor', business: 'Test Co', phone: '555-555-5555',
    email: 'vendor@example.com', type: 'Vendor', category: 'Candles', link: '@testco', event: '', message: 'Setup check' });
}
