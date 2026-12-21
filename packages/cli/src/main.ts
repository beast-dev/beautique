import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  addPredictors,
  addTrait,
  alignmentFromText,
  assertDocument,
  attachAlignment,
  deriveTaxa,
  detectDateSpec,
  generate,
  listSettings,
  looksLikeTable,
  makeTemplate,
  coreCatalogs,
  createTranslator,
  errorText,
  inEnglish,
  isPredictorList,
  issueText,
  localiseModule,
  readModuleFile,
  slotLabel,
  parsePredictors,
  parseTable,
  parseValueSource,
  partitionRows,
  setCodonLinks,
  setCodonScheme,
  setSetting,
  settingField,
  templateRequirements,
  BEAUTIQUE_VERSION,
  TIME_UNITS,
  fileStemOf,
  type AnalysisDocument,
  type Condition,
  type ImportReport,
  type ModuleDefinition,
  type ModuleRegistry,
  type Msg,
  type TranslationPack,
  type Translator,
  type TraitType,
  type TimeUnit,
  TIME_SCALES,
  type Timeline,
  type TimeScale,
} from '@beautique/core';
import {
  addBeastData,
  builtinTemplates,
  createRegistry,
  type BuiltinTemplate,
  defaultTemplate,
  findTemplate,
  importBeastXml,
  type ImportResult,
  templateDescription,
  templateSource,
  templateTitle,
  upgradeProject,
  giveSkygridTimeline,
} from '@beautique/modules';

const USAGE = `BEAUtique v${BEAUTIQUE_VERSION}: generate BEAST X analysis files

Usage:
  beautique generate --data <file> [options]    Write a BEAST XML file
  beautique describe [template] [--set ...]     List a template's settings and what it needs
  beautique templates                           List the built-in templates
  beautique template <project.json> [options]   Make a template from a project file
  beautique import <file.xml> [options]         Make a project from a BEAST XML file
  beautique modules                             List the available modules

Options for generate:
  -t, --template <name>     A built-in template (see "templates"), or a template or project
                            file (JSON). Default: the template called "default"
  -d, --data <file>         Aligned sequences (FASTA or NEXUS), or a BEAST XML file for the data
                            in it: its taxa with their dates, its sequences as the partitions
                            they are in the file, and its traits (its models and settings are
                            not read: see "import"); repeat for several files
      --metadata <file>     A table of metadata about the taxa (CSV or TSV with a header row;
                            the first column identifies the taxon); repeatable
      --discrete-trait <name=source>    Analyse a trait with discrete states. The source is the
                            name of a metadata column, or field:N for the Nth field of the taxon
                            label (field:-1 for the last; field:N:_ to split on "_"); repeatable
      --continuous-trait <name=source,source>   Analyse a continuous trait, with a source for
                            each of its values; repeatable. Two values are taken to be a latitude
                            and a longitude (--set models.trait-<name>.space=planar for two
                            coordinates on a plane, =multivariate for two values that are not a
                            place); any other number are values that change together
      --predictors <trait=file>   Model the rates between the states of a discrete trait with a
                            GLM, with the predictors in the file: a matrix with the states along
                            the top and down the side, a table with a row for each state and a
                            column for each predictor, or a list of pairs of states with their
                            values (tabs, commas or spaces between the values); repeatable. They
                            take the place of any predictors the template has. The logarithm of
                            a predictor is used when all its values are above zero, and it is
                            standardized unless it is 0 or 1 throughout; to choose otherwise, set
                            up the predictors in the app and save a template or a project
      --date-column <name>  Read sampling dates from this metadata column
      --codon <scheme>      Partition by codon position: 12+3 or 1+2+3
      --codon-link <list>   What the codon positions share, of substitution, frequencies and
                            heterogeneity (comma-separated); they share none unless told to
  -o, --output <file>       Output file. Default: <name>.xml
  -n, --name <name>         Analysis name (stem of BEAST's output files)
      --taxon-set <name=pattern>  Define a taxon set: the taxa whose label matches the regular
                            expression, or name=@file for a file with one taxon per line; repeatable
      --clade <name=pattern>    As --taxon-set, and constrain the set to be a clade of the tree
      --exclude <pattern>   Leave out of the analysis the taxa whose label matches the regular
                            expression, or @file for a file with one taxon per line; repeatable
      --timeline <name=spec>    Define a timeline; repeatable. The spec is one of:
                              12x1months        12 epochs of 1 month (days, weeks, months, years)
                              2020-03-23,2020-11-05   transitions at these dates
                              ago:0.5,1,2       transitions this many years before the last sample
      --time-scale <scale>  How times are written in the BEAST file, for the dates of the taxa
                            and the transitions of timelines: calendar (yyyy-MM-dd; the
                            default), decimal (decimal years) or age (years before the last sample)
      --origin <date>       A date (yyyy-MM-dd or a decimal year), not before the last sample, that
                            stands as the present: ages and epochs are counted back from it. With
                            taxa that have no dates it is the date they are taken to have, and a
                            timeline can then be of dates; without it, of years before the present
  -s, --set <path=value>    Set a setting; repeatable (see "describe" for paths). Settings that
                            refer to taxon sets or timelines take their names. The model of a
                            trait is models.trait-<name>
      --date-field <n>      Field of the taxon label holding the date (1 = first, -1 = last)
      --date-delimiter <c>  Delimiter that separates label fields for dates
      --no-dates            Do not read dates from taxon labels
  -m, --module <file>       Load an extra module, or translations of modules (JavaScript ES
                            module); repeatable
      --lang <code>         The language of messages about the data and the design, and of the
                            names of settings and models (fr, for instance). Default: en.
                            Options, setting paths and this text are always English.

Options for template:
  -o, --output <file>       Output file. Default: <name>.template.json
      --ask <path>          A setting to ask for when the template is used; repeatable
      --description <text>  What the template is for

Options for import:
  -o, --output <file>       Output file. Default: <name>.beautique.json
  -n, --name <name>         Analysis name. Default: the name of the BEAST file

  import loads the data of a BEAST XML file (taxa, dates, sequences, partitions, taxon sets,
  the values of traits) and the models in it that it recognises, and says what it did not load.
  The project is not a copy of the analysis in the file: open it in the app, or give it to
  "generate" with --template, to carry on from it. To use only the data of a BEAST file, with
  the models of a template, give the file to "generate" with --data.
`;

