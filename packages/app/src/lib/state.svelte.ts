import {
  alignmentFromText,
  assertDocument,
  attachAlignment,
  detachAlignment,
  detectDateSpec,
  toggleBlock,
  type BlockDefinition,
  fileStemOf,
  generate,
  looksLikeTable,
  makeTemplate,
  ModuleRegistry,
  errorText,
  msg,
  readModuleFile,
  parseTable,
  partitionRows,
  schemaRefs,
  settingField,
  type AlignmentData,
  type MetadataTable,
  type AnalysisDocument,
  type GenerateResult,
  type ImportReport,
  type Issue,
  type OperatorOverride,
  type ParameterOverride,
  type SchemaRefs,
  type TaxonSet,
  convertTimeline,
  parseOrigin,
  timeScaleOf,
  type Timeline,
  type TimeScale,
  type Trait,
  type ModuleDefinition,
  type Msg,
  type TranslationPack,
  type Slot,
} from '@beautique/core';
import { addBuiltinTranslations, builtinBlocks,
  builtinModules, defaultTemplate, addBeastData, findTemplate, giveSkygridTimeline, importBeastXml, templateTitle, upgradeProject, type ImportResult } from '@beautique/modules';

/** A registry that the interface follows: what is drawn from it is redrawn when a module is added. */
class ReactiveRegistry extends ModuleRegistry {
  private version = $state(0);

  override register(module: ModuleDefinition): void {
    super.register(module);
    this.version++;
  }

  override get(id: string): ModuleDefinition | undefined {
    void this.version;
    return super.get(id);
  }

  override all(): ModuleDefinition[] {
    void this.version;
    return super.all();
  }

  override addTranslations(pack: TranslationPack): void {
    super.addTranslations(pack);
    this.version++;
  }

  override addBlock(block: BlockDefinition): void {
    super.addBlock(block);
    this.version++;
  }

  override get blocks(): BlockDefinition[] {
    void this.version;
    return super.blocks;
  }

  /** Changes whenever a module or a translation is added: what is made from the registry is then made again. */
  get revision(): number {
    return this.version;
  }
}

export const registry = new ReactiveRegistry();
for (const module of builtinModules) registry.register(module);
for (const block of builtinBlocks) registry.addBlock(block);
addBuiltinTranslations(registry);

/**
 * A table of more rows than this is long: its card gives way to the others and scrolls. (The card is told
 * by a class, not by a `:has()` rule that counts its rows: Safari works such a rule out again for every row
 * that moves, which made sorting a table of a thousand taxa take seconds.)
 */
export const LONG_TABLE = 6;

export type StepId =
  | 'start'
  | 'data'
  | 'settings'
  | 'dates'
  | 'taxonSets'
  | 'timelines'
  | 'traits'
  | 'partitions'
  | 'clock'
  | 'tree'
  | 'priors'
  | 'operators'
  | 'mcmc'
  | 'generate'
  | 'saveTemplate';

/**
 * The steps, in order. With a template in use only the `guided` ones are
 * shown, and `settings` (what the template asks for) stands in for the rest.
 */
export const STEPS: { id: StepId; guided?: 'also' | 'only' }[] = [
  { id: 'start', guided: 'also' },
  { id: 'data', guided: 'also' },
  { id: 'settings', guided: 'only' },
  { id: 'dates' },
  { id: 'taxonSets' },
  { id: 'timelines' },
  { id: 'traits' },
  { id: 'partitions' },
  { id: 'clock' },
  { id: 'tree' },
  { id: 'priors' },
  { id: 'operators' },
  { id: 'mcmc' },
  { id: 'generate', guided: 'also' },
  { id: 'saveTemplate' },
];

/** A module file the user has loaded: the modules in it, and the languages it has translations of modules in. */
export interface LoadedModuleFile {
  file: string;
  modules: { id: string; slot: Slot }[];
  /** The ids of the blocks it offers. */
  blocks: string[];
  languages: string[];
}

/** Something that went wrong with a file, for an `ErrorMessage` to show in the language in use. */
export interface FileError {
  /** The file, when the message does not name it itself. */
  file?: string;
  text: Msg | string;
}

