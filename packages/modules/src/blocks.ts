/**
 * The built-in blocks: ready-made parts of an analysis, grouped by what they set, that are put together
 * to build one quickly (see `BlockDefinition`). Each changes its own part of the analysis as it stands
 * and leaves the rest alone, so one from each group can be combined with one from another.
 */

import {
  addTrait,
  partitionRows,
  removeTrait,
  setInstanceModule,
  setRowCodonScheme,
  setSiteHeterogeneity,
  type AnalysisDocument,
  type BlockData,
  type BlockDefinition,
  type Slot,
} from '@beautique/core';
import { useSkygrid } from './skygrid';

const instances = (doc: AnalysisDocument, slot: Slot) => doc.components.filter((c) => c.slot === slot);
const moduleOf = (doc: AnalysisDocument, id: string | null): string | undefined => doc.components.find((c) => c.id === id)?.module;

/** A substitution model for every partition, with gamma-distributed rates among sites. */
function substitution(name: string, module: string, title: string, description: string): BlockDefinition {
  return {
    id: `substitution.${name}`,
    category: 'substitution',
    title,
    description,
    apply(doc) {
      for (const instance of instances(doc, 'substitution')) {
        setInstanceModule(doc, instance.id, module);
        if (moduleOf(doc, doc.partitions.find((p) => p.substitution === instance.id)?.siteHeterogeneity ?? null) !== 'siteHeterogeneity.gamma') {
          setSiteHeterogeneity(doc, instance.id, 'siteHeterogeneity.gamma');
        }
      }
    },
    isOn: (doc) =>
      instances(doc, 'substitution').every((instance) => instance.module === module) &&
      doc.partitions.every((p) => moduleOf(doc, p.siteHeterogeneity) === 'siteHeterogeneity.gamma'),
  };
}

/** A model that every instance in a slot is set to: the clock, or the prior on the tree. */
function model(category: string, slot: Slot, name: string, module: string, title: string, description: string): BlockDefinition {
  return {
    id: `${category}.${name}`,
    category,
    title,
    description,
    apply(doc) {
      for (const instance of instances(doc, slot)) setInstanceModule(doc, instance.id, module);
    },
    isOn: (doc) => instances(doc, slot).every((instance) => instance.module === module),
  };
}

/** The traits that are analysed with a model. */
const traitsWith = (doc: AnalysisDocument, module: string) => (doc.traits ?? []).filter((trait) => moduleOf(doc, trait.model) === module);

/** A name for a new trait that none has yet. */
function traitName(doc: AnalysisDocument, stem: string): string {
  const taken = new Set((doc.traits ?? []).map((trait) => trait.name));
  let name = stem;
  for (let n = 2; taken.has(name); n++) name = `${stem}${n}`;
  return name;
}

/** The table that has columns of latitude and longitude, or failing that the first, or the one that will be loaded first. */
function coordinatesTable(data: BlockData): { table: string; latitude: string; longitude: string } {
  const named = (columns: string[], pattern: RegExp): string | undefined => columns.find((column) => pattern.test(column.trim()));
  for (const table of data.tables) {
    const latitude = named(table.columns, /^lat(itude)?$/i);
    const longitude = named(table.columns, /^(long?|lng|longitude)$/i);
    if (latitude && longitude) return { table: table.id, latitude, longitude };
  }
  return { table: data.tables[0]?.id ?? 'table-1', latitude: 'latitude', longitude: 'longitude' };
}