class UsageError extends Error {}

/** Something wrong with a file given on the command line: what is wrong is said in the language asked for. */
class FileError extends UsageError {
  constructor(
    readonly path: string,
    readonly problem: Msg | string,
  ) {
    super(`${path}: ${String(problem)}`);
  }
}

/**
 * The language of the messages (`--lang`): problems with the data and the
 * design, and the names of settings and models. The usage text, the options
 * and what the tool says of its own work are always English.
 */
let t: Translator = inEnglish;

/** Load the module files: each holds modules, translations of modules, or both. */
async function loadRegistry(paths: string[]): Promise<ModuleRegistry> {
  const extra: ModuleDefinition[] = [];
  const packs: TranslationPack[] = [];
  for (const path of paths) {
    const loaded = await import(pathToFileURL(resolve(path)).href);
    try {
      const file = readModuleFile(loaded);
      extra.push(...file.modules);
      packs.push(...file.translations);
    } catch (e) {
      throw new FileError(path, errorText(e));
    }
  }
  const registry = createRegistry(extra);
  for (const pack of packs) registry.addTranslations(pack);
  return registry;
}

async function loadDocument(path: string | undefined): Promise<AnalysisDocument> {
  if (!path) return defaultTemplate();
  const builtin = existsSync(path) ? undefined : findTemplate(path);
  if (builtin) return builtin.make();
  if (!existsSync(path)) {
    throw new UsageError(`"${path}" is neither a file nor a built-in template (${builtinTemplates.map((t) => t.id).join(', ')})`);
  }
  const parsed: unknown = JSON.parse(await readFile(path, 'utf8'));
  assertDocument(parsed);
  return upgradeProject(parsed);
}

