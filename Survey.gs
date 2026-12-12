/**
 * The Orange Hour: survey answers (version 2, 14 questions)
 *
 * Saves the anonymous answers from https://theorangehour.notionmktg.ae/feedback/ into its own Google Sheet.
 * It never receives or stores a name, an email address or a phone number, and it is separate from the guest list.
 *
 * Set up, once (signed in as talabat-orangehour@notionmktg.ae):
 *   1. script.google.com > New project. Delete what is there, paste this whole file, save.
 *   2. Pick the function "setup" in the toolbar and press Run. Approve the permissions.
 *      The execution log shows the link to the new sheet, "The Orange Hour: survey answers".
 *   3. Deploy > New deployment > type: Web app. Execute as: Me. Who has access: Anyone. Deploy.
 *   4. Copy the web app address (it ends in /exec) and send it to Claude, who puts it on the survey page.
 *
 * To close the survey early or move the closing time, edit the Settings tab of the sheet. No new deployment is needed.
 */

var CFG = {
  NAME: 'The Orange Hour: survey answers',
  TZ: 'Asia/Dubai',
  CLOSES: '2026-12-17T23:59:00+04:00', // default closing time, Thursday 17 December, end of day in Dubai
  ANSWERS: 'Answers',
  SUMMARY: 'Summary',
  SETTINGS: 'Settings',
  MAX_TEXT: 500,
  MAX_PICKS: 3,
  MAX_LABEL: 80
};

/* The rating rows, in the order of their columns. The names match the survey page. */
var GRID = {
  exp: [['reg', 'Registration and getting in'], ['team', 'Ushers and event team'], ['food', 'Food'], ['drinks', 'Drinks'], ['music', 'Music'], ['games', 'Games and activities'], ['gift', 'Giveaway pack'], ['flow', 'Timing and flow of the evening']],
  setting: [['look', 'Look and feel of the venue'], ['sound', 'Sound and stage'], ['seat', 'Seating and comfort'], ['clean', 'Cleanliness and facilities']],
  agree: [['appreciated', 'Felt appreciated'], ['connected', 'More connected to colleagues'], ['mykind', 'Something for my kind of party'], ['setting', 'Beach at sunset was the right setting'], ['theme', 'The Orange Hour name and story felt right']]
};

var HEADERS = ['Submitted at', 'Overall rating (1 to 5)', 'Feelings', 'Highlights', 'Where most of the evening']
  .concat(GRID.exp.map(function (r) { return r[1]; }))
  .concat(GRID.setting.map(function (r) { return r[1]; }))
  .concat(GRID.agree.map(function (r) { return r[1]; }))
  .concat(['Compared with last year', 'Come next year', 'More of next year', 'Best moment', 'Do differently', 'Persona', 'Team', 'Seconds taken', 'Answer ID']);
var NCOL = HEADERS.length; // 31, columns A to AE

/* ------------------------------------------------------------------ web app entry points */

/** The page always POSTs. A GET here means a network or browser dropped the request body, so ask the page to try again. */
function doGet() {
  return json_({ ok: false, error: 'busy', hint: 'post_only' });
}

function doPost(e) {
  var p = {};
  try {
    p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }
  try {
    if (p.action === 'status') return json_(status_());
    if (p.action === 'submit') return json_(submit_(p));
    return json_({ ok: false, error: 'unknown_action' });
  } catch (err) {
    var msg = String((err && err.message) || err);
    var busy = /too many|Lock|timed out|Service invoked|try again|unavailable/i.test(msg);
    return json_({ ok: false, error: busy ? 'busy' : 'server' });
  }
}

/* ------------------------------------------------------------------ actions */

function status_() {
  var s = settings_();
  return { ok: true, open: s.open, closes: new Date(s.closes).toISOString(), v: 2 };
}

function submit_(p) {
  if (p.hp) return { ok: true, status: 'saved' }; // a field people never see was filled in: not a person, drop it quietly
  if (!settings_().open) return { ok: true, status: 'closed' };

  var a = p.a || {};
  var overall = score_(a.overall, 1);
  var feelings = picks_(a.feel);
  var row = [new Date(), overall, feelings.join('; '), picks_(a.moments).join('; '), label_(a.where)];
  var bad = !overall || !feelings.length;

  ['exp', 'setting', 'agree'].forEach(function (q) {
    var g = a[q] || {};
    GRID[q].forEach(function (r) {
      var v = score_(g[r[0]], q === 'agree' ? 1 : 0); // 0 means "Can't say" and is kept as an empty cell
      if (v === null) bad = true;
      row.push(v ? v : '');
    });
  });

  var again = label_(a.again);
  if (!again) bad = true;
  if (bad) return { ok: false, error: 'invalid' };

  var id = String(p.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 40) || Utilities.getUuid().replace(/-/g, '');
  var secs = Math.max(0, Math.min(86400, Math.round(Number(p.secs) || 0)));
  row.push(label_(a.last), again, picks_(a.more).join('; '), text_(a.best), text_(a.change), label_(a.persona), label_(a.team), secs, id);

  var cache = CacheService.getScriptCache();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (cache.get('id:' + id)) return { ok: true, status: 'duplicate' };
    sheet_(CFG.ANSWERS).appendRow(row);
    cache.put('id:' + id, '1', 21600);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, status: 'saved' };
}

