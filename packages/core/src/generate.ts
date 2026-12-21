/**
 * The generation pipeline: resolves a document against the module registry,
 * collects each module's parameters, operators and XML contributions, and
 * assembles the BEAST XML in canonical block order.
 */

import { errorText, LocalisedError, Msg, msg, type Translator } from './i18n';
import { optionLabel } from './localise';
import { countSites, deriveTaxa, taxonKey, type SiteRange, type Taxon } from './data';
import {
  fileStemOf,
  findInstance,
  mcmcSchema,
  savesCheckpoints,
  schemaRefs,
  type AnalysisDocument,
  type McmcSettings,
  type Partition,
  timeScaleOf,
} from './document';
import {
  LATE_SECTIONS,
  MODULE_API_VERSION,
  TOP_LEVEL_SECTIONS,
  issue,
  DEFAULT_TARGET_ACCEPTANCE,
  moduleKey,
  moduleText,
  type DataSummary,
  type FactValue,
  type Issue,
  type ModuleContext,
  type ModuleDefinition,
  type OperatorDecl,
  type ParameterDecl,
  type PriorSpec,
  type Section,
  type Slot,
} from './module-api';
import { codonFollowers } from './partitions';
import { resolvePredictors } from './predictors';
import { parameterDimension, priorElement, priorElementName, validatePrior } from './priors';
import type { ModuleRegistry } from './registry';
import { isVisible, resolveOptions,
  schemaForTips, validateOptions, type FieldSchema, type OptionValues } from './schema';
import { nameProblem, nestTaxonSets, subject, type TaxonSetInfo } from './taxonsets';
import {
  epochsForm,
  originDateAttributes,
  parseOrigin,
  resolveTimeline,
  roundTime,
  taxonDateAttributes,
  TIME_SCALES,
  type TimelineResolution,
  type TimeOrigin,
} from './timeline';
import { resolveTrait, type ResolvedTrait } from './traits';
import {
  type AttrValue, comment, el, formatNumbers, listing, nodes, ref, serialize, type SerializeOptions, type XmlElement,
  type XmlListingPart, type XmlNode } from './xml';

export const BEAUTIQUE_VERSION = '0.6.0';
/** The BEAST X version written to the `<beast version>` attribute. */
export const BEAST_XML_VERSION = '10.7.0';

export interface ResolvedParameter {
  /** XML id. */
  id: string;
  /** Stable key for user overrides: `<owner>/<declared name>`. */
  key: string;
  /** Id of the model instance that declared it. */
  owner: string;
  /** Label of the model that declared it, in English. */
  ownerLabel: string;
  /** The same as text that can be translated. */
  ownerText: Msg | string;
  /**
   * What the parameter is, as text that can be translated. A description that a
   * module gives as plain text has the key `parameters.<name>` in its translations.
   */
  description?: Msg | string;
  decl: ParameterDecl;
  value?: number | number[];
  prior?: PriorSpec;
  /** Set when a module needs to refer to the prior, which is then written with this id before the operators. */
  priorId?: string;
}

export interface ResolvedOperator {
  /** Stable key for user overrides: `<owner>/<declared key>`. */
  key: string;
  owner: string;
  ownerLabel: string;
  ownerText: Msg | string;
  /** What the operator is and what it acts on. */
  label: string;
  decl: OperatorDecl;
  /** The weight written to the file: the weight given, times the dimension when it is a multiple of it. */
  weight: number;
  /** The weight as the user or the module gives it. */
  weightGiven: number;
  /** Whether the weight given is for each of `dimension`. */
  perDimension: boolean;
  /** How many things the operator moves among, and what they are, when there are more than one. */
  dimension?: { size: number; of?: string | Msg };
  tuning?: number;
  /** For an operator with a tuning value: whether BEAST adapts it as the chain runs. */
  adapt?: boolean;
  /** For an operator with a tuning value: the acceptance rate that adaptation aims for. It can be changed only where `decl.tuning.target` is given. */
  target?: number;
  /** The values of the operator's other options, with defaults filled in. */
  options?: OptionValues;
  /** What the keys of the translations of those options start with. */
  optionsPrefix?: string;
  disabled: boolean;
}

/** How a BEAST file is laid out. */
const FILE_LAYOUT: SerializeOptions = { spaceTopLevel: true };

export interface GenerateOptions {
  /** Replace sequence data with a short marker (for on-screen previews). */
  elideSequences?: boolean;
}

/** A BEAST file as its elements: `listFile` makes a listing of it that folds. */
export interface XmlFile {
  /** The lines before the root element. */
  head: string;
  root: XmlElement;
}

export interface GenerateResult {
  /** The XML, present only when there are no errors. */
  xml?: string;
  /** The same file as its elements. Present when `xml` is. */
  file?: XmlFile;
  issues: Issue[];
  /** The taxa of the analysis. */
  taxa: Taxon[];
  /** The taxa in the data that are left out of the analysis. */
  excluded: Taxon[];
  parameters: ResolvedParameter[];
  operators: ResolvedOperator[];
}

interface Entry {
  /** Parameters that are another model's: those shared between classes of codon positions. By declared name. */
  shared?: Map<string, ResolvedParameter>;
  /** Instance id, or a synthetic id for blocks the pipeline itself adds. */
  owner: string;
  /** The model's name in English, and as text that can be translated. */
  label: string;
  text: Msg | string;
  slot: Slot | 'relativeRates' | 'taxonSets';
  prefix: string;
  module?: ModuleDefinition;
  ctx?: ModuleContext;
  params: ResolvedParameter[];
  operators: ResolvedOperator[];
  contributions: Partial<Record<Section, XmlNode[]>>;
  facts?: Record<string, FactValue>;
}

interface SiteModel {
  id: string;
  substitution: string;
  heterogeneity: string | null;
  /** Prefix of the substitution model, shared by the site model's own ids. */
  prefix: string;
  /** Number of alignment columns across the partitions that use it. */
  sites: number;
  clocks: Set<string>;
  /** Children the pipeline adds (the relative rate). */
  extra: XmlNode[];
}

/** Order in which instances contribute priors, operators and log entries. */
const ENTRY_ORDER: Entry['slot'][] = [
  'substitution',
  'siteHeterogeneity',
  'relativeRates',
  'clock',
  'tree',
  'taxonSets',
  'startingTree',
  'treePrior',
  'trait',
];

