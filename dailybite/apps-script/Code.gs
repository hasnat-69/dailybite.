/**
 * DailyBite backend — Google Apps Script Web App
 * Google Sheets is the single source of truth. All requests are JSON.
 *
 * Script Properties (Project Settings > Script Properties), set by setup():
 *   SPREADSHEET_ID  id of the "DailyBite Database" spreadsheet
 *   API_SECRET      long random string shared ONLY with your Vercel server env
 *
 * Request shape (POST body JSON, or GET query params for read actions):
 *   { token, action, ...params }
 * Response shape:
 *   { ok: true, data } | { ok: false, error: { code, message } }
 */

const SHEET_DEFS = {
  Food_Entries: ['entry_id','person_id','person_name','food_name','food_category','meal_type','quantity','entry_date','entry_time','notes','image_url','created_at','updated_at'],
  Profiles: ['person_id','person_name','avatar_url','created_at'],
  Favorite_Foods: ['favorite_id','person_id','food_name','default_category','default_meal_type','created_at'],
  Settings: ['key','value','updated_at'],
  Monthly_Summary: ['year','month','person_id','total_entries','healthy_entries','unhealthy_entries','healthy_percentage','unhealthy_percentage','active_days'],
  Yearly_Summary: ['year','person_id','total_entries','healthy_entries','unhealthy_entries','healthy_percentage','unhealthy_percentage','active_days']
};
// Stored as plain text so Sheets never converts dates/times or evaluates formulas.
const TEXT_SHEETS = ['Food_Entries','Profiles','Favorite_Foods','Settings'];
const CATEGORIES = ['Healthy','Unhealthy'];
const MEALS = ['Breakfast','Lunch','Evening Snacks','Dinner','Other'];
const PEOPLE = ['person1','person2'];

class AppError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const bad_ = (m) => new AppError('VALIDATION', m);

/* ============================ ENTRY POINTS ============================ */

function doGet(e)  { return respond_(run_('GET', e && e.parameter ? e.parameter : {})); }
function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); }
  catch (err) { return respond_({ ok: false, error: { code: 'BAD_JSON', message: 'Body must be valid JSON' } }); }
  return respond_(run_('POST', body || {}));
}
function respond_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

const READ = {
  getEntries: getEntries_, getDailyStats: getDailyStats_, getMonthlyStats: getMonthlyStats_,
  getYearlyStats: getYearlyStats_, getCalendar: getCalendar_, getProfiles: () => ({ profiles: readAll_('Profiles') }),
  getFavorites: getFavorites_, getSettings: () => ({ settings: settingsMap_() }), exportReport: exportReport_
};
const WRITE = {
  initialize: initialize_, addEntry: addEntry_, updateEntry: updateEntry_, deleteEntry: deleteEntry_,
  updateProfile: updateProfile_, addFavorite: addFavorite_, updateFavorite: updateFavorite_,
  deleteFavorite: deleteFavorite_, updateSettings: updateSettings_, rebuildSummaries: () => { rebuildSummaries_(); return { rebuilt: true }; }
};

function run_(method, p) {
  try {
    if (!authorize_(p.token)) throw new AppError('UNAUTHORIZED', 'Invalid or missing token');
    const action = String(p.action || '');
    const has = (o) => Object.prototype.hasOwnProperty.call(o, action);
    if (has(WRITE)) {
      if (method !== 'POST') throw new AppError('METHOD', 'Write actions require POST');
      return { ok: true, data: withLock_(() => WRITE[action](p)) };
    }
    if (has(READ)) return { ok: true, data: READ[action](p) };
    throw new AppError('UNKNOWN_ACTION', 'Unknown action');
  } catch (err) {
    if (err instanceof AppError) return { ok: false, error: { code: err.code, message: err.message } };
    console.error(err && err.stack ? err.stack : err);
    return { ok: false, error: { code: 'SERVER_ERROR', message: 'Unexpected server error' } };
  }
}

