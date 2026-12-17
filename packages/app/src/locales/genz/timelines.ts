import type { timelineSteps as en } from '../en/timelines';

/** The Timelines and Traits steps, and the picture of a timeline. */
export const timelineSteps: Partial<Record<keyof typeof en, string>> = {
  // ---- Timelines
  'timelines.about': 'timelines (the lore)',
  'timelines.info':
    'a timeline divides time into epochs, so basically eras. models that change through time, such as local clocks in epochs and birth-death-sampling in epochs, each use one. several models can share a timeline, zero drama.',
  'timelines.epochs': 'Epochs (eras)',
  'timelines.noName': '(nameless, kinda sus)',
  'timelines.notComplete': 'not complete, still cooking',
  'timelines.describe':
    '{n, plural, other {# epochs}}{unused, plural, =0 {} one { (# transition after the most recent tip got ghosted: not used)} other { (# transitions after the most recent tip got ghosted: not used)}}',
  'timelines.remove.of': 'Yeet {name}',
  'timelines.add': 'Add timeline (new era unlocked)',
  'timelines.timesGiven': 'times are given as {scale} fr; that gets picked in the <step>Taxa and dates</step> step.',

  // ---- Timelines: the timeline being edited
  'timelines.kind': 'Epochs are giving',
  'timelines.kind.regular': 'Epochs of equal duration (fair is fair)',
  'timelines.count': 'Number of epochs (how many eras)',
  'timelines.count.about': 'the epoch head count',
  'timelines.count.info': 'this counts the oldest epoch too, the one with no end. forever era, periodt.',
  'timelines.duration': 'Duration of each epoch (how long each era runs)',
  'timelines.duration.about': 'how long an epoch lasts',
  'timelines.duration.info':
    'epochs are counted back from the origin of the time scale if one is set in the Taxa and dates step, and from the most recent sample if not. lowkey that simple.',
  'timelines.dates': 'Transition dates (when the era changes)',
  'timelines.dates.about': 'transition dates, spilled',
  'timelines.dates.info':
    '{scale, select, calendar {a date is yyyy-MM-dd} decimal {a date is a decimal year, such as 2020.5} other {a date is yyyy-MM-dd or a decimal year}}, and it must be before the most recent sample. dating the future is delulu.',
  'timelines.date.remove': 'Yeet transition date {n}',
  'timelines.date.add': 'Add a date (not that kind)',
  'timelines.heights': 'Transition times, in years before the most recent sample (throwback edition)',
  'timelines.height.remove': 'Yeet transition time {n}',
  'timelines.height.add': 'Add a time, bet',

  // ---- Timelines: the table of epochs
  'timelines.after':
    '{n, plural, one {one transition is} other {# transitions are}} after the most recent tip, where there is no tree 💀 {n, plural, one {it’s} other {they’re}} shown dashed and left out of the analysis, so epoch 1 is the most recent epoch that the tree reaches.',
  'timelines.showingFirst': 'showing the first {shown} of {n, plural, other {# epochs}}. ngl that’s a lot of eras.',

  // ---- The picture of a timeline
  'chart.label': 'Timeline with {n, plural, other {# epochs}}, it’s giving history',
  'chart.mostRecent': 'The most recent tip (main character)',
  'chart.transition': 'Transition at {date}, new era',
  'chart.transition.unused': 'Transition at {date}: after the most recent tip, so not used. ghosted 😭',

  // ---- Traits
  'traits.noData': 'no data, no traits. load sequence data first, bestie.',
  'traits.about': 'traits (the vibes)',
  'traits.info':
    'a trait is a value for each taxon, such as the place it was sampled (it’s giving location tag), that gets analysed along with the sequences. the values come from the taxon labels or from a metadata table loaded in the Data step.',
  'traits.noName': '(no name yet, tbh)',
  'traits.remove.of': 'Yeet {name}',
  'traits.add': 'Add trait, slay',

  // ---- Traits: the trait being edited
  'traits.type.discrete': 'Discrete: one of a set of states (pick a lane)',
  'traits.type.continuous': 'Continuous: one or more numbers (numbers go brr)',
  'traits.source.labelField': 'Label field {n}, split on {delimiter} (like {example}, iykyk)',

  // ---- Traits: what the values are
  'traits.states.summary':
    '{states, plural, other {<strong>#</strong> states}} among {taxa, plural, other {# taxa}}{missing, plural, =0 {, everyone understood the assignment} other {; # taxa have no value, kinda sus}}.',
  'traits.states.showingFirst': 'showing the first {n, plural, other {# states}}. the rest are living rent free offscreen.',
  'traits.values.summary':
    '{taxa, plural, other {# taxa have values}}{missing, plural, =0 {, ate and left no crumbs} other {; # have none, big yikes}}.',
  'traits.values.lowest': 'Lowest (the L)',
  'traits.values.highest': 'Highest (the W)',
};
