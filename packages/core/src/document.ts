/**
 * The analysis document: one versioned JSON format for projects and templates.
 * A template is a document without data, plus a list of the settings that
 * should be asked for when it is applied.
 */

import { LocalisedError, msg } from './i18n';
import { detectDateSpec, type AlignmentData, type DataSection, type SiteRange } from './data';
import { attachAlignment } from './partitions';
import type { PriorSpec, Slot } from './module-api';
import { resolveOptions, type OptionsSchema, type OptionValues, type SchemaRefs } from './schema';
import type { TaxonSet } from './taxonsets';
import { DEFAULT_TIME_SCALE, type Timeline, type TimeScale } from './timeline';
import type { Trait } from './traits';

export const DOCUMENT_FORMAT = 'beautique';
export const DOCUMENT_FORMAT_VERSION = 1;

/** A configured use of a module. Partitions and the tree refer to instances by id. */
export interface ModelInstance {
  id: string;
  slot: Slot;
  /** Module id. */
  module: string;
  /** Display name; also the XML id prefix when several instances share a slot. */
  name: string;
  /** Explicitly set options. Options not present take the module's default. */
  options: OptionValues;
}

/**
 * What the codon-position classes of a partition share. BEAUti puts these the other way round, as
 * things to unlink; each is false (not shared: every class has its own) unless set.
 */
export interface CodonLinks {
  /** The parameters of the substitution model, other than the base frequencies. */
  substitution?: boolean;
  /** The base frequencies. */
  frequencies?: boolean;
  /** The parameters of the model of rate heterogeneity among sites. */
  heterogeneity?: boolean;
}

/** Carried by each of the partitions that a partition was split into by codon position. */
export interface CodonSplit {
  /** The id the partition had before it was split, and has again if the split is undone. The same for every class. */
  group: string;
  /** The name of the partition that was split. */
  name: string;
  /** The sites of the partition that was split; all the sites of the alignment when absent. */
  sites?: SiteRange[];
  link?: CodonLinks;
}

export interface Partition {
  id: string;
  /** Display name; empty in a template means "take the alignment's name". */
  name: string;
  /** Id of the alignment, or null in a template that is not yet bound to data. */
  alignment: string | null;
  /** The alignment columns in this partition; all of them when absent. */
  sites?: SiteRange[];
  /**
   * Set when this is one class of codon positions of a partition that was split by codon position.
   * The classes always have the same models as the first of them (its module and options are used
   * for all), each with a relative rate of its own, and share the parameters that `link` says.
   */
  codon?: CodonSplit;
  substitution: string;
  /** Optional: null means no among-site rate heterogeneity. */
  siteHeterogeneity: string | null;
  clock: string;
}

export interface TreeSpec {
  tree: string;
  startingTree: string;
  treePrior: string;
}

export interface ParameterOverride {
  value?: number | number[];
  prior?: PriorSpec;
}

export interface OperatorOverride {
  weight?: number;
  /**
   * Whether the weight is multiplied by the dimension of what the operator acts on. A weight given
   * without this is the whole weight, as it was before weights could be multiples.
   */
  perDimension?: boolean;
  /** The starting value of the attribute that BEAST adapts. */
  tuning?: number;
  /** Whether BEAST adapts it as the chain runs. */
  adapt?: boolean;
  /** The acceptance rate that adaptation aims for, for the operators that take one. */
  target?: number;
  /** The operator's other options that are not at their defaults. */
  options?: OptionValues;
  disabled?: boolean;
}

export interface McmcSettings {
  chainLength: number;
  logEvery: number;
  screenLogEvery: number;
  /** Whether the table of how the operators did is written to a file when the chain ends. */
  operatorAnalysis: boolean;
  /** Whether the state of the chain is saved when the chain ends. */
  checkpointFinal: boolean;
  /** Whether the state of the chain is saved as the chain runs, every `checkpointEvery` states. */
  checkpointRegularly: boolean;
  checkpointEvery: number;
  operatorStrategy: 'standard' | 'hmc';
}

