/**
 * Adesnik Lab - weekly digest of undergraduate applications (Google Apps Script).
 *
 * Once a week, reads the undergraduate application form's response sheet and
 * emails a ranked table of everyone who applied since the last digest. Each
 * applicant gets a score out of 100 from the rubric in scoreApplicant_() below;
 * the score sorts the list, and the email shows how each score breaks down.
 * The rubric only sorts the pile. It is no substitute for reading the statements,
 * which follow the table in full.
 *
 * HOW TO SET UP (about five minutes, once):
 *   1. Sign in to Google with the berkeley.edu account that owns the form.
 *   2. Open https://script.google.com and click "New project". Click
 *      "Untitled project" at the top and rename it "Undergrad applicant digest".
 *   3. Delete the placeholder code, paste in this whole file.
 *   4. Open the response sheet ("Adesnik Lab - Undergraduate Applications
 *      (responses)") and copy its ID from the address bar: the long string
 *      between /d/ and /edit. Paste it into RESPONSE_SHEET_ID below. Click Save.
 *   5. Limit the permissions to the three the script needs: Project Settings
 *      (gear icon) > tick "Show appsscript.json manifest file in editor". Back
 *      in the Editor, open appsscript.json and add this line after the opening {
 *        "oauthScopes": ["https://www.googleapis.com/auth/spreadsheets.readonly", "https://www.googleapis.com/auth/script.send_mail", "https://www.googleapis.com/auth/script.scriptapp"],
 *      While there, check that "timeZone" is "America/Los_Angeles". Click Save.
 *   6. In the toolbar, choose "sendTestDigest" and click Run. Approve the
 *      permissions prompt, which should list just three: read your
 *      spreadsheets, send email as you, and run when you are not present.
 *      You get a test digest of the last 30 days' applicants right away.
 *   7. Choose "installWeeklyTrigger" and click Run. From then on the digest
 *      arrives every Monday around 8 am (the project's time zone: Project
 *      Settings, the gear icon, should say America/Los_Angeles).
 *
 * To stop it, run "removeWeeklyTrigger". To change the weighting, edit
 * scoreApplicant_() and click Save; the next digest uses the new rubric.
 */

// --- Settings ----------------------------------------------------------------
const DIGEST_RECIPIENT = 'hadesnik@berkeley.edu';
// The response sheet's ID (the part of its URL between /d/ and /edit), or its whole URL.
const RESPONSE_SHEET_ID = 'PASTE_SHEET_ID_HERE';
const DIGEST_WEEKDAY = ScriptApp.WeekDay.MONDAY;
const DIGEST_HOUR = 8;
const LAST_RUN_KEY = 'lastDigestTime';

// --- Entry points --------------------------------------------------------------

/** Run by the weekly trigger: applicants since the last digest (or the last 7 days). */
function sendWeeklyDigest() {
  const props = PropertiesService.getScriptProperties();
  const now = new Date();
  const last = props.getProperty(LAST_RUN_KEY);
  const since = last ? new Date(Number(last)) : new Date(now.getTime() - 7 * 864e5);
  sendDigest_(since, now, false);
  props.setProperty(LAST_RUN_KEY, String(now.getTime()));
}

/** Sends a digest of the last 30 days now, without moving the weekly window. */
function sendTestDigest() {
  const now = new Date();
  sendDigest_(new Date(now.getTime() - 30 * 864e5), now, true);
}

function installWeeklyTrigger() {
  removeWeeklyTrigger();
  ScriptApp.newTrigger('sendWeeklyDigest')
    .timeBased().onWeekDay(DIGEST_WEEKDAY).atHour(DIGEST_HOUR).everyWeeks(1)
    .create();
  PropertiesService.getScriptProperties().setProperty(LAST_RUN_KEY, String(Date.now()));
  Logger.log('Weekly digest scheduled. It will go to ' + DIGEST_RECIPIENT + '.');
}

function removeWeeklyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sendWeeklyDigest') ScriptApp.deleteTrigger(t);
  });
}

// --- Reading the responses ------------------------------------------------------

