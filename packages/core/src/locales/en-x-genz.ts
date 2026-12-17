/** Core's text in Gen-Z: a comedy language. Not a translation anyone needs; a demonstration that languages work. */
import type { CoreCatalog } from './index';

export const genz: CoreCatalog = {
  // ---- what a problem is about ----------------------------------------------
  // (the subjects stay as in English, so that every sentence reads after them)

  // ---- names ---------------------------------------------------------------
  'name.missing': '{subject} needs a name bestie, it can’t stay anonymous forever',
  'name.characters': '{subject} has a name with spaces or the characters " \'\' \'<\' > & in it, and that’s not it',
  'name.reserved': '{subject} cannot be called "taxa", that name is taken fr',
  'name.duplicate': '{subject} has the same name as another one. be original pls',

  // ---- values of settings ----------------------------------------------------
  'validation.text': '{label} gotta be text, no cap',
  'validation.required': '{label} is required bestie, you can’t ghost it',
  'validation.minLength': '{label} needs at least {min} characters, it’s giving too short',
  'validation.maxLength': '{label} can be at most {max} characters, you’re doing too much',
  'validation.pattern': '{label} is not in the expected format, lowkey sus',
  'validation.number': '{label} gotta be a number bestie, no cap',
  'validation.integer': '{label} gotta be a whole number, decimals are not invited',
  'validation.greaterThan': '{label} must be greater than {min}, aim higher bestie',
  'validation.atLeast': '{label} must be at least {min}, anything lower is an L',
  'validation.lessThan': '{label} must be less than {max}, pls chill',
  'validation.atMost': '{label} must be at most {max}, that’s the ceiling periodt',
  'validation.boolean': '{label} must be true or false, there is no "idk" option',
  'validation.choice': '{label} must be one of: {values}. pick a lane',
  'validation.taxonSets': '{label} must refer to taxon sets, nothing else is valid',
  'validation.needsTaxonSets': '{label} needs at least one taxon set to vibe with',
  'validation.needsTaxonSet': '{label} needs a taxon set, it’s lonely out here',
  'validation.taxonSetGone': '{label} refers to a taxon set that no longer exists. it got ghosted 💀',
  'validation.needsTimeline': '{label} needs a timeline, say less and add one',
  'validation.timeline': '{label} must refer to a timeline, anything else is delulu',
  'validation.timelineGone': '{label} refers to a timeline that no longer exists. it’s gone bestie',
  'setting.unknown': 'idk a setting called "{path}", never heard of her',

  // ---- settings that are not a module's ---------------------------------------
  'setting.options.name.label': 'Analysis name (make it iconic)',
  'setting.options.name.help': 'Used as the stem of the output file names, so every file gets the drip.',
  'mcmc.options.chainLength.help': 'Number of MCMC states to run. yes it’s a lot, the chain is in its marathon era.',
  'mcmc.options.logEvery.label': 'Spill parameters and trees to the log every',
  'mcmc.options.screenLogEvery.label': 'Spill the tea to the screen every',
  'mcmc.options.operatorStrategy.help': 'Gradient-based (HMC) operators are used only by models that provide them, iykyk.',
  'mcmc.options.operatorStrategy.choices.standard': 'Standard (valid)',
  'mcmc.options.operatorStrategy.choices.hmc': 'HMC where available (based)',

  // ---- priors ----------------------------------------------------------------
  'prior.unknown': 'unknown prior type "{type}", who even is that 👀',
  'prior.number': '{prior} prior: {param} gotta be a number, no cap',
  'prior.positive': '{prior} prior: {param} must be greater than 0, positive vibes only',
  'prior.uniformOrder': 'Uniform prior: lower must be less than upper. it’s in the names bestie',

  // ---- time ------------------------------------------------------------------
  'scale.calendar.help': 'Dates are written as yyyy-MM-dd, like a normal person.',
  'scale.decimal.help': 'Dates are written as decimal years, such as 2020.5 (iykyk).',
  'scale.age': 'Time before present (throwback mode)',
  'scale.age.help': 'Times are written in decimal years before the most recent sample, which is at 0. the newest sample is the main character.',
  'origin.notDate': '{subject} "{value}" is not a date bestie (use yyyy-MM-dd or a decimal year)',
  'origin.unused': 'The origin date is not used, because the tips are not dated. it’s on read 😭',
  'origin.early':
    'The origin date ({origin}) is before the date of the most recent sample ({mostRecent}), which is giving time travel; it must be the same or later',

  // ---- timelines ---------------------------------------------------------------
  'timeline.choose': 'choose a timeline bestie',
  'timeline.of': 'timeline "{name}" failed the vibe check: {problems}',
  'timeline.epochCount': 'the number of epochs must be a whole number, 2 or more (one epoch is just a vibe, not a timeline)',
  'timeline.epochCountMax': 'the number of epochs must be at most 1000, you’re doing too much',
  'timeline.duration': 'the duration of an epoch must be greater than 0, an era needs to actually last',
  'timeline.unit': 'idk the unit of time "{unit}", not a thing',
  'timeline.needsDates': 'transitions given as dates need the tips to be dated, and rn they’re not',
  'timeline.noDates': 'add at least one transition date, it’s giving empty',
  'timeline.notDate': '"{text}" is not a date, not even close (use yyyy-MM-dd or a decimal year)',
  'timeline.notBeforeSample': '{text} is not before the most recent sample, big yikes',
  'timeline.notBeforeOrigin': '{text} is not before the origin, the math ain’t mathing',
  'timeline.noTimes': 'add at least one transition time, it’s giving empty',
  'timeline.timesPositive': 'transition times must be greater than 0, positive vibes only',
  'timeline.kind': 'idk the kind of timeline "{kind}", sus',
  'timeline.sameTime': 'two transitions are at the same time, awkward',
  'timeline.allAfter': 'every transition is at or after the most recent sample, so the whole tree is in one epoch. one single era, bestie',
  'timeline.scale': 'idk the time scale "{scale}", never heard of her',
  // the same, as sentences on their own
  'timeline.sentence.epochCount': 'The number of epochs must be a whole number, 2 or more (one epoch is just a vibe, not a timeline)',
  'timeline.sentence.epochCountMax': 'The number of epochs must be at most 1000, you’re doing too much',
  'timeline.sentence.duration': 'The duration of an epoch must be greater than 0, an era needs to actually last',
  'timeline.sentence.unit': 'Idk the unit of time "{unit}", not a thing',
  'timeline.sentence.needsDates': 'Transitions given as dates need the tips to be dated, and rn they’re not',
  'timeline.sentence.noDates': 'Add at least one transition date, it’s giving empty',
  'timeline.sentence.notDate': '"{text}" is not a date, not even close (use yyyy-MM-dd or a decimal year)',
  'timeline.sentence.notBeforeSample': '{text} is not before the most recent sample, big yikes',
  'timeline.sentence.notBeforeOrigin': '{text} is not before the origin, the math ain’t mathing',
  'timeline.sentence.noTimes': 'Add at least one transition time, it’s giving empty',
  'timeline.sentence.timesPositive': 'Transition times must be greater than 0, positive vibes only',
  'timeline.sentence.kind': 'Idk the kind of timeline "{kind}", sus',
  'timeline.sentence.sameTime': 'Two transitions are at the same time, awkward',
  'timeline.sentence.allAfter': 'Every transition is at or after the most recent sample, so the whole tree is in one epoch. One single era, bestie',
  'timeline.sentence.choose': 'Choose a timeline bestie',
  // the names of transitions and epochs
  'epoch.yearsAgo': '{height} years ago (throwback)',

  // ---- traits ------------------------------------------------------------------
  'trait.noSource': '{subject} needs to be told where its values come from, spill',
  'trait.noColumn':
    '{subject} needs a metadata table with {n, plural, one {a column} other {columns}} called {columns}, and rn there’s no such table',
  'trait.oneSource': '{subject} is discrete, so takes its values from one place. it’s loyal like that',
  'trait.notNumbers': '{subject} has {n} values that are not numbers ({examples}). not the letters in a number column 💀',
  'trait.noValues': '{subject} has no value for any taxon, it’s giving nothing',
  'trait.missing': 'Trait "{name}" has no value for {missing} of {total} taxa; they are treated as unknown (mysterious era)',
  'trait.noModel': 'Trait "{name}" has no model, it’s out here unsupervised',
  'trait.sharedModel': 'Trait "{name}" shares its model with something else, and sharing is not caring here',
  'source.missingTable': 'missing table (ghosted)',
  'source.fieldsFromOne': '"{text}": fields are counted from 1, or from the end with -1. zero is not a vibe',
  'source.noColumn': 'No metadata table has a column called "{column}", we checked fr',
  'source.manyColumns': 'More than one metadata table has a column called "{column}", so idk which one you mean',

  // ---- what a template expects of the data -----------------------------------------
  'requirement.datesInField': 'Sampling dates in {position} of the taxon labels, split on "{delimiter}", iykyk',
  'requirement.datesInColumn': 'Sampling dates in the column "{column}" of {table}, pls',
  'requirement.noDates': 'No sampling dates are used, we’re timeless',
  'requirement.trait.noSource': 'Trait "{name}" ({type}) from a source to be chosen (your call bestie)',
  'requirement.codon': 'A protein-coding alignment in frame (no cap, in frame), split into {partitions}',

  // ---- the data --------------------------------------------------------------------
  'data.none': 'No sequence data has been loaded. bestie we need the data to do literally anything',
  'data.fewTaxa': 'Only {left} of {total} taxa are left in the analysis; the others are excluded. lowkey a small party',
  'data.duplicateSequence': '"{alignment}" has more than one sequence for taxon "{taxon}". one each, don’t be greedy',
  'data.duplicateRow': '"{table}" has more than one row for taxon "{taxon}", which is sus',
  'data.rowsIgnored': '{n} rows of "{table}" are for taxa with no sequence and are ignored. left on read',
  'data.rowsAdded': '{n} rows of "{table}" are for taxa with no sequence; they are added to the analysis anyway, the more the merrier',
  'data.taxonId': 'Taxon id "{id}" is not unique, and being unique is the whole assignment',
  'data.dateColumn': 'Choose the metadata column that holds the sampling dates, bestie',
  'data.undated': 'No date could be read for {n} of {total} taxa ({examples}). they’re being mysterious 👀',
  'data.undatedLabels': 'No date could be read from {n} of {total} taxon labels ({examples}), tried my best ngl',
  'data.noSequence': '{n} taxa have no sequence in "{alignment}" and will be written as missing data. they didn’t show up',
  'data.alignmentNames': 'Alignment names must be unique, no twinning',

  // ---- files -----------------------------------------------------------------------
  'file.fasta.beforeHeader': 'Not a FASTA file: sequence data found before the first ">" header. it started talking before saying its name',
  'file.fasta.empty': 'No sequences found in the FASTA file, it’s giving empty 💀',
  'file.notAligned': '"{name}" is not aligned: "{label}" has {sites} sites but "{first}" has {length}. the lengths are not matching bestie',
  'file.noLabel': '"{name}" contains a sequence with no label, an anonymous sequence is sus',
  'file.unknown': '"{name}" is not a FASTA or NEXUS file, idk what this is tbh',
  'file.nexus.range': 'Cannot read the site range "{token}" in charset "{name}", it’s sending me',
  'file.nexus.start': 'Not a NEXUS file: it does not start with #NEXUS, and that was the one job',
  'file.nexus.charset': 'Cannot read the charset definition "{command}", tried fr',
  'file.nexus.datatype': 'Only nucleotide data is supported; this file has datatype={type}, which is not it',
  'file.nexus.empty': 'No sequence matrix found in the NEXUS file, the file is cooked',
  'file.table.short': '"{name}" needs a header row and at least one row of data, that’s the bare minimum bestie',
  'file.table.oneColumn': '"{name}" is not a table: its first row has only one column. that’s a list, be so fr',
  'file.table.unnamedColumn': '"{name}" has a column with no name, give it one pls',
  'file.table.duplicateColumn': '"{name}" has two columns with the same name, no twinning',
  'file.table.row': '"{name}", row {row}: {values} values but only {columns} columns. the math ain’t mathing',
  'document.notOne': 'Not a BEAUtique document, nice try tho',
  'document.newer':
    'Document format version {version} is newer than this version of BEAUtique supports ({supported}). the document had a glow up and this app did not',
  'document.incomplete': 'BEAUtique document is missing required sections, it did not understand the assignment',

  // ---- modules ---------------------------------------------------------------------
  'registry.notModule': 'Not a BEAUtique module: expected an object with a generate() function, and this ain’t it',
  'registry.apiVersion':
    'Module "{id}" targets module API {version}; this version of BEAUtique supports API {supported}. different eras, bestie',
  'registry.slot': 'Module "{id}" has unknown slot "{slot}", lowkey made that up',
  'registry.duplicate': 'A module with id "{id}" is already registered, there can only be one main character',
  'registry.notFile':
    'Not a BEAUtique module file: its default export should be a module definition, or an array of them. this is neither, big yikes',
  'registry.notTranslations':
    'Not a translation file: "translations" should give, for each language, the text of each module by its id. (yes, even this language)',

  // ---- taxon sets ------------------------------------------------------------------
  'taxonSet.unknownTaxa': 'Taxon set "{name}" lists {n} taxa that are not in the data; they are left out. can’t sit with us',
  'taxonSet.empty': 'Taxon set "{name}" is empty, nobody came to the party 😭',
  'taxonSet.cladeSize': 'Taxon set "{name}" needs at least two taxa to be constrained as a clade. one taxon is a solo act, not a clade',
  'taxonSet.conflict':
    'Taxon sets "{a}" and "{b}" cannot both be clades: they overlap without one containing the other. that’s drama, pick one',
  'taxonSet.choose': 'choose a taxon set bestie',
  'owner.relativeRates': 'Relative rates of partitions (who’s fast, who’s mid)',

  // ---- partitions and models ---------------------------------------------------------
  'partition.none': 'The analysis has no data partitions, so it’s giving nothing to analyse',
  'partition.unlinked': 'Partition "{name}" is not linked to any sequence data, it’s just vibing alone',
  'partition.range': 'Partition "{name}" has a site range outside its alignment (1 to {length}). stay in your lane',
  'partition.empty': 'Partition "{name}" contains no sites, which is lowkey pointless',
  'model.undefined': 'The analysis refers to a model "{id}" that is not defined. delulu behaviour',
  'model.unavailable': 'The {slot} module "{module}" is not available, it ghosted us',
  'model.wrongSlot': '"{model}" cannot be used as a {slot} model, wrong vibe entirely',
  'model.wrongTrait': '"{model}" cannot be used for the {type} trait "{name}", they are not compatible bestie',
  'model.sameNames': 'Models of the same kind must have different names, no twinning',
  'model.shareHeterogeneity':
    'Partitions that share a substitution model must share the same among-site rate heterogeneity model too. it’s a package deal, periodt',
  'model.heterogeneityShared':
    'An among-site rate heterogeneity model cannot be shared between different substitution models, it’s a one-model kind of model',
  'model.shareClock': 'Partitions that share a substitution model must also share a clock model, besties share everything',
  'parameter.duplicateId': 'Parameter id "{id}" is declared by more than one model, and that’s giving identity theft',
  'xml.duplicateId': 'The id "{id}" is used by more than one element of the analysis; rename one of them pls 🔥',
  'model.noProvider': 'no model in the analysis provides "{name}", nobody understood the assignment',
  'model.manyProviders': 'more than one model provides "{name}", too many main characters',
  'parameter.initialNumber': '{parameter}: the initial value gotta be a number, no cap',
  'parameter.initialBounds': '{parameter}: the initial value {value} is outside its bounds ({lower} to {upper}). boundaries matter bestie',
  'operator.weight': '{operator}: the weight must be greater than 0, a zero-weight operator is just touching grass',
  'operator.tuning': '{operator}: the {tuning} gotta be a number fr',
};