function authorize_(token) {
  const secret = PropertiesService.getScriptProperties().getProperty('API_SECRET');
  if (!secret || !token) return false;
  const a = String(token);
  if (a.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new AppError('BUSY', 'Server busy, please retry');
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ============================ SETUP ============================ */

/** Run once from the Apps Script editor. Creates the spreadsheet, secret, sheets. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  let ss;
  const id = props.getProperty('SPREADSHEET_ID');
  if (id) ss = SpreadsheetApp.openById(id);
  else { ss = SpreadsheetApp.create('DailyBite Database'); props.setProperty('SPREADSHEET_ID', ss.getId()); }
  if (!props.getProperty('API_SECRET')) {
    props.setProperty('API_SECRET', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  }
  initialize_();
  Logger.log('Spreadsheet ready: ' + ss.getUrl());
  Logger.log('Copy API_SECRET from Project Settings > Script Properties.');
}

function initialize_() {
  const ss = ss_();
  Object.keys(SHEET_DEFS).forEach((name) => {
    const hdr = SHEET_DEFS[name];
    let sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, hdr.length).setValues([hdr]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    if (TEXT_SHEETS.indexOf(name) >= 0) sh.getRange(1, 1, sh.getMaxRows(), hdr.length).setNumberFormat('@');
  });
  const def = ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);

  const now = new Date().toISOString();
  const profiles = sheet_('Profiles');
  if (profiles.getLastRow() < 2) {
    profiles.appendRow(['person1', 'Person 1', '', now]);
    profiles.appendRow(['person2', 'Person 2', '', now]);
  }
  const existing = settingsMap_();
  const defaults = {
    app_name: 'DailyBite', person1_name: 'Person 1', person2_name: 'Person 2',
    timezone: Session.getScriptTimeZone(), theme: 'system',
    reminders_person1: JSON.stringify({ enabled: false, Breakfast: '08:00', Lunch: '13:00', 'Evening Snacks': '17:00', Dinner: '20:00' }),
    reminders_person2: JSON.stringify({ enabled: false, Breakfast: '08:00', Lunch: '13:00', 'Evening Snacks': '17:00', Dinner: '20:00' })
  };
  Object.keys(defaults).forEach((k) => { if (!(k in existing)) setSetting_(k, defaults[k]); });
  return { initialized: true, spreadsheet_url: ss.getUrl() };
}

/* ============================ SHEET HELPERS ============================ */

function ss_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')); }
function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new AppError('NOT_INITIALIZED', 'Sheet missing: ' + name + '. Run setup() or action "initialize".');
  return sh;
}
function readAll_(name) {
  const sh = sheet_(name), hdr = SHEET_DEFS[name], last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, hdr.length).getValues().map((r) => {
    const o = {};
    hdr.forEach((h, i) => {
      const v = r[i];
      o[h] = v instanceof Date ? (h === 'entry_time' ? Utilities.formatDate(v, tz_(), 'HH:mm') : h === 'entry_date' ? Utilities.formatDate(v, tz_(), 'yyyy-MM-dd') : v.toISOString()) : (v === '' ? '' : String(v));
    });
    return o;
  });
}
function rowOf_(name, o) { return SHEET_DEFS[name].map((h) => (o[h] === undefined || o[h] === null ? '' : o[h])); }
function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return 0;
}
function settingsMap_() {
  const sh = ss_().getSheetByName('Settings');
  if (!sh) return {};
  const m = {};
  readAll_('Settings').forEach((r) => { m[r.key] = r.value; });
  return m;
}
function setSetting_(k, v) {
  const sh = sheet_('Settings'), now = new Date().toISOString();
  const row = findRow_(sh, k);
  if (row) sh.getRange(row, 1, 1, 3).setValues([[k, v, now]]);
  else sh.appendRow([k, v, now]);
}
function tz_() {
  try {
    const t = settingsMap_().timezone;
    if (t) { Utilities.formatDate(new Date(), t, 'yyyy'); return t; }
  } catch (e) { /* fall through */ }
  return Session.getScriptTimeZone();
}
function profileName_(personId) {
  const p = readAll_('Profiles').filter((r) => r.person_id === personId)[0];
  return p ? p.person_name : personId;
}