/**
 * A comment for the top of the file that says what the analysis is: its name, its authors and its
 * description, those of them that are given. Nothing when none is.
 */
function aboutComment(doc: AnalysisDocument): string {
  // a comment cannot have two hyphens together; its last line is followed by a new line, so may end with one
  const safe = (value: string): string => value.trim().replace(/-(?=-)/g, '- ');
  const lines = (
    [
      ['Analysis', doc.name === 'analysis' ? '' : doc.name],
      ['Authors', doc.authors ?? ''],
      ['Description', doc.description ?? ''],
    ] as const
  )
    .map(([label, value]) => [label, safe(value)] as const)
    .filter(([, value]) => value !== '')
    // the lines of a description after the first are set in under it
    .map(([label, value]) => `  ${label}: ${value.split(/\r?\n/).map((line) => line.trimEnd()).join('\n    ')}`);
  return lines.length === 0 ? '' : `<!--\n${lines.join('\n')}\n-->\n`;
}

function safeId(name: string): string {
  return name.trim().replace(/\s+/g, '_');
}

function describeOperator(decl: OperatorDecl, owner: Entry): string {
  if (decl.label) return decl.label;
  const target = decl.key.replace(/\.[^.]+$/, '');
  return `${decl.element.replace(/Operator$/, '')}(${owner.prefix}${target})`;
}

function patternsElement(id: string | undefined, range: SiteRange, alignment: string): XmlElement {
  return el('patterns', { id, from: range.from ?? 1, to: range.to, every: range.every, strip: false }, [
    ref('alignment', alignment),
  ]);
}

