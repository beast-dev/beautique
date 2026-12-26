/** The Timelines and Traits steps, and the picture of a timeline. */
export const timelineSteps = {
  // ---- Timelines
  'timelines.about': 'timelines',
  'timelines.info':
    'A timeline divides time into epochs. Models that change through time, such as local clocks in epochs and birth-death-sampling in epochs, each use one. Several models can share a timeline.',
  'timelines.name': 'Name',
  'timelines.name.about': 'the name of the timeline',
  'timelines.name.info':
    'The name tells the timelines apart, and is what a model that changes through time lists them by. It cannot have spaces in it.',
  'timelines.epochs': 'Epochs',
  'timelines.noName': '(no name)',
  'timelines.notComplete': 'not complete',
  'timelines.describe':
    '{n, plural, other {# epochs}}{unused, plural, =0 {} one { (# transition after the most recent tip not used)} other { (# transitions after the most recent tip not used)}}',
  'timelines.remove.of': 'Remove {name}',
  'timelines.add': 'Add timeline',
  'timelines.timesGiven': 'Times are given as {scale}; this is chosen in the <step>Tip dates</step> step.',
  'timelines.timesGiven.undated':
    'The tips have no dates, so times are given in years before the present. With an origin date, set in the <step>Tip dates</step> step, they can be given as dates.',
  // the names of the time scales as they are written inside a sentence
  'timelines.scale.calendar': 'calendar dates',
  'timelines.scale.decimal': 'decimal years',
  'timelines.scale.age': 'time before present',

  // ---- Timelines: the timeline being edited
  'timelines.kind': 'Epochs are given as',
  'timelines.kind.about': 'how the epochs are given',
  'timelines.kind.info':
    'A timeline is set out in one of two ways. As **epochs of equal duration**, it is a number of epochs and the length of each, counted back from the present. As **transitions**, it is the time of each change from one epoch to the next, so the epochs can be of any length. Transitions are dates or times before the present, whichever the time scale of the Tip dates step is; where there is no date for the present, they are times before it.',
  'timelines.kind.regular': 'Epochs of equal duration',
  'timelines.kind.dates': 'Transitions at dates',
  'timelines.kind.dates.calendar': 'Transitions at calendar dates',
  'timelines.kind.dates.decimal': 'Transitions at decimal years',
  'timelines.kind.heights': 'Transitions at times before the most recent sample',
  'timelines.kind.heights.undated': 'Transitions at times before the present',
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
    '{scale, select, calendar {A date is yyyy-MM-dd} decimal {A date is a decimal year, such as 2020.5} other {A date is yyyy-MM-dd or a decimal year}}, and must be before {before, select, origin {the origin, which is the date of the tips} other {the most recent sample}}.',
  'timelines.date.of': 'Transition date {n}',
  'timelines.date.remove': 'Remove transition date {n}',
  'timelines.date.add': 'Add a date',
  'timelines.heights': 'Transition times, in years before the most recent sample',
  'timelines.heights.undated': 'Transition times, in years before the present',
  'timelines.heights.about': 'transition times',
  'timelines.heights.info':
    'A time is a number of years before {before, select, present {the present} other {the most recent sample}}, and must be greater than zero. The times can be given in any order, and no two can be the same.',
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
    'A trait is a value for each taxon, such as the place it was sampled, that is analysed along with the sequences. A discrete trait is one of a set of states, such as a country; a continuous trait is one or more numbers, such as a latitude and a longitude. The values come from the taxon labels or from a metadata table loaded in the Data step.',
  'traits.name': 'Name',
  'traits.name.about': 'the name of the trait',
  'traits.name.info':
    "The name tells the traits apart. It begins the names of the trait's parameters in the BEAST file and in the log, and names the trait in the trees that BEAST writes. It cannot have spaces in it, or be the name of a taxon set.",
  'traits.type': 'Type',
  'traits.model': 'Model',
  'traits.noName': '(no name)',
  'traits.remove.of': 'Remove {name}',
  'traits.add.discrete': 'Add discrete',
  'traits.add.continuous': 'Add continuous',

  // ---- Traits: the trait being edited
  'traits.values': 'Values',
  'traits.values.about': 'the values of the trait',
  'traits.values.info':
    'Where the value of each taxon is read from: a column of a metadata table loaded in the Data step, or a field of the taxon labels, divided at `|`, `_` or `/`. Each choice gives an example of what it holds. {type, select, discrete {Each different value is a state of the trait.} other {The values must be numbers; a trait of several numbers, such as a latitude and a longitude, has a source for each.}} A taxon with no value is kept in the analysis, with its value unknown.',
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
  'traits.values.mean': 'Mean',
  'traits.values.stdev': 'Standard deviation',
  'traits.summary': 'Trait values',
  'traits.plot.map': 'A map of the places of {n, plural, one {# taxon} other {# taxa}}',
  'traits.plot.scatter': 'The values of {n, plural, one {# taxon} other {# taxa}}: {x} across and {y} up',
  'traits.plot.line': 'The values of {x} of {n, plural, one {# taxon} other {# taxa}}',
  'traits.plot.point': '{n, plural, one {# taxon} other {# taxa}}: {taxa}{more, plural, =0 {} other { and # more}}',
  'traits.plot.across': 'Across',
  'traits.plot.up': 'Up',

  // ---- The GLM designer: the predictors of the rates between the states of a discrete trait
  'predictors.include': 'Include',
  'predictors.include.help': 'Whether the predictor is in the model',
  'predictors.include.of': 'Include {name}',
  'predictors.name': 'Predictor',
  'predictors.name.of': 'Name of predictor {n}',
  'predictors.unnamed': 'predictor {n}',
  'predictors.values': 'Values',
  'predictors.values.matrix': 'Each pair of states',
  'predictors.values.vector': 'Each state',
  'predictors.values.range': '{min} to {max}',
  'predictors.source': 'Read from {file}',
  'predictors.log': 'Log',
  'predictors.log.help': 'Logarithm: use the logarithm of the values. They must all be greater than zero.',
  'predictors.log.of': 'Use the logarithm of {name}',
  'predictors.standardize': 'Std',
  'predictors.standardize.help':
    'Standardize: subtract the mean of the values and divide by their standard deviation, after taking logarithms. The coefficients of standardized predictors can be compared with one another.',
  'predictors.standardize.of': 'Standardize {name}',
  'predictors.origin': 'Origin',
  'predictors.origin.help': 'Origin. For a value for each state: use the value of the state a change is from',
  'predictors.origin.of': 'Use {name} of the state a change is from',
  'predictors.destination': 'Dest',
  'predictors.destination.help': 'Destination. For a value for each state: use the value of the state a change is to',
  'predictors.destination.of': 'Use {name} of the state a change is to',
  'predictors.remove.of': 'Remove {name}',
  'predictors.none': 'No predictors yet.',
  'predictors.summary':
    '{columns, plural, =0 {No coefficients} one {# coefficient} other {# coefficients}} to estimate, for the {rates} rates between {states} states.',
  'predictors.add': 'Add predictors…',
  'predictors.formats.title': 'Files of predictors',
  'predictors.formats':
    'A file of predictors is a table, with tabs, commas or spaces between its values. It can be a matrix with the states along the top and down the side, each value being for a change from the state of its row to the state of its column; a row for each state with a column for each predictor; or a list of pairs of states (from, then to) with a column for each predictor. The states are named as they are in the trait. A file may have more states than the trait has.',
} satisfies Record<string, string>;