/* ============================ VALIDATION ============================ */

function str_(v, max, label) {
  const s = v === undefined || v === null ? '' : String(v).trim();
  if (s.length > max) throw bad_(label + ' must be at most ' + max + ' characters');
  return s;
}
function validDate_(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
function urlOrEmpty_(v, label) {
  const s = str_(v, 500, label);
  if (s && !/^https:\/\/[^\s]+$/.test(s)) throw bad_(label + ' must be an https URL');
  return s;
}
function cleanEntry_(p, base) {
  const o = base ? Object.assign({}, base) : {};
  const has = (k) => p[k] !== undefined && p[k] !== null;
  if (!base || has('person_id')) {
    if (PEOPLE.indexOf(p.person_id) < 0) throw bad_('person_id must be person1 or person2');
    o.person_id = p.person_id;
  }
  if (!base || has('food_name')) {
    const v = str_(p.food_name, 100, 'food_name');
    if (!v) throw bad_('food_name is required');
    o.food_name = v;
  }
  if (!base || has('food_category')) {
    if (CATEGORIES.indexOf(p.food_category) < 0) throw bad_('food_category must be Healthy or Unhealthy');
    o.food_category = p.food_category;
  }
  if (!base || has('meal_type')) {
    const m = has('meal_type') ? p.meal_type : 'Other';
    if (MEALS.indexOf(m) < 0) throw bad_('meal_type must be one of: ' + MEALS.join(', '));
    o.meal_type = m;
  }
  if (!base || has('entry_date')) {
    const v = p.entry_date || Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd');
    if (!validDate_(v)) throw bad_('entry_date must be a valid YYYY-MM-DD date');
    o.entry_date = v;
  }
  if (!base || has('entry_time')) {
    const v = p.entry_time || Utilities.formatDate(new Date(), tz_(), 'HH:mm');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw bad_('entry_time must be HH:mm');
    o.entry_time = v;
  }
  if (has('quantity')) o.quantity = str_(p.quantity, 50, 'quantity');
  if (has('notes')) o.notes = str_(p.notes, 500, 'notes');
  if (has('image_url')) o.image_url = urlOrEmpty_(p.image_url, 'image_url');
  return o;
}

/* ============================ ENTRIES (WRITE) ============================ */

function addEntry_(p) {
  const rid = p.request_id ? String(p.request_id).slice(0, 64) : '';
  const cache = CacheService.getScriptCache();
  if (rid) {
    const hit = cache.get('rid:' + rid);
    if (hit) return Object.assign(JSON.parse(hit), { duplicate: true }); // idempotent retry
  }
  const e = cleanEntry_(p, null);
  e.person_name = profileName_(e.person_id);
  e.entry_id = Utilities.getUuid();
  e.created_at = e.updated_at = new Date().toISOString();
  const sh = sheet_('Food_Entries');
  sh.appendRow(rowOf_('Food_Entries', e));
  SpreadsheetApp.flush();
  if (!findRow_(sh, e.entry_id)) throw new AppError('WRITE_FAILED', 'Entry could not be confirmed in the sheet');
  rebuildSummaries_();
  const res = { entry: e };
  if (rid) cache.put('rid:' + rid, JSON.stringify(res), 600);
  return res;
}

function updateEntry_(p) {
  if (!p.entry_id) throw bad_('entry_id is required');
  const sh = sheet_('Food_Entries');
  const row = findRow_(sh, p.entry_id);
  if (!row) throw new AppError('NOT_FOUND', 'Entry not found');
  const hdr = SHEET_DEFS.Food_Entries;
  const vals = sh.getRange(row, 1, 1, hdr.length).getValues()[0];
  const existing = {};
  hdr.forEach((h, i) => { existing[h] = vals[i] === '' ? '' : String(vals[i]); });
  const e = cleanEntry_(p, existing);
  e.person_name = profileName_(e.person_id);
  e.updated_at = new Date().toISOString();
  sh.getRange(row, 1, 1, hdr.length).setValues([rowOf_('Food_Entries', e)]);
  rebuildSummaries_();
  return { entry: e };
}

function deleteEntry_(p) {
  if (!p.entry_id) throw bad_('entry_id is required');
  const sh = sheet_('Food_Entries');
  const row = findRow_(sh, p.entry_id);
  if (!row) throw new AppError('NOT_FOUND', 'Entry not found');
  sh.deleteRow(row);
  rebuildSummaries_();
  return { deleted: p.entry_id };
}

/* ============================ ENTRIES (READ) ============================ */

function getEntries_(p) {
  let list = readAll_('Food_Entries');
  if (p.person_id) list = list.filter((e) => e.person_id === p.person_id);
  if (p.category) list = list.filter((e) => e.food_category === p.category);
  if (p.meal_type) list = list.filter((e) => e.meal_type === p.meal_type);
  if (p.date) list = list.filter((e) => e.entry_date === p.date);
  if (p.from) list = list.filter((e) => e.entry_date >= p.from);
  if (p.to) list = list.filter((e) => e.entry_date <= p.to);
  if (p.q) { const q = String(p.q).toLowerCase(); list = list.filter((e) => e.food_name.toLowerCase().indexOf(q) >= 0); }
  list.sort((a, b) => (b.entry_date + b.entry_time + b.created_at).localeCompare(a.entry_date + a.entry_time + a.created_at));
  const limit = Math.min(parseInt(p.limit, 10) || 200, 1000), offset = parseInt(p.offset, 10) || 0;
  return { total: list.length, entries: list.slice(offset, offset + limit) };
}

/* ============================ STATISTICS ============================ */
// All stats are computed from Food_Entries counts (never calories/quantity).
// percentage is null when there is no data -> UI shows "No data yet".

const round1_ = (n) => Math.round(n * 10) / 10;

function tally_(list) {
  let h = 0, u = 0; const days = {};
  list.forEach((e) => {
    if (e.food_category === 'Healthy') h++; else if (e.food_category === 'Unhealthy') u++;
    days[e.entry_date] = 1;
  });
  const t = h + u, hp = t ? round1_(h / t * 100) : null;
  return {
    total_entries: t, healthy_entries: h, unhealthy_entries: u,
    healthy_percentage: hp, unhealthy_percentage: t ? round1_(100 - hp) : null,
    active_days: Object.keys(days).length
  };
}
function split_(list) {
  const out = {}; PEOPLE.forEach((id) => { out[id] = list.filter((e) => e.person_id === id); });
  return out;
}
function intIn_(v, lo, hi, label) {
  const n = parseInt(v, 10);
  if (isNaN(n) || n < lo || n > hi) throw bad_(label + ' must be between ' + lo + ' and ' + hi);
  return n;
}
const pad2_ = (n) => (n < 10 ? '0' : '') + n;

function getDailyStats_(p) {
  const date = p.date || Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd');
  if (!validDate_(date)) throw bad_('date must be YYYY-MM-DD');
  const list = readAll_('Food_Entries').filter((e) => e.entry_date === date), by = split_(list), persons = {};
  PEOPLE.forEach((id) => { persons[id] = Object.assign(tally_(by[id]), { entries: by[id] }); });
  return { date: date, persons: persons, combined: tally_(list) };
}

function getMonthlyStats_(p) {
  const y = intIn_(p.year, 2000, 2100, 'year'), m = intIn_(p.month, 1, 12, 'month');
  const prefix = y + '-' + pad2_(m);
  const list = readAll_('Food_Entries').filter((e) => e.entry_date.slice(0, 7) === prefix);
  const by = split_(list), dim = new Date(y, m, 0).getDate(), persons = {};
  PEOPLE.forEach((id) => {
    const l = by[id];
    const weekly = [];
    for (let w = 1; w <= Math.ceil(dim / 7); w++) {
      weekly.push(Object.assign({ week: w, label: 'Days ' + ((w - 1) * 7 + 1) + '-' + Math.min(w * 7, dim) },
        tally_(l.filter((e) => Math.ceil(parseInt(e.entry_date.slice(8, 10), 10) / 7) === w))));
    }
    const daily = [];
    for (let d = 1; d <= dim; d++) {
      const ds = prefix + '-' + pad2_(d), dl = l.filter((e) => e.entry_date === ds);
      daily.push({ date: ds, healthy: dl.filter((e) => e.food_category === 'Healthy').length, unhealthy: dl.filter((e) => e.food_category === 'Unhealthy').length });
    }
    const foods = {};
    l.forEach((e) => {
      const k = e.food_name.toLowerCase();
      foods[k] = foods[k] || { food_name: e.food_name, count: 0, healthy: 0, unhealthy: 0 };
      foods[k].count++; foods[k][e.food_category === 'Healthy' ? 'healthy' : 'unhealthy']++;
    });
    const top = Object.keys(foods).map((k) => foods[k]).sort((a, b) => b.count - a.count).slice(0, 10);
    persons[id] = Object.assign(tally_(l), { weekly: weekly, daily: daily, top_foods: top });
  });
  return { year: y, month: m, persons: persons, combined: tally_(list) };
}

function getYearlyStats_(p) {
  const y = intIn_(p.year, 2000, 2100, 'year');
  const list = readAll_('Food_Entries').filter((e) => e.entry_date.slice(0, 4) === String(y));
  const by = split_(list), persons = {};
  const monthsOf = (l) => {
    const out = [];
    for (let m = 1; m <= 12; m++) {
      const pre = y + '-' + pad2_(m);
      out.push(Object.assign({ month: m }, tally_(l.filter((e) => e.entry_date.slice(0, 7) === pre))));
    }
    return out;
  };
  // Yearly % uses total entries across the year, NOT an average of monthly %.
  PEOPLE.forEach((id) => { persons[id] = Object.assign(tally_(by[id]), { months: monthsOf(by[id]) }); });
  return { year: y, persons: persons, combined: Object.assign(tally_(list), { months: monthsOf(list) }) };
}

function getCalendar_(p) {
  const y = intIn_(p.year, 2000, 2100, 'year'), m = intIn_(p.month, 1, 12, 'month');
  const prefix = y + '-' + pad2_(m), days = {};
  const status = (h, u) => (h && u ? 'mixed' : h ? 'healthy' : u ? 'unhealthy' : 'none');
  readAll_('Food_Entries').filter((e) => e.entry_date.slice(0, 7) === prefix).forEach((e) => {
    const d = days[e.entry_date] = days[e.entry_date] || { all: { h: 0, u: 0 } };
    d[e.person_id] = d[e.person_id] || { h: 0, u: 0 };
    const k = e.food_category === 'Healthy' ? 'h' : 'u';
    d[e.person_id][k]++; d.all[k]++;
  });
  const out = {};
  Object.keys(days).forEach((ds) => {
    const d = days[ds]; out[ds] = { combined: status(d.all.h, d.all.u) };
    PEOPLE.forEach((id) => { out[ds][id] = d[id] ? { healthy: d[id].h, unhealthy: d[id].u, status: status(d[id].h, d[id].u) } : { healthy: 0, unhealthy: 0, status: 'none' }; });
  });
  return { year: y, month: m, days: out }; // dates absent from `days` = grey (no records)
}

/** Cached summary sheets — always rebuilt from Food_Entries, never a source of truth. */
function rebuildSummaries_() {
  const entries = readAll_('Food_Entries'), mg = {}, yg = {};
  entries.forEach((e) => {
    const y = e.entry_date.slice(0, 4), m = e.entry_date.slice(5, 7);
    (mg[y + '|' + m + '|' + e.person_id] = mg[y + '|' + m + '|' + e.person_id] || []).push(e);
    (yg[y + '|' + e.person_id] = yg[y + '|' + e.person_id] || []).push(e);
  });
  const mRows = Object.keys(mg).sort().map((k) => {
    const [y, m, id] = k.split('|'), t = tally_(mg[k]);
    return [+y, +m, id, t.total_entries, t.healthy_entries, t.unhealthy_entries, t.healthy_percentage, t.unhealthy_percentage, t.active_days];
  });
  const yRows = Object.keys(yg).sort().map((k) => {
    const [y, id] = k.split('|'), t = tally_(yg[k]);
    return [+y, id, t.total_entries, t.healthy_entries, t.unhealthy_entries, t.healthy_percentage, t.unhealthy_percentage, t.active_days];
  });
  writeTable_('Monthly_Summary', mRows);
  writeTable_('Yearly_Summary', yRows);
}
function writeTable_(name, rows) {
  const sh = sheet_(name), cols = SHEET_DEFS[name].length;
  if (sh.getMaxRows() > 1) sh.getRange(2, 1, sh.getMaxRows() - 1, cols).clearContent();
  if (!rows.length) return;
  if (sh.getMaxRows() < rows.length + 1) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 1 - sh.getMaxRows());
  sh.getRange(2, 1, rows.length, cols).setValues(rows);
}