export function generate(doc: AnalysisDocument, registry: ModuleRegistry, options: GenerateOptions = {}): GenerateResult {
  const result = assemble(doc, registry, options);
  // The same problem can be found from two sides (two things with one name); report it once.
  const seen = new Set<string>();
  result.issues = result.issues.filter((issue) => {
    const key = `${issue.severity}|${issue.path ?? ''}|${issue.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return result;
}

function assemble(doc: AnalysisDocument, registry: ModuleRegistry, options: GenerateOptions): GenerateResult {
  const issues: Issue[] = [];
  const error = (text: Msg | string, path?: string): void => {
    issues.push(issue('error', text, path));
  };
  const warning = (text: Msg, path?: string): void => {
    issues.push(issue('warning', text, path));
  };

  // ---- data -------------------------------------------------------------
  const derived = deriveTaxa(doc.data);
  issues.push(...derived.issues);
  const taxa = derived.taxa;
  const result: GenerateResult = { issues, taxa, excluded: derived.excluded, parameters: [], operators: [] };

  const hasData = doc.data.alignments.length > 0;
  if (!hasData) error(msg('data.none'));
  else if (taxa.length < 2 && derived.excluded.length > 0) {
    error(msg('data.fewTaxa', { left: taxa.length, total: taxa.length + derived.excluded.length }));
  }

  const dated = taxa.length > 0 && taxa.every((t) => t.date !== undefined);
  const data: DataSummary = { ntax: taxa.length, hasDates: dated };
  if (dated) {
    const dates = taxa.map((t) => t.date as number);
    data.dateRange = { min: Math.min(...dates), max: Math.max(...dates) };
  }

  // ---- taxon sets and timelines ---------------------------------------------
  const taxaByKey = new Map(taxa.map((t) => [t.key, t]));
  const taxonSets = doc.taxonSets ?? [];
  const setMembers = new Map<string, Taxon[]>();
  for (const set of taxonSets) {
    const problem = nameProblem(set.name, taxonSets.filter((s) => s !== set).map((s) => s.name), subject('taxonSet', set.name));
    if (problem) error(problem, 'taxonSets');
    if (!hasData) continue;
    const members = [...new Set(set.taxa)].flatMap((key) => taxaByKey.get(key) ?? []);
    setMembers.set(set.id, members);
    // taxa of the set that are excluded from the analysis are left out of it without comment
    const excludedKeys = new Set(derived.excluded.map((t) => t.key));
    const unknown = [...new Set(set.taxa)].filter((key) => !excludedKeys.has(key)).length - members.length;
    if (unknown > 0) {
      warning(msg('taxonSet.unknownTaxa', { name: set.name, n: unknown }), 'taxonSets');
    }
    if (members.length === 0) error(msg('taxonSet.empty', { name: set.name }), 'taxonSets');
    else if (set.monophyletic && members.length < 2) {
      error(msg('taxonSet.cladeSize', { name: set.name }), 'taxonSets');
    }
  }
  const clades = taxonSets.filter((s) => s.monophyletic && (setMembers.get(s.id)?.length ?? 0) >= 2);
  const nesting = nestTaxonSets(clades.map((s) => ({ id: s.id, taxa: (setMembers.get(s.id) ?? []).map((t) => t.key) })));
  for (const [a, b] of nesting.conflicts) {
    const name = (id: string): string => taxonSets.find((s) => s.id === id)?.name ?? id;
    error(msg('taxonSet.conflict', { a: name(a), b: name(b) }), 'taxonSets');
  }
  const taxonSetInfo: TaxonSetInfo[] = taxonSets.map((set) => ({
    id: set.id,
    name: set.name,
    size: setMembers.get(set.id)?.length ?? 0,
    monophyletic: set.monophyletic === true,
    parent: nesting.parent.get(set.id) ?? null,
  }));

  // ---- traits ---------------------------------------------------------------
  const traits = doc.traits ?? [];
  const resolvedTraits = new Map<string, ResolvedTrait>();
  for (const trait of traits) {
    const others = [...traits.filter((t) => t !== trait).map((t) => t.name), ...taxonSets.map((s) => s.name)];
    const problem = nameProblem(trait.name, others, subject('trait', trait.name));
    if (problem) error(problem, 'traits');
    if (!hasData) continue;
    const resolved = resolveTrait(trait, doc.data, taxa);
    resolvedTraits.set(trait.id, resolved);
    for (const text of resolved.problems) error(text, 'traits');
    if (resolved.problems.length === 0 && resolved.missing > 0) {
      warning(msg('trait.missing', { name: trait.name, missing: resolved.missing, total: taxa.length }), 'traits');
    }
  }

  // ---- the origin of the time scale --------------------------------------------
  // A date that stands as the present. With dated tips it is used when it is not before the most recent of them. Where no
  // taxon has a date it is the date the tips are taken to have (`tipDate`), so that timelines can have transitions at dates.
  // It is not used with times before present, which are counted back from the most recent sample.
  let origin: TimeOrigin | undefined;
  let tipDate: TimeOrigin | undefined;
  const readOrigin = timeScaleOf(doc) === 'age' ? {} : parseOrigin(doc.timeOrigin, msg('subject.originDate'));
  if (readOrigin.problem) error(readOrigin.problem, 'dates');
  else if (readOrigin.origin && hasData) {
    if (taxa.every((t) => t.date === undefined)) {
      tipDate = readOrigin.origin;
    } else if (data.dateRange === undefined) {
      warning(msg('origin.unused'), 'dates');
    } else if (roundTime(readOrigin.origin.value) < roundTime(data.dateRange.max)) {
      error(msg('origin.early', { origin: (doc.timeOrigin as string).trim(), mostRecent: roundTime(data.dateRange.max) }), 'dates');
    } else {
      origin = readOrigin.origin;
    }
  }

  const timelineCache = new Map<string, TimelineResolution>();
  const timelineOf = (id: unknown): TimelineResolution => {
    const timeline = (doc.timelines ?? []).find((t) => t.id === id);
    if (!timeline) return { problems: [msg('timeline.choose')] };
    let resolution = timelineCache.get(timeline.id);
    if (!resolution) {
      resolution = resolveTimeline(timeline, data.dateRange?.max ?? tipDate?.value, origin?.value ?? tipDate?.value);
      timelineCache.set(timeline.id, resolution);
    }
    return resolution;
  };
  for (const timeline of doc.timelines ?? []) {
    const others = (doc.timelines ?? []).filter((t) => t !== timeline).map((t) => t.name);
    const problem = nameProblem(timeline.name, others, subject('timeline', timeline.name));
    if (problem) error(problem, 'timelines');
  }
  const timeScale = timeScaleOf(doc);
  if (!(timeScale in TIME_SCALES)) error(msg('timeline.scale', { scale: String(timeScale) }), 'timelines');
  const refs = schemaRefs(doc);

  const alignmentIds = new Map<string, string>();
  const nchar = new Map<string, number>();
  for (const alignment of doc.data.alignments) {
    alignmentIds.set(
      alignment.id,
      doc.data.alignments.length === 1 ? 'alignment' : `${safeId(alignment.name)}.alignment`,
    );
    nchar.set(alignment.id, alignment.sequences[0]?.sequence.length ?? 0);
  }
  if (new Set(alignmentIds.values()).size !== alignmentIds.size) error(msg('data.alignmentNames'));

  if (doc.partitions.length === 0) error(msg('partition.none'), 'partitions');
  const siteCount = (partition: Partition): number =>
    countSites(partition.sites, nchar.get(partition.alignment ?? '') ?? 0);
  for (const partition of doc.partitions) {
    if (!hasData) break;
    const length = nchar.get(partition.alignment ?? '');
    if (length === undefined) {
      error(msg('partition.unlinked', { name: partition.name }), 'partitions');
      continue;
    }
    for (const range of partition.sites ?? []) {
      const from = range.from ?? 1;
      const to = range.to ?? length;
      const every = range.every ?? 1;
      if (![from, to, every].every(Number.isInteger) || from < 1 || every < 1 || to < from || to > length) {
        error(msg('partition.range', { name: partition.name, length }), 'partitions');
      }
    }
    if (siteCount(partition) === 0) error(msg('partition.empty', { name: partition.name }), 'partitions');
  }
  const multiPartition = doc.partitions.length > 1;
  const patternsId = (partition: Partition): string =>
    multiPartition ? `${safeId(partition.name)}.patterns` : 'patterns';
  if (new Set(doc.partitions.map(patternsId)).size !== doc.partitions.length) {
    error('Partition names must be unique');
  }

  // ---- settings ---------------------------------------------------------
  const mcmc = resolveOptions(mcmcSchema, doc.mcmc) as unknown as McmcSettings;
  for (const issue of validateOptions(mcmcSchema, mcmc as unknown as OptionValues)) {
    error(issue.message, `mcmc.${issue.field}`);
  }
  const stem = fileStemOf(doc);

  // ---- model instances in use --------------------------------------------
  const wanted: { id: string; slot: Slot }[] = [];
  const want = (id: string | null, slot: Slot): void => {
    if (id !== null && !wanted.some((w) => w.id === id)) wanted.push({ id, slot });
  };
  for (const partition of doc.partitions) {
    want(partition.substitution, 'substitution');
    want(partition.siteHeterogeneity, 'siteHeterogeneity');
    want(partition.clock, 'clock');
  }
  want(doc.tree.tree, 'tree');
  want(doc.tree.startingTree, 'startingTree');
  want(doc.tree.treePrior, 'treePrior');
  for (const trait of traits) {
    if (trait.model === null) error(msg('trait.noModel', { name: trait.name }), 'traits');
    else if (wanted.some((w) => w.id === trait.model)) error(msg('trait.sharedModel', { name: trait.name }), 'traits');
    else want(trait.model, 'trait');
  }

  const published = new Map<string, { owner: string; element: XmlElement }[]>();
  const lookup = (name: string, owner?: string): XmlElement => {
    const providers = (published.get(name) ?? []).filter((p) => owner === undefined || p.owner === owner);
    if (providers.length === 0) throw new LocalisedError(msg('model.noProvider', { name }));
    if (providers.length > 1) throw new LocalisedError(msg('model.manyProviders', { name }));
    return providers[0].element;
  };

  const facts = new Map<string, FactValue>();

  // The models of the second and later classes of codon positions follow those of the first: they
  // have its module and options, and may share some of its parameters.
  const followers = codonFollowers(doc);

  /** The ids of the parameters that an operator's XML refers to. */
  const parameterRefs = (children: XmlNode[]): string[] =>
    children.flatMap((node) => {
      if (node.kind !== 'element') return [];
      const own = node.name === 'parameter' && typeof node.attrs.idref === 'string' ? [node.attrs.idref] : [];
      return [...own, ...parameterRefs(node.children)];
    });

  /** Apply user overrides to declared parameters and operators, and check the results. */
  const resolveParams = (entry: Entry, decls: ParameterDecl[]): void => {
    // a parameter shared with the model this one follows is that model's: it is not declared again
    const follows = followers.get(entry.owner);
    const leader = follows && entries.find((e) => e.owner === follows.leader);
    entry.shared = new Map();
    if (follows && leader) {
      for (const decl of decls) {
        const theirs = follows.shares(decl.name) ? leader.params.find((p) => p.decl.name === decl.name) : undefined;
        if (theirs) entry.shared.set(decl.name, theirs);
      }
      decls = decls.filter((decl) => !entry.shared?.has(decl.name));
    }
    entry.params = decls.map((decl) => {
      const key = `${entry.owner}/${decl.name}`;
      const override = doc.parameters[key] ?? {};
      const parameter: ResolvedParameter = {
        id: entry.prefix + decl.name,
        key,
        owner: entry.owner,
        ownerLabel: entry.label,
        ownerText: entry.text,
        description:
          typeof decl.description === 'string' && entry.module
            ? moduleText(entry.module, `parameters.${decl.name}`, decl.description)
            : decl.description,
        decl,
        value: override.value ?? decl.value,
        prior: decl.prior ? (override.prior ?? decl.prior) : undefined,
      };
      const path = `parameters.${key}`;
      const message = parameter.prior ? validatePrior(parameter.prior) : null;
      if (message) error(msg('parameter.prior', { parameter: parameter.id, problem: message }), path);
      for (const v of [parameter.value ?? []].flat()) {
        if (!Number.isFinite(v)) error(msg('parameter.initialNumber', { parameter: parameter.id }), path);
        else if ((decl.lower !== undefined && v < decl.lower) || (decl.upper !== undefined && v > decl.upper)) {
          error(msg('parameter.initialBounds', { parameter: parameter.id, value: v, lower: decl.lower ?? '-∞', upper: decl.upper ?? '∞' }), path);
        }
      }
      return parameter;
    });
  };
  const resolveOperators = (entry: Entry, decls: OperatorDecl[]): void => {
    // an operator on nothing but shared parameters is the business of the model whose parameters they are
    const shared = new Set([...(entry.shared?.values() ?? [])].map((p) => p.id));
    if (shared.size > 0) {
      decls = decls.filter((decl) => {
        const targets = parameterRefs(nodes(decl.children ?? []));
        return targets.length === 0 || targets.some((id) => !shared.has(id));
      });
    }
    entry.operators = decls.map((decl) => {
      const key = `${entry.owner}/${decl.key}`;
      const override = doc.operators[key] ?? {};
      // what the operator moves among: what the module says, or the values of the parameters it refers to
      let dimension = decl.dimension;
      if (!dimension) {
        const targets = new Set(parameterRefs(nodes(decl.children ?? [])));
        const own = [...entry.params, ...(entry.shared?.values() ?? [])].filter((p) => targets.has(p.id));
        const size = own.reduce((sum, p) => sum + parameterDimension(p.decl), 0);
        if (size > 1) dimension = { size };
      }
      if (dimension && !(Number.isFinite(dimension.size) && dimension.size > 0)) dimension = undefined;
      // a weight from before weights could be multiples is the whole weight
      const perDimension = dimension ? (override.perDimension ?? (override.weight === undefined && (decl.weightPerDimension ?? false))) : false;
      const weightGiven = override.weight ?? decl.weight;
      const optionsPrefix = entry.module ? moduleKey(entry.module.id, `operators.${decl.key}.`) : '';
      const operator: ResolvedOperator = {
        key,
        owner: entry.owner,
        ownerLabel: entry.label,
        ownerText: entry.text,
        label: describeOperator(decl, entry),
        decl,
        weight: perDimension && dimension ? Number((weightGiven * dimension.size).toPrecision(12)) : weightGiven,
        weightGiven,
        perDimension,
        dimension,
        tuning: decl.tuning ? (override.tuning ?? decl.tuning.value) : undefined,
        adapt: decl.tuning ? (override.adapt ?? decl.tuning.adapt ?? true) : undefined,
        target: decl.tuning ? (decl.tuning.target ? (override.target ?? decl.tuning.target.value) : DEFAULT_TARGET_ACCEPTANCE) : undefined,
        options: decl.options && resolveOptions(decl.options, override.options ?? {}),
        optionsPrefix,
        disabled: override.disabled ?? false,
      };
      const path = `operators.${key}`;
      if (!Number.isFinite(operator.weight) || operator.weight <= 0) {
        error(msg('operator.weight', { operator: operator.label }), path);
      }
      if (operator.tuning !== undefined && !Number.isFinite(operator.tuning)) {
        error(msg('operator.tuning', { operator: operator.label, tuning: decl.tuning?.name }), path);
      }
      if (operator.adapt && operator.target !== undefined && !(operator.target > 0 && operator.target < 1)) {
        error(msg('operator.target', { operator: operator.label }), path);
      }
      if (decl.options && operator.options) {
        for (const problem of validateOptions(decl.options, operator.options, undefined, (name, field) => optionLabel(optionsPrefix, name, field))) {
          error(msg('operator.option', { operator: operator.label, problem: problem.text }), path);
        }
      }
      return operator;
    });
  };

  const entries: Entry[] = [];
  for (const { id, slot } of wanted) {
    // A trait that could not be read has been reported; its model has nothing to work on.
    if (slot === 'trait' && hasData) {
      const owner = traits.find((t) => t.model === id);
      if (owner && (resolvedTraits.get(owner.id)?.problems.length ?? 1) > 0) continue;
    }
    const instance = findInstance(doc, id);
    if (!instance) {
      error(msg('model.undefined', { id }));
      continue;
    }
    // the model of a later class of codon positions is that of the first class: its module and options
    const source = findInstance(doc, followers.get(id)?.leader ?? null) ?? instance;
    const module = registry.get(source.module);
    if (!module) {
      error(msg('model.unavailable', { slot, module: source.module }));
      continue;
    }
    if (module.slot !== slot) {
      error(msg('model.wrongSlot', { model: moduleText(module, 'label', module.label), slot }));
      continue;
    }
    // A trait model's ids always start with the name of its trait.
    const trait = slot === 'trait' ? traits.find((t) => t.model === id) : undefined;
    const traitInfo = trait && resolvedTraits.get(trait.id);
    if (trait && module.traitType !== undefined && module.traitType !== trait.type) {
      error(msg('model.wrongTrait', { model: moduleText(module, 'label', module.label), type: msg(`trait.type.${trait.type}`), name: trait.name }), 'traits');
      continue;
    }
    const inSlot = wanted.filter((w) => w.slot === slot).length;
    const prefix = trait ? `${trait.name}.` : inSlot > 1 ? `${safeId(instance.name)}.` : '';
    const moduleLabel = moduleText(module, 'label', module.label);
    const qualifier = trait ? trait.name : inSlot > 1 ? instance.name : undefined;
    const text = qualifier === undefined ? moduleLabel : msg('owner.named', { model: moduleLabel, name: qualifier });
    const label = text.toString();
    // a default can depend on whether the tips are dated
    const schema = schemaForTips(module.options ?? {}, taxa.length === 0 || dated);
    const resolved = resolveOptions(schema, source.options);
    const labelOf = (key: string, field: FieldSchema): Msg => optionLabel(moduleKey(module.id, ''), key, field);
    for (const found of validateOptions(schema, resolved, refs, labelOf)) {
      // reported once, for the model the options belong to
      if (source === instance) error(msg('validation.inModel', { model: text, problem: found.text }), `models.${instance.id}.${found.field}`);
    }
    // the predictors of a trait model are checked against the states the trait has
    for (const [key, field] of Object.entries(module.options ?? {})) {
      if (field.type !== 'predictors' || !traitInfo || !isVisible(field, resolved)) continue;
      for (const problem of resolvePredictors(resolved[key], traitInfo.states).problems) {
        error(msg('validation.inModel', { model: text, problem: problem.text }), `models.${instance.id}.${key}`);
      }
    }

    const entry: Entry = { owner: instance.id, label, text, slot, prefix, module, params: [], operators: [], contributions: {} };
    const findParam = (name: string): ResolvedParameter => {
      const parameter = entry.shared?.get(name) ?? entry.params.find((p) => p.decl.name === name);
      if (!parameter) throw new Error(`parameter "${name}" is not declared by this module`);
      return parameter;
    };
    entry.ctx = {
      apiVersion: MODULE_API_VERSION,
      options: resolved,
      instanceName: instance.name,
      prefix,
      data,
      trait: traitInfo,
      taxonSets: taxonSetInfo,
      taxonSet: (setId) => {
        const set = taxonSetInfo.find((s) => s.id === setId);
        if (!set) throw new LocalisedError(msg('taxonSet.choose'));
        return set;
      },
      timeline: (timelineId) => {
        const resolution = timelineOf(timelineId);
        if (!resolution.timeline) {
          const name = (doc.timelines ?? []).find((t) => t.id === timelineId)?.name;
          // usually there is one problem; several are joined as they are in English
          const problems = resolution.problems.length === 1 ? resolution.problems[0] : resolution.problems.join('; ');
          throw new LocalisedError(name === undefined ? resolution.problems[0] : msg('timeline.of', { name, problems }));
        }
        return resolution.timeline;
      },
      predictors: (value) => resolvePredictors(value, traitInfo?.states ?? []).columns,
      operatorStrategy: mcmc.operatorStrategy,
      msg: (name, english, params) => moduleText(module, `messages.${name}`, english, params),
      optionPath: (name) => `models.${instance.id}.${name}`,
      id: (local) => prefix + local,
      param: (name) => {
        const p = findParam(name);
        // a shared parameter is defined by the model it belongs to, and referred to here
        if (entry.shared?.has(name)) return ref('parameter', p.id);
        return el('parameter', {
          id: p.id,
          dimension: p.decl.dimension,
          value: p.value === undefined ? undefined : formatNumbers(p.value),
          lower: p.decl.lower,
          upper: p.decl.upper,
        });
      },
      paramRef: (name) => ref('parameter', findParam(name).id),
      priorRef: (name) => {
        const p = findParam(name);
        if (!p.prior) throw new Error(`parameter "${name}" has no prior`);
        p.priorId = `${p.id}.prior`;
        return ref(priorElementName(p.prior), p.priorId);
      },
      ref: (name) => lookup(name),
      fact: (name) => facts.get(name),
      xml: { el, ref, comment },
    };
    entries.push(entry);
  }

  const prefixes = entries.filter((e) => e.prefix !== '').map((e) => `${e.slot}:${e.prefix}`);
  if (new Set(prefixes).size !== prefixes.length) error(msg('model.sameNames'));

  /** Run one module hook, turning a thrown error into an issue. */
  type Hook = 'facts' | 'parameters' | 'references' | 'validation' | 'xml' | 'operators' | 'siteModel';
  const run = <T>(entry: Entry, what: Hook, fn: (module: ModuleDefinition, ctx: ModuleContext) => T, fallback: T): T => {
    try {
      return fn(entry.module as ModuleDefinition, entry.ctx as ModuleContext);
    } catch (e) {
      error(msg('model.hook', { model: entry.text, what: msg(`model.hook.${what}`), error: errorText(e) }));
      return fallback;
    }
  };

  for (const entry of entries) {
    entry.facts = run(entry, 'facts', (m, ctx) => m.facts?.(ctx) ?? {}, {});
    for (const [name, value] of Object.entries(entry.facts)) if (!facts.has(name)) facts.set(name, value);
  }
  for (const entry of entries) {
    resolveParams(entry, run(entry, 'parameters', (m, ctx) => m.parameters?.(ctx) ?? [], []));
  }
  for (const entry of entries) {
    const refs = run(entry, 'references', (m, ctx) => m.refs?.(ctx) ?? {}, {});
    for (const [name, element] of Object.entries(refs)) {
      const list = published.get(name) ?? [];
      list.push({ owner: entry.owner, element });
      published.set(name, list);
    }
  }
  for (const entry of entries) {
    for (const found of run(entry, 'validation', (m, ctx) => m.validate?.(ctx) ?? [], [])) {
      issues.push(issue(found.severity, found.message, found.path));
    }
    const generated = run(entry, 'xml', (m, ctx) => m.generate(ctx), {});
    for (const [name, children] of Object.entries(generated)) entry.contributions[name as Section] = nodes(children);
    resolveOperators(entry, run(entry, 'operators', (m, ctx) => m.operators?.(ctx) ?? [], []));
  }

  // ---- taxon set statistics ---------------------------------------------------
  // Each set gets the time of its most recent common ancestor; clades are enforced in the prior.
  if (taxonSetInfo.some((s) => s.size > 0)) {
    try {
      const tree = lookup('treeModel');
      const contributions: Record<'treeStatistics' | 'prior' | 'fileLog', XmlNode[]> = {
        treeStatistics: [],
        prior: [],
        fileLog: [],
      };
      for (const set of taxonSetInfo.filter((s) => s.size > 0)) {
        const mrca = (): XmlElement => el('mrca', {}, [ref('taxa', set.name)]);
        contributions.treeStatistics.push(el('tmrcaStatistic', { id: `tmrca(${set.name})` }, [mrca(), tree]));
        contributions.fileLog.push(ref('tmrcaStatistic', `tmrca(${set.name})`));
        if (dated) {
          contributions.treeStatistics.push(
            el('tmrcaStatistic', { id: `age(${set.name})`, absolute: true }, [mrca(), tree]),
          );
          contributions.fileLog.push(ref('tmrcaStatistic', `age(${set.name})`));
        }
        if (set.monophyletic) {
          contributions.treeStatistics.push(el('monophylyStatistic', { id: `monophyly(${set.name})` }, [mrca(), tree]));
          contributions.prior.push(
            el('booleanLikelihood', {}, [ref('monophylyStatistic', `monophyly(${set.name})`)]),
          );
        }
      }
      entries.push({
        owner: 'taxonSets',
        label: msg('owner.taxonSets').toString(),
        text: msg('owner.taxonSets'),
        slot: 'taxonSets',
        prefix: '',
        params: [],
        operators: [],
        contributions,
      });
    } catch {
      // No tree model: already reported as a missing model.
    }
  }

  // ---- site models and relative rates --------------------------------------
  // Each site model pairs one substitution model with one heterogeneity model.
  const entryOf = (id: string | null): Entry | undefined => entries.find((e) => e.owner === id);
  const siteModels: SiteModel[] = [];
  /** The element a site model is written as: `<siteModel>`, unless its model of rate heterogeneity has one of its own. */
  const siteModelElement = (siteModel: SiteModel): { element: string; attrs?: Record<string, AttrValue> } => {
    const heterogeneity = entryOf(siteModel.heterogeneity);
    const own = heterogeneity && run(heterogeneity, 'siteModel', (m, ctx) => m.siteModel?.(ctx), undefined);
    return own ?? { element: 'siteModel' };
  };
  const siteModelRef = (siteModel: SiteModel): XmlElement => ref(siteModelElement(siteModel).element, siteModel.id);
  for (const partition of doc.partitions) {
    let siteModel = siteModels.find((s) => s.substitution === partition.substitution);
    if (siteModel && siteModel.heterogeneity !== partition.siteHeterogeneity) {
      error(msg('model.shareHeterogeneity'), 'partitions');
      continue;
    }
    if (!siteModel) {
      if (siteModels.some((s) => s.heterogeneity !== null && s.heterogeneity === partition.siteHeterogeneity)) {
        error(msg('model.heterogeneityShared'), 'partitions');
      }
      const prefix = entryOf(partition.substitution)?.prefix ?? '';
      siteModel = {
        id: `${prefix}siteModel`,
        substitution: partition.substitution,
        heterogeneity: partition.siteHeterogeneity,
        prefix,
        sites: 0,
        clocks: new Set(),
        extra: [],
      };
      siteModels.push(siteModel);
    }
    siteModel.sites += siteCount(partition);
    siteModel.clocks.add(partition.clock);
  }

  // Site models under the same clock get relative rates whose weighted mean is one.
  const afterSiteModels: XmlNode[] = [];
  for (const clock of entries.filter((e) => e.slot === 'clock')) {
    const group = siteModels.filter((s) => s.clocks.has(clock.owner));
    if (group.length < 2) continue;
    if (group.some((s) => s.clocks.size > 1)) {
      error(msg('model.shareClock'), 'partitions');
      continue;
    }
    const total = group.reduce((sum, s) => sum + s.sites, 0);
    const allNus = `${clock.prefix}allNus`;
    for (const siteModel of group) {
      siteModel.extra.push(
        el('relativeRate', { weight: total / siteModel.sites }, [
          el('parameter', { id: `${siteModel.prefix}nu`, value: 1 / group.length, lower: 0, upper: 1 }),
        ]),
      );
      afterSiteModels.push(
        el('statistic', { id: `${siteModel.prefix}mu`, name: 'mu' }, [ref(siteModelElement(siteModel).element, siteModel.id)]),
      );
    }
    afterSiteModels.push(
      comment('Collecting together relative rates for partitions'),
      el('compoundParameter', { id: allNus }, group.map((s) => ref('parameter', `${s.prefix}nu`))),
    );
    const entry: Entry = {
      owner: `relativeRates:${clock.owner}`,
      label: msg('owner.relativeRates').toString(),
      text: msg('owner.relativeRates'),
      slot: 'relativeRates',
      prefix: clock.prefix,
      params: [],
      operators: [],
      contributions: { fileLog: group.map((s) => ref('statistic', `${s.prefix}mu`)) },
    };
    resolveParams(entry, [
      {
        name: 'allNus',
        description: msg('parameter.allNus'),
        prior: { type: 'dirichlet', alpha: 1, sumsTo: 1 },
      },
    ]);
    resolveOperators(entry, [
      {
        key: 'allNus.deltaExchange',
        element: 'deltaExchange',
        tuning: { name: 'delta', value: 0.01 },
        weight: 3,
        children: [ref('parameter', allNus)],
      },
    ]);
    entries.push(entry);
  }

  entries.sort((a, b) => ENTRY_ORDER.indexOf(a.slot) - ENTRY_ORDER.indexOf(b.slot));
  result.parameters = entries.flatMap((e) => e.params);
  result.operators = entries.flatMap((e) => e.operators);

  const parameterIds = result.parameters.map((p) => p.id);
  for (const id of new Set(parameterIds.filter((p, i) => parameterIds.indexOf(p) !== i))) {
    error(msg('parameter.duplicateId', { id }));
  }

  if (issues.some((i) => i.severity === 'error')) return result;

  // ---- assembly ---------------------------------------------------------
  const section = (name: Section, only?: Entry): XmlNode[] =>
    entries.filter((e) => !only || e === only).flatMap((e) => e.contributions[name] ?? []);

  const top: XmlNode[] = [];
  try {
    const treeModel = (): XmlElement => lookup('treeModel');

    const writtenTraits = traits.flatMap((t) => resolvedTraits.get(t.id) ?? []);
    const latestDate = Math.max(...taxa.flatMap((t) => t.date ?? []));
    if (origin) {
      top.push(
        comment('The origin of the time scale: the date that stands as the present, from which ages and epochs are counted back'),
        el('date', { id: 'origin', ...originDateAttributes(origin, timeScale) }),
      );
    } else if (tipDate) {
      top.push(
        comment('The origin of the time scale: the date that the tips, which have no dates, are taken to have'),
        el('date', { id: 'origin', ...originDateAttributes(tipDate, timeScale) }),
      );
    }
    top.push(
      comment(`The list of taxa to be analysed. ntax=${taxa.length}`),
      el(
        'taxa',
        { id: 'taxa' },
        taxa.map((t) =>
          el(
            'taxon',
            { id: t.id },
            [
              t.date === undefined
                ? []
                : el('date', taxonDateAttributes(t.date, t.datePrecision, timeScale, origin?.value ?? latestDate)),
              writtenTraits.map((trait) => el('attr', { name: trait.name }, [
                  trait.values.get(t.key) ??
                    (trait.type === 'continuous' ? new Array(trait.dimension).fill('NA').join(' ') : '?'),
                ]),
              ),
            ],
          ),
        ),
      ),
    );

    for (const set of taxonSets) {
      top.push(el('taxa', { id: set.name }, (setMembers.get(set.id) ?? []).map((t) => ref('taxon', t.id))));
    }

    // Each timeline is an <epochs> element, with a parameter of its transition times that models can use.
    for (const timeline of doc.timelines ?? []) {
      const resolved = timelineOf(timeline.id).timeline;
      if (!resolved) continue;
      const form = epochsForm(timeline, resolved, timeScale, data.dateRange?.max, origin, tipDate);
      const attributes: Record<string, string | number> =
        form.form === 'regular'
          ? { epochCount: form.epochCount, duration: form.duration, units: form.units, ...(form.origin ? { origin: form.origin } : {}) }
          : form.form === 'heights'
            ? { transitionTimes: form.heights.join(' '), units: 'years', ...(form.origin ? { origin: form.origin } : {}) }
            : form.form === 'calendar'
              ? { transitionTimes: form.dates.join(' ') }
              : { origin: form.origin };
      top.push(
        comment(
          `Timeline "${timeline.name}": ${resolved.epochs.length} epochs, with epoch 1 the most recent. ` +
            (form.form === 'regular' || form.form === 'heights'
              ? `Transition times are counted back from ${origin ? 'the origin' : dated ? 'the most recent sample' : 'the tips'}`
              : `Transitions are at these dates${tipDate ? ', with the tips at the origin' : ''}`) +
            (resolved.after.length > 0
              ? `. ${resolved.after.length === 1 ? 'A transition' : `${resolved.after.length} transitions`} after the most recent sample, where there is no tree, ${resolved.after.length === 1 ? 'is' : 'are'} left out`
              : ''),
        ),
        el('epochs', { id: resolved.epochsId, ...attributes }, [
          form.form === 'dates'
            ? form.dates.map((d) =>
                el('date', d.calendar ? { value: d.value } : { value: d.value, direction: 'forwards', units: 'years' }),
              )
            : [],
          el('transitionTimes', {}, [el('parameter', { id: resolved.timesId })]),
        ]),
      );
    }

    for (const alignment of doc.data.alignments) {
      const length = nchar.get(alignment.id) as number;
      const byKey = new Map(alignment.sequences.map((s) => [taxonKey(s.label, alignment.labelRule), s.sequence]));
      top.push(
        comment(`Sequence alignment "${alignment.name}". ntax=${alignment.sequences.length} nchar=${length}`),
        el(
          'alignment',
          { id: alignmentIds.get(alignment.id), dataType: alignment.dataType },
          taxa.map((t) =>
            el('sequence', {}, [
              ref('taxon', t.id),
              options.elideSequences ? `[${length} sites]` : (byKey.get(t.key) ?? '?'.repeat(length)),
            ]),
          ),
        ),
      );
    }

    // A partition's patterns: one <patterns>, or <mergePatterns> over several site ranges.
    const patternsRef = new Map<string, XmlElement>();
    for (const partition of doc.partitions) {
      const id = patternsId(partition);
      const alignment = alignmentIds.get(partition.alignment as string) as string;
      const ranges = partition.sites && partition.sites.length > 0 ? partition.sites : [{}];
      if (ranges.length === 1) {
        top.push(patternsElement(id, ranges[0], alignment));
        patternsRef.set(partition.id, ref('patterns', id));
      } else {
        top.push(el('mergePatterns', { id }, ranges.map((r) => patternsElement(undefined, r, alignment))));
        patternsRef.set(partition.id, ref('mergePatterns', id));
      }
    }

    for (const name of TOP_LEVEL_SECTIONS) top.push(...section(name));

    for (const siteModel of siteModels) {
      const heterogeneity = entryOf(siteModel.heterogeneity);
      const own = siteModelElement(siteModel);
      top.push(
        el(own.element, { id: siteModel.id, ...own.attrs }, [
          el('substitutionModel', {}, [lookup('substitutionModel', siteModel.substitution)]),
          siteModel.extra,
          heterogeneity ? section('siteModel', heterogeneity) : [],
        ]),
      );
    }
    top.push(...afterSiteModels);

    // One tree likelihood per clock model, with a <partition> for each data partition.
    const likelihoods: XmlElement[] = [];
    for (const clock of entries.filter((e) => e.slot === 'clock')) {
      const id = `${clock.prefix}treeLikelihood`;
      top.push(
        comment('Likelihood for tree given sequence data'),
        el('treeDataLikelihood', { id, useAmbiguities: false, usePreOrder: clock.facts?.usePreOrder === true }, [
          doc.partitions
            .filter((p) => p.clock === clock.owner)
            .map((p) =>
              el('partition', {}, [
                patternsRef.get(p.id),
                siteModelRef(siteModels.find((s) => s.substitution === p.substitution)!),
              ]),
            ),
          treeModel(),
          lookup('branchRates', clock.owner),
        ]),
      );
      likelihoods.push(ref('treeDataLikelihood', id));
    }

    for (const name of LATE_SECTIONS) top.push(...section(name));

    // Priors that gradient-based operators refer to are defined here, and referred to in the prior.
    const writePrior = (p: ResolvedParameter): XmlElement => {
      const prior = priorElement(p.prior as PriorSpec, ref('parameter', p.id), treeModel);
      return p.priorId === undefined ? prior : el(prior.name, { id: p.priorId, ...prior.attrs }, prior.children);
    };
    const namedPriors = result.parameters.filter((p) => p.prior && p.priorId !== undefined);
    if (namedPriors.length > 0) top.push(comment('Priors referred to by operators'), ...namedPriors.map(writePrior));

    top.push(
      comment('Define operators'),
      el(
        'operators',
        { id: 'operators', optimizationSchedule: 'log' },
        result.operators
          .filter((o) => !o.disabled)
          .map((o) => {
            const attrs: Record<string, AttrValue> = { ...(o.decl.tuning ? { [o.decl.tuning.name]: o.tuning } : {}), ...o.decl.attrs };
            // an option takes the place of the attribute of its name
            for (const name of Object.keys(o.decl.options ?? {})) attrs[name] = o.options?.[name] as AttrValue;
            // adaptation is on unless the file says otherwise, and aims for the operator's own rate
            if (o.adapt === false) attrs.autoOptimize = false;
            else if (o.decl.tuning?.target && o.target !== o.decl.tuning.target.value) attrs[o.decl.tuning.target.name] = o.target;
            return el(o.decl.element, { ...attrs, weight: o.weight }, o.decl.children);
          }),
      ),
    );

    const logged = (entry: Entry): XmlNode[] =>
      entry.params.filter((p) => p.decl.log !== false).map((p) => ref('parameter', p.id));

    top.push(
      comment('Define MCMC'),
      el('mcmc', { id: 'mcmc', chainLength: mcmc.chainLength, autoOptimize: true, operatorAnalysis: mcmc.operatorAnalysis ? `${stem}.ops` : undefined }, [
        el('joint', { id: 'joint' }, [
          el('prior', { id: 'prior' }, [
            result.parameters
              .filter((p) => p.prior)
              .map((p) => (p.priorId === undefined ? writePrior(p) : ref(priorElementName(p.prior as PriorSpec), p.priorId))),
            section('prior'),
          ]),
          el('likelihood', { id: 'likelihood' }, [likelihoods, section('likelihood')]),
        ]),
        ref('operators', 'operators'),
        comment('write log to screen'),
        el('log', { id: 'screenLog', logEvery: mcmc.screenLogEvery }, [
          el('column', { label: 'Joint', dp: 4, width: 12 }, [ref('joint', 'joint')]),
          el('column', { label: 'Prior', dp: 4, width: 12 }, [ref('prior', 'prior')]),
          el('column', { label: 'Likelihood', dp: 4, width: 12 }, [ref('likelihood', 'likelihood')]),
          result.parameters
            .filter((p) => p.decl.screen)
            .map((p) => el('column', { label: p.id, sf: 6, width: 12 }, [ref('parameter', p.id)])),
          section('screenLog'),
        ]),
        comment('write log to file'),
        el('log', { id: 'fileLog', logEvery: mcmc.logEvery, fileName: `${stem}.log`, overwrite: false }, [
          ref('joint', 'joint'),
          ref('prior', 'prior'),
          ref('likelihood', 'likelihood'),
          entries.map((e) => [logged(e), section('fileLog', e)]),
          likelihoods,
          section('fileLogLikelihoods'),
        ]),
        comment('write tree log to file'),
        el(
          'logTree',
          {
            id: 'treeFileLog',
            logEvery: mcmc.logEvery,
            nexusFormat: true,
            fileName: `${stem}.trees`,
            sortTranslationTable: true,
          },
          [treeModel(), section('treeLog'), ref('joint', 'joint')],
        ),
        // BEAST must be given both a state to save at and a number of states to save every. A chain that
        // saves only at its end is given its length as both, and one that does not save at its end is given
        // a state that it never reaches.
        savesCheckpoints(mcmc)
          ? [
              comment('write state of Markov chain to checkpoint file'),
              el('logCheckpoint', {
                id: 'checkpointFileLog',
                checkpointEvery: mcmc.checkpointRegularly ? mcmc.checkpointEvery : mcmc.chainLength,
                checkpointFinal: mcmc.checkpointFinal ? mcmc.chainLength : -1,
                fileName: `${stem}.chkpt`,
                overwrite: false,
              }),
            ]
          : [],
      ]),
      el('report', {}, [el('property', { name: 'timer' }, [ref('mcmc', 'mcmc')])]),
    );
  } catch (e) {
    error(errorText(e));
    return result;
  }

  // Every id in the XML must be unique (taxon ids are checked with the data).
  const seenIds = new Set<string>();
  const duplicates = new Set<string>();
  const checkIds = (node: XmlNode): void => {
    if (node.kind !== 'element' || node.name === 'taxon') return;
    const id = node.attrs.id;
    if (typeof id === 'string') {
      if (seenIds.has(id)) duplicates.add(id);
      seenIds.add(id);
    }
    node.children.forEach(checkIds);
  };
  top.forEach(checkIds);
  for (const id of duplicates) error(msg('xml.duplicateId', { id }));
  if (duplicates.size > 0) return result;

  const head = '<?xml version="1.0" standalone="yes"?>\n' + `<!-- Generated by BEAUtique v${BEAUTIQUE_VERSION} -->\n` + aboutComment(doc);
  const root = el('beast', { version: BEAST_XML_VERSION }, top);
  result.file = { head, root };
  result.xml = head + serialize(root, FILE_LAYOUT) + '\n';
  return result;
}

/**
 * A BEAST file as a listing for reading on a screen: its text in pieces, with a mark wherever an
 * element is repeated `FOLD_FROM` times or more in a row (see `listing`). `open` says of each such run, by
 * its key, whether it is listed in full; one that is not is listed as its first element alone.
 * With every run open the text of the listing is the file.
 */
export function listFile(file: XmlFile, open: (key: string) => boolean): XmlListingPart[] {
  const parts = listing(file.root, { ...FILE_LAYOUT, open });
  // a listing starts and ends with text, the tags of its root: what is before the file's root and the new line after it are added to those
  parts[0] = file.head + (parts[0] as string);
  parts[parts.length - 1] = `${parts[parts.length - 1] as string}\n`;
  return parts;
}