/* ------------------------------------------------------------------ cleaning what arrives */

/** A whole number from min to 5, or null when it is anything else. */
function score_(v, min) {
  if (v === null || v === undefined || v === '') return null;
  var n = Number(v);
  if (n !== Math.floor(n) || n < min || n > 5) return null;
  return n;
}

/** Plain text that can never be read as a formula by the sheet. */
function plain_(v, max) {
  var s = String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  return /^[=+\-@]/.test(s) ? ' ' + s : s;
}
function label_(v) { return typeof v === 'string' ? plain_(v, CFG.MAX_LABEL) : ''; }
function text_(v) { return typeof v === 'string' ? plain_(v, CFG.MAX_TEXT) : ''; }
function picks_(v) {
  if (!Array.isArray(v)) return [];
  var out = [];
  v.forEach(function (x) {
    var s = label_(x).replace(/;/g, ',');
    if (s && out.indexOf(s) < 0 && out.length < CFG.MAX_PICKS) out.push(s);
  });
  return out;
}

/* ------------------------------------------------------------------ the sheet */

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function book_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID');
  if (!id) { setup(); id = props.getProperty('SHEET_ID'); }
  return SpreadsheetApp.openById(id);
}

function sheet_(name) {
  return book_().getSheetByName(name);
}

/** Whether the survey is open, read from the Settings tab and remembered for half a minute. */
function settings_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('settings');
  var s;
  if (hit) {
    s = JSON.parse(hit);
  } else {
    s = { on: true, closes: new Date(CFG.CLOSES).getTime() };
    var sh = sheet_(CFG.SETTINGS);
    if (sh) {
      var v = sh.getRange(1, 2, 2, 1).getValues();
      if (/^\s*no\s*$/i.test(String(v[0][0]))) s.on = false;
      var t = v[1][0] instanceof Date ? v[1][0].getTime() : Date.parse(String(v[1][0]));
      if (t && !isNaN(t)) s.closes = t;
    }
    cache.put('settings', JSON.stringify(s), 30);
  }
  return { open: s.on && Date.now() < s.closes, closes: s.closes };
}

/**
 * Run once from the editor. Creates the sheet with its three tabs: Answers, Summary and Settings.
 * Safe to run again: it never deletes answers.
 */
function setup() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.create(CFG.NAME);
  ss.setSpreadsheetTimeZone(CFG.TZ);
  props.setProperty('SHEET_ID', ss.getId());

  var an = ss.getSheetByName(CFG.ANSWERS) || ss.insertSheet(CFG.ANSWERS, 0);
  an.getRange(1, 1, 1, NCOL).setValues([HEADERS]).setFontWeight('bold').setBackground('#F2E8DD').setWrap(true);
  an.setFrozenRows(1);
  an.getRange('A:A').setNumberFormat('ddd d mmm, HH:mm');
  ['Feelings', 'Highlights', 'More of next year'].forEach(function (h) { an.setColumnWidth(HEADERS.indexOf(h) + 1, 260); });
  ['Best moment', 'Do differently'].forEach(function (h) {
    var i = HEADERS.indexOf(h) + 1;
    an.setColumnWidth(i, 320);
    an.getRange(colLetter_(i) + ':' + colLetter_(i)).setWrap(true);
  });

  var st = ss.getSheetByName(CFG.SETTINGS) || ss.insertSheet(CFG.SETTINGS);
  if (!String(st.getRange(1, 1).getValue())) {
    st.getRange(1, 1, 4, 2).setValues([
      ['Survey open (yes or no)', 'yes'],
      ['Closes at (Dubai time)', new Date(CFG.CLOSES)],
      ['How to use this tab', 'Type no in B1 to close the survey now. Change B2 to move the closing time. The page follows within a minute.'],
      ['What the numbers mean', 'Ratings are 1 (very poor) to 5 (excellent). Agreement is 1 (strongly disagree) to 5 (strongly agree). An empty rating means the person chose Can\'t say.']
    ]);
    st.getRange('B2').setNumberFormat('ddd d mmm yyyy, HH:mm');
    st.getRange('A1:A4').setFontWeight('bold');
    st.setColumnWidth(1, 240); st.setColumnWidth(2, 520);
    st.getRange('B3:B4').setWrap(true);
  }

  var su = ss.getSheetByName(CFG.SUMMARY) || ss.insertSheet(CFG.SUMMARY, 1);
  su.clear();
  buildSummary_(su);

  var first = ss.getSheetByName('Sheet1');
  if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first);
  CacheService.getScriptCache().remove('settings');
  Logger.log('Set up done. Sheet: ' + ss.getUrl());
  return 'Set up done. Sheet: ' + ss.getUrl();
}