function readApplicants_() {
  if (RESPONSE_SHEET_ID.indexOf('PASTE') === 0) {
    throw new Error('Set RESPONSE_SHEET_ID at the top of the script to the response sheet\'s ID.');
  }
  // Accepts the bare ID or the sheet's whole URL.
  const idMatch = RESPONSE_SHEET_ID.match(/\/d\/([a-zA-Z0-9_-]+)/);
  const ss = SpreadsheetApp.openById(idMatch ? idMatch[1] : RESPONSE_SHEET_ID.trim());
  // The form's responses tab is the one whose first column header is "Timestamp".
  const sheet = ss.getSheets().filter(function (s) {
    return s.getLastColumn() > 0 && /timestamp/i.test(String(s.getRange(1, 1).getValue()));
  })[0];
  if (!sheet) throw new Error('No tab in the response sheet starts with a "Timestamp" column.');
  const values = sheet.getDataRange().getValues();
  const headers = values.shift().map(function (h) { return String(h).trim(); });

  // Finds a column by (part of) its question title, ignoring case.
  const col = function (needle) {
    const n = needle.toLowerCase();
    for (let i = 0; i < headers.length; i++) if (headers[i].toLowerCase().indexOf(n) !== -1) return i;
    return -1;
  };
  const cols = {
    time: col('timestamp'), email: col('email'), name: col('full name'), year: col('current year'),
    grad: col('graduation year'), major: col('declared major'), minor: col('second major'),
    plans: col('plans after graduation'), gpa: col('overall gpa'), majorGpa: col('major gpa'),
    experience: col('prior lab experience'), why: col('why do you want'), workStudy: col('work-study'),
    summer: col('summer research'), hours: col('hours per week'), otherLabs: col('other research labs'),
  };
  const get = function (row, key) { return cols[key] === -1 ? '' : row[cols[key]]; };

  return {
    sheetUrl: ss.getUrl(),
    total: values.filter(function (r) { return r[cols.time]; }).length,
    applicants: values.filter(function (r) { return r[cols.time]; }).map(function (r) {
      return {
        time: new Date(get(r, 'time')),
        email: String(get(r, 'email')).trim(),
        name: String(get(r, 'name')).trim(),
        year: String(get(r, 'year')).trim(),
        grad: String(get(r, 'grad')).trim(),
        major: String(get(r, 'major')).trim(),
        minor: String(get(r, 'minor')).trim(),
        plans: String(get(r, 'plans')).trim(),
        gpa: parseFloat(get(r, 'gpa')),
        majorGpa: parseFloat(get(r, 'majorGpa')),
        experience: String(get(r, 'experience')).trim(),
        why: String(get(r, 'why')).trim(),
        workStudy: String(get(r, 'workStudy')).trim() !== '',
        summer: String(get(r, 'summer')).trim() !== '',
        hours: parseFloat(get(r, 'hours')),
        otherLabs: String(get(r, 'otherLabs')).trim(),
      };
    }),
  };
}

// --- The rubric -------------------------------------------------------------------
// Points add up to 100 at most. Edit freely: the email lists each component, so
// changes show up plainly in the next digest.

function isNone_(text) {
  const t = String(text || '').trim().toLowerCase().replace(/[.!]/g, '');
  return t === '' || t === 'none' || t === 'n/a' || t === 'na' || t === 'no' || t === 'nope';
}

function scoreApplicant_(a) {
  const parts = {};

  // Year (20): earlier starters can stay longer, and honors-thesis students must
  // start by their junior year.
  const year = a.year.toLowerCase();
  parts.Year = /sophomore/.test(year) ? 20 : /first/.test(year) ? 17 : /junior/.test(year) ? 12
    : /senior/.test(year) ? 3 : 8;

  // Hours per week (20).
  const h = a.hours || 0;
  parts.Hours = h >= 15 ? 20 : h >= 12 ? 16 : h >= 10 ? 12 : h >= 8 ? 7 : 3;

  // GPA (20): 15 for overall, 5 for major (overall stands in if major is blank),
  // scaled linearly from 3.0 (0 points) to 4.0 (full points).
  const scale = function (g, pts) { return isNaN(g) ? 0 : Math.max(0, Math.min(1, g - 3)) * pts; };
  parts.GPA = Math.round(scale(a.gpa, 15) + scale(isNaN(a.majorGpa) ? a.gpa : a.majorGpa, 5));

  // Prior lab experience (15): 8 for any, plus up to 7 for a fuller description.
  parts.Experience = isNone_(a.experience) ? 0 : 8 + Math.round(Math.min(1, a.experience.length / 400) * 7);

  // Plans (10): research-track plans score highest.
  const plans = a.plans.toLowerCase();
  parts.Plans = /phd|graduate/.test(plans) ? 10 : /industry/.test(plans) ? 6 : /undecided/.test(plans) ? 5
    : /health/.test(plans) ? 4 : 3;

  // Major fit (10): fields that feed directly into systems/circuit neuroscience.
  const majors = (a.major + ' ' + a.minor).toLowerCase();
  parts.Major = /neuro|mcb|molecular|cell bio|bioeng|computer|eecs|\bcs\b|physics|cognitive|cog ?sci|data sci|math|statistic|psych|integrative bio|chem|electrical/
    .test(majors) ? 10 : 3;

  // Statement (5): only checks length (long enough to say something specific).
  parts.Statement = Math.round(Math.min(1, a.why.length / 900) * 5);

  // Other lab commitments: -10, since split time is the most common reason
  // undergraduates fade out of a project.
  parts['Other labs'] = isNone_(a.otherLabs) ? 0 : -10;

  let total = 0;
  Object.keys(parts).forEach(function (k) { total += parts[k]; });
  return { total: Math.max(0, total), parts: parts };
}

