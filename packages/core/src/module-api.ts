/**
 * The module API. A module is a plain object (see `defineModule`) that
 * describes one model or feature: its options, the parameters it introduces
 * with their default priors, the operators on them, and the XML it contributes.
 *
 * A module receives everything it needs through its context, so a module built
 * outside this repository needs no imports and can be loaded at runtime.
 */

import { msg, Msg, type Catalog, type Params } from './i18n';
import type { PredictorColumn } from './predictors';
import type { OptionsSchema, OptionValues } from './schema';
import type { TaxonSetInfo } from './taxonsets';
import type { ResolvedTimeline } from './timeline';
import type { TraitInfo, TraitType } from './traits';
import type { AttrValue, XmlChild, XmlComment, XmlElement, XmlNode } from './xml';

export const MODULE_API_VERSION = 1;

/** Where a module plugs in. Each slot has a scope: partition, tree or global. */
export const SLOTS = [
  'substitution',
  'siteHeterogeneity',
  'clock',
  'tree',
  'startingTree',
  'treePrior',
  'trait',
] as const;
export type Slot = (typeof SLOTS)[number];

/** The English names of the slots. `slotLabel` gives a name that can be translated. */
export const SLOT_LABELS: Record<Slot, string> = {
  substitution: 'Substitution model',
  siteHeterogeneity: 'Among-site rate heterogeneity',
  clock: 'Molecular clock',
  tree: 'Tree',
  startingTree: 'Starting tree',
  treePrior: 'Tree prior',
  trait: 'Trait model',
};

/** The name of a slot, as a message. */
export const slotLabel = (slot: Slot): Msg => msg(`slot.${slot}`);

/**
 * Named places in the XML that modules contribute to. The first group are
 * top-level blocks, listed in output order; the second group are nested inside
 * blocks that the pipeline builds.
 */
export const TOP_LEVEL_SECTIONS = [
  /** Data types and patterns for trait data. */
  'dataType',
  'treePriorModel',
  'startingTree',
  'treeModel',
  'treeStatistics',
  'treePrior',
  'clock',
  'substitutionModel',
] as const;

/** Top-level blocks written after the tree likelihoods of the sequence data (trait models and their likelihoods). */
export const LATE_SECTIONS = ['traitModel'] as const;

export const NESTED_SECTIONS = [
  /** Children of the `<siteModel>` (or the element named by the module's `siteModel`) this module belongs to (site heterogeneity modules). */
  'siteModel',
  /** Extra entries in `<prior>`, after the parameter priors (e.g. a coalescent likelihood). */
  'prior',
  /** Extra entries in `<likelihood>`. */
  'likelihood',
  /** `<column>` elements for the screen log. */
  'screenLog',
  /** Entries in the file log, written after this module's parameters. */
  'fileLog',
  /** Likelihood entries written at the end of the file log. */
  'fileLogLikelihoods',
  /** Entries in the tree log. */
  'treeLog',
] as const;

export type Section =
  | (typeof TOP_LEVEL_SECTIONS)[number]
  | (typeof LATE_SECTIONS)[number]
  | (typeof NESTED_SECTIONS)[number];
/** What `generate` returns: for each section, the nodes to add. Nested arrays are flattened and falsy values dropped. */
export type Contributions = Partial<Record<Section, XmlChild[]>>;

export type PriorSpec =
  | { type: 'logNormal'; mu: number; sigma: number; offset?: number }
  | { type: 'normal'; mean: number; stdev: number }
  | { type: 'gamma'; shape: number; scale: number; offset?: number }
  | { type: 'exponential'; mean: number; offset?: number }
  | { type: 'laplace'; mean: number; scale: number }
  | { type: 'uniform'; lower: number; upper: number }
  | { type: 'dirichlet'; alpha: number; sumsTo: number }
  /** The CTMC rate reference prior (Ferreira & Suchard 2008), conditioned on the tree. */
  | { type: 'ctmcScale' }
  | { type: 'oneOnX' };

