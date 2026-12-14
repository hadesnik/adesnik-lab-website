/**
 * Adesnik Lab - undergraduate research application (Google Apps Script).
 *
 * Builds the Google Form that the Positions page links to, plus a Google Sheet
 * that collects the responses. Run it once; re-running makes a second, separate
 * form (it never edits or deletes an existing one).
 *
 * HOW TO RUN (about two minutes):
 *   1. Sign in to Google with your berkeley.edu (bConnected) account. The form
 *      must belong to a UC Berkeley account: that is what restricts it to
 *      UC Berkeley sign-ins, so only Berkeley students can apply.
 *   2. Open https://script.google.com and click "New project".
 *   3. Delete the placeholder code, paste in this whole file, and click Save.
 *   4. In the toolbar, choose "createUndergradApplicationForm" and click Run.
 *      Approve the permissions prompt (it needs to create a form and a sheet
 *      in your Drive).
 *   5. The Execution log prints three links. Put the "APPLICANT LINK" into
 *      src/_data/site.json as "undergradApplicationUrl". The Positions page
 *      shows its Apply button only once that field is set.
 *
 * FIXING GARBLED CHARACTERS: if the live form shows junk (e.g. an accented "a"
 * plus a euro sign) where dashes and bullets should be, paste this file into a new Apps Script
 * project (same berkeley.edu account) and run "fixUndergradFormText" instead.
 * It repairs the existing form in place, so its link does not change. Non-ASCII
 * characters below are written as \u escapes so copying the file cannot garble them.
 *
 * Afterwards, in the form's Responses tab, use the three-dot menu to turn on
 * "Get email notifications for new responses" if you want an email per application.
 */