export const builtinBlocks: BlockDefinition[] = [
  // ---- substitution processes
  substitution('hky', 'substitution.hky', 'HKY + gamma', 'Transitions and transversions at different rates, with rates that vary among sites. A good first choice.'),
  substitution('gtr', 'substitution.gtr', 'GTR + gamma', 'Every pair of bases has its own rate, with rates that vary among sites. For larger datasets.'),
  {
    id: 'substitution.codon',
    category: 'substitution',
    title: 'Codon positions (1+2), 3',
    description: 'For in-frame coding sequences: positions 1 and 2 together, and position 3, each have their own model and relative rate.',
    apply(doc) {
      for (const row of partitionRows(doc)) if (row.scheme !== '12+3') setRowCodonScheme(doc, row.id, '12+3');
    },
    isOn: (doc) => partitionRows(doc).every((row) => row.scheme === '12+3'),
    remove(doc) {
      for (const row of partitionRows(doc)) setRowCodonScheme(doc, row.id, 'none');
    },
  },

  // ---- molecular clocks
  model('clock', 'clock', 'strict', 'clock.strict', 'Strict clock', 'One rate of evolution over the whole tree.'),
  model('clock', 'clock', 'relaxed', 'clock.uncorrelated', 'Relaxed clock', 'Each branch has its own rate, drawn from a lognormal distribution.'),

  // ---- tree models
  model('tree', 'treePrior', 'constant', 'treePrior.constant', 'Constant population', 'A coalescent with a population of constant size. A quick first look.'),
  model('tree', 'treePrior', 'exponential', 'treePrior.exponential', 'Exponential growth', 'A coalescent with an exponentially growing population, for a recent outbreak. Reports the growth rate.'),
  {
    id: 'tree.skygrid',
    category: 'tree',
    title: 'Skygrid',
    description: 'A coalescent with a population size that changes through time, without assuming how: from epoch to epoch of a timeline, made for it to fit the dates of the tips unless the model has one. Without dates a timeline is to be chosen.',
    apply(doc) {
      for (const instance of instances(doc, 'treePrior')) useSkygrid(doc, instance.id);
    },
    isOn: (doc) => instances(doc, 'treePrior').every((instance) => instance.module === 'treePrior.skygrid'),
  },
  model('tree', 'treePrior', 'birthDeath', 'treePrior.birthDeathSampling', 'Birth-death-sampling', 'Lineages are born, die and are sampled at constant rates.'),
  {
    id: 'tree.birthDeathEpochs',
    category: 'tree',
    title: 'Reproductive number through time',
    description: 'Birth-death-sampling with rates that change from epoch to epoch of a timeline: monthly for a year, unless there is a timeline already.',
    apply(doc) {
      const timelines = (doc.timelines ??= []);
      if (timelines.length === 0) {
        timelines.push({ id: 'timeline-1', name: 'months', kind: 'regular', epochCount: 12, duration: 1, units: 'months' });
      }
      for (const instance of instances(doc, 'treePrior')) {
        setInstanceModule(doc, instance.id, 'treePrior.episodicBirthDeathSampling');
        instance.options = { ...instance.options, timeline: timelines[0].id };
      }
    },
    isOn: (doc) => instances(doc, 'treePrior').every((instance) => instance.module === 'treePrior.episodicBirthDeathSampling'),
  },

  // ---- trait evolution
  {
    id: 'traits.discrete',
    category: 'traits',
    title: 'Discrete phylogeography',
    description: 'Where lineages moved between a set of places: a discrete trait, read to start with from the second field of the taxon labels, split on "|".',
    apply(doc) {
      const trait = addTrait(doc, {
        name: traitName(doc, 'location'),
        type: 'discrete',
        sources: [{ kind: 'labelField', delimiter: '|', field: 1 }],
        module: 'trait.discrete',
      });
      // where the lineages were is the point of this block, so the trees are to have the places of ancestors
      const instance = doc.components.find((c) => c.id === trait.model);
      if (instance) instance.options = { ...instance.options, ancestralStates: true };
    },
    isOn: (doc) => traitsWith(doc, 'trait.discrete').length > 0,
    remove(doc) {
      for (const trait of traitsWith(doc, 'trait.discrete')) removeTrait(doc, trait.id);
    },
  },
  {
    id: 'traits.continuous',
    category: 'traits',
    title: 'Continuous phylogeography',
    description: 'How lineages spread over a landscape: a relaxed random walk over the latitude and longitude columns of a metadata table.',
    apply(doc, data) {
      const { table, latitude, longitude } = coordinatesTable(data);
      const trait = addTrait(doc, {
        name: traitName(doc, 'coordinates'),
        type: 'continuous',
        sources: [
          { kind: 'column', table, column: latitude },
          { kind: 'column', table, column: longitude },
        ],
        module: 'trait.continuous',
      });
      const instance = doc.components.find((c) => c.id === trait.model);
      if (instance) instance.options = { ...instance.options, space: 'latLong' };
    },
    isOn: (doc) => traitsWith(doc, 'trait.continuous').length > 0,
    remove(doc) {
      for (const trait of traitsWith(doc, 'trait.continuous')) removeTrait(doc, trait.id);
    },
  },
];