function colLetter_(n) {
  var s = '';
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - m - 1) / 26; }
  return s;
}

/** The Summary tab: live numbers that update with every answer. */
function buildSummary_(su) {
  var A = CFG.ANSWERS + '!';
  function col(i) { var L = colLetter_(i); return A + L + '2:' + L; }
  var c = {}; HEADERS.forEach(function (h, i) { c[h] = col(i + 1); });
  var overall = c['Overall rating (1 to 5)'], last = c['Compared with last year'], again = c['Come next year'], idc = c['Answer ID'];
  function agree(h) { return '=IFERROR(COUNTIF(' + c[h] + ',">=4")/COUNT(' + c[h] + '),"")'; }

  /* [label, formula, shown as a percentage] */
  var head = [
    ['The Orange Hour: survey summary', '', false],
    ['Answers so far', '=COUNTA(' + idc + ')', false],
    ['Overall satisfaction (share giving 4 or 5)', '=IFERROR(COUNTIF(' + overall + ',">=4")/COUNT(' + overall + '),"")', true],
    ['Average rating out of 5', '=IFERROR(ROUND(AVERAGE(' + overall + '),2),"")', false],
    ['Would come again (Definitely or Probably)', '=IFERROR((COUNTIF(' + again + ',"Definitely")+COUNTIF(' + again + ',"Probably"))/COUNTA(' + again + '),"")', true],
    ['Better than last year (among people who were there)', '=IFERROR((COUNTIF(' + last + ',"Much better")+COUNTIF(' + last + ',"Better"))/(COUNTA(' + last + ')-COUNTIF(' + last + ',"I was not there last year")),"")', true]
  ];
  GRID.agree.forEach(function (r) { head.push([r[1] + ' (agree or strongly agree)', agree(r[1]), true]); });
  head.push(['Median time to answer, in seconds', '=IFERROR(MEDIAN(' + c['Seconds taken'] + '),"")', false]);
  su.getRange(1, 1, head.length, 2).setValues(head.map(function (r) { return [r[0], r[1]]; }));
  su.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  head.forEach(function (r, i) { if (r[2]) su.getRange(i + 1, 2).setNumberFormat('0%'); });

  var r0 = head.length + 2;
  var parts = [['Each part of the evening', 'Average out of 5', 'Good or Excellent', 'Ratings given', 'No rating']];
  GRID.exp.concat(GRID.setting).forEach(function (r) {
    var k = c[r[1]];
    parts.push([r[1], '=IFERROR(ROUND(AVERAGE(' + k + '),2),"")', '=IFERROR(COUNTIF(' + k + ',">=4")/COUNT(' + k + '),"")', '=COUNT(' + k + ')', '=COUNTA(' + idc + ')-COUNT(' + k + ')']);
  });
  su.getRange(r0, 1, parts.length, 5).setValues(parts);
  su.getRange(r0, 1, 1, 5).setFontWeight('bold').setBackground('#F2E8DD');
  su.getRange(r0 + 1, 3, parts.length - 1, 1).setNumberFormat('0%');

  /* Counts that build themselves from whatever options the page offers, most picked first. */
  function multi(h, title) {
    return '=IFERROR(QUERY(FLATTEN(ARRAYFORMULA(TRIM(SPLIT(FILTER(' + c[h] + ',' + c[h] + '<>""),";")))),"select Col1, count(Col1) where Col1 is not null and Col1 <> \'\' group by Col1 order by count(Col1) desc label Col1 \'' + title + '\', count(Col1) \'Picks\'",0),"No answers yet")';
  }
  function single(h, title) {
    return '=IFERROR(QUERY({' + c[h] + '},"select Col1, count(Col1) where Col1 is not null and Col1 <> \'\' group by Col1 order by count(Col1) desc label Col1 \'' + title + '\', count(Col1) \'Answers\'",0),"No answers yet")';
  }
  var lists = [
    multi('Feelings', 'How the evening felt'),
    multi('Highlights', 'Highlights'),
    single('Where most of the evening', 'Where most of the evening'),
    multi('More of next year', 'More of next year'),
    single('Compared with last year', 'Compared with last year'),
    single('Come next year', 'Come next year'),
    single('Persona', 'Persona on the night'),
    single('Team', 'Team')
  ];
  lists.forEach(function (f, i) {
    var at = 7 + i * 3; // columns G, J, M and so on, each list with its count beside it
    su.getRange(1, at).setFormula(f);
    su.getRange(1, at, 1, 2).setFontWeight('bold');
    su.setColumnWidth(at, 250);
  });
  su.setColumnWidth(1, 430);
  su.setFrozenRows(1);
}