/** What was made of a BEAST file, as lines of text: the notes are in the language asked for. */
function describeImport(report: ImportReport): string {
  const source = [report.generator, report.version === undefined ? undefined : `for BEAST ${report.version}`].filter((part) => part !== undefined);
  const lines = [`${report.file}${source.length > 0 ? ` (${source.join(', ')})` : ''}`];
  if (report.loaded.length > 0) lines.push('Loaded:', ...report.loaded.map((note) => `  + ${t(note)}`));
  if (report.notLoaded.length > 0) lines.push('Not loaded:', ...report.notLoaded.map((note) => `  - ${t(note)}`));
  if (report.unread.length > 0) {
    lines.push('Elements of the file that were not read:');
    for (const { element, ids, count } of report.unread) {
      const shown = ids.slice(0, 6).join(', ') + (ids.length > 6 ? ', ...' : '');
      lines.push(`  <${element}>${count > 1 ? ` x${count}` : ''}${shown === '' ? '' : `: ${shown}`}`);
    }
  }
  return lines.join('\n');
}

function describe(doc: AnalysisDocument, registry: ModuleRegistry, builtin?: BuiltinTemplate): string {
  const lines: string[] = [];
  // a built-in template is described in the language asked for; another, as whoever made it wrote
  const description = builtin ? t(templateDescription(builtin)) : doc.template?.description;
  if (description) lines.push(description, '');
  const needs = doc.kind === 'template' ? templateRequirements(doc) : [];
  if (needs.length > 0) lines.push('Expects of the data', ...needs.map((n) => `  ${t(n)}`), '');
  let group = '';
  for (const setting of listSettings(doc, registry, t)) {
    if (setting.group !== group) {
      group = setting.group;
      lines.push(`${group}`);
    }
    const flags = [setting.ask ? 'ask' : null, setting.explicit ? null : 'default'].filter(Boolean).join(', ');
    const choices = setting.field.type === 'choice' ? ` [${setting.field.choices.map((c) => c.value).join('|')}]` : '';
    const value = setting.field.type === 'predictors' ? describePredictors(setting.value) : String(setting.value);
    lines.push(
      `  ${setting.path} = ${value}${flags ? ` (${flags})` : ''}`,
      `      ${setting.field.label}${choices}`,
    );
  }
  return lines.join('\n');
}

function splitAssignment(option: string, text: string): [string, string] {
  const eq = text.indexOf('=');
  if (eq < 1) throw new UsageError(`${option} expects name=value, got "${text}"`);
  return [text.slice(0, eq), text.slice(eq + 1)];
}

/** The keys of the taxa of the analysis that a pattern picks: a regular expression for their labels, or @file listing them. */
async function matchTaxa(doc: AnalysisDocument, option: string, pattern: string, what: string): Promise<string[]> {
  const taxa = deriveTaxa(doc.data).taxa;
  let keys: string[];
  if (pattern.startsWith('@')) {
    const wanted = new Set(
      (await readFile(pattern.slice(1), 'utf8')).split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== ''),
    );
    keys = taxa.filter((t) => wanted.has(t.key) || wanted.has(t.label) || wanted.has(t.id)).map((t) => t.key);
    if (keys.length < wanted.size) {
      console.error(`Warning: ${wanted.size - keys.length} taxa listed ${what} are not in the data`);
    }
  } else {
    let regex: RegExp;
    try {
      regex = new RegExp(pattern);
    } catch {
      throw new UsageError(`${option}: "${pattern}" is not a valid regular expression`);
    }
    keys = taxa.filter((t) => regex.test(t.label)).map((t) => t.key);
  }
  if (keys.length === 0) throw new UsageError(`${option}: no taxa match "${pattern}"`);
  return keys;
}

/** Leave taxa out of the analysis. Taxon sets defined afterwards do not see them. */
async function excludeTaxa(doc: AnalysisDocument, pattern: string): Promise<void> {
  const keys = await matchTaxa(doc, '--exclude', pattern, 'to exclude');
  doc.data.excluded = [...new Set([...(doc.data.excluded ?? []), ...keys])];
}