/* ============================ PROFILES / FAVORITES / SETTINGS ============================ */

function updateProfile_(p) {
  if (PEOPLE.indexOf(p.person_id) < 0) throw bad_('person_id must be person1 or person2');
  const sh = sheet_('Profiles'), row = findRow_(sh, p.person_id);
  if (!row) throw new AppError('NOT_FOUND', 'Profile not found');
  const cur = sh.getRange(row, 1, 1, 4).getValues()[0].map(String);
  const name = p.person_name !== undefined ? str_(p.person_name, 40, 'person_name') : cur[1];
  if (!name) throw bad_('person_name cannot be empty');
  const avatar = p.avatar_url !== undefined ? urlOrEmpty_(p.avatar_url, 'avatar_url') : cur[2];
  sh.getRange(row, 1, 1, 4).setValues([[cur[0], name, avatar, cur[3]]]);
  setSetting_(p.person_id + '_name', name);
  if (name !== cur[1]) { // keep denormalised person_name in sync (single batch write)
    const fe = sheet_('Food_Entries'), last = fe.getLastRow();
    if (last > 1) {
      const ids = fe.getRange(2, 2, last - 1, 1).getValues(), names = fe.getRange(2, 3, last - 1, 1).getValues();
      fe.getRange(2, 3, last - 1, 1).setValues(ids.map((r, i) => [r[0] === p.person_id ? name : names[i][0]]));
    }
  }
  return { profile: { person_id: cur[0], person_name: name, avatar_url: avatar, created_at: cur[3] } };
}

