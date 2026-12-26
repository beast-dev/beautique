/** The Partitions step and the Taxon sets step. */
export const partitionSteps = {
  // ---- Partitions
  'partitions.noData': 'Load sequence data first.',
  'partitions.about': 'partitions',
  'partitions.info':
    'There is a partition for each sequence file, and for each character set of a NEXUS file. Select one to choose its substitution model below. Partitions that share a substitution model estimate one set of parameters for it; choose "Separate copy" to give a partition its own. The clock is chosen in the Clock step.',
  'partitions.column.partition': 'Partition',
  'partitions.column.sites': 'Sites',
  'partitions.column.codonPositions': 'Codon positions',
  'partitions.column.substitution': 'Substitution model',
  'partitions.noName': '(no name)',
  'partitions.sites.all': 'All sites',
  // one run of sites: "5", "1–300", "1–end", and "1–300 by 3" when it takes every third
  'partitions.sites.span':
    '{span, select, one {{from}} toEnd {{from}–end} other {{from}–{to}}}{stride, select, yes { by {every}} other {}}',
  'partitions.model.withHeterogeneity': '{substitution} + {heterogeneity}',
  'partitions.model.usedBy': '{model} ({partitions})',
  'partitions.substitution.for': 'Substitution model for {name}',
  'partitions.substitution.separate': 'Separate copy',
  'partitions.models.for': 'Models for {name}',
  'partitions.name': 'Name',
  'partitions.name.about': 'the name of the partition',
  'partitions.name.info':
    "The name tells the partitions apart. It begins the names of the partition's parameters in the BEAST file and in the log, such as {named, select, yes {{name}} other {name}}.kappa.",
  'partitions.shared':
    'This substitution model is shared with {partitions}: changes here are changes for {n, plural, =1 {both} other {all of them}}.',
  'partitions.codon': 'Partition into codon positions',
  'partitions.codon.about': 'partitioning into codon positions',
  'partitions.codon.info':
    'For protein-coding sequences that start at the first codon position. Each group of codon positions has a relative rate of its own. What else it has of its own is chosen below: the rates of the substitution model, the model of rate heterogeneity among sites, and the base frequencies.',
  'partitions.codon.notConsecutive': 'These sites are not a run of consecutive sites, so they cannot be split by codon position.',
  'partitions.codon.shared': 'Give this partition a separate copy of its substitution model to split it by codon position.',
  'partitions.scheme.none': 'Off',
  'partitions.scheme.12+3': '2 partitions: positions (1 + 2), 3',
  'partitions.scheme.1+2+3': '3 partitions: positions 1, 2, 3',
  'partitions.scheme.none.short': 'Off',
  'partitions.scheme.12+3.short': '(1 + 2), 3',
  'partitions.scheme.1+2+3.short': '1, 2, 3',
  'partitions.unlink.substitution': 'Unlink substitution rate parameters across codon positions',
  'partitions.unlink.heterogeneity': 'Unlink rate heterogeneity model across codon positions',
  'partitions.unlink.frequencies': 'Unlink base frequencies across codon positions',
  'partitions.unlink.substitution.info':
    'Each group of codon positions has rate parameters of its own for the substitution model, such as the kappa of HKY, in place of one set estimated from all of them. Unticked, the groups share them.',
  'partitions.unlink.heterogeneity.info':
    'Each group of codon positions has parameters of its own for the model of rate heterogeneity among sites, such as the shape of the gamma distribution. Unticked, the groups share them.',
  'partitions.unlink.frequencies.info':
    'Each group of codon positions has base frequencies of its own. Unticked, the groups share one set of frequencies.',
  'partitions.heterogeneity.none.info': 'With no model of rate heterogeneity, every site of the partition evolves at the same rate.',

  // ---- Taxon sets
  'taxonSets.noData': 'Load sequence data first.',
  'taxonSets.about': 'taxon sets',
  'taxonSets.info':
    'A taxon set is a named group of taxa. Each set has the time of its most recent common ancestor logged, and can be given its own clock rate in the Clock step. Select a set in the table to change its name and its taxa below; the Clade column marks the sets that are constrained to be clades.',
  'taxonSets.column.name': 'Name',
  'taxonSets.column.taxa': 'Taxa',
  'taxonSets.column.clade': 'Clade',
  'taxonSets.noName': '(no name)',
  'taxonSets.constrained': 'constrained',
  'taxonSets.remove': 'Remove {name}',
  'taxonSets.add': 'Add taxon set',
  'taxonSets.name': 'Name',
  'taxonSets.name.about': 'the name of the taxon set',
  'taxonSets.name.info':
    'The name tells the sets apart, and is what a model lists a set by. It is in the names of what is logged for the set, such as tmrca({named, select, yes {{name}} other {name}}), and cannot have spaces in it.',
  'taxonSets.monophyletic': 'Constrain to be a clade (monophyletic)',
  'taxonSets.monophyletic.info':
    'Keeps the taxa of the set together in every tree: they have an ancestor that is the ancestor of them alone. Without it, the most recent common ancestor of the set may have other descendants as well. A set needs at least two taxa to be constrained, and two sets that are constrained must be one inside the other or have no taxa in common.',
  'taxonSets.picker.about': 'choosing the taxa of a set',
  'taxonSets.picker.info':
    'The list on the left is of the taxa that are not in the set, and the list on the right of those that are. Select taxa in either list and move them to the other with the button between the lists. Click to select a taxon, drag or shift-click for a run and ctrl- or cmd-click for several; double-click moves a taxon straight across. Typing in a Select box selects the taxa of its list that have that text in their label. Taxa that are excluded from the analysis are in neither list.',
  'taxonSets.select': 'Select:',
  'taxonSets.select.placeholder': 'part of a label',
  'taxonSets.select.outside': 'Select taxa not in the set containing',
  'taxonSets.select.inside': 'Select taxa in the set containing',
  'taxonSets.outside': 'Taxa not in the set',
  'taxonSets.inside': 'Taxa in the set',
  'taxonSets.count': 'Count: <count>{n}</count>',
  'taxonSets.picked': '{n, plural, =0 {none selected} other {# selected}}',
  'taxonSets.include': '{n, plural, =0 {Add →} other {Add # →}}',
  'taxonSets.include.title': 'Add the selected taxa to the set',
  'taxonSets.exclude': '{n, plural, =0 {← Remove} other {← Remove #}}',
  'taxonSets.exclude.title': 'Remove the selected taxa from the set',
} satisfies Record<string, string>;