async function addTaxonSet(doc: AnalysisDocument, option: string, text: string, monophyletic: boolean): Promise<void> {
  const [name, pattern] = splitAssignment(option, text);
  const keys = await matchTaxa(doc, option, pattern, `for "${name}"`);
  // a set the template already names keeps its id, so that settings referring to it still do
  const existing = (doc.taxonSets ??= []).find((s) => s.name === name);
  if (existing) {
    existing.taxa = keys;
    if (monophyletic) existing.monophyletic = true;
  } else {
    doc.taxonSets.push({ id: `taxonset-${name}`, name, taxa: keys, ...(monophyletic ? { monophyletic: true } : {}) });
  }
}

/** Apply `path=value` settings in order; returns the paths that were set. */
function applySettings(doc: AnalysisDocument, registry: ModuleRegistry, assignments: string[]): string[] {
  return assignments.map((assignment) => {
    const eq = assignment.indexOf('=');
    if (eq < 1) throw new UsageError(`--set expects path=value, got "${assignment}"`);
    setSetting(doc, registry, assignment.slice(0, eq), assignment.slice(eq + 1));
    return assignment.slice(0, eq);
  });
}

function addTraitOption(doc: AnalysisDocument, option: string, text: string, type: TraitType): void {
  const [name, sources] = splitAssignment(option, text);
  doc.traits = (doc.traits ?? []).filter((t) => t.name !== name);
  doc.components = doc.components.filter((c) => c.slot !== 'trait' || (doc.traits ?? []).some((t) => t.model === c.id));
  const trait = addTrait(doc, {
    name,
    type,
    sources: (type === 'discrete' ? [sources] : sources.split(',')).map((s) => parseValueSource(s, doc.data)),
    module: type === 'discrete' ? 'trait.discrete' : 'trait.continuous',
  });
  // two values are taken for the coordinates of a place, as the model has it unless it is set; any other number are not
  const model = doc.components.find((c) => c.id === trait.model);
  if (type === 'continuous' && trait.sources.length !== 2 && model) model.options.space = 'multivariate';
}

/** How the predictors of a list are used, in a few words each. */
function describePredictors(value: unknown): string {
  if (!isPredictorList(value)) return String(value);
  if (value.length === 0) return 'none';
  return value
    .map((p) => {
      const uses = [
        p.kind === 'vector' ? [p.origin !== false ? 'origin' : '', p.destination !== false ? 'destination' : ''].filter(Boolean).join(' and ') : '',
        p.log ? 'log' : '',
        p.standardize ? 'standardized' : '',
        p.included ? '' : 'not included',
      ].filter(Boolean);
      return `${p.name}${uses.length > 0 ? ` (${uses.join(', ')})` : ''}`;
    })
    .join(', ');
}

/**
 * Read a file of predictors for the model of a trait, and have the model use them: the setting that
 * holds them is shown only with the settings that make the model a GLM, so those are set too. The
 * predictors given on the command line take the place of any the template has: `given` holds the
 * traits that have had some, so that a second file for a trait adds to the first.
 */
async function addPredictorsOption(doc: AnalysisDocument, registry: ModuleRegistry, text: string, given: Set<string>): Promise<void> {
  const [name, path] = splitAssignment('--predictors', text);
  const trait = (doc.traits ?? []).find((t) => t.name === name);
  if (!trait) throw new UsageError(`--predictors: there is no trait called "${name}"`);
  const instance = doc.components.find((c) => c.id === trait.model);
  const [key, field] = Object.entries((instance && registry.get(instance.module)?.options) ?? {}).find(([, f]) => f.type === 'predictors') ?? [];
  if (!instance || !key || !field) throw new UsageError(`--predictors: the model of "${name}" does not take predictors`);
  let read;
  try {
    read = parsePredictors(await readFile(path, 'utf8'), basename(path));
  } catch (e) {
    throw new FileError(path, errorText(e));
  }
  const existing = given.has(name) ? instance.options[key] : [];
  given.add(name);
  instance.options[key] = addPredictors(isPredictorList(existing) ? existing : [], read);
  for (const condition of [field.visibleWhen ?? []].flat() as Condition[]) {
    if ('equals' in condition) instance.options[condition.field] = condition.equals;
  }
  console.error(`Read ${read.length === 1 ? 'a predictor' : `${read.length} predictors`} of ${name} from ${path}: ${describePredictors(read)}`);
}