export interface ParameterDecl {
  /** Local name; the pipeline adds the instance prefix to form the XML id. */
  name: string;
  /** What the parameter is, for the Priors step: text, or a message from `ctx.msg` so that it can be translated. */
  description?: string | Msg;
  /** Initial value. Omit for parameters whose values come from elsewhere (e.g. node heights). */
  value?: number | number[];
  dimension?: number;
  lower?: number;
  upper?: number;
  /** Default prior. Omit for parameters that have none (fixed values, tree heights). */
  prior?: PriorSpec;
  /**
   * The kinds of prior the user may choose between, when not every kind that fits the bounds makes sense.
   * The default is always offered. See `suitablePriors`.
   */
  priors?: PriorSpec['type'][];
  /** Write to the file log (default true). */
  log?: boolean;
  /** Show as a column in the screen log (default false). */
  screen?: boolean;
}

/** The acceptance rate that BEAST adapts an operator towards when its XML does not say. */
export const DEFAULT_TARGET_ACCEPTANCE = 0.234;

export interface OperatorDecl {
  /** Local key, unique within the module; used for user overrides of weight and tuning. */
  key: string;
  label?: string;
  /** XML element name of the operator. */
  element: string;
  /** How often the operator is used, relative to the others; for each of `dimension` when `weightPerDimension` is set. */
  weight: number;
  /**
   * How many things the operator moves among, when it is not the number of values of the parameters
   * its XML refers to (which is worked out): the tips of the tree for a tree move, say. `of` names
   * them, in the plural ("tips"). The user may give the weight as a multiple of this.
   */
  dimension?: { size: number; of?: string | Msg };
  /** Set when `weight` is to be multiplied by the dimension unless the user says otherwise. */
  weightPerDimension?: boolean;
  /**
   * The attribute that BEAST adapts as the chain runs, if the operator has one, and its starting value.
   * `adapt: false` starts with adaptation off. `target` is given for an operator whose XML takes a
   * target acceptance rate: the name of that attribute and the rate BEAST aims for without it.
   * Any other operator adapts towards `DEFAULT_TARGET_ACCEPTANCE`, which the file cannot change.
   */
  tuning?: { name: string; value: number; adapt?: boolean; target?: { name: string; value: number } };
  /**
   * Other settings the user may change in the Operators step. Each is written as the attribute of
   * its name, in place of one of that name in `attrs`. A translation has the keys
   * `operators.<key>.options.<name>.label` and so on.
   */
  options?: OptionsSchema;
  attrs?: Record<string, AttrValue>;
  /** The operator's child elements. Nested arrays are flattened and falsy values dropped. */
  children: XmlChild[];
}

export interface Issue {
  severity: 'error' | 'warning';
  /** What is wrong, in English. */
  message: string;
  /** The same as a message that can be translated; absent when the text was given only in English. */
  text?: Msg;
  /** Setting path the issue relates to, when there is one. */
  path?: string;
}

/** An issue as a module reports it: its message is text, or a message from `ctx.msg` so that it can be translated. */
export interface ModuleIssue {
  severity: 'error' | 'warning';
  message: string | Msg;
  path?: string;
}

/** Make an issue from a message or from English text. */
export function issue(severity: Issue['severity'], text: Msg | string, path?: string): Issue {
  return text instanceof Msg ? { severity, message: text.toString(), text, path } : { severity, message: text, path };
}

/** The text of an issue for a translator: its message when it has one, otherwise its English. */
export const issueText = (found: Issue): Msg | string => found.text ?? found.message;

/**
 * A module's translations: for each language, the text of its strings by key.
 * The keys follow the definition: `label`, `description`, `guide`, `options.<name>.label`,
 * `options.<name>.help`, `options.<name>.guide`, `options.<name>.units`, `options.<name>.choices.<value>`,
 * `options.<name>.choices.<value>.help`, and `messages.<name>` for the messages it makes with `ctx.msg`.
 */
export type ModuleTranslations = Record<string, Catalog>;

/** The key of a string of a module, among all the keys a translator knows. */
export const moduleKey = (moduleId: string, key: string): string => `module:${moduleId}:${key}`;

