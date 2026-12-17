import type { dataSteps as en } from '../en/data';

/** The Data step and the Taxa and dates step. */
export const dataSteps: Partial<Record<keyof typeof en, string>> = {
  // ---- Data
  'data.drop': '<strong>Choose FASTA, NEXUS, CSV or TSV files</strong> or just drop them here bestie',
  'data.drop.help': 'FASTA or NEXUS alignments; CSV or TSV tables of metadata. anything else is not it.',

  'data.sequences.title': 'Sequence data (the main event)',
  'data.sequences.about': 'the files that can be loaded',
  'data.sequences.info':
    'FASTA and NEXUS files are aligned sequences; character sets in a NEXUS file become partitions, love that for them. CSV and TSV files are tables of metadata about the taxa, such as dates, locations and coordinates, aka the tea.',
  'data.sequences.delimiter.for': 'Label delimiter for {name}',
  'data.sequences.delimiter.none': 'none, raw',
  'data.sequences.key.for': 'Taxon key for {name}',
  'data.sequences.key.label': 'Whole label, the full thing',
  'data.sequences.key.field': 'Field {n} (e.g. {example})',

  'data.metadata.title': 'Metadata (the tea)',
  'data.metadata.about': 'metadata',
  'data.metadata.info':
    'The taxon column holds the taxon key or the whole taxon label: a row is matched to the taxon with exactly that key or, failing that, the taxon with exactly that whole label. close enough doesn’t count, no cap. The other columns can be used for sampling dates (Taxa and dates step) and traits (Traits step).',
  'data.metadata.matches': 'Matches (W)',
  'data.metadata.key.of': 'Taxon key of {name}',
  'data.metadata.other': 'Other rows (uninvited)',
  'data.metadata.other.of': 'Rows of {name} for taxa with no sequence, showed up empty-handed',
  'data.metadata.other.add': 'Add as taxa (let them in)',
  'data.metadata.other.ignore': 'Ignore (ghost them)',

  'data.taxa.title': 'Taxa (the squad)',
  'data.taxa.total':
    '<strong>{n}</strong> taxa in total, the whole squad{excluded, plural, =0 {} other {, with # more yeeted (excluded) in the Taxa and dates step}} {union, select, true {(the union of all files, linked by the taxon key)} other {}}.',
  'data.taxa.idStyle': 'Taxon names in the BEAST file (their @)',
  'data.taxa.idStyle.label': 'Full label, government name',
  'data.taxa.idStyle.key': 'Taxon key only, nickname',

  // ---- Taxa and dates
  'dates.scale.title': 'Time scale',
  'dates.scale.label': 'Times are given as',
  'dates.scale.about': 'the time scale',
  'dates.scale.info':
    '{help} fr this is how the transitions of the timelines are given, and how the sampling dates of the taxa are written in the BEAST file.',

  'dates.origin.about': 'the origin',
  'dates.origin.info':
    'An optional date that stands as the present, in place of the date of the most recent sample. it’s giving “now”. Ages are counted back from it, and so are the epochs of timelines. It is written to the BEAST file as a date at the top. It is a calendar date (yyyy-MM-dd) or a decimal year, and cannot be before the most recent sample, time travel is not it.',
  'dates.origin.placeholder': 'most recent sample: {date}',
  'dates.origin.early': 'bruh, the origin cannot be before the most recent sample 💀',

  'dates.noData': 'Load sequence data first, bestie. nothing to date yet.',

  'dates.mode.none': 'Not dated (single era)',
  'dates.mode.labelField': 'Read from the taxon label',
  'dates.mode.column': 'Read from a metadata column',
  'dates.detect': 'Detect (vibe check)',
  'dates.field.about': 'the date field',
  'dates.field.info': 'Dates may be yyyy-MM-dd, yyyy-MM, yyyy or a decimal year. all valid.',
  'dates.field.last': 'Last field (saved the best for last)',
  'dates.field.option': 'Field {n} (e.g. {example})',
  'dates.dateColumn.about': 'the date column',
  'dates.dateColumn.info':
    'Only the metadata columns whose values pass the date vibe check are offered: yyyy-MM-dd, yyyy-MM, yyyy or a decimal year.',
  'dates.dateColumn.none': 'No column of dates, big yikes',
  'dates.dateColumn.inTable': '{column} ({table})',
  'dates.summary': '{dated} of {taxa} taxa dated, from {min} to {max} (a span of {span} years, living for the range).',

  'dates.select.containing': 'Select taxa containing',
  'dates.select.placeholder': 'part of a label, idk',
  'dates.select.count': '{n, plural, =0 {none selected, crickets} other {# selected, slay}}',
  'dates.exclude.title': 'Yeet the selected taxa out of the analysis (exclude)',
  'dates.include.title': 'Un-yeet: bring the selected taxa back into the analysis',
  'dates.excluding.about': 'excluding taxa',
  'dates.excluding.info':
    'Excluded taxa are left out of the analysis, fully ghosted: they are not in the lists of taxa in the other steps, and neither they nor their sequences and other data are written to the BEAST file. Click to select a taxon, drag or shift-click for a run and ctrl- or cmd-click for several. Click a column heading to sort by it. The highlighted heading is the form in which dates are written to the BEAST file, as set by the time scale above.',

  'dates.column.written': 'This is how dates are written in the BEAST file, periodt',
  'dates.excluded': 'excluded (yeeted)',
  'dates.total': '{n} taxa in the analysis{excluded, plural, =0 {} other {, # excluded, not invited to the function}}.',
};