function addTimeline(doc: AnalysisDocument, text: string): void {
  const [name, spec] = splitAssignment('--timeline', text);
  const base = { id: `timeline-${name}`, name };
  const regular = /^(\d+)x([\d.]+)([a-z]+)$/.exec(spec);
  let timeline: Timeline;
  if (regular) {
    if (!(regular[3] in TIME_UNITS)) throw new UsageError(`--timeline: unknown unit of time "${regular[3]}"`);
    timeline = { ...base, kind: 'regular', epochCount: Number(regular[1]), duration: Number(regular[2]), units: regular[3] as TimeUnit };
  } else if (spec.startsWith('ago:')) {
    timeline = { ...base, kind: 'heights', heights: spec.slice(4).split(',').map(Number) };
  } else {
    timeline = { ...base, kind: 'dates', dates: spec.split(',') };
  }
  doc.timelines = [...(doc.timelines ?? []).filter((t) => t.name !== name), timeline];
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      template: { type: 'string', short: 't' },
      data: { type: 'string', short: 'd', multiple: true },
      // accepted as an alias of --data
      fasta: { type: 'string', short: 'f', multiple: true },
      metadata: { type: 'string', multiple: true },
      'discrete-trait': { type: 'string', multiple: true },
      'continuous-trait': { type: 'string', multiple: true },
      predictors: { type: 'string', multiple: true },
      'date-column': { type: 'string' },
      codon: { type: 'string' },
      'codon-link': { type: 'string' },
      output: { type: 'string', short: 'o' },
      name: { type: 'string', short: 'n' },
      set: { type: 'string', short: 's', multiple: true },
      'taxon-set': { type: 'string', multiple: true },
      clade: { type: 'string', multiple: true },
      exclude: { type: 'string', multiple: true },
      timeline: { type: 'string', multiple: true },
      'time-scale': { type: 'string' },
      origin: { type: 'string' },
      'date-field': { type: 'string' },
      'date-delimiter': { type: 'string' },
      'no-dates': { type: 'boolean' },
      module: { type: 'string', short: 'm', multiple: true },
      ask: { type: 'string', multiple: true },
      description: { type: 'string' },
      lang: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });

  const command = positionals[0];
  if (values.version) {
    console.log(BEAUTIQUE_VERSION);
    return 0;
  }
  if (values.help || !command) {
    console.log(USAGE);
    return command || values.help ? 0 : 1;
  }

  // the language is set at once, for problems with the module files, and again when their translations are known
  const locale = values.lang ?? 'en';
  t = createTranslator(locale, coreCatalogs);
  const registry = await loadRegistry(values.module ?? []);
  t = createTranslator(locale, coreCatalogs, registry.source, templateSource);

  if (command === 'modules') {
    for (const module of registry.all()) {
      console.log(`${module.id.padEnd(28)} ${t(slotLabel(module.slot))}: ${localiseModule(module, t).label}`);
    }
    return 0;
  }

  if (command === 'templates') {
    for (const template of builtinTemplates) {
      console.log(`${template.id.padEnd(28)} ${t(templateTitle(template))}`);
      console.log(`${' '.repeat(28)} ${t(templateDescription(template))}`);
    }
    return 0;
  }

  if (command === 'template') {
    if (!positionals[1]) throw new UsageError('template needs a project file');
    const project = await loadDocument(positionals[1]);
    for (const path of values.ask ?? []) {
      if (!settingField(project, registry, path)) throw new UsageError(`--ask: unknown setting "${path}" (see "describe")`);
    }
    const template = makeTemplate(project, { description: values.description, ask: values.ask });
    if (values.name) template.name = values.name;
    const output = values.output ?? `${project.name}.template.json`;
    await writeFile(output, `${JSON.stringify(template, null, 1)}\n`);
    console.error(`Wrote ${output}: asks for ${template.template?.ask.join(', ') || 'nothing'}`);
    return 0;
  }

  if (command === 'import') {
    const source = positionals[1];
    if (!source) throw new UsageError('import needs a BEAST XML file');
    if (!existsSync(source)) throw new UsageError(`"${source}" is not a file`);
    let imported: ImportResult;
    try {
      imported = importBeastXml(await readFile(source, 'utf8'), source, registry);
    } catch (e) {
      throw new FileError(source, errorText(e));
    }
    const { doc, report } = imported;
    if (values.name) doc.name = values.name;
    console.error(describeImport(report));
    // what the analysis still needs before a BEAST file can be written from it
    for (const issue of generate(doc, registry, { elideSequences: true }).issues) {
      console.error(`${issue.severity === 'error' ? 'Error' : 'Warning'}: ${t.text(issueText(issue))}`);
    }
    const output = values.output ?? `${fileStemOf(doc)}.beautique.json`;
    await writeFile(output, `${JSON.stringify(doc, null, 1)}\n`);
    console.error(`Wrote ${output}`);
    return 0;
  }

  if (command === 'describe') {
    const source = positionals[1] ?? values.template;
    const doc = await loadDocument(source);
    applySettings(doc, registry, values.set ?? []);
    console.log(describe(doc, registry, existsSync(source ?? '') ? undefined : findTemplate(source ?? 'default')));
    return 0;
  }

  if (command !== 'generate') throw new UsageError(`Unknown command "${command}"`);

  const dataPaths = [...(values.data ?? []), ...(values.fasta ?? [])];
  let doc = await loadDocument(values.template);
  if (dataPaths.length > 0) {
    if (doc.data.alignments.length > 0) {
      throw new UsageError('The project already contains sequence data; --data can only be used with a template');
    }
    // each file is added in turn: an alignment, or the data of a BEAST file
    doc = structuredClone(doc);
    doc.kind = 'project';
    for (const path of dataPaths) {
      const text = await readFile(path, 'utf8');
      const name = basename(path, extname(path));
      const had = doc.data.alignments.length;
      if (/\.xml$/i.test(path) || /^\s*</.test(text)) {
        try {
          console.error(describeImport(addBeastData(doc, text, path, registry)));
        } catch (e) {
          throw new FileError(path, errorText(e));
        }
      } else {
        let n = 1;
        while (doc.data.alignments.some((a) => a.id === `alignment-${n}`)) n++;
        const alignment = alignmentFromText(text, `alignment-${n}`, name);
        attachAlignment(doc, alignment);
        doc.data.alignments = [...doc.data.alignments, alignment];
      }
      // the analysis is named after the first file that gave it sequences
      if (had === 0 && doc.data.alignments.length > 0 && doc.name === 'analysis' && !values.name) doc.name = name;
    }
    if (doc.data.dates.mode === 'auto') {
      doc.data.dates = detectDateSpec(doc.data.alignments.flatMap((a) => a.sequences.map((s) => s.label)));
    }
  } else if (doc.data.alignments.length === 0) {
    throw new UsageError('No sequence data: give at least one --data file');
  }

  for (const path of values.metadata ?? []) {
    const content = await readFile(path, 'utf8');
    if (!looksLikeTable(content)) throw new UsageError(`${path} is not a CSV or TSV table`);
    const tables = (doc.data.tables ??= []);
    let n = tables.length + 1;
    while (tables.some((t) => t.id === `table-${n}`)) n++;
    tables.push(parseTable(content, `table-${n}`, basename(path, extname(path))));
  }

  if (values.codon !== undefined) {
    if (values.codon !== '12+3' && values.codon !== '1+2+3') throw new UsageError('--codon must be 12+3 or 1+2+3');
    for (const alignment of doc.data.alignments) setCodonScheme(doc, alignment, values.codon);
  }
  if (values['codon-link'] !== undefined) {
    const kinds = ['substitution', 'frequencies', 'heterogeneity'] as const;
    const wanted = values['codon-link'].split(',').map((k) => k.trim()).filter((k) => k !== '');
    const unknown = wanted.filter((k) => !(kinds as readonly string[]).includes(k));
    if (unknown.length > 0) throw new UsageError(`--codon-link: "${unknown[0]}" is not one of ${kinds.join(', ')}`);
    const links = Object.fromEntries(kinds.map((k) => [k, wanted.includes(k)]));
    for (const row of partitionRows(doc)) setCodonLinks(doc, row.id, links);
  }

  if (values['no-dates']) {
    doc.data.dates = { ...doc.data.dates, mode: 'none' };
  } else if (values['date-column'] !== undefined) {
    const source = parseValueSource(values['date-column'], doc.data);
    if (source.kind !== 'column') throw new UsageError('--date-column takes the name of a metadata column');
    doc.data.dates = { ...doc.data.dates, mode: 'column', table: source.table, column: source.column };
  } else if (values['date-field'] !== undefined) {
    const n = Number(values['date-field']);
    if (!Number.isInteger(n) || n === 0) throw new UsageError('--date-field must be a non-zero whole number');
    doc.data.dates = {
      mode: 'labelField',
      delimiter: values['date-delimiter'] ?? (doc.data.dates.mode === 'none' ? '|' : doc.data.dates.delimiter),
      field: n > 0 ? n - 1 : n,
    };
  } else if (values['date-delimiter'] !== undefined) {
    throw new UsageError('--date-delimiter needs --date-field');
  }

  for (const text of values.exclude ?? []) await excludeTaxa(doc, text);
  for (const text of values['taxon-set'] ?? []) await addTaxonSet(doc, '--taxon-set', text, false);
  for (const text of values.clade ?? []) await addTaxonSet(doc, '--clade', text, true);
  for (const text of values.timeline ?? []) addTimeline(doc, text);
  if (values.origin !== undefined) doc.timeOrigin = values.origin;
  if (values['time-scale'] !== undefined) {
    if (!(values['time-scale'] in TIME_SCALES)) {
      throw new UsageError(`--time-scale: "${values['time-scale']}" is not one of ${Object.keys(TIME_SCALES).join(', ')}`);
    }
    doc.timeScale = values['time-scale'] as TimeScale;
  }
  for (const text of values['discrete-trait'] ?? []) addTraitOption(doc, '--discrete-trait', text, 'discrete');
  for (const text of values['continuous-trait'] ?? []) addTraitOption(doc, '--continuous-trait', text, 'continuous');
  const withPredictors = new Set<string>();
  for (const text of values.predictors ?? []) await addPredictorsOption(doc, registry, text, withPredictors);

  if (values.name) setSetting(doc, registry, 'name', values.name);
  const given = new Set<string>([...(values.name ? ['name'] : []), ...applySettings(doc, registry, values.set ?? [])]);
  // a skygrid with no timeline (chosen with --set, or of a template) is given one that fits the dates
  if (doc.data.alignments.length > 0) giveSkygridTimeline(doc, doc.tree.treePrior);

  const unanswered = (values.template && dataPaths.length > 0 ? (doc.template?.ask ?? []) : []).filter((path) => !given.has(path));
  if (unanswered.length > 0) {
    console.error(`Note: using the template's values for: ${unanswered.join(', ')}`);
  }

  const result = generate(doc, registry);
  for (const issue of result.issues) {
    console.error(`${issue.severity === 'error' ? 'Error' : 'Warning'}: ${t.text(issueText(issue))}`);
  }
  if (result.xml === undefined) return 1;

  const output = values.output ?? `${fileStemOf(doc)}.xml`;
  await writeFile(output, result.xml);
  const dated = result.taxa.filter((t) => t.date !== undefined);
  const dates = dated.map((t) => t.date as number);
  console.error(
    `Wrote ${output}: ${result.taxa.length} taxa${result.excluded.length > 0 ? ` (${result.excluded.length} excluded)` : ''}, ` +
      (dated.length > 0
        ? `tip dates ${Math.min(...dates).toFixed(2)} to ${Math.max(...dates).toFixed(2)}`
        : 'no tip dates'),
  );
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    console.error(`Error: ${e instanceof FileError ? `${e.path}: ${t.text(e.problem)}` : t.text(errorText(e))}`);
    if (e instanceof UsageError || (e as { code?: string })?.code?.startsWith('ERR_PARSE_ARGS')) {
      console.error('Run "beautique --help" for usage.');
    }
    process.exitCode = 1;
  },
);