// --- The email -----------------------------------------------------------------

function esc_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtGpa_(g) { return isNaN(g) ? '–' : g.toFixed(2); }

function sendDigest_(since, until, isTest) {
  const data = readApplicants_();
  const tz = Session.getScriptTimeZone();
  const day = function (d) { return Utilities.formatDate(d, tz, 'MMM d'); };
  const fresh = data.applicants
    .filter(function (a) { return a.time > since && a.time <= until; })
    .map(function (a) { a.score = scoreApplicant_(a); return a; })
    .sort(function (x, y) { return y.score.total - x.score.total || x.time - y.time; });

  const range = day(since) + '–' + day(until);
  const subject = (isTest ? '[TEST] ' : '') + 'Undergrad applications, ' + range + ': ' +
    (fresh.length ? fresh.length + ' new' : 'none new');

  const cell = 'style="border:1px solid #d0d7de;padding:6px 8px;vertical-align:top;font-size:13px"';
  const head = 'style="border:1px solid #d0d7de;padding:6px 8px;background:#f3f4f6;text-align:left;font-size:13px"';
  let html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#1f2328;max-width:1100px">';
  html += '<p><b>' + fresh.length + '</b> new application' + (fresh.length === 1 ? '' : 's') + ' from ' + range +
    ' (' + data.total + ' total to date). <a href="' + esc_(data.sheetUrl) + '">Open the response sheet</a>.</p>';

  if (fresh.length) {
    html += '<table style="border-collapse:collapse"><tr>' +
      ['#', 'Score', 'Name', 'Year (grad)', 'Major / minor', 'GPA (major)', 'Hrs/wk', 'Prior lab exp.', 'Plans',
        'Other labs', 'Flags'].map(function (h) { return '<th ' + head + '>' + h + '</th>'; }).join('') + '</tr>';
    fresh.forEach(function (a, i) {
      const flags = [];
      if (a.workStudy) flags.push('Work-Study');
      if (a.summer) flags.push('Summer');
      if (/senior/i.test(a.year)) flags.push('Senior');
      html += '<tr>' + [
        i + 1,
        '<b>' + a.score.total + '</b>',
        '<a href="#a' + (i + 1) + '">' + esc_(a.name) + '</a><br><span style="color:#656d76">' + esc_(a.email) + '</span>',
        esc_(a.year) + ' (' + esc_(a.grad) + ')',
        esc_(a.major) + (a.minor && !isNone_(a.minor) ? '<br><span style="color:#656d76">' + esc_(a.minor) + '</span>' : ''),
        fmtGpa_(a.gpa) + ' (' + fmtGpa_(a.majorGpa) + ')',
        isNaN(a.hours) ? '–' : a.hours,
        isNone_(a.experience) ? 'None' : 'Yes',
        esc_(a.plans),
        isNone_(a.otherLabs) ? 'None' : '<span style="color:#b42318">' + esc_(a.otherLabs) + '</span>',
        flags.join(', '),
      ].map(function (v) { return '<td ' + cell + '>' + v + '</td>'; }).join('') + '</tr>';
    });
    html += '</table>';

    html += '<h3 style="margin-top:28px">Applicants in rank order</h3>';
    fresh.forEach(function (a, i) {
      const breakdown = Object.keys(a.score.parts).map(function (k) { return k + ' ' + a.score.parts[k]; }).join(' · ');
      html += '<div id="a' + (i + 1) + '" style="border-top:1px solid #d0d7de;padding:12px 0">' +
        '<p style="margin:0 0 4px"><b>' + (i + 1) + '. ' + esc_(a.name) + '</b> — score ' + a.score.total +
        ' <span style="color:#656d76;font-size:12px">(' + breakdown + ')</span></p>' +
        '<p style="margin:0 0 8px;color:#656d76;font-size:13px">' + esc_(a.email) + ' · applied ' +
        Utilities.formatDate(a.time, tz, 'EEE MMM d, h:mm a') + '</p>' +
        '<p style="margin:0 0 4px;font-size:13px"><b>Prior lab experience</b></p>' +
        '<p style="margin:0 0 8px;font-size:13px;white-space:pre-wrap">' + esc_(a.experience) + '</p>' +
        '<p style="margin:0 0 4px;font-size:13px"><b>Why the Adesnik Lab</b></p>' +
        '<p style="margin:0;font-size:13px;white-space:pre-wrap">' + esc_(a.why) + '</p></div>';
    });
    html += '<p style="color:#656d76;font-size:12px">Score out of 100: Year 20, Hours 20, GPA 20, Experience 15, Plans 10, ' +
      'Major 10, Statement length 5, minus 10 for another lab commitment. The rubric sorts; it does not judge the statements.</p>';
  }
  html += '</div>';

  MailApp.sendEmail({ to: DIGEST_RECIPIENT, subject: subject, htmlBody: html, name: 'Adesnik Lab applications' });
}
