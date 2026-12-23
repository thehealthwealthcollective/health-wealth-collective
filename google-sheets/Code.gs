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
 *  - The "All guests" tab lists every guest from every event in one place, with their birthday and a notes column.
 *  - Vendor applications land on the "Vendors" tab with a Status dropdown.
 *  - Check-ins, cancellations and vendor statuses are changed on the website's Guests page (/admin/guests/) and copied here.
 *    Changing them here does not change the website.
 *  - You can edit, sort, filter and add columns or notes freely. New rows always go to the bottom.
 *
 * Updating an older copy: keep your own SECRET (and SHEET_ID), paste the rest, run setUpLists once, then
 * Deploy > Manage deployments > Edit > Version: New version. That keeps the same web app URL.
 */
const SECRET = 'PASTE-YOUR-SHEETS_SECRET-HERE';
// If this script is not attached to the sheet (a standalone Apps Script project), put the sheet's ID here:
// the long code in the sheet's address between /d/ and /edit.
const SHEET_ID = '';
function book() { return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet(); }

const GUEST_HEADERS = ['Checked in', 'Confirmation #', 'Guest name', 'Adult / Child', 'Date of birth', 'Phone', 'Email', 'Pass',
  'Price', 'Paid', 'Booked by', 'Booker phone', 'Booker email', 'Heard about us', 'Booked at', 'Notes'];
const ALL_GUESTS = 'All guests';
const ALL_HEADERS = ['Event', 'Event date', 'Guest name', 'Adult / Child', 'Date of birth', 'Phone', 'Email', 'Pass',
  'Price', 'Paid', 'Confirmation #', 'Booked by', 'Booker phone', 'Booker email', 'Heard about us', 'Booked at', 'Promo code', 'Vendor link',
  'Follow-up notes'];
const DAY = 'mmm d, yyyy', DAY_TIME = 'mmm d, yyyy h:mm am/pm';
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
    else if (data.kind === 'guest-update') updateGuests(data);
    else if (data.kind === 'vendor-update') updateVendor(data);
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

// Text typed into the website stays text, so nothing a visitor types can run as a formula in the sheet.
function plain(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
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
      r.booked_by, r.booked_by_phone, r.booked_by_email, r.referral, new Date(r.booked_at), ''].map(plain);
  });
  const start = sh.getLastRow() + 1;
  sh.getRange(start, 1, rows.length, rows[0].length).setValues(rows);
  sh.getRange(start, 1, rows.length, 1).insertCheckboxes();
  sh.getRange(start, 9, rows.length, 1).setNumberFormat('$#,##0.00');
  sh.getRange(start, 15, rows.length, 1).setNumberFormat(DAY_TIME);
  sh.getRange(start, 5, rows.length, 1).setNumberFormat(DAY);

  addToAllGuests(data.rows.map(function (r) {
    return [data.event, data.event_date, r.name, r.type, r.dob, r.phone, r.email, r.pass, r.price, r.paid,
      r.confirmation, r.booked_by, r.booked_by_phone, r.booked_by_email, r.referral, new Date(r.booked_at),
      r.promo_code || '', r.vendor_link || '', ''];
  }));
}

function addToAllGuests(rows) {
  if (!rows.length) return;
  const sh = sheetFor(ALL_GUESTS, ALL_HEADERS, '#E9DCC6');
  const start = sh.getLastRow() + 1;
  sh.getRange(start, 1, rows.length, ALL_HEADERS.length).setValues(rows.map(function (r) { return r.map(plain); }));
  sh.getRange(start, 2, rows.length, 1).setNumberFormat(DAY);
  sh.getRange(start, 5, rows.length, 1).setNumberFormat(DAY);
  sh.getRange(start, 9, rows.length, 1).setNumberFormat('$#,##0.00');
  sh.getRange(start, 16, rows.length, 1).setNumberFormat(DAY_TIME);
}

/**
 * Run once from the editor after pasting this in. Makes the "All guests" and "Vendors" tabs, puts them first,
 * and copies in guests already on the event tabs. Safe to run again: it only adds guests that are missing.
 */
function setUpLists() {
  const ss = book();
  const all = sheetFor(ALL_GUESTS, ALL_HEADERS, '#E9DCC6');
  const vendors = sheetFor('Vendors', VENDOR_HEADERS, '#E4D4BA');
  const have = {};
  all.getDataRange().getValues().slice(1).forEach(function (r) { have[r[10] + '|' + r[2]] = true; });
  const missing = [];
  ss.getSheets().forEach(function (sh) {
    const values = sh.getDataRange().getValues(), head = values[0];
    if (head[0] !== 'Checked in' || head[1] !== 'Confirmation #') return; // not an event tab
    const col = {};
    head.forEach(function (h, i) { col[h] = i; });
    const event = sh.getName().split(' · ').slice(1).join(' · ') || sh.getName();
    values.slice(1).forEach(function (r) {
      const get = function (h) { return h in col ? r[col[h]] : ''; };
      const key = get('Confirmation #') + '|' + get('Guest name');
      if (!get('Guest name') || have[key]) return;
      have[key] = true;
      // Event tabs don't store the year, so "Event date" stays blank on guests copied from them.
      missing.push(ALL_HEADERS.map(function (h) { return h === 'Event' ? event : h === 'Event date' ? '' : get(h); }));
    });
  });
  addToAllGuests(missing);
  [vendors, all].forEach(function (sh) { ss.setActiveSheet(sh); ss.moveActiveSheet(1); });
}

// Runs fn(row number, columns by header name) on every row the test matches. Finds columns by their header, so they can be moved.
function eachRow(name, test, fn) {
  const sh = book().getSheetByName(name);
  if (!sh) return;
  const values = sh.getDataRange().getValues(), col = {};
  values[0].forEach(function (h, i) { col[h] = i; });
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (test(function (h) { return h in col ? String(row[col[h]]) : ''; })) fn(function (h, v) { if (h in col) sh.getRange(i + 1, col[h] + 1).setValue(v); });
  }
}

// A check-in or cancellation made on the website's Guests page
function updateGuests(data) {
  const mine = function (get) { return get('Confirmation #') === data.confirmation && (!data.name || get('Guest name') === data.name); };
  eachRow(tabName(data.event, data.event_date), mine, function (set) {
    if (data.canceled) set('Paid', 'Canceled'); else set('Checked in', data.checked_in === true);
  });
  if (data.canceled) eachRow(ALL_GUESTS, mine, function (set) { set('Paid', 'Canceled'); });
}

// A vendor status changed on the website's Guests page
function updateVendor(data) {
  eachRow('Vendors', function (get) {
    return get('Email') === String(data.email) && get('Business name') === String(data.business) && get('Name') === String(data.name);
  }, function (set) { set('Status', data.status); });
}

function addVendor(r) {
  const sh = sheetFor('Vendors', VENDOR_HEADERS, '#E4D4BA');
  const row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, VENDOR_HEADERS.length).setValues([[new Date(r.submitted_at), r.name, r.business, r.phone, r.email,
    r.type, r.category, r.link, r.event, r.message, r.status || 'New', ''].map(plain)]);
  sh.getRange(row, 1).setNumberFormat(DAY_TIME);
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
