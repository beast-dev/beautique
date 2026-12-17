import type { shell as en } from '../en/shell';

/** The frame of the app, the names of the steps, and words used in many places. */
export const shell: Partial<Record<keyof typeof en, string>> = {
  'app.tagline': 'pathogen analysis but make it slay ✨',
  'app.new': 'New era',
  'app.saveProject': 'Save project (secure the bag)',
  'app.xmlPreview': 'XML preview 👀',
  'app.xmlPreview.noSequences': 'sequences not shown, iykyk',
  'app.language': 'Language (how we talk)',
  'app.ready': 'Ready, we’re so back',
  'app.problems': 'Problems to fix (it’s giving cooked)',
  'app.guided': 'lowkey only showing what the template asks for. <all>Show all steps, spill everything</all>',

  'common.none': 'None, nada',
  'common.choose': 'Choose, bestie…',
  'common.reset': 'Reset (do-over)',
  'common.remove': 'Remove (yeet)',
  'common.taxa': '{n, plural, one {# taxon, main character} other {# taxa}}',

  'info.more': 'More information (the tea)',
  'info.about': 'The tea on {about}',
  'error.dismiss': 'Dismiss this message, we don’t talk about it',
  'error.dismiss.short': 'Dismiss (bet)',
  'error.inFile': '{file}: {error} 💀',
  'error.moduleDropped': 'bestie, {file} is giving module: load modules in the Template step, not here',

  'model.unavailable': '{module} (not available, ghosted us)',
  'field.noTaxonSets': 'no taxon sets yet, it’s giving empty. Make them in the <step>Taxon sets</step> step.',
  'field.editTaxonSets': 'Edit taxon sets (glow up)',
  'field.editTimelines': 'Edit timelines (glow up)',

  'needs.expects': 'What it expects of the data, no cap:',
  'needs.different':
    'If your data are arranged differently, that’s valid: <all>show all steps</all> and change where the dates and traits are read from.',
};
