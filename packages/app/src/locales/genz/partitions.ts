import type { partitionSteps as en } from '../en/partitions';

/** The Partitions step and the Taxon sets step. */
export const partitionSteps: Partial<Record<keyof typeof en, string>> = {
  // ---- Partitions
  'partitions.noData': 'bestie, there’s nothing here yet. load sequence data first pls.',
  'partitions.about': 'partitions (the tea)',
  'partitions.info':
    'ok so here’s the tea: there’s a partition for each sequence file, and for each character set of a NEXUS file. select one to pick its substitution model below. partitions that share a substitution model estimate one set of parameters for it (sharing is caring fr); choose "Separate copy" to give a partition its own main character moment. the clock is chosen in the Clock step, iykyk.',
  'partitions.noName': '(nameless, kinda sus)',
  'partitions.sites.all': 'All sites, no cap',
  'partitions.substitution.for': 'Substitution model for {name} (the chosen one)',
  'partitions.models.for': 'Models for {name}, bestie',
  'partitions.name.about': 'the partition’s name',
  'partitions.name.info':
    'the name is how you tell the partitions apart, bestie. it also begins the names of the partition’s parameters in the BEAST file and in the log, such as {named, select, yes {{name}} other {name}}.kappa. so pick one that slays.',
  'partitions.shared':
    'heads up 👀 this substitution model is shared with {partitions}: changes here are changes for {n, plural, =1 {both of them} other {the whole group chat}}.',
  'partitions.codon': 'Partition into codon positions (glow up)',
  'partitions.codon.about': 'the codon positions glow up',
  'partitions.codon.info':
    'for protein-coding sequences that start at the first codon position, periodt. each group of codon positions gets a relative rate of its own. what else it gets of its own is your call below: the rates of the substitution model, the model of rate heterogeneity among sites, and the base frequencies.',
  'partitions.codon.notConsecutive':
    'big yikes: these sites aren’t a run of consecutive sites, so they can’t be split by codon position. not it.',
  'partitions.codon.shared':
    'this partition is still sharing its substitution model, bro. give it a separate copy of its substitution model and then it can be split by codon position. bet.',
  'partitions.scheme.none': 'Off (not feeling it)',
  'partitions.scheme.12+3': '2 partitions: positions (1 + 2), 3 (the classic)',
  'partitions.scheme.1+2+3': '3 partitions: positions 1, 2, 3 (everyone gets a solo)',
  'partitions.unlink.substitution': 'Unlink substitution rate parameters across codon positions (they need space)',
  'partitions.unlink.heterogeneity': 'Unlink rate heterogeneity model across codon positions (it’s not you, it’s them)',
  'partitions.unlink.frequencies': 'Unlink base frequencies across codon positions (solo era)',

  // ---- Taxon sets
  'taxonSets.noData': 'no sequences, no squad. load sequence data first.',
  'taxonSets.about': 'taxon sets (aka squads)',
  'taxonSets.info':
    'a taxon set is a named squad of taxa. each set gets the time of its most recent common ancestor logged (the family tea ✨), and can be given its own clock rate in the Clock step.',
  'taxonSets.noName': '(no name yet, tbh)',
  'taxonSets.constrained': 'constrained fr',
  'taxonSets.remove': 'Yeet {name}',
  'taxonSets.add': 'Add taxon set (assemble the squad)',
  'taxonSets.monophyletic': 'Constrain to be a clade (monophyletic, no randoms allowed)',
  'taxonSets.select.placeholder': 'part of a label, say less',
  'taxonSets.outside': 'Taxa not in the set (left on read)',
  'taxonSets.inside': 'Taxa in the set (the squad)',
  'taxonSets.count': 'Head count: <count>{n}</count>',
  'taxonSets.picked': '{n, plural, =0 {none selected, bruh} other {# selected, slay}}',
  'taxonSets.include': '{n, plural, =0 {Recruit →} other {Recruit # →}}',
  'taxonSets.include.title': 'Add the selected taxa to the set. welcome to the squad 🔥',
  'taxonSets.exclude': '{n, plural, =0 {← Yeet} other {← Yeet #}}',
  'taxonSets.exclude.title': 'Yeet the selected taxa from the set',
};