function emptyLists(doc: AnalysisDocument): AnalysisDocument {
  return {
    ...doc,
    taxonSets: doc.taxonSets ?? [],
    timelines: doc.timelines ?? [],
    traits: doc.traits ?? [],
    template: { description: doc.template?.description ?? '', ask: doc.template?.ask ?? [] },
    data: { ...doc.data, alignments: [], tables: [] },
  };
}

const SLOT_STEP: Record<Slot, StepId> = {
  // the substitution model of a partition, and its rate heterogeneity, are chosen with the partition
  substitution: 'partitions',
  siteHeterogeneity: 'partitions',
  clock: 'clock',
  tree: 'tree',
  startingTree: 'tree',
  treePrior: 'tree',
  trait: 'traits',
};

function download(content: string, fileName: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** A module file was given where data files are taken. */
/** What was loaded from a file of data, in outline. */
export interface LoadReport {
  file: string;
  loaded: Msg[];
  /** What a BEAST file has of data that could not be loaded. */
  notLoaded: Msg[];
}

class DroppedModule extends Error {
  constructor(readonly file: string) {
    super(`${file} looks like a module`);
  }
}

class AppState {
  /** The analysis document. Sequence data is kept out of it (see `alignments`). */
  doc = $state<AnalysisDocument>(defaultTemplate());
  /** Sequence data, held outside deep reactive state so large alignments stay cheap. */
  alignments = $state.raw<AlignmentData[]>([]);
  /** Metadata tables, held outside deep reactive state like the sequence data. */
  tables = $state.raw<MetadataTable[]>([]);
  private current = $state<StepId>('start');
  /** True while a template is in use and only the settings it asks for are shown. */
  guided = $state(false);
  /** Whether the analysis was started from a template, whether or not all the steps are shown since. */
  templated = $state(false);
  /** The title of the built-in template in use, if the analysis started from one. */
  /** The id of the built-in template in use, if the analysis started from one. */
  templateId = $state<string | null>(null);
  importError = $state<FileError | null>(null);
  /** What was made of the BEAST file that the analysis was loaded from, until it is dismissed. */
  importReport = $state.raw<ImportReport | null>(null);
  /** What was loaded from each of the files of data that were last loaded, in outline, until it is dismissed. */
  loaded = $state.raw<LoadReport[]>([]);
  /** The columns chosen for the table of taxa of the Data step; null until any are, when some are shown to start with. */
  taxaColumns = $state<string[] | null>(null);
  moduleFiles = $state<LoadedModuleFile[]>([]);
  moduleError = $state<FileError | null>(null);

  /** The title of the built-in template in use, as a message. */
  get templateTitle(): Msg | null {
    const template = this.templateId === null ? undefined : findTemplate(this.templateId);
    return template ? templateTitle(template) : null;
  }

  get step(): StepId {
    return this.current;
  }

  /** Going to a step that the guided view leaves out shows all the steps. */
  set step(step: StepId) {
    const info = STEPS.find((s) => s.id === step);
    if (this.guided ? !info?.guided : info?.guided === 'only') this.guided = !this.guided;
    this.current = step;
  }

  /**
   * Put a block into the analysis as it stands, or take it out if it is in and can be taken out (see
   * `toggleBlock`). The data that is loaded is kept, and so is the rest of the design.
   */
  toggleBlock(block: BlockDefinition): void {
    toggleBlock(block, registry.blocks, this.doc, { alignments: this.alignments, tables: this.tables });
  }

  /** Leave the guided view: show every step, with the settings the template fixed. */
  showAllSteps(): void {
    this.guided = false;
    if (this.current === 'settings') this.current = 'data';
  }

  /** The steps in the navigation. */
  get steps(): typeof STEPS {
    return STEPS.filter((s) => (this.guided ? s.guided : s.guided !== 'only'));
  }

  /** What the document's template says of itself (every document in the app has this). */
  get template(): { description?: string; ask: string[] } {
    return this.doc.template ?? { ask: [] };
  }

  /** The complete document, including sequence data. */
  get document(): AnalysisDocument {
    const snapshot = $state.snapshot(this.doc) as AnalysisDocument;
    snapshot.data.alignments = this.alignments;
    snapshot.data.tables = this.tables;
    return snapshot;
  }

  /** Live result of generating the current document, with sequences elided. */
  preview: GenerateResult = $derived.by(() => generate(this.document, registry, { elideSequences: true }));

  /** The taxon sets of the document (made on first use for documents saved without any). */
  get taxonSets(): TaxonSet[] {
    return (this.doc.taxonSets ??= []);
  }

  get timelines(): Timeline[] {
    return (this.doc.timelines ??= []);
  }

  get traits(): Trait[] {
    return (this.doc.traits ??= []);
  }

  /** What reference fields can point to. */
  get refs(): SchemaRefs {
    return schemaRefs(this.doc);
  }

  /** The date of the most recent sample in decimal years, when every tip is dated. */
  get mostRecent(): number | undefined {
    const taxa = this.preview.taxa;
    if (taxa.length === 0 || taxa.some((t) => t.date === undefined)) return undefined;
    return Math.max(...taxa.map((t) => t.date as number));
  }

  /**
   * The origin of the time scale in decimal years, when one is set and in use: the tips are dated and
   * it is not before the most recent of them.
   */
  get origin(): number | undefined {
    // times before present are counted back from the most recent sample
    if (this.timeScale === 'age') return undefined;
    const origin = parseOrigin(this.doc.timeOrigin).origin;
    const mostRecent = this.mostRecent;
    return origin && mostRecent !== undefined && origin.value >= mostRecent ? origin.value : undefined;
  }

  /**
   * The date that tips without dates are taken to have: the origin, when one is set, no taxon has a date and
   * times are not given as times before present. Timelines can then have their transitions at dates; without
   * it there is no date for the present, and they are given in years before it.
   */
  get tipDate(): number | undefined {
    if (this.timeScale === 'age') return undefined;
    const taxa = this.preview.taxa;
    if (taxa.length === 0 || taxa.some((t) => t.date !== undefined)) return undefined;
    return parseOrigin(this.doc.timeOrigin).origin?.value;
  }

  /** The date that ages and epochs are counted back from: the origin, or the most recent sample. */
  get present(): number | undefined {
    return this.origin ?? this.mostRecent ?? this.tipDate;
  }

  /** How times are given in the timelines and in the dates of the taxa in the BEAST file. */
  get timeScale(): TimeScale {
    return timeScaleOf(this.doc);
  }

  /** Change the time scale, and give the transitions of the timelines in the new one where that can be done. */
  setTimeScale(scale: TimeScale): void {
    const present = this.present;
    this.doc.timelines = this.timelines.map((t) => convertTimeline($state.snapshot(t), scale, present));
    this.doc.timeScale = scale;
  }

  /** Leave taxa out of the analysis, or (with `exclude` false) bring them back. */
  setExcluded(keys: Iterable<string>, exclude: boolean): void {
    const excluded = new Set(this.doc.data.excluded ?? []);
    for (const key of keys) {
      if (exclude) excluded.add(key);
      else excluded.delete(key);
    }
    this.doc.data.excluded = excluded.size > 0 ? [...excluded] : undefined;
  }

  /** How many of a taxon set's taxa are in the analysis. */
  sizeOf(set: TaxonSet): number {
    const keys = new Set(this.preview.taxa.map((t) => t.key));
    return set.taxa.filter((key) => keys.has(key)).length;
  }

  get labels(): string[] {
    return this.alignments.flatMap((a) => a.sequences.map((s) => s.label));
  }

  get fileStem(): string {
    return fileStemOf(this.doc);
  }

  private newAlignmentId(): string {
    for (let n = 1; ; n++) {
      const id = `alignment-${n}`;
      if (!this.alignments.some((a) => a.id === id)) return id;
    }
  }

  /**
   * Import FASTA or NEXUS alignments or metadata tables (CSV, TSV), or open a project or template (JSON),
   * or load a BEAST file (XML): as an analysis, which takes the place of the one there is, or for its
   * data alone, which is added to the data there is. Every file is imported, whatever mixture of kinds
   * they are; one that cannot be read is reported and does not stop the others. What was loaded from
   * each file of data is kept, in outline, for the Data step to show.
   */
  async importFiles(files: Iterable<File>, beastFile: 'analysis' | 'data' = 'analysis'): Promise<void> {
    this.importError = null;
    // Copied first: a file input's list is emptied when the input is reset, before the files are read.
    const list = [...files];
    // All are read at once, while they can be: Safari does not let the later files of a file input or of
    // a drop be read once the input is reset or the drop is over.
    const contents = await Promise.all(list.map((file) => file.text().catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))))));
    const wasAuto = this.doc.data.dates.mode === 'auto';
    const reports: LoadReport[] = [];
    let failure: unknown;
    list.forEach((file, i) => {
      try {
        const content = contents[i];
        if (content instanceof Error) throw content;
        if (/\.m?js$/i.test(file.name)) throw new DroppedModule(file.name);
        if (/^\s*\{/.test(content)) {
          this.open(content);
          // what was loaded before it has gone
          reports.length = 0;
          return;
        }
        const name = file.name.replace(/\.[^.]+$/, '').replace(/\s+/g, '_');
        if (/\.xml$/i.test(file.name) || /^\s*</.test(content)) {
          if (beastFile === 'data') {
            const { loaded, notLoaded } = this.addBeastData(content, file.name, name);
            reports.push({ file: file.name, loaded, notLoaded });
          } else {
            this.openImported(importBeastXml(content, file.name, registry));
            reports.length = 0;
          }
          return;
        }
        if (/\.(csv|tsv|tab)$/i.test(file.name) || looksLikeTable(content)) {
          let n = 1;
          while (this.tables.some((t) => t.id === `table-${n}`)) n++;
          const table = parseTable(content, `table-${n}`, name);
          this.tables = [...this.tables, table];
          const size = { rows: table.rows.length, columns: table.columns.length };
          reports.push({ file: file.name, loaded: [msg('import.loaded.metadata', { name: table.name, ...size })], notLoaded: [] });
          return;
        }
        const alignment = alignmentFromText(content, this.newAlignmentId(), name);
        if (this.alignments.length === 0 && this.doc.name === 'analysis') this.doc.name = name;
        attachAlignment(this.doc, alignment);
        this.alignments = [...this.alignments, alignment];
        this.doc.kind = 'project';
        if (this.doc.data.dates.mode === 'auto') this.detectDates();
        // a skygrid with no timeline yet (of a template) is given one that fits the dates
        giveSkygridTimeline(this.doc, this.doc.tree.treePrior, this.document.data);
        // the partitions it was made: one, or one for each character set of a NEXUS file
        const partitions = partitionRows(this.doc).filter((row) => row.alignment === alignment.id).map((row) => row.name || alignment.name);
        const size = { sequences: alignment.sequences.length, sites: alignment.sequences[0]?.sequence.length ?? 0 };
        reports.push({
          file: file.name,
          loaded: [msg('import.loaded.alignment', { name: alignment.name, ...size }), msg('import.loaded.partitions', { count: partitions.length, names: partitions })],
          notLoaded: [],
        });
      } catch (e) {
        failure ??= e;
      }
    });
    // dates that were to be detected are looked for again with everything loaded: they may be in a table that came after the sequences
    if (wasAuto && this.alignments.length > 0 && this.doc.data.dates.mode === 'none') this.detectDates();
    if (reports.length > 0) this.loaded = reports;
    if (failure !== undefined) this.importError = failure instanceof DroppedModule ? { file: failure.file, text: '' } : { text: errorText(failure) };
  }

  /**
   * Add the data of a BEAST file to the analysis: its taxa, its sequences as partitions, and its traits.
   * The models and the settings stay as they are. The file is read into a copy of the analysis, so that
   * one that cannot be read leaves the analysis as it was.
   */
  private addBeastData(content: string, fileName: string, name: string): ImportReport {
    const doc = this.document;
    const report = addBeastData(doc, content, fileName, registry);
    // an analysis that has no name is named after its first sequences, as it is from any file of them
    if (this.alignments.length === 0 && doc.data.alignments.length > 0 && doc.name === 'analysis') doc.name = name;
    this.alignments = doc.data.alignments;
    this.tables = doc.data.tables ?? [];
    this.doc = emptyLists(doc);
    if (this.alignments.length > 0 && this.doc.data.dates.mode === 'auto') this.detectDates();
    return report;
  }

  removeAlignment(id: string): void {
    detachAlignment(this.doc, id);
    this.alignments = this.alignments.filter((a) => a.id !== id);
    if (this.alignments.length === 0) {
      this.doc.kind = 'template';
      this.doc.data.dates = { ...this.doc.data.dates, mode: 'auto' };
    }
  }

  removeTable(id: string): void {
    this.tables = this.tables.filter((t) => t.id !== id);
    // labels are no longer made from its columns
    const fields = this.doc.data.labelFields?.filter((field) => field.table !== id);
    this.doc.data.labelFields = fields && fields.length > 0 ? fields : undefined;
    if (this.doc.data.dates.mode === 'column' && this.doc.data.dates.table === id) this.detectDates();
  }

  updateTable(id: string, patch: Partial<MetadataTable>): void {
    this.tables = this.tables.map((t) => (t.id === id ? { ...t, ...patch } : t));
  }

  updateAlignment(id: string, patch: Partial<AlignmentData>): void {
    this.alignments = this.alignments.map((a) => (a.id === id ? { ...a, ...patch } : a));
  }

  detectDates(): void {
    this.doc.data.dates = detectDateSpec(this.labels, this.tables);
  }

  /** Replace the current analysis with a saved project or template. */
  open(json: string): void {
    const parsed: unknown = JSON.parse(json);
    assertDocument(parsed);
    upgradeProject(parsed);
    if (parsed.kind === 'template' && parsed.data.alignments.length === 0) {
      this.useTemplate(parsed, null);
      return;
    }
    this.alignments = parsed.data.alignments;
    this.tables = parsed.data.tables ?? [];
    this.doc = emptyLists(parsed);
    this.templateId = null;
    this.guided = false;
    this.templated = false;
    this.importReport = null;
    this.loaded = [];
    this.step = 'data';
    this.markSaved();
  }

  /**
   * Replace the current analysis with one made from a BEAST file. It is shown with the report of what was
   * and was not loaded, and is work that is not saved: it is a project only once it is saved as one.
   */
  openImported(result: ImportResult): void {
    this.alignments = result.doc.data.alignments;
    this.tables = result.doc.data.tables ?? [];
    this.doc = emptyLists(result.doc);
    this.templateId = null;
    this.guided = false;
    this.templated = false;
    this.importReport = result.report;
    this.loaded = [];
    this.current = 'start';
  }

  /**
   * Start again from a template, keeping the data that is loaded. With
   * `guided`, only the settings the template asks for are shown.
   */
  useTemplate(template: AnalysisDocument, id: string | null, guided = true): void {
    const doc = emptyLists(structuredClone(template));
    for (const alignment of this.alignments) attachAlignment(doc, alignment);
    if (this.alignments.length > 0) {
      doc.kind = 'project';
      // which taxa are excluded goes with the data, not the design
      doc.data.excluded = $state.snapshot(this.doc.data.excluded);
      if (doc.name === 'analysis') doc.name = this.doc.name;
    }
    this.doc = doc;
    if (this.alignments.length > 0 && doc.data.dates.mode === 'auto') this.detectDates();
    // a skygrid of the template is given a timeline that fits the dates
    if (this.alignments.length > 0) giveSkygridTimeline(this.doc, this.doc.tree.treePrior, this.document.data);
    this.templateId = id;
    this.guided = guided;
    this.templated = guided || id !== null;
    this.current = 'data';
    // choosing a template to start from is not work to lose
    if (this.alignments.length === 0 && this.tables.length === 0) this.markSaved();
  }

  /** Save the design without the data, as a template that asks for the settings listed in it. */
  saveTemplate(): void {
    const doc = $state.snapshot(this.doc) as AnalysisDocument;
    // settings that were ticked and have since gone (their model was changed) are not asked for
    const ask = this.template.ask.filter((path) => settingField(doc, registry, path) !== undefined);
    const template = makeTemplate(doc, { ask });
    download(`${JSON.stringify(template, null, 1)}\n`, `${this.fileStem}.template.json`, 'application/json');
  }

  /**
   * Load module files (JavaScript ES modules) and add their modules to the
   * registry. This runs the code in the files, so it is only done when the
   * user picks them for that purpose.
   */
  async loadModules(files: Iterable<File>): Promise<void> {
    this.moduleError = null;
    for (const file of [...files]) {
      const url = URL.createObjectURL(new Blob([await file.text()], { type: 'text/javascript' }));
      try {
        const { modules, translations, blocks } = readModuleFile(await import(/* @vite-ignore */ url));
        for (const module of modules) registry.register(module);
        for (const block of blocks) registry.addBlock(block);
        for (const pack of translations) registry.addTranslations(pack);
        const languages = [...new Set([...modules.flatMap((m) => Object.keys(m.translations ?? {})), ...translations.flatMap((p) => Object.keys(p))])];
        this.moduleFiles.push({ file: file.name, modules: modules.map(({ id, slot }) => ({ id, slot })), blocks: blocks.map(({ id }) => id), languages });
      } catch (e) {
        this.moduleError = { file: file.name, text: errorText(e) };
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  }

  /** Save the whole analysis, including the sequence data, as a project file. */
  saveProject(): void {
    download(JSON.stringify(this.document, null, 1), `${this.fileStem}.beautique.json`, 'application/json');
    this.markSaved();
  }

  /** The analysis as it was when it was last saved, opened or started afresh. */
  private saved = '';

  constructor() {
    this.markSaved();
  }

  private markSaved(): void {
    this.saved = JSON.stringify(this.document);
  }

  /**
   * Whether the analysis has changed since it was last saved as a project, opened or started afresh: what
   * would be lost if the page were reloaded or closed.
   */
  get unsaved(): boolean {
    return JSON.stringify(this.document) !== this.saved;
  }

  /** Generate the full XML (with sequences) and offer it as a download. */
  downloadXml(): void {
    const result = generate(this.document, registry);
    if (result.xml !== undefined) download(result.xml, `${this.fileStem}.xml`, 'application/xml');
  }

  /** Change a parameter's override; removes the entry when nothing is overridden. */
  overrideParameter(key: string, patch: ParameterOverride): void {
    const next = { ...this.doc.parameters[key], ...patch };
    if (next.value === undefined) delete next.value;
    if (next.prior === undefined) delete next.prior;
    if (Object.keys(next).length === 0) delete this.doc.parameters[key];
    else this.doc.parameters[key] = next;
  }

  overrideOperator(key: string, patch: OperatorOverride): void {
    const next = { ...this.doc.operators[key], ...patch };
    for (const k of Object.keys(next) as (keyof OperatorOverride)[]) {
      if (next[k] === undefined) delete next[k];
    }
    if (Object.keys(next).length === 0) delete this.doc.operators[key];
    else this.doc.operators[key] = next;
  }

  /** The step an issue belongs to, for badges in the navigation. */
  stepOf(issue: Issue): StepId {
    const path = issue.path ?? '';
    if (this.guided && this.template.ask.includes(path)) return 'settings';
    if (path === 'mcmc.operatorStrategy') return 'operators';
    if (path.startsWith('mcmc.') || path === 'name') return 'mcmc';
    if (path.startsWith('parameters.')) return 'priors';
    if (path.startsWith('operators.')) return 'operators';
    if (path === 'taxonSets' || path === 'timelines' || path === 'traits' || path === 'dates' || path === 'partitions') return path;
    const m = /^models\.([^.]+)\./.exec(path);
    const instance = m && this.doc.components.find((c) => c.id === m[1]);
    if (instance) return SLOT_STEP[instance.slot];
    return 'data';
  }

  reset(): void {
    this.doc = defaultTemplate();
    this.alignments = [];
    this.tables = [];
    this.templateId = null;
    this.guided = false;
    this.templated = false;
    this.current = 'start';
    this.importError = null;
    this.importReport = null;
    this.loaded = [];
    this.markSaved();
  }
}

export const app = new AppState();
