/**
 * Settings addressed by path, as used by templates ("ask" lists), the CLI
 * (`--set path=value`) and the app's template mode.
 *
 * Paths: `name`, `mcmc.<setting>`, `models.<instanceId>.<option>`, and
 * `models.<instanceId>.module` to choose which module an instance uses.
 * Options that refer to taxon sets or timelines take their names.
 */

import { mcmcSchema, schemaRefs, type AnalysisDocument } from './document';
import { inEnglish, LocalisedError, msg, type Msg, type Translator } from './i18n';
import { localiseModule, localiseSchema } from './localise';
import { slotLabel, type Slot } from './module-api';
import { isPredictorList } from './predictors';
import { codonFollowers, setInstanceModule, usedInstanceIds } from './partitions';
import type { ModuleRegistry } from './registry';
import { deriveTaxa } from './data';
import { coerceValue, isVisible, resolveOptions, schemaForTips, validateField, type FieldSchema } from './schema';

export interface SettingInfo {
  path: string;
  /** Heading the setting belongs under, e.g. "MCMC" or "Molecular clock: Strict clock". */
  group: string;
  field: FieldSchema;
  /** Current value, with defaults filled in. */
  value: unknown;
  /** True when the document sets the value explicitly (otherwise it is the default). */
  explicit: boolean;
  /** True when a template marks this setting to be asked for. */
  ask: boolean;
}

const nameField: FieldSchema = {
  type: 'text',
  label: 'Analysis name',
  help: 'The names of the output files are made from it.',
  required: true,
};

function moduleField(registry: ModuleRegistry, slot: Slot, t: Translator = inEnglish): FieldSchema {
  return {
    type: 'choice',
    label: t(slotLabel(slot)),
    choices: registry.bySlot(slot).map((m) => ({ value: m.id, label: localiseModule(m, t).label })),
  };
}

/** The schema of the MCMC settings in a translator's language. */
export function localisedMcmcSchema(t: Translator): typeof mcmcSchema {
  return localiseSchema(mcmcSchema, 'mcmc.', t);
}

/** The field for the name of the analysis, in a translator's language. */
export function localisedNameField(t: Translator): FieldSchema {
  return localiseSchema({ name: nameField }, 'setting.', t).name;
}

/**
 * All settings of a document that are currently applicable. Their labels and
 * headings are in English unless a translator is given.
 */
export function listSettings(doc: AnalysisDocument, registry: ModuleRegistry, t: Translator = inEnglish): SettingInfo[] {
  const ask = new Set(doc.template?.ask ?? []);
  const settings: SettingInfo[] = [
    { path: 'name', group: t(msg('setting.group.analysis')), field: localisedNameField(t), value: doc.name, explicit: true, ask: ask.has('name') },
  ];

  const used = new Set<string | null>([
    ...doc.partitions.flatMap((p) => [p.substitution, p.siteHeterogeneity, p.clock]),
    doc.tree.tree,
    doc.tree.startingTree,
    doc.tree.treePrior,
    ...(doc.traits ?? []).map((t) => t.model),
  ]);
  // the models of the later classes of codon positions have the settings of the first class
  const followers = codonFollowers(doc);
  // some defaults depend on whether the tips are dated; with no data yet, they are taken to be
  const { taxa } = deriveTaxa(doc.data);
  const dated = taxa.length === 0 || taxa.every((taxon) => taxon.date !== undefined);
  for (const instance of doc.components) {
    if (!used.has(instance.id) || followers.has(instance.id)) continue;
    const module = registry.get(instance.module);
    const local = module && localiseModule(module, t);
    const modulePath = `models.${instance.id}.module`;
    const group = t(msg('setting.group.model', { slot: slotLabel(module?.slot ?? instance.slot), model: local?.label ?? instance.module }));
    settings.push({
      path: modulePath,
      group,
      field: moduleField(registry, instance.slot, t),
      value: instance.module,
      explicit: true,
      ask: ask.has(modulePath),
    });
    if (!module?.options || !local?.options) continue;
    const options = schemaForTips(module.options, dated);
    const resolved = resolveOptions(options, instance.options);
    for (const [key, field] of Object.entries(schemaForTips(local.options, dated))) {
      if (!isVisible(field, resolved)) continue;
      const path = `models.${instance.id}.${key}`;
      settings.push({
        path,
        group,
        field,
        value: resolved[key],
        explicit: instance.options[key] !== undefined,
        ask: ask.has(path),
      });
    }
  }

  const mcmc = resolveOptions(mcmcSchema, doc.mcmc);
  for (const [key, field] of Object.entries(localisedMcmcSchema(t))) {
    if (!isVisible(field, mcmc)) continue;
    const path = `mcmc.${key}`;
    settings.push({
      path,
      group: t(msg('setting.group.mcmc')),
      field,
      value: mcmc[key],
      explicit: (doc.mcmc as Record<string, unknown>)[key] !== undefined,
      ask: ask.has(path),
    });
  }
  return settings;
}

