/**
 * Adesnik Lab — undergraduate research application (Google Apps Script).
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
 * Afterwards, in the form's Responses tab, use the ⋮ menu to turn on
 * "Get email notifications for new responses" if you want an email per application.
 */

function createUndergradApplicationForm() {
  const form = FormApp.create('Adesnik Lab — Undergraduate Research Application');

  form.setDescription([
    'Undergraduate research positions in the Adesnik Lab (UC Berkeley) are open to current UC Berkeley students only. ' +
      'You will be asked to sign in with your berkeley.edu account.',
    '',
    '• Course credit may be given where appropriate.',
    '• Students who wish to pursue an honors thesis in the lab must begin working in the lab by their junior year.',
    '• Interested in summer research? We encourage you to also apply to SURF (https://research.berkeley.edu/surf/) ' +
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
    .setHelpText('Please write 1–2 paragraphs.')
    .setValidation(FormApp.createParagraphTextValidation()
      .setHelpText('Please write 1–2 paragraphs (at least 200 characters).')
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
  const sheet = SpreadsheetApp.create('Adesnik Lab — Undergraduate Applications (responses)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  // Newer Forms accounts create forms unpublished; publish so students can open it.
  if (typeof form.setPublished === 'function') form.setPublished(true);
  form.setAcceptingResponses(true);

  Logger.log('APPLICANT LINK (put in site.json): ' + form.getPublishedUrl());
  Logger.log('Edit the form:                     ' + form.getEditUrl());
  Logger.log('Responses spreadsheet:             ' + sheet.getUrl());
}