export interface TemplateInfo {
  description?: string;
  /**
   * Paths of the settings to ask for when the template is applied. Settings
   * with a value in the document and not listed here are fixed; settings with
   * no value take the module default.
   */
  ask: string[];
}

export interface AnalysisDocument {
  format: typeof DOCUMENT_FORMAT;
  formatVersion: number;
  kind: 'project' | 'template';
  /** Analysis name: free text. The stem of the output file names is made from it (see `fileStemOf`). */
  name: string;
  /** The stem of the output file names, where it is not the one made from the name. */
  fileStem?: string;
  /** Who made the analysis, and what it is: free text, kept with the project. */
  authors?: string;
  description?: string;
  data: DataSection;
  /** Named subsets of the taxa that models and statistics refer to. */
  taxonSets?: TaxonSet[];
  /**
   * How times are given in the timelines and in the dates of the taxa in the
   * BEAST file; calendar dates when absent.
   */
  timeScale?: TimeScale;
  /**
   * A date, as yyyy-MM-dd or a decimal year, that stands as the present in place of the date of the
   * most recent sample: ages and the epochs of timelines are counted back from it.
   */
  timeOrigin?: string;
  /** Named divisions of time into epochs that models refer to. */
  timelines?: Timeline[];
  /** Per-taxon values analysed with a trait model. */
  traits?: Trait[];
  partitions: Partition[];
  tree: TreeSpec;
  components: ModelInstance[];
  /** Overrides keyed by `<instance id>/<parameter name>` (see `ResolvedParameter.key`). */
  parameters: Record<string, ParameterOverride>;
  /** Overrides keyed by `<instance id>/<operator key>` (see `ResolvedOperator.key`). */
  operators: Record<string, OperatorOverride>;
  mcmc: Partial<McmcSettings>;
  template?: TemplateInfo;
}

export const mcmcSchema: OptionsSchema = {
  chainLength: {
    type: 'integer',
    label: 'Chain length',
    help: 'Number of MCMC states to run.',
    default: 10_000_000,
    min: 1,
    units: 'states',
    grouped: true,
  },
  logEvery: {
    type: 'integer',
    label: 'Log parameters and trees every',
    help: 'How often, in states of the chain, the parameters are written to the log file and the tree to the trees file. States that are close together are nearly the same, so logging more often adds little: an interval that gives about 10,000 samples over the chain is a common choice.',
    default: 1000,
    min: 1,
    units: 'states',
    grouped: true,
  },
  screenLogEvery: {
    type: 'integer',
    label: 'Echo to screen every',
    help: 'How often, in states of the chain, BEAST writes a line to the screen as it runs: the joint probability, the prior, the likelihood and some of the parameters, with how fast the chain is running. It is for watching the run, and makes no difference to the files.',
    default: 1000,
    min: 1,
    units: 'states',
    grouped: true,
  },
  operatorAnalysis: {
    type: 'boolean',
    label: 'Write the operator analysis to a file',
    help: 'A table of how often each operator was tried and accepted, and of how it was tuned. BEAST writes it when the chain ends.',
    default: true,
  },
  checkpointFinal: {
    type: 'boolean',
    label: 'Save a checkpoint at the end of the chain',
    help: 'A checkpoint is the state of the chain in a file. BEAST carries on from one with its "-load_state" option: to run the chain for longer, or to resume one that was stopped.',
    default: true,
  },
  checkpointRegularly: {
    type: 'boolean',
    label: 'Save a checkpoint as the chain runs',
    help: 'Each checkpoint replaces the one before it, so a chain that is stopped can be resumed from the last one.',
    default: true,
  },
  checkpointEvery: {
    type: 'integer',
    label: 'Save a checkpoint every',
    help: 'How often, in states of the chain, the checkpoint is saved. It is the most of a run that is lost when the chain is stopped.',
    default: 1_000_000,
    min: 1,
    units: 'states',
    grouped: true,
    visibleWhen: { field: 'checkpointRegularly', equals: true },
  },
  operatorStrategy: {
    type: 'choice',
    label: 'Operators',
    help: 'Gradient-based (HMC) operators are used only by models that provide them.',
    default: 'standard',
    choices: [
      { value: 'standard', label: 'Standard' },
      { value: 'hmc', label: 'HMC where available' },
    ],
  },
};