/** A string of a module as a message: translated when the module, or a translation file, has it in the language. */
export function moduleText(module: { id: string }, key: string, english: string, params?: Params): Msg {
  return new Msg(moduleKey(module.id, key), params, english);
}

export interface DataSummary {
  /** Number of taxa. */
  ntax: number;
  /** True when every tip has a sampling date. */
  hasDates: boolean;
  /** Range of tip dates in decimal years, when dated. */
  dateRange?: { min: number; max: number };
}

export interface ModuleContext {
  apiVersion: number;
  /** This module's options with defaults filled in. */
  options: OptionValues;
  /** Display name of this instance. */
  instanceName: string;
  /** Id prefix for this instance: empty when it is the only one in its slot. */
  prefix: string;
  data: DataSummary;
  /**
   * For a module in the `trait` slot: the trait it analyses. Each taxon carries
   * the value as `<attr name=trait.name>`, and `prefix` is the trait's name and a dot.
   */
  trait?: TraitInfo;
  /** The taxon sets of the analysis. Each is written as `<taxa id=name>` before any module's XML. */
  taxonSets: TaxonSetInfo[];
  /** The taxon set an option of type `taxonSetRef` refers to. Throws if there is none with that id. */
  taxonSet(id: unknown): TaxonSetInfo;
  /**
   * The timeline an option of type `timelineRef` refers to, with its transition
   * times worked out. Throws if there is none with that id or it is not valid.
   */
  timeline(id: unknown): ResolvedTimeline;
  /**
   * For a module in the `trait` slot: the predictors that an option of type `predictors` holds, as the
   * columns of the design matrix of a GLM of the rates between the states of the trait. There is a
   * column for each predictor that is in the model (two for one with a value for each state, used for
   * the origin and for the destination), with a value for each rate in BEAST's order: for states
   * 0…k-1 in the order of `trait.states`, the rates from i to j with i < j row by row, then those from
   * j to i. The values are transformed as the predictor says (logarithm, standardized). A predictor
   * with something wrong with it has no column: the problem is reported for the option.
   */
  predictors(value: unknown): PredictorColumn[];
  operatorStrategy: 'standard' | 'hmc';
  /**
   * A message of this module that can be translated: `name` is its key under
   * `messages.` in the module's `translations`, `english` its text in English
   * (a pattern, see `i18n.ts`) and `params` the values that go in it. Use it
   * for the messages of issues and the descriptions of parameters. In a
   * template literal it reads as English, as it must in a comment of the BEAST file.
   */
  msg(name: string, english: string, params?: Params): Msg;
  /** The setting path of one of this module's options, for use in `Issue.path`. */
  optionPath(name: string): string;
  /** Prefix a local name to form an XML id. */
  id(local: string): string;
  /** The defining `<parameter id=...>` element of a declared parameter. Use once. */
  param(name: string): XmlElement;
  /** A `<parameter idref=...>` reference to a declared parameter. */
  paramRef(name: string): XmlElement;
  /**
   * A reference to the prior of a declared parameter, for gradients. The prior
   * is then written with the id `<parameter id>.prior` before the operators.
   */
  priorRef(name: string): XmlElement;
  /**
   * A reference element published by another module (see `ModuleDefinition.refs`),
   * e.g. `ctx.ref('treeModel')`. Throws if no module in use provides it.
   */
  ref(name: string): XmlElement;
  /**
   * A value published by another module (see `ModuleDefinition.facts`), or
   * undefined when no module in use provides it. Not available inside `facts`.
   */
  fact(name: string): FactValue | undefined;
  /** XML builders, so runtime-loaded modules need no imports. */
  xml: {
    el(name: string, attrs?: Record<string, AttrValue>, children?: XmlChild[]): XmlElement;
    ref(name: string, id: string): XmlElement;
    comment(text: string): XmlComment;
  };
}

export type FactValue = number | string | boolean;

