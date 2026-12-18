/** The Timelines and Traits steps, and the picture of a timeline. */
export const timelineSteps = {
  // ---- Timelines
  'timelines.about': 'timelines',
  'timelines.info':
    'A timeline divides time into epochs. Models that change through time, such as local clocks in epochs and birth-death-sampling in epochs, each use one. Several models can share a timeline.',
  'timelines.name': 'Name',
  'timelines.epochs': 'Epochs',
  'timelines.noName': '(no name)',
  'timelines.notComplete': 'not complete',
  'timelines.describe':
    '{n, plural, other {# epochs}}{unused, plural, =0 {} one { (# transition after the most recent tip not used)} other { (# transitions after the most recent tip not used)}}',
  'timelines.remove.of': 'Remove {name}',
  'timelines.add': 'Add timeline',
  'timelines.timesGiven': 'Times are given as {scale}; this is chosen in the <step>Tip dates</step> step.',
  // the names of the time scales as they are written inside a sentence
  'timelines.scale.calendar': 'calendar dates',
  'timelines.scale.decimal': 'decimal years',
  'timelines.scale.age': 'time before present',

  // ---- Timelines: the timeline being edited
  'timelines.kind': 'Epochs are given as',
  'timelines.kind.regular': 'Epochs of equal duration',
  'timelines.kind.dates': 'Transitions at dates',
  'timelines.kind.dates.calendar': 'Transitions at calendar dates',
  'timelines.kind.dates.decimal': 'Transitions at decimal years',
  'timelines.kind.heights': 'Transitions at times before the most recent sample',
  'timelines.count': 'Number of epochs',
  'timelines.count.about': 'the number of epochs',
  'timelines.count.info': 'Counting the oldest epoch, which has no end.',
  'timelines.duration': 'Duration of each epoch',
  'timelines.duration.about': 'the duration',
  'timelines.duration.info':
    'Epochs are counted back from the origin of the time scale if one is set in the Tip dates step, and from the most recent sample if not.',
  'timelines.duration.units': 'Units of the duration',
  'timelines.dates': 'Transition dates',
  'timelines.dates.about': 'transition dates',
  'timelines.dates.info':
    '{scale, select, calendar {A date is yyyy-MM-dd} decimal {A date is a decimal year, such as 2020.5} other {A date is yyyy-MM-dd or a decimal year}}, and must be before the most recent sample.',
  'timelines.date.of': 'Transition date {n}',
  'timelines.date.remove': 'Remove transition date {n}',
  'timelines.date.add': 'Add a date',
  'timelines.heights': 'Transition times, in years before the most recent sample',
  'timelines.height.of': 'Transition time {n}',
  'timelines.height.remove': 'Remove transition time {n}',
  'timelines.height.add': 'Add a time',

  // ---- Timelines: the table of epochs
  'timelines.table.epoch': 'Epoch',
  'timelines.table.from': 'From',
  'timelines.table.from.year': 'From (decimal year)',
  'timelines.table.from.ago': 'From (years ago)',
  'timelines.table.to': 'To',
  'timelines.table.to.year': 'To (decimal year)',
  'timelines.table.to.ago': 'To (years ago)',
  'timelines.table.tips': 'Tips',
  'timelines.after':
    '{n, plural, one {One transition is} other {# transitions are}} after the most recent tip, where there is no tree. {n, plural, one {It is} other {They are}} shown dashed and left out of the analysis, so epoch 1 is the most recent epoch that the tree reaches.',
  'timelines.showingFirst': 'Showing the first {shown} of {n, plural, other {# epochs}}.',

  // ---- The picture of a timeline
  'chart.label': 'Timeline with {n, plural, other {# epochs}}',
  'chart.label.none': 'Timeline',
  'chart.tips': '{n, plural, one {# tip} other {# tips}}',
  'chart.mostRecent': 'The most recent tip',
  'chart.present': '{from, select, origin {The origin} other {The most recent tip}}: {date}',
  'chart.transition': 'Transition at {date}',
  'chart.transition.unused': 'Transition at {date}: after the most recent tip, so not used',
  'chart.yearsBefore': 'years before {from, select, origin {the origin} other {the most recent tip}}',

  // ---- Traits
  'traits.noData': 'Load sequence data first.',
  'traits.about': 'traits',
  'traits.info':
    'A trait is a value for each taxon, such as the place it was sampled, that is analysed along with the sequences. The values come from the taxon labels or from a metadata table loaded in the Data step.',
  'traits.name': 'Name',
  'traits.type': 'Type',
  'traits.model': 'Model',
  'traits.noName': '(no name)',
  'traits.remove.of': 'Remove {name}',
  'traits.add': 'Add trait',

  // ---- Traits: the trait being edited
  'traits.type.discrete': 'Discrete: one of a set of states',
  'traits.type.continuous': 'Continuous: one or more numbers',
  'traits.values': 'Values',
  'traits.value.first': 'First value (latitude)',
  'traits.value.second': 'Second value (longitude)',
  'traits.value.nth': 'Value {n}',
  'traits.source.column': '{column} ({table}; e.g. {example})',
  'traits.source.labelField': 'Label field {n}, split on {delimiter} (e.g. {example})',

  // ---- Traits: what the values are
  'traits.states.summary':
    '{states, plural, other {<strong>#</strong> states}} among {taxa, plural, other {# taxa}}{missing, plural, =0 {} other {; # taxa have no value}}.',
  'traits.states.state': 'State',
  'traits.states.taxa': 'Taxa',
  'traits.states.showingFirst': 'Showing the first {n, plural, other {# states}}.',
  'traits.values.summary': '{taxa, plural, other {# taxa have values}}{missing, plural, =0 {} other {; # have none}}.',
  'traits.values.value': 'Value',
  'traits.values.lowest': 'Lowest',
  'traits.values.highest': 'Highest',
} satisfies Record<string, string>;