/** The settings a template asks for. */
export function openSettings(doc: AnalysisDocument, registry: ModuleRegistry, t: Translator = inEnglish): SettingInfo[] {
  return listSettings(doc, registry, t).filter((s) => s.ask);
}

/** The field that describes a setting, or undefined when the path is not one of the document's settings. */
export function settingField(doc: AnalysisDocument, registry: ModuleRegistry, path: string): FieldSchema | undefined {
  const [head, ...rest] = path.split('.');
  if (path === 'name') return nameField;
  if (head === 'mcmc' && rest.length === 1) return mcmcSchema[rest[0]];
  if (head !== 'models' || rest.length !== 2) return undefined;
  const instance = doc.components.find((c) => c.id === rest[0]);
  if (!instance) return undefined;
  return rest[1] === 'module' ? moduleField(registry, instance.slot) : registry.get(instance.module)?.options?.[rest[1]];
}

/**
 * Give a setting a value without checking it (the app does this as the user
 * types, and shows what is wrong). `undefined` puts back the default. Unknown
 * paths are ignored.
 */
export function assignSetting(doc: AnalysisDocument, path: string, value: unknown): void {
  const [head, ...rest] = path.split('.');
  if (path === 'name') doc.name = String(value ?? '');
  else if (head === 'mcmc' && rest.length === 1) {
    if (value === undefined) delete (doc.mcmc as Record<string, unknown>)[rest[0]];
    else (doc.mcmc as Record<string, unknown>)[rest[0]] = value;
  } else if (head === 'models' && rest.length === 2 && rest[1] === 'module') {
    if (typeof value === 'string') setInstanceModule(doc, rest[0], value);
  } else if (head === 'models' && rest.length === 2) {
    const instance = doc.components.find((c) => c.id === rest[0]);
    if (!instance) return;
    if (value === undefined) delete instance.options[rest[1]];
    else instance.options[rest[1]] = value;
  }
}

/**
 * Set a setting by path, in place. String values are converted to the
 * setting's type. Throws if the path is unknown or the value is invalid.
 */
export function setSetting(doc: AnalysisDocument, registry: ModuleRegistry, path: string, value: unknown): void {
  const field = settingField(doc, registry, path);
  if (!field) throw new LocalisedError(msg('setting.unknown', { path }));
  const refs = schemaRefs(doc);
  const typed = typeof value === 'string' ? coerceValue(field, value, refs) : value;
  const message = validateField(field, typed, refs);
  if (message) throw new LocalisedError(msg('validation.atPath', { path, problem: message }));
  assignSetting(doc, path, typed);
}

export interface TemplateOptions {
  description?: string;
  /** Paths of the settings to ask for when the template is applied. */
  ask?: string[];
}

/**
 * Make a template from a project: the models, settings, timelines and traits
 * without the data. The partitions of the first alignment are kept, unbound,
 * so a codon-position split carries over; taxon sets keep their names and
 * constraints but lose their taxa, which belong to the data, as does the
 * analysis name, the list of excluded taxa and the metadata columns the labels are made from. Returns a new document.
 */