function createUndergradApplicationForm() {
  const form = FormApp.create('Adesnik Lab \u2014 Undergraduate Research Application');

  form.setDescription([
    'Undergraduate research positions in the Adesnik Lab (UC Berkeley) are open to current UC Berkeley students only. ' +
      'You will be asked to sign in with your berkeley.edu account.',
    '',
    '\u2022 Course credit may be given where appropriate.',
    '\u2022 Students who wish to pursue an honors thesis in the lab must begin working in the lab by their junior year.',
    '\u2022 Interested in summer research? We encourage you to also apply to SURF (https://research.berkeley.edu/surf/) ' +
      'and other summer research programs.',
  ].join('\n'));

  // --- Who can respond -------------------------------------------------------
  // Only people signed in to a UC Berkeley Google account can open the form, and
  // their verified berkeley.edu address is recorded with each response, so the
  // form does not need to ask for an email address.
  try {
    form.setRequireLogin(true);
  } catch (e) {
    Logger.log('WARNING: could not restrict the form to UC Berkeley sign-ins. ' +
      'Run this script while signed in to your berkeley.edu account, not a personal Gmail account.');
  }
  if (typeof form.setEmailCollectionType === 'function' && FormApp.EmailCollectionType) {
    form.setEmailCollectionType(FormApp.EmailCollectionType.VERIFIED);
  } else {
    form.setCollectEmail(true);
  }

  // --- Reusable validations --------------------------------------------------
  const gpa = () => FormApp.createTextValidation()
    .setHelpText('Enter a number between 0.00 and 4.00.')
    .requireNumberBetween(0, 4)
    .build();

  // --- Questions (in the order the lab asked for) ----------------------------
  form.addTextItem()
    .setTitle('Full name')
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Current year')
    .setChoiceValues(['First-year', 'Sophomore', 'Junior', 'Senior'])
    .showOtherOption(true)
    .setRequired(true);

  // Graduation years: this year through five years out, so the list stays
  // current whenever the form is (re)built.
  const thisYear = new Date().getFullYear();
  const years = [];
  for (let y = thisYear; y <= thisYear + 5; y++) years.push(String(y));
  form.addListItem()
    .setTitle('Expected graduation year')
    .setChoiceValues(years)
    .setRequired(true);

  form.addTextItem()
    .setTitle('Declared major')
    .setHelpText('If you have not declared yet, write "Undeclared" and your intended major.')
    .setRequired(true);

  form.addTextItem()
    .setTitle('Declared second major or minor')
    .setHelpText('If applicable.')
    .setRequired(false);

  form.addCheckboxItem()
    .setTitle('Expected plans after graduation')
    .setHelpText('Check all that apply.')
    .setChoiceValues([
      'PhD or other graduate degree',
      'MD or MD/PhD',
      'Other health professions',
      'Biomedical or biotech industry',
      'Undecided',
    ])
    .showOtherOption(true)
    .setRequired(true);

  form.addTextItem()
    .setTitle('Overall GPA')
    .setValidation(gpa())
    .setRequired(true);

  form.addTextItem()
    .setTitle('Major GPA')
    .setHelpText('Leave blank if you have not yet taken graded courses in your major.')
    .setValidation(gpa())
    .setRequired(false);

  form.addParagraphTextItem()
    .setTitle('Prior lab experience')
    .setHelpText('For each: the lab and supervisor, the dates, and what you worked on. If you have none, write "None".')
    .setRequired(true);

  // The main statement. Google Forms sizes every paragraph box the same, so the
  // help text and a minimum length signal that this answer should be the longest.
  form.addParagraphTextItem()
    .setTitle('Why do you want to join the Adesnik Lab?')
    .setHelpText('Please write 1\u20132 paragraphs.')
    .setValidation(FormApp.createParagraphTextValidation()
      .setHelpText('Please write 1\u20132 paragraphs (at least 200 characters).')
      .requireTextLengthGreaterThanOrEqualTo(200)
      .build())
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('Work-Study')
    .setChoiceValues(['I am interested in a Work-Study position'])
    .setRequired(false);

  form.addCheckboxItem()
    .setTitle('Summer research')
    .setHelpText('Summer research is usually funded through fellowship programs. If you are interested, we encourage ' +
      'you to apply to SURF (https://research.berkeley.edu/surf/) and other summer research programs.')
    .setChoiceValues(['I am also interested in working in the lab over the summer'])
    .setRequired(false);

  form.addTextItem()
    .setTitle('Hours per week you can commit')
    .setHelpText('Average hours per week during the semester.')
    .setValidation(FormApp.createTextValidation()
      .setHelpText('Enter a number of hours between 1 and 40.')
      .requireNumberBetween(1, 40)
      .build())
    .setRequired(true);

  form.addParagraphTextItem()
    .setTitle('Other research labs you are already committed to')
    .setHelpText('List each lab (PI) and your hours per week there. If none, write "None".')
    .setRequired(true);

  form.setConfirmationMessage('Thank you for applying to the Adesnik Lab. Your application has been received.');
  form.setShowLinkToRespondAgain(false);

  // --- Responses go to a Google Sheet ----------------------------------------
  const sheet = SpreadsheetApp.create('Adesnik Lab \u2014 Undergraduate Applications (responses)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  // Newer Forms accounts create forms unpublished; publish so students can open it.
  if (typeof form.setPublished === 'function') form.setPublished(true);
  form.setAcceptingResponses(true);

  Logger.log('APPLICANT LINK (put in site.json): ' + form.getPublishedUrl());
  Logger.log('Edit the form:                     ' + form.getEditUrl());
  Logger.log('Responses spreadsheet:             ' + sheet.getUrl());
}

/**
 * Repairs garbled text (junk characters instead of dashes and bullets) in the existing form,
 * in place, without changing its link. Finds the form in your Drive by name.
 */
function fixUndergradFormText() {
  const files = DriveApp.searchFiles(
    "mimeType = 'application/vnd.google-apps.form' and title contains 'Undergraduate Research Application' and trashed = false");
  let fixedForms = 0;
  while (files.hasNext()) {
    const file = files.next();
    const form = FormApp.openById(file.getId());

    form.setTitle('Adesnik Lab \u2014 Undergraduate Research Application');
    file.setName('Adesnik Lab \u2014 Undergraduate Research Application');
    form.setDescription([
      'Undergraduate research positions in the Adesnik Lab (UC Berkeley) are open to current UC Berkeley students only. ' +
        'You will be asked to sign in with your berkeley.edu account.',
      '',
      '\u2022 Course credit may be given where appropriate.',
      '\u2022 Students who wish to pursue an honors thesis in the lab must begin working in the lab by their junior year.',
      '\u2022 Interested in summer research? We encourage you to also apply to SURF (https://research.berkeley.edu/surf/) ' +
        'and other summer research programs.',
    ].join('\n'));
    form.setConfirmationMessage(fixMojibake_(form.getConfirmationMessage()));

    form.getItems().forEach(function (item) {
      item.setTitle(fixMojibake_(item.getTitle()));
      item.setHelpText(fixMojibake_(item.getHelpText()));
      if (item.getType() === FormApp.ItemType.PARAGRAPH_TEXT &&
          item.getTitle() === 'Why do you want to join the Adesnik Lab?') {
        item.setHelpText('Please write 1\u20132 paragraphs.');
        item.asParagraphTextItem().setValidation(FormApp.createParagraphTextValidation()
          .setHelpText('Please write 1\u20132 paragraphs (at least 200 characters).')
          .requireTextLengthGreaterThanOrEqualTo(200)
          .build());
      }
    });

    try {
      const sheet = SpreadsheetApp.openById(form.getDestinationId());
      sheet.rename(fixMojibake_(sheet.getName()));
    } catch (e) { /* no linked sheet; nothing to rename */ }

    fixedForms++;
    Logger.log('Fixed: ' + form.getEditUrl());
  }
  Logger.log(fixedForms ? 'Done. Fixed ' + fixedForms + ' form(s).' : 'No matching form found in your Drive.');
}

// Turns UTF-8 text that was misread as Windows-1252 back into the
// intended characters.
function fixMojibake_(text) {
  if (!text) return text;
  const map = {
    '\u00e2\u20ac\u201d': '\u2014', // em dash
    '\u00e2\u20ac\u201c': '\u2013', // en dash
    '\u00e2\u20ac\u00a2': '\u2022', // bullet
    '\u00e2\u20ac\u2122': '\u2019', // right single quote
    '\u00e2\u20ac\u0153': '\u201c', // left double quote
    '\u00e2\u20ac\u009d': '\u201d', // right double quote
    '\u00e2\u20ac\u00a6': '\u2026', // ellipsis
    '\u00c2\u00a0': ' ',
    // Same characters misread as Mac Roman (e.g. an en dash shown as a
    // single low quote, A-umlaut, i-grave).
    '\u201a\u00c4\u00ee': '\u2014', // em dash
    '\u201a\u00c4\u00ec': '\u2013', // en dash
    '\u201a\u00c4\u00a2': '\u2022', // bullet
    '\u201a\u00c4\u00f4': '\u2019', // right single quote
    '\u201a\u00c4\u00fa': '\u201c', // left double quote
    '\u201a\u00c4\u00f9': '\u201d', // right double quote
    '\u201a\u00c4\u00b6': '\u2026', // ellipsis
    '\u00ac\u2020': ' ',
  };
  Object.keys(map).forEach(function (bad) { text = text.split(bad).join(map[bad]); });
  return text;
}
