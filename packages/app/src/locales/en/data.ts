/** The Data step and the Taxa and dates step. */
export const dataSteps = {
  // ---- Data
  'data.drop': '<strong>Choose FASTA, NEXUS, CSV or TSV files</strong> or drop them here',
  'data.drop.help': 'FASTA or NEXUS alignments; CSV or TSV tables of metadata.',

  'data.sequences.title': 'Sequence data',
  'data.sequences.about': 'the files that can be loaded',
  'data.sequences.info':
    'FASTA and NEXUS files are aligned sequences; character sets in a NEXUS file become partitions. CSV and TSV files are tables of metadata about the taxa, such as dates, locations and coordinates.',
  'data.sequences.name': 'Name',
  'data.sequences.sequences': 'Sequences',
  'data.sequences.sites': 'Sites',
  'data.sequences.delimiter': 'Label delimiter',
  'data.sequences.delimiter.for': 'Label delimiter for {name}',
  'data.sequences.delimiter.none': 'none',
  'data.sequences.key': 'Taxon key',
  'data.sequences.key.for': 'Taxon key for {name}',
  'data.sequences.key.label': 'Whole label',
  'data.sequences.key.field': 'Field {n} (e.g. {example})',

  'data.metadata.title': 'Metadata',
  'data.metadata.about': 'metadata',
  'data.metadata.info':
    'The taxon column holds the taxon key or the whole taxon label: a row is matched to the taxon with exactly that key or, failing that, the taxon with exactly that whole label. The other columns can be used for sampling dates (Taxa and dates step) and traits (Traits step).',
  'data.metadata.name': 'Name',
  'data.metadata.rows': 'Rows',
  'data.metadata.matches': 'Matches',
  'data.metadata.key': 'Taxon key',
  'data.metadata.key.of': 'Taxon key of {name}',
  'data.metadata.other': 'Other rows',
  'data.metadata.other.of': 'Rows of {name} for taxa with no sequence',
  'data.metadata.other.add': 'Add as taxa',
  'data.metadata.other.ignore': 'Ignore',

  'data.taxa.title': 'Taxa',
  // the space before the full stop when there is one file only is as it has always been shown
  'data.taxa.total':
    '<strong>{n}</strong> taxa in total{excluded, plural, =0 {} other {, with # more excluded in the Taxa and dates step}} {union, select, true {(the union of all files, linked by the taxon key)} other {}}.',
  'data.taxa.idStyle': 'Taxon names in the BEAST file',
  'data.taxa.idStyle.label': 'Full label',
  'data.taxa.idStyle.key': 'Taxon key only',

  // ---- Taxa and dates
  'dates.scale.title': 'Time scale',
  'dates.scale.label': 'Times are given as',
  'dates.scale.about': 'the time scale',
  'dates.scale.info':
    '{help} This is how the transitions of the timelines are given, and how the sampling dates of the taxa are written in the BEAST file.',

  'dates.origin.label': 'Origin',
  'dates.origin.about': 'the origin',
  'dates.origin.info':
    'An optional date that stands as the present, in place of the date of the most recent sample. Ages are counted back from it, and so are the epochs of timelines. It is written to the BEAST file as a date at the top. It is a calendar date (yyyy-MM-dd) or a decimal year, and cannot be before the most recent sample.',
  'dates.origin.placeholder': 'most recent sample: {date}',
  'dates.origin.early': 'The origin cannot be before the most recent sample',

  'dates.noData': 'Load sequence data first.',

  'dates.mode.label': 'Tip dates',
  'dates.mode.none': 'Not dated',
  'dates.mode.labelField': 'Read from the taxon label',
  'dates.mode.column': 'Read from a metadata column',
  'dates.detect': 'Detect',
  'dates.delimiter.label': 'Label delimiter',
  'dates.field.label': 'Date field',
  'dates.field.about': 'the date field',
  'dates.field.info': 'Dates may be yyyy-MM-dd, yyyy-MM, yyyy or a decimal year.',
  'dates.field.last': 'Last field',
  'dates.field.option': 'Field {n} (e.g. {example})',
  'dates.dateColumn.label': 'Date column',
  'dates.dateColumn.about': 'the date column',
  'dates.dateColumn.info':
    'Only the metadata columns whose values look like dates are offered: yyyy-MM-dd, yyyy-MM, yyyy or a decimal year.',
  'dates.dateColumn.none': 'No column of dates',
  'dates.dateColumn.inTable': '{column} ({table})',
  'dates.summary': '{dated} of {taxa} taxa dated, from {min} to {max} (a span of {span} years).',

  'dates.select.label': 'Select:',
  'dates.select.containing': 'Select taxa containing',
  'dates.select.placeholder': 'part of a label',
  'dates.select.count': '{n, plural, =0 {none selected} other {# selected}}',
  'dates.exclude': 'Exclude{n, plural, =0 {} other { #}}',
  'dates.exclude.title': 'Leave the selected taxa out of the analysis',
  'dates.include': 'Include{n, plural, =0 {} other { #}}',
  'dates.include.title': 'Bring the selected taxa back into the analysis',
  'dates.excluding.about': 'excluding taxa',
  'dates.excluding.info':
    'Excluded taxa are left out of the analysis: they are not in the lists of taxa in the other steps, and neither they nor their sequences and other data are written to the BEAST file. Click to select a taxon, drag or shift-click for a run and ctrl- or cmd-click for several. Click a column heading to sort by it. The highlighted heading is the form in which dates are written to the BEAST file, as set by the time scale above.',

  'dates.column.taxon': 'Taxon',
  'dates.column.date': 'Date',
  'dates.column.year': 'Year',
  'dates.column.age': 'Age',
  'dates.column.precision': 'Precision',
  'dates.column.use': 'Status',
  'dates.column.written': 'This is how dates are written in the BEAST file',
  'dates.sort.taxon': 'Sort by taxon',
  'dates.sort.date': 'Sort by date',
  'dates.sort.year': 'Sort by year',
  'dates.sort.age': 'Sort by age',
  'dates.sort.precision': 'Sort by precision',
  'dates.sort.use': 'Sort by status',
  'dates.precision.day': 'day',
  'dates.precision.month': 'month',
  'dates.precision.year': 'year',
  'dates.precision.decimal': 'decimal',
  'dates.excluded': 'excluded',
  'dates.total': '{n} taxa in the analysis{excluded, plural, =0 {} other {, # excluded}}.',
} satisfies Record<string, string>;