export function findInstance(doc: AnalysisDocument, id: string | null): ModelInstance | undefined {
  return id === null ? undefined : doc.components.find((c) => c.id === id);
}

export function timeScaleOf(doc: AnalysisDocument): TimeScale {
  return doc.timeScale ?? DEFAULT_TIME_SCALE;
}

/** The shared objects of a document that reference fields may point to. */
export function schemaRefs(doc: AnalysisDocument): SchemaRefs {
  return {
    taxonSets: (doc.taxonSets ?? []).map(({ id, name }) => ({ id, name })),
    timelines: (doc.timelines ?? []).map(({ id, name }) => ({ id, name })),
  };
}

/** Check that a parsed JSON value looks like a document this version can read. */
/**
 * A name as the stem of a file name that is safe anywhere: white space becomes an underscore, as does
 * anything that is not a letter, a digit, a full stop, a hyphen or an underscore (slashes, quotes, brackets
 * and the other characters a shell or a file system gives a meaning to). It does not start with a full
 * stop or a hyphen, which would hide the file or make it look like an option.
 */
export function safeFileStem(name: string): string {
  return name
    .trim()
    .replace(/[^\p{L}\p{N}._-]+/gu, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^[._-]+|_+$/g, '');
}

/** The stem of the names of the files of an analysis: the one given, or the one made from its name. */
export function fileStemOf(doc: Pick<AnalysisDocument, 'name' | 'fileStem'>): string {
  return safeFileStem(doc.fileStem ?? '') || safeFileStem(doc.name) || 'analysis';
}

/** Whether BEAST is to save checkpoints of the chain at all. */
export function savesCheckpoints(mcmc: Pick<McmcSettings, 'checkpointFinal' | 'checkpointRegularly'>): boolean {
  return mcmc.checkpointFinal || mcmc.checkpointRegularly;
}

/**
 * The names of the files that BEAST writes for every analysis: the log, the trees and, where they are
 * asked for, the operator analysis and the checkpoint. Models may add files of their own.
 */
export function outputFileNames(doc: Pick<AnalysisDocument, 'name' | 'fileStem' | 'mcmc'>): string[] {
  const stem = fileStemOf(doc);
  const mcmc = resolveOptions(mcmcSchema, doc.mcmc) as unknown as McmcSettings;
  return [`${stem}.log`, `${stem}.trees`, ...(mcmc.operatorAnalysis ? [`${stem}.ops`] : []), ...(savesCheckpoints(mcmc) ? [`${stem}.chkpt`] : [])];
}

export function assertDocument(value: unknown): asserts value is AnalysisDocument {
  const doc = value as Partial<AnalysisDocument> | null;
  if (!doc || typeof doc !== 'object' || doc.format !== DOCUMENT_FORMAT) {
    throw new LocalisedError(msg('document.notOne'));
  }
  if (typeof doc.formatVersion !== 'number' || doc.formatVersion > DOCUMENT_FORMAT_VERSION) {
    throw new LocalisedError(msg('document.newer', { version: doc.formatVersion, supported: DOCUMENT_FORMAT_VERSION }));
  }
  if (!Array.isArray(doc.partitions) || !Array.isArray(doc.components) || !doc.tree || !doc.data) {
    throw new LocalisedError(msg('document.incomplete'));
  }
}

/**
 * Attach alignments to a document (see `attachAlignment` for how partitions
 * are made). Dates set to `auto` are detected from the taxon labels. Returns
 * a new document.
 */
export function bindData(doc: AnalysisDocument, alignments: AlignmentData[]): AnalysisDocument {
  const bound: AnalysisDocument = structuredClone({ ...doc, data: { ...doc.data, alignments: [] } });
  bound.kind = 'project';
  for (const alignment of alignments) attachAlignment(bound, alignment);
  bound.data.alignments = alignments;
  if (bound.data.dates.mode === 'auto') {
    bound.data.dates = detectDateSpec(alignments.flatMap((a) => a.sequences.map((s) => s.label)));
  }
  return bound;
}