export function makeTemplate(doc: AnalysisDocument, options: TemplateOptions = {}): AnalysisDocument {
  const template: AnalysisDocument = structuredClone({
    ...doc,
    data: { ...doc.data, alignments: [], tables: [], excluded: undefined, labelFields: undefined },
  });
  template.kind = 'template';
  // the origin is a date that goes with the data
  delete template.timeOrigin;
  // the name usually came from the data; an analysis made with the template takes the name of its own
  template.name = 'analysis';
  delete template.fileStem;
  // who made the analysis and what it is go with it too: a template has a description of its own
  delete template.authors;
  delete template.description;
  const first = doc.partitions[0]?.alignment ?? null;
  template.partitions = template.partitions.filter((p) => p.alignment === first).map((p) => ({ ...p, alignment: null }));
  if (template.partitions.length === 1) {
    template.partitions[0].id = 'partition';
    template.partitions[0].name = '';
  }
  const used = usedInstanceIds(template);
  template.components = template.components.filter((c) => used.has(c.id));
  template.taxonSets = (template.taxonSets ?? []).map((set) => ({ ...set, taxa: [] }));
  const keep = (key: string): boolean => used.has(key.split('/')[0]) || key.startsWith('relativeRates:');
  template.parameters = Object.fromEntries(Object.entries(template.parameters).filter(([key]) => keep(key)));
  template.operators = Object.fromEntries(Object.entries(template.operators).filter(([key]) => keep(key)));
  template.template = {
    description: options.description ?? doc.template?.description ?? '',
    ask: options.ask ?? doc.template?.ask ?? ['name', 'mcmc.chainLength'],
  };
  return template;
}

/**
 * What a template expects of the data it is applied to, in words: where the
 * dates and trait values are read from, and the taxon sets to fill in.
 */
export function templateRequirements(doc: AnalysisDocument): Msg[] {
  const needs: Msg[] = [];
  const dates = doc.data.dates;
  const position = (field: number): Msg =>
    field < 0
      ? field === -1
        ? msg('requirement.position.last')
        : msg('requirement.position.fromEnd', { n: -field })
      : msg('requirement.position.nth', { n: field + 1 });
  const table = (id: string): Msg => {
    const n = /^table-(\d+)$/.exec(id);
    return n ? (n[1] === '1' ? msg('requirement.table.first') : msg('requirement.table.nth', { n: n[1] })) : msg('requirement.table.any');
  };
  if (dates.mode === 'labelField') {
    needs.push(msg('requirement.datesInField', { position: position(dates.field), delimiter: dates.delimiter }));
  } else if (dates.mode === 'column') {
    needs.push(msg('requirement.datesInColumn', { column: dates.column, table: table(dates.table ?? '') }));
  } else if (dates.mode === 'none') {
    needs.push(msg('requirement.noDates'));
  }
  for (const trait of doc.traits ?? []) {
    const sources = trait.sources.map((s) =>
      s.kind === 'column'
        ? msg('requirement.source.column', { column: s.column, table: table(s.table) })
        : msg('requirement.source.field', { position: position(s.field), delimiter: s.delimiter }),
    );
    const type = msg(`trait.type.${trait.type}`);
    needs.push(
      sources.length === 0
        ? msg('requirement.trait.noSource', { name: trait.name, type })
        : msg('requirement.trait', { name: trait.name, type, sources }),
    );
    // the predictors of a GLM come with the template, and are for the states they were made for
    const options = doc.components.find((c) => c.id === trait.model)?.options ?? {};
    for (const value of Object.values(options)) {
      if (!isPredictorList(value) || value.length === 0) continue;
      const included = value.filter((p) => p.included);
      const states = (included[0] ?? value[0]).states.filter((state) => included.every((p) => p.states.includes(state)));
      if (included.length > 0) needs.push(msg('requirement.predictors', { name: trait.name, n: included.length, states }));
    }
  }
  for (const set of doc.taxonSets ?? []) {
    if (set.taxa.length === 0) needs.push(msg('requirement.taxonSet', { name: set.name }));
  }
  if (doc.partitions.length > 1 && doc.partitions.every((p) => p.alignment === null)) {
    needs.push(msg('requirement.codon', { partitions: doc.partitions.map((p) => p.name).join(', ') }));
  }
  return needs;
}