/** A paper, book or page that a model is from, for the list of references in the Guide. */
export interface Reference {
  /** The citation in full, as it would be in a list of references. */
  text: string;
  /** Its DOI (`10.1093/molbev/mss265`, with no `https://doi.org/` before it), which the citation is then a link to. */
  doi?: string;
  /** Where it is to be found, when it has no DOI. */
  url?: string;
}

export interface ModuleDefinition {
  apiVersion: number;
  /** Unique id, conventionally `<slot>.<name>`. */
  id: string;
  slot: Slot;
  label: string;
  /** What the model is, in a sentence or two. */
  description?: string;
  /**
   * About the model, for the Guide, shown after `description`: what it assumes, what its parameters are and
   * when to use it. Markdown, which may have mathematics (`$…$`, and `$$…$$` on lines of its own) and links.
   * See "Guide text" in docs/writing-modules.md.
   */
  guide?: string;
  /** What to cite for the model, listed in the Guide after its text. */
  references?: Reference[];
  /** What to cite, in one line. `references` says the same with a link to each paper, and is used when both are given. */
  citation?: string;
  /** Earliest BEAST X version that can run this module's XML. */
  minBeast?: string;
  /** For a module in the `trait` slot: the type of trait it analyses. */
  traitType?: TraitType;
  /**
   * Where the module comes among those of its slot wherever they are listed to choose from: lower first.
   * Modules without come after those with, in the order they were loaded.
   */
  order?: number;
  /** True when the module provides gradient-based operators for the `hmc` strategy. */
  supportsHmc?: boolean;
  options?: OptionsSchema;
  /**
   * The name of one of the module's `choice` options whose choices are models in their own right. Where
   * a model is chosen for the slot, the module is then listed once for each choice, by the label of the
   * choice and not its own, and the option is not asked for again among the settings of the model. It
   * stays an option like any other in a project or template file and for `--set` on the command line.
   */
  variants?: string;
  /**
   * For a module in the `trait` slot that analyses a continuous trait: the values the trait is to have
   * with these options, in order, when the model is of a set number of them (a latitude and a longitude).
   * Each has its name in English, and a key by which the name is translated (`values.<key>` among the
   * module's translations). Not defined, or giving nothing, the trait has as many values as it is given.
   */
  traitValues?(options: OptionValues): { key: string; label: string }[] | undefined;
  parameters?(ctx: ModuleContext): ParameterDecl[];
  operators?(ctx: ModuleContext): OperatorDecl[];
  /**
   * Reference elements other modules may need, by well-known name. Names in use:
   * `treeModel`, `allInternalNodeHeights`, `startingTree`, `branchRates`, `substitutionModel`.
   */
  refs?(ctx: ModuleContext): Record<string, XmlElement>;
  /**
   * Plain values other modules may need, by well-known name. Names in use:
   * `startingRootHeight`: the height the root of the starting tree should have,
   * in years. Tree priors with a time of origin publish it so that the tree
   * starts below the origin; starting tree modules should honour it.
   * `usePreOrder`: published as true by a clock model whose operators need
   * gradients of the sequence likelihood; it applies to that clock's own tree
   * likelihood, whose id is `ctx.id('treeLikelihood')`.
   */
  facts?(ctx: ModuleContext): Record<string, FactValue>;
  /**
   * For a module in the `siteHeterogeneity` slot whose model is not a child of `<siteModel>` but a
   * site model element of its own: the name of that element and its attributes. The element is given
   * the id of the site model, the substitution model and the relative rate as `<siteModel>` is, and
   * then this module's `siteModel` contribution. Without this, the element is `<siteModel>`.
   */
  siteModel?(ctx: ModuleContext): { element: string; attrs?: Record<string, AttrValue> };
  generate(ctx: ModuleContext): Contributions;
  /** Checks beyond what the options schema expresses. */
  validate?(ctx: ModuleContext): ModuleIssue[];
  /** The module's text in other languages. Optional: what is not translated is shown in English. */
  translations?: ModuleTranslations;
}

/** Identity helper that gives module authors type checking and completion. */
export function defineModule(definition: ModuleDefinition): ModuleDefinition {
  return definition;
}