function getFavorites_(p) {
  let f = readAll_('Favorite_Foods');
  if (p.person_id) f = f.filter((x) => x.person_id === p.person_id);
  return { favorites: f };
}
function cleanFavorite_(p, base) {
  const o = base ? Object.assign({}, base) : {};
  if (!base || p.person_id !== undefined) {
    if (PEOPLE.indexOf(p.person_id) < 0) throw bad_('person_id must be person1 or person2');
    o.person_id = p.person_id;
  }
  if (!base || p.food_name !== undefined) {
    const v = str_(p.food_name, 100, 'food_name'); if (!v) throw bad_('food_name is required'); o.food_name = v;
  }
  if (!base || p.default_category !== undefined) {
    if (CATEGORIES.indexOf(p.default_category) < 0) throw bad_('default_category must be Healthy or Unhealthy');
    o.default_category = p.default_category;
  }
  if (!base || p.default_meal_type !== undefined) {
    const m = p.default_meal_type || 'Other';
    if (MEALS.indexOf(m) < 0) throw bad_('default_meal_type is invalid'); o.default_meal_type = m;
  }
  return o;
}
function addFavorite_(p) {
  const f = cleanFavorite_(p, null);
  const dup = readAll_('Favorite_Foods').filter((x) => x.person_id === f.person_id && x.food_name.toLowerCase() === f.food_name.toLowerCase())[0];
  if (dup) return { favorite: dup, duplicate: true };
  f.favorite_id = Utilities.getUuid(); f.created_at = new Date().toISOString();
  sheet_('Favorite_Foods').appendRow(rowOf_('Favorite_Foods', f));
  return { favorite: f };
}
function updateFavorite_(p) {
  if (!p.favorite_id) throw bad_('favorite_id is required');
  const sh = sheet_('Favorite_Foods'), row = findRow_(sh, p.favorite_id);
  if (!row) throw new AppError('NOT_FOUND', 'Favorite not found');
  const hdr = SHEET_DEFS.Favorite_Foods, vals = sh.getRange(row, 1, 1, hdr.length).getValues()[0], cur = {};
  hdr.forEach((h, i) => { cur[h] = String(vals[i]); });
  const f = cleanFavorite_(p, cur);
  sh.getRange(row, 1, 1, hdr.length).setValues([rowOf_('Favorite_Foods', f)]);
  return { favorite: f };
}
function deleteFavorite_(p) {
  if (!p.favorite_id) throw bad_('favorite_id is required');
  const sh = sheet_('Favorite_Foods'), row = findRow_(sh, p.favorite_id);
  if (!row) throw new AppError('NOT_FOUND', 'Favorite not found');
  sh.deleteRow(row);
  return { deleted: p.favorite_id };
}

function updateSettings_(p) {
  const s = p.settings;
  if (!s || typeof s !== 'object' || Array.isArray(s)) throw bad_('settings must be an object');
  Object.keys(s).forEach((k) => {
    if (!/^[a-z0-9_]{1,40}$/.test(k)) throw bad_('Invalid setting key: ' + k);
    const v = typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k]);
    if (v.length > 2000) throw bad_('Setting too long: ' + k);
    if (k === 'timezone') { try { Utilities.formatDate(new Date(), v, 'yyyy'); } catch (e) { throw bad_('Unknown timezone'); } }
    setSetting_(k, v);
  });
  return { settings: settingsMap_() };
}

/* ============================ EXPORT ============================ */

function exportReport_(p) {
  let list = readAll_('Food_Entries');
  if (p.year) list = list.filter((e) => e.entry_date.slice(0, 4) === String(p.year));
  if (p.month) list = list.filter((e) => e.entry_date.slice(5, 7) === pad2_(parseInt(p.month, 10)));
  list.sort((a, b) => (a.entry_date + a.entry_time).localeCompare(b.entry_date + b.entry_time));
  const name = 'dailybite-' + (p.year || 'all') + (p.month ? '-' + pad2_(parseInt(p.month, 10)) : '');
  if (p.format === 'csv') {
    const hdr = SHEET_DEFS.Food_Entries;
    const esc = (v) => {
      let s = String(v === undefined ? '' : v);
      if (/^[=+\-@]/.test(s)) s = "'" + s; // neutralise spreadsheet formula injection
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const csv = [hdr.join(',')].concat(list.map((e) => hdr.map((h) => esc(e[h])).join(','))).join('\n');
    return { filename: name + '.csv', mimeType: 'text/csv', content: csv };
  }
  return { filename: name + '.json', mimeType: 'application/json', content: JSON.stringify(list) };
}

/* ============================ SELF-CHECK (pure logic, no writes) ============================ */

function testCalculations() {
  const mk = (c, d) => ({ food_category: c, entry_date: d });
  const t = tally_([mk('Healthy', '2026-01-01'), mk('Healthy', '2026-01-01'), mk('Unhealthy', '2026-01-02')]);
  console.assert(t.total_entries === 3 && t.healthy_percentage === 66.7 && t.unhealthy_percentage === 33.3 && t.active_days === 2, 'tally mismatch');
  const empty = tally_([]);
  console.assert(empty.healthy_percentage === null, 'empty must be null, not 0');
  Logger.log('testCalculations passed');
}
