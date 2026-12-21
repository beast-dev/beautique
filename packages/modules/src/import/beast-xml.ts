/**
 * Loading a BEAST file as an analysis.
 *
 * This recovers what it can of an analysis from a BEAST file: first of all its data (the taxa and
 * their dates, the sequences, the partitions, the taxon sets, the values of traits), and then the
 * choices of model that it can recognise. It is not a second format for projects: an analysis that
 * is written as a BEAST file and loaded again need not come back the same.
 *
 * The importer stands apart from the modules. It does not ask a module what it writes; it knows, by
 * the tables in this file, the elements that the built-in models are written as, and anything else
 * is left at the choices of a new analysis and reported. The one thing it takes from the modules is
 * the ids of their parameters: a parameter of the analysis that has the id of a parameter of the
 * file is given that parameter's prior and initial value, whatever module it belongs to.
 *
 * Nothing that the file holds is dropped without a word: the report lists what was loaded, what was
 * not and why, and the elements of the file that nothing was made of.
 *
 * A file can also be loaded for its data alone (`addBeastData`): its taxa, its sequences and its
 * traits are added to an analysis, whose models and settings are left as they are.
 */

import {
  addTrait,
  attachAlignment,
  attr,
  BeastXml,
  deriveTaxa,
  elementsOf,
  fileStemOf,
  generate,
  linkPartition,
  LocalisedError,
  moduleText,
  msg,
  parseDate,
  partitionRows,
  priorFromElement,
  resolveTrait,
  samePrior,
  setCodonLinks,
  setInstanceModule,
  setRowClock,
  setRowCodonScheme,
  setRowSiteHeterogeneity,
  slotLabel,
  suitablePriors,
  TIME_UNITS,
  unlinkPartition,
  validatePrior,
  type AlignmentData,
  type AnalysisDocument,
  type BeastPatterns,
  type CodonLinks,
  type CodonScheme,
  type DataSection,
  type ImportReport,
  type MetadataTable,
  type ModelInstance,
  type ModuleRegistry,
  type Msg,
  type Partition,
  type SiteRange,
  type Slot,
  type Taxon,
  type Timeline,
  type TimeScale,
  type TimeUnit,
  type Trait,
  type TraitType,
  type XmlElement,
} from '@beautique/core';
import { defaultTemplate } from '../index';
import { giveSkygridTimeline, skygridTimeline } from '../skygrid';
import { DOUBLING_TIME_UNITS } from '../treePrior/doubling-time';

export interface ImportResult {
  /** The analysis, with its data. */
  doc: AnalysisDocument;
  report: ImportReport;
}

/**
 * Elements that an analysis writes for itself from its models and settings, so that there is nothing
 * in them to load: the tree and its starting tree, the statistics, the operators, the chain and its logs.
 */
const REGENERATED = new Set([
  'treeModel',
  'coalescentSimulator',
  'treeLengthStatistic',
  'treeHeightStatistic',
  'tmrcaStatistic',
  'rateStatistic',
  'rateCovarianceStatistic',
  'statistic',
  'sumStatistic',
  'productStatistic',
  'compoundParameter',
  'operators',
  'mcmc',
  'report',
]);

/** How a starting tree is given when it is not a random one. */
const GIVEN_TREES = ['newick', 'upgmaTree', 'neighborJoiningTree', 'rescaledTree', 'empiricalTreeDistributionModel'];

/** A name that is not among those taken: the one wanted, or that with a number after it. */
function unique(wanted: string, taken: Iterable<string>): string {
  const names = new Set(taken);
  let name = wanted;
  for (let n = 2; names.has(name); n++) name = `${wanted}_${n}`;
  return name;
}

/** The first of the ids `stem-1`, `stem-2`... that is not taken. */
function numbered(stem: string, taken: Iterable<string>): string {
  const ids = new Set(taken);
  for (let n = 1; ; n++) if (!ids.has(`${stem}-${n}`)) return `${stem}-${n}`;
}

/** A number as a decimal year that `parseDate` reads: never in exponent form, and always with a decimal point. */
const decimal = (value: number): string =>
  value
    .toFixed(10)
    .replace(/0+$/, '')
    .replace(/\.$/, '.0');

const numbers = (text: string | undefined): number[] =>
  (text ?? '')
    .trim()
    .split(/\s+/)
    .filter((part) => part !== '')
    .map(Number);

class Importer {
  readonly doc: AnalysisDocument;
  readonly loaded: Msg[] = [];
  readonly notLoaded: Msg[] = [];
  /** The ids that the operators of the file refer to: a parameter among them is estimated. */
  private readonly moved = new Set<string>();
  /** Whether the file has operators at all: without them there is no telling what is estimated. */
  private readonly hasOperators: boolean;
  /** Each set of patterns of the file that is a partition of the analysis, with the partition it is. */
  private readonly partitionOf = new Map<string, Partition>();
  private table: MetadataTable | undefined;
  /** The models of the analysis that were made from models of the file, by their ids. */
  private readonly recognised = new Set<string>();
  /** The columns of the table that hold each attribute of the taxa. */
  private readonly attributeColumns = new Map<string, string[]>();
  private dated = false;
  /** How the dates of the file are written: as dates, or as times before the present. */
  private scale: TimeScale = 'decimal';
  /**
   * The data and the taxa that the analysis had, where the data of the file is added to an analysis:
   * its models and settings are then left as they are.
   */
  private readonly before: { data: DataSection; taxa: Taxon[] } | undefined;

  /** Without an analysis to add the data of the file to, one is made from the file. */
  constructor(
    private readonly xml: BeastXml,
    private readonly registry: ModuleRegistry,
    private readonly stem: string,
    into?: AnalysisDocument,
  ) {
    if (into) {
      this.doc = into;
      this.before = { data: { ...into.data }, taxa: deriveTaxa(into.data).taxa };
    } else {
      this.doc = defaultTemplate();
      this.doc.kind = 'project';
      this.doc.name = stem;
      // as a project is when the app saves it: nothing of a template to ask for
      this.doc.template = { description: '', ask: [] };
    }
    for (const operators of xml.all('operators')) this.collectReferences(operators);
    this.hasOperators = this.moved.size > 0;
  }

  /** Whether a parameter of the file is estimated: an operator moves it. */
  private estimated(parameter: XmlElement | undefined): boolean {
    const id = parameter && attr(parameter, 'id');
    return id !== undefined && this.moved.has(id);
  }

  private collectReferences(element: XmlElement): void {
    const idref = attr(element, 'idref');
    if (idref !== undefined) this.moved.add(idref);
    for (const child of elementsOf(element)) this.collectReferences(child);
  }

  run(): void {
    this.readAbout();
    this.readVersion();
    this.readData();
    this.readPartitions();
    this.readTaxonSets();
    this.readTimelines();
    this.readSequenceModels();
    this.readTreePrior();
    this.readTraits();
    this.readStartingTree();
    this.readMcmc();
    this.readPriors();
    if (this.xml.all('operators').length > 0) this.notLoaded.push(msg('import.operators'));
  }

  /** The data alone: the taxa, the sequences as partitions, and the traits. */
  addData(): void {
    this.readData();
    this.readPartitions();
    this.readTraits();
    if (this.alignmentIds.size > 0) this.doc.kind = 'project';
  }

  // ---- what the file says of itself ---------------------------------------

  /** A file that BEAUtique wrote says, in a comment, the name of the analysis, who made it and what it is. */
  private readAbout(): void {
    for (const comment of this.xml.comments) {
      const lines = comment.split(/\r?\n/);
      if (!lines.some((line) => /^\s*Analysis:/.test(line)) && !lines.some((line) => /^\s*(Authors|Description):/.test(line))) continue;
      let field: 'name' | 'authors' | 'description' | undefined;
      const found: Record<string, string> = {};
      for (const line of lines) {
        const start = /^\s*(Analysis|Authors|Description):\s?(.*)$/.exec(line);
        if (start) {
          field = start[1] === 'Analysis' ? 'name' : start[1] === 'Authors' ? 'authors' : 'description';
          found[field] = start[2];
        } else if (field) {
          // the lines after the first are set in under it
          found[field] += `\n${line.replace(/^ {1,4}/, '')}`;
        }
      }
      const name = found.name?.trim();
      const authors = found.authors?.trim();
      const description = found.description?.trim();
      if (name) this.doc.name = name;
      if (authors) this.doc.authors = authors;
      if (description) this.doc.description = description;
    }
  }

  private readVersion(): void {
    if (this.xml.version === undefined) this.notLoaded.push(msg('import.noVersion'));
    else if (!this.xml.atLeast(10, 5)) this.notLoaded.push(msg('import.older', { version: this.xml.version }));
  }

  // ---- the data -----------------------------------------------------------

  private readData(): void {
    const { xml, doc } = this;
    const alignments: AlignmentData[] = [];
    // beside any that the analysis has
    const had = doc.data.alignments;
    for (const alignment of xml.alignments) {
      xml.use(alignment.element);
      if (alignment.sequences.length === 0) continue;
      if (alignment.dataType !== 'nucleotide') {
        this.notLoaded.push(msg('import.dataType', { id: alignment.id, type: alignment.dataType }));
        continue;
      }
      const length = alignment.sequences[0].sequence.length;
      if (alignment.sequences.some((record) => record.sequence.length !== length)) {
        this.notLoaded.push(msg('import.ragged', { id: alignment.id }));
        continue;
      }
      // the name BEAUtique wrote beside it; failing that, one alignment is the data of the file and is named
      // after it, and several are told apart by their ids
      const previous = xml.root.children[xml.root.children.indexOf(alignment.element) - 1];
      const written = previous?.kind === 'comment' ? /Sequence alignment "(.+)"\. ntax=/.exec(previous.text)?.[1] : undefined;
      const wanted = written ?? (xml.alignments.length === 1 ? this.stem : alignment.id);
      const names = [...had, ...alignments].map((other) => other.name);
      alignments.push({
        id: numbered('alignment', [...had, ...alignments].map((other) => other.id)),
        name: unique(names.includes(wanted) && !names.includes(alignment.id) ? alignment.id : wanted, names),
        dataType: 'nucleotide',
        // the name of a taxon is all of it: the ids of the file are kept as they are
        labelRule: { delimiter: '', keyField: 'label' },
        sequences: alignment.sequences.map((record) => ({ label: record.taxon, sequence: record.sequence })),
      });
      this.alignmentIds.set(alignment.id, alignments[alignments.length - 1]);
      this.loaded.push(msg('import.loaded.alignment', { name: alignments[alignments.length - 1].name, sequences: alignment.sequences.length, sites: length }));
    }
    doc.data.alignments = [...had, ...alignments];
    if (!this.before) doc.data.taxonIdStyle = 'label';
    if (alignments.length === 0) this.notLoaded.push(msg(this.before ? 'import.data.noSequences' : 'import.noSequences'));

    this.readTaxaTable();
    const dated = this.dated ? xml.taxa.filter((taxon) => taxon.date).length : 0;
    this.loaded.unshift(dated > 0 ? msg('import.loaded.taxa.dated', { taxa: xml.taxa.length, dated }) : msg('import.loaded.taxa', { taxa: xml.taxa.length }));
  }

  /** The alignments of the analysis, by their ids in the file. */
  private readonly alignmentIds = new Map<string, AlignmentData>();

  /**
   * The dates and the attributes of the taxa are put in a table, as if they had come from a file of
   * metadata: the analysis then reads them from it as it reads any others.
   */
  private readTaxaTable(): void {
    const { xml, doc } = this;
    const dates = this.dateTexts();
    const names: string[] = [];
    for (const taxon of xml.taxa) for (const name of Object.keys(taxon.attributes)) if (!names.includes(name)) names.push(name);
    if (!this.before) doc.data.dates = { mode: 'none', delimiter: '|', field: -1 };
    // taxa that have no sequence are in the analysis by being in the table
    const sequenced = new Set([...this.alignmentIds.values()].flatMap((alignment) => alignment.sequences.map((record) => record.label)));
    if (!dates && names.length === 0 && xml.taxa.every((taxon) => sequenced.has(taxon.id))) return;

    const columns = ['taxon'];
    const cells: ((id: string) => string)[] = [(id) => id];
    if (dates) {
      columns.push('date');
      cells.push((id) => dates.get(id) ?? '');
    }
    const byId = new Map(xml.taxa.map((taxon) => [taxon.id, taxon]));
    for (const name of names) {
      // an attribute that is several numbers for every taxon (coordinates) is a column for each
      const values = xml.taxa.flatMap((taxon) => taxon.attributes[name] ?? []).map((value) => value.split(/\s+/));
      const width = values[0]?.length ?? 1;
      const numeric = (part: string): boolean => part === '?' || part === 'NA' || Number.isFinite(Number(part));
      const several = width > 1 && values.every((parts) => parts.length === width && parts.every(numeric));
      if (!several) {
        const column = unique(name, columns);
        columns.push(column);
        cells.push((id) => byId.get(id)?.attributes[name] ?? '');
        this.attributeColumns.set(name, [column]);
        continue;
      }
      const made: string[] = [];
      for (let i = 0; i < width; i++) {
        const column = unique(`${name}.${i + 1}`, columns);
        columns.push(column);
        made.push(column);
        cells.push((id) => byId.get(id)?.attributes[name]?.split(/\s+/)[i] ?? '');
      }
      this.attributeColumns.set(name, made);
    }
    const tables = doc.data.tables ?? [];
    const id = numbered('table', tables.map((table) => table.id));
    this.table = { id, name: `${this.stem}_taxa`, columns, rows: xml.taxa.map((taxon) => cells.map((cell) => cell(taxon.id))), keyColumn: 0 };
    doc.data.tables = [...tables, this.table];
    if (columns.length > 1) this.loaded.push(msg('import.loaded.table', { name: this.table.name, columns: columns.slice(1) }));
    if (!dates) return;

    const fromTable = { mode: 'column' as const, delimiter: '|', field: -1, table: id, column: 'date' };
    if (!this.before) {
      doc.data.dates = fromTable;
      doc.timeScale = this.scale;
      return;
    }
    // Where the dates are read from is a setting of the analysis, and stays as it is, unless the analysis
    // has no dates of its own: it is still to find them, or the way it reads them (that of a template,
    // chosen before there was any data) finds none in the taxa there now are.
    const spec = doc.data.dates;
    const undated = spec.mode === 'auto' || (spec.mode !== 'none' && deriveTaxa(doc.data).taxa.every((taxon) => taxon.date === undefined));
    if (undated && this.alignmentIds.size > 0) {
      doc.data.dates = fromTable;
      // times before the present are read as such: they are not dates of any calendar
      if (this.scale === 'age') doc.timeScale = 'age';
    } else if (spec.mode !== 'auto') {
      this.notLoaded.push(msg('import.data.dates.unused', { table: this.table.name }));
    }
  }

  /**
   * The date of each taxon as text the analysis reads, by the id of the taxon; undefined when there are
   * no dates or they cannot be kept. Dates are kept as they are written; times before the present are
   * kept as times after the oldest of them, which gives the same ages again.
   */
  private dateTexts(): Map<string, string> | undefined {
    const { xml } = this;
    const dated = xml.taxa.filter((taxon) => taxon.date);
    if (dated.length === 0) {
      // taxa that have no dates are given one by an origin: timelines can then have their transitions at dates
      const origin = this.originText();
      if (origin !== undefined) {
        this.doc.timeOrigin = origin;
        this.doc.timeScale = origin.includes('-') ? 'calendar' : 'decimal';
      }
      return undefined;
    }
    // taxa that are all of one time are not dated: there is nothing in their dates to load
    if (dated.length === xml.taxa.length && dated.every((taxon) => taxon.date?.value === dated[0].date?.value)) return undefined;
    const units = dated.find((taxon) => taxon.date?.units !== 'years')?.date?.units;
    if (units !== undefined) {
      this.notLoaded.push(msg('import.dates.units', { units }));
      return undefined;
    }
    const backwards = dated[0].date?.backwards === true;
    if (dated.some((taxon) => taxon.date?.backwards !== backwards)) {
      this.notLoaded.push(msg('import.dates.mixed'));
      return undefined;
    }
    const texts = new Map<string, string>();
    const unreadable = (value: string): undefined => {
      this.notLoaded.push(msg('import.dates.unreadable', { value }));
      return undefined;
    };
    if (backwards) {
      const ages = dated.map((taxon) => Number(taxon.date?.value));
      const bad = dated.find((_, i) => !Number.isFinite(ages[i]) || ages[i] < 0);
      if (bad) return unreadable(bad.date?.value ?? '');
      const oldest = ages.reduce((a, b) => Math.max(a, b), 0);
      if (parseDate(decimal(oldest)) === null) return unreadable(String(oldest));
      dated.forEach((taxon, i) => texts.set(taxon.id, decimal(oldest - ages[i])));
      this.scale = 'age';
      // ages are counted back from the most recent taxon here: a file that counts them from a later time loses that
      const youngest = ages.reduce((a, b) => Math.min(a, b), oldest);
      if (youngest > 0) this.notLoaded.push(msg('import.dates.offset', { youngest }));
    } else {
      for (const taxon of dated) {
        const value = taxon.date?.value ?? '';
        let text = value;
        if (parseDate(text) === null) {
          const n = Number(value);
          text = value !== '' && Number.isFinite(n) && n >= 0 ? decimal(n) : '';
        }
        if (parseDate(text) === null) return unreadable(value);
        if (text.includes('-')) this.scale = 'calendar';
        texts.set(taxon.id, text);
      }
    }
    if (dated.some((taxon) => taxon.date?.uncertainty !== undefined)) this.notLoaded.push(msg('import.dates.uncertainty'));
    if (xml.all('treeModel').some((tree) => elementsOf(tree, 'leafHeight').length > 0)) this.notLoaded.push(msg('import.dates.sampled'));

    // the date that stands as the present, where the file gives one in place of the most recent sample
    const origin = this.originText();
    if (origin !== undefined && !backwards) this.doc.timeOrigin = origin;
    this.dated = true;
    return texts;
  }

  /**
   * The origin of the time scale, where the file gives one that can be read as a date: the `<date>` with the
   * id "origin". It is not read with data that are added to an analysis, which has its own.
   */
  private originText(): string | undefined {
    const origin = this.before ? undefined : this.xml.get('origin');
    if (origin?.name !== 'date') return undefined;
    this.xml.use(origin);
    const value = attr(origin, 'value') ?? '';
    const text = parseDate(value) ? value : Number.isFinite(Number(value)) ? decimal(Number(value)) : '';
    return attr(origin, 'direction') !== 'backwards' && parseDate(text) !== null ? text : undefined;
  }

  // ---- the partitions -----------------------------------------------------

  /**
   * The partitions of the analysis are the sets of patterns of the file: one for each, with three (or
   * two) that are the codon positions of the same sites put together as one partition split by codon
   * position. An alignment that has no patterns is one partition.
   */
  private readPartitions(): void {
    const { xml, doc } = this;
    // the patterns that the likelihoods use; failing any, all but those that are only parts of others
    const inLikelihoods = new Set<string>();
    for (const likelihood of xml.all('treeDataLikelihood')) {
      for (const partition of elementsOf(likelihood, 'partition')) {
        for (const child of elementsOf(partition)) if (child.name === 'patterns' || child.name === 'mergePatterns') inLikelihoods.add(xml.idOf(child) ?? '');
      }
    }
    const parts = new Set<string>();
    for (const merged of xml.all('mergePatterns')) for (const part of elementsOf(merged, 'patterns')) parts.add(attr(part, 'idref') ?? '');
    const inUse = xml.patterns.filter((patterns) => (inLikelihoods.size > 0 ? inLikelihoods.has(patterns.id) : !parts.has(patterns.id)));
    for (const patterns of xml.patterns) xml.use(patterns.element);

    // the names are told apart from each other, and from those of the partitions that the analysis has
    const bound = doc.partitions.filter((partition) => partition.alignment !== null);
    const taken = [...bound.map((partition) => partition.name), ...bound.flatMap((partition) => partition.codon?.name ?? [])];
    const names: string[] = [];
    const distinct = (wanted: string): string => {
      const name = unique(wanted, [...taken, ...names]);
      names.push(name);
      return name;
    };
    for (const [id, alignment] of this.alignmentIds) {
      const rows = this.rowsOf(inUse.filter((patterns) => patterns.alignment === id), alignment.name);
      const whole = rows.length <= 1 && rows.every((row) => row.sites === undefined);
      for (const row of rows) row.name = distinct(row.name);
      if (!whole) alignment.charsets = rows.map((row) => ({ name: row.name, ranges: row.sites ?? [{ from: 1 }] }));
      // a partition of all the sites has the name of its patterns, where they have one
      attachAlignment(doc, { id: alignment.id, name: rows[0]?.name ?? distinct(alignment.name), ...(alignment.charsets ? { charsets: alignment.charsets } : {}) });
      const made = partitionRows(doc).filter((row) => row.alignment === alignment.id);
      rows.forEach((row, i) => {
        const base = made[i];
        if (!base) return;
        // a partition that the analysis splits by codon position already (a template's) keeps its split
        if (row.scheme !== 'none' && base.scheme === 'none') setRowCodonScheme(doc, base.id, row.scheme);
        const split = partitionRows(doc).find((candidate) => candidate.id === base.id);
        split?.partitions.forEach((partition, k) => {
          if (row.classes[k]) this.partitionOf.set(row.classes[k].id, partition);
        });
        this.rows.push({ id: base.id, scheme: row.scheme, classes: row.classes });
      });
    }
    if (names.length > 0) this.loaded.push(msg('import.loaded.partitions', { count: names.length, names }));
  }

  /** The partitions that were made, in the order of the file: the id of each as a row, and its sets of patterns. */
  private readonly rows: { id: string; scheme: CodonScheme; classes: BeastPatterns[] }[] = [];

  private rowsOf(patterns: BeastPatterns[], alignmentName: string): { name: string; sites?: SiteRange[]; scheme: CodonScheme; classes: BeastPatterns[] }[] {
    const rows: { name: string; sites?: SiteRange[]; scheme: CodonScheme; classes: BeastPatterns[] }[] = [];
    const third = (range: SiteRange | undefined, from: number, to: number | undefined): boolean =>
      range !== undefined && range.every === 3 && (range.from ?? 1) === from && range.to === to;
    const named = (id: string, codon: boolean): string => {
      let name = id.replace(/\.?patterns$/, '');
      if (codon) name = name.replace(/\.?CP[123](\+[23])?$/, '');
      return name === '' ? alignmentName : name;
    };
    const base = (from: number, to: number | undefined): SiteRange[] | undefined =>
      from === 1 && to === undefined ? undefined : [{ from, ...(to === undefined ? {} : { to }) }];
    for (let i = 0; i < patterns.length; ) {
      const [a, b, c] = [patterns[i], patterns[i + 1], patterns[i + 2]];
      const first = a.ranges[0];
      const from = first.from ?? 1;
      const sites = base(from, first.to);
      if (a.ranges.length === 1 && b?.ranges.length === 1 && c?.ranges.length === 1 && third(first, from, first.to) && third(b.ranges[0], from + 1, first.to) && third(c.ranges[0], from + 2, first.to)) {
        rows.push({ name: named(a.id, true), ...(sites ? { sites } : {}), scheme: '1+2+3', classes: [a, b, c] });
        i += 3;
      } else if (a.ranges.length === 2 && b?.ranges.length === 1 && third(first, from, first.to) && third(a.ranges[1], from + 1, first.to) && third(b.ranges[0], from + 2, first.to)) {
        rows.push({ name: named(a.id, true), ...(sites ? { sites } : {}), scheme: '12+3', classes: [a, b] });
        i += 2;
      } else {
        const all = a.ranges.length === 1 && from === 1 && first.to === undefined && first.every === undefined;
        rows.push({ name: named(a.id, false), ...(all ? {} : { sites: a.ranges }), scheme: 'none', classes: [a] });
        i += 1;
      }
    }
    return rows;
  }

  // ---- taxon sets ---------------------------------------------------------

  private readTaxonSets(): void {
    const { xml, doc } = this;
    const known = new Set(xml.taxa.map((taxon) => taxon.id));
    // the sets that the prior holds to be clades
    const held = new Set<string>();
    for (const boolean of xml.all('booleanLikelihood')) for (const child of elementsOf(boolean)) held.add(xml.idOf(child) ?? '');
    const clades = new Set<string>();
    for (const statistic of xml.all('monophylyStatistic')) {
      const set = elementsOf(elementsOf(statistic, 'mrca')[0] ?? statistic, 'taxa')[0];
      if (set && held.has(attr(statistic, 'id') ?? '')) clades.add(xml.idOf(set) ?? '');
      xml.use(statistic);
    }
    const names: string[] = [];
    for (const set of xml.taxonSets) {
      xml.use(set.element);
      const taxa = set.taxa.filter((id) => known.has(id));
      if (taxa.length === 0) continue;
      let name = set.id.trim().replace(/\s+/g, '_');
      for (let n = 2; names.includes(name); n++) name = `${set.id}_${n}`;
      names.push(name);
      (doc.taxonSets ??= []).push({ id: `taxonset-${name}`, name, taxa, ...(clades.has(set.id) ? { monophyletic: true } : {}) });
    }
    if (names.length > 0) this.loaded.push(msg('import.loaded.taxonSets', { count: names.length, names }));
  }

  // ---- timelines -----------------------------------------------------------

  /**
   * A timeline is written as an `<epochs>` element: so many epochs of a length, or transitions at times
   * before the present or at dates. The dates are written with the most recent first.
   */
  private readTimelines(): void {
    const { xml, doc } = this;
    const names: string[] = [];
    for (const epochs of elementsOf(xml.root, 'epochs')) {
      const id = attr(epochs, 'id');
      if (id === undefined) continue;
      const name = id.replace(/\.epochs$/, '');
      const base = { id: `timeline-${name}`, name };
      const times = (attr(epochs, 'transitionTimes') ?? '').trim().split(/\s+/).filter((time) => time !== '');
      const dates = elementsOf(epochs, 'date').flatMap((date) => attr(date, 'value') ?? []);
      const count = Number(attr(epochs, 'epochCount'));
      const duration = Number(attr(epochs, 'duration'));
      const units = attr(epochs, 'units');
      const areDates = (values: string[]): boolean => values.length > 0 && values.every((value) => parseDate(value) !== null);
      let timeline: Timeline | undefined;
      if (Number.isInteger(count) && count > 0 && duration > 0 && units !== undefined && units in TIME_UNITS) {
        timeline = { ...base, kind: 'regular', epochCount: count, duration, units: units as TimeUnit };
      } else if (areDates(dates)) {
        timeline = { ...base, kind: 'dates', dates: dates.reverse() };
      } else if (units === 'years' && times.length > 0 && times.every((time) => Number.isFinite(Number(time)))) {
        timeline = { ...base, kind: 'heights', heights: times.map(Number) };
      } else if (units === undefined && areDates(times)) {
        timeline = { ...base, kind: 'dates', dates: times.reverse() };
      }
      if (!timeline) continue;
      (doc.timelines ??= []).push(timeline);
      xml.use(epochs);
      names.push(name);
    }
    if (names.length > 0) this.loaded.push(msg('import.loaded.timelines', { count: names.length, names }));
  }

  // ---- the models of the sequences ----------------------------------------

  private instance(id: string | null): ModelInstance | undefined {
    return id === null ? undefined : this.doc.components.find((component) => component.id === id);
  }

  private label(moduleId: string): Msg | string {
    const module = this.registry.get(moduleId);
    return module ? moduleText(module, 'label', module.label) : moduleId;
  }

  /** A model of the file that is none of those known here: the analysis keeps the one it has. */
  private unknown(slot: Slot, element: XmlElement, kept: string | null): void {
    this.notLoaded.push(
      kept === null
        ? msg('import.model.unknown.none', { slot: slotLabel(slot), element: `<${element.name}>` })
        : msg('import.model.unknown', { slot: slotLabel(slot), element: `<${element.name}>`, model: this.label(kept) }),
    );
  }

  /** The parameters in an element, as the elements that define them, other than those in the elements named. */
  private parametersIn(element: XmlElement, except: string[] = []): XmlElement[] {
    const found: XmlElement[] = [];
    const walk = (node: XmlElement): void => {
      for (const child of elementsOf(node)) {
        if (except.includes(child.name)) continue;
        if (child.name === 'parameter') found.push(this.xml.resolve(child));
        else walk(child);
      }
    };
    walk(element);
    return found;
  }

  /**
   * The substitution model, the model of rate heterogeneity and the clock of each partition, from the
   * `<partition>` blocks of the likelihood: which they are, and which partitions share them.
   */
  private readSequenceModels(): void {
    const { xml, doc } = this;
    // the site model and the clock that each set of patterns is given
    const given = new Map<string, { siteModel?: XmlElement; clock?: XmlElement }>();
    const trees = new Set<string>();
    for (const likelihood of xml.all('treeDataLikelihood')) {
      const partitions = elementsOf(likelihood, 'partition');
      const sequences = partitions.filter((partition) => elementsOf(partition).some((child) => child.name === 'patterns' || child.name === 'mergePatterns'));
      if (sequences.length === 0) continue;
      xml.use(likelihood);
      const others = elementsOf(likelihood).filter((child) => child.name !== 'partition');
      const tree = others.find((child) => child.name === 'treeModel');
      if (tree) trees.add(xml.idOf(tree) ?? '');
      const clock = others.find((child) => child !== tree);
      for (const partition of sequences) {
        const [patterns, siteModel] = elementsOf(partition);
        const id = patterns && xml.idOf(patterns);
        if (id !== undefined) given.set(id, { siteModel: siteModel && xml.resolve(siteModel), clock: clock && xml.resolve(clock) });
      }
    }
    if (trees.size > 1) this.notLoaded.push(msg('import.manyTrees', { count: trees.size }));
    if (given.size === 0) {
      // sequences, and no likelihood of them that can be read: the models are those of a new analysis
      if (doc.data.alignments.length > 0) {
        for (const slot of ['substitution', 'siteHeterogeneity', 'clock'] as const) {
          const kept = this.instance(doc.partitions[0]?.[slot] ?? null);
          if (kept) this.notLoaded.push(msg('import.model.none', { slot: slotLabel(slot), model: this.label(kept.module) }));
        }
      }
      return;
    }

    // --- substitution: partitions that have the same model element share it; a model is read once
    // The partitions of an alignment start with the models of the first. Each is then given the model
    // that another has, where the file has the two share it, or one of its own: the one it has, if no
    // partition before it has taken that.
    const substitutions = new Map<XmlElement, string>();
    const clocks = new Map<XmlElement, string>();
    const taken = new Set<string>();
    const plain = this.rows.filter((row) => row.scheme === 'none');
    for (const row of this.rows) {
      const partition = this.partitionOf.get(row.classes[0].id);
      const models = given.get(row.classes[0].id);
      if (!partition || !models?.siteModel) continue;
      const substitution = xml.inside(models.siteModel, 'substitutionModel');
      const shared = substitution && plain.includes(row) ? substitutions.get(substitution) : undefined;
      if (shared !== undefined) {
        linkPartition(doc, partition.id, 'substitution', shared);
        continue;
      }
      if (taken.has(partition.substitution)) unlinkPartition(doc, partition.id, 'substitution');
      taken.add(partition.substitution);
      if (substitution && plain.includes(row)) substitutions.set(substitution, partition.substitution);
      this.readSiteModel(row, models.siteModel, given);
    }

    // --- clocks
    for (const row of this.rows) {
      const partition = this.partitionOf.get(row.classes[0].id);
      const clock = given.get(row.classes[0].id)?.clock;
      if (!partition || !clock) continue;
      const shared = clocks.get(clock);
      if (shared !== undefined) {
        setRowClock(doc, row.id, shared);
        continue;
      }
      if (taken.has(partition.clock)) setRowClock(doc, row.id, null);
      taken.add(partition.clock);
      clocks.set(clock, partition.clock);
      this.readClock(partition.clock, clock);
    }

    for (const slot of ['substitution', 'siteHeterogeneity', 'clock'] as const) {
      const models = [...new Set(doc.partitions.flatMap((partition) => (this.recognised.has(partition[slot] ?? '') ? (this.instance(partition[slot])?.module ?? []) : [])))];
      if (models.length > 0) this.loaded.push(msg('import.loaded.model', { slot: slotLabel(slot), models: models.map((id) => this.label(id)) }));
    }
  }

  /** The substitution model and the rate heterogeneity of a partition, and what its codon positions share. */
  private readSiteModel(row: { id: string; classes: BeastPatterns[] }, siteModel: XmlElement, given: Map<string, { siteModel?: XmlElement }>): void {
    const { xml, doc } = this;
    const partition = this.partitionOf.get(row.classes[0].id) as Partition;
    const substitution = xml.inside(siteModel, 'substitutionModel');
    const module = substitution?.name === 'HKYModel' ? 'substitution.hky' : substitution?.name === 'gtrModel' ? 'substitution.gtr' : undefined;
    const siteModels = row.classes.flatMap((patterns) => given.get(patterns.id)?.siteModel ?? []);
    const substitutions = siteModels.flatMap((model) => xml.inside(model, 'substitutionModel') ?? []);

    if (substitution && module) {
      xml.use(...substitutions, ...substitutions.map((model) => xml.inside(model, 'frequencies')));
      const frequencies = this.frequenciesOf(substitution);
      // the classes of codon positions have the model of the first
      for (const member of partitionRows(doc).find((candidate) => candidate.id === row.id)?.partitions ?? [partition]) {
        setInstanceModule(doc, member.substitution, module);
        if (frequencies) (this.instance(member.substitution) as ModelInstance).options.frequencies = frequencies;
        this.recognised.add(member.substitution);
      }
    } else if (substitution) {
      this.unknown('substitution', substitution, (this.instance(partition.substitution) as ModelInstance).module);
    }

    // rate heterogeneity: a gamma distribution in so many categories, or free rates
    const known = siteModel.name === 'siteModel' || siteModel.name === 'freeRateSiteRateModel';
    if (known) xml.use(...siteModels);
    else this.unknown('siteHeterogeneity', siteModel, null);
    const gamma = siteModel.name === 'siteModel' ? elementsOf(siteModel, 'gammaShape')[0] : undefined;
    const heterogeneity = siteModel.name === 'freeRateSiteRateModel' ? 'siteHeterogeneity.freerates' : gamma ? 'siteHeterogeneity.gamma' : null;
    setRowSiteHeterogeneity(doc, row.id, heterogeneity);
    const categories = Number(gamma ? attr(gamma, 'gammaCategories') : attr(siteModel, 'categories'));
    for (const member of partitionRows(doc).find((candidate) => candidate.id === row.id)?.partitions ?? []) {
      const instance = this.instance(member.siteHeterogeneity);
      if (!instance || !known) continue;
      if (Number.isInteger(categories)) instance.options.categories = categories;
      this.recognised.add(instance.id);
    }
    if (elementsOf(siteModel, 'proportionInvariant').length > 0) this.notLoaded.push(msg('import.invariant'));

    // what the codon positions share: the parameters that are the same parameter in each
    if (row.classes.length > 1 && substitutions.length === row.classes.length && module) {
      const same = (of: (model: XmlElement, i: number) => XmlElement[]): boolean => {
        const first = of(substitutions[0], 0);
        return first.length > 0 && substitutions.every((model, i) => {
          const these = of(model, i);
          return these.length === first.length && these.every((parameter, k) => parameter === first[k]);
        });
      };
      const links: CodonLinks = {
        substitution: same((model) => this.parametersIn(model, ['frequencies'])),
        frequencies: same((model) => [this.frequencyParameter(model)].flatMap((parameter) => parameter ?? [])),
        heterogeneity: same((_, i) => ['gammaShape', 'rates', 'weights'].flatMap((name) => elementsOf(siteModels[i], name)).flatMap((holder) => this.parametersIn(holder))),
      };
      setCodonLinks(doc, row.id, links);
    }
  }

  /** The parameter that is the base frequencies of a substitution model. */
  private frequencyParameter(substitution: XmlElement): XmlElement | undefined {
    const model = this.xml.inside(substitution, 'frequencies');
    return model && this.xml.inside(model, 'frequencies');
  }

  /** Whether the base frequencies of a substitution model are estimated or all equal; undefined when the file has neither. */
  private frequenciesOf(substitution: XmlElement): 'estimated' | 'equal' | undefined {
    const model = this.xml.inside(substitution, 'frequencies');
    const parameter = this.frequencyParameter(substitution);
    if (!model || !parameter || !this.hasOperators) return undefined;
    if (this.estimated(parameter)) return 'estimated';
    // frequencies that are not estimated: those of the data, or the values that are written
    const values = numbers(attr(parameter, 'value'));
    if (elementsOf(model).some((child) => child.name === 'alignment' || child.name === 'patterns')) this.notLoaded.push(msg('import.frequencies.empirical'));
    else if (values.length > 0 && values.every((value) => value === values[0])) return 'equal';
    else this.notLoaded.push(msg('import.frequencies.fixed'));
    return undefined;
  }

  private readClock(instanceId: string, clock: XmlElement): void {
    const { xml, doc } = this;
    let rate: XmlElement | undefined;
    if (clock.name === 'strictClockBranchRates') {
      setInstanceModule(doc, instanceId, 'clock.strict');
      rate = xml.inside(clock, 'rate');
    } else if (clock.name === 'discretizedBranchRates' || clock.name === 'arbitraryBranchRates') {
      // the distribution of the rates is in the element, or (for rates that are parameters) in a likelihood of them
      let model = xml.inside(clock, 'distribution');
      if (!model) {
        const rates = xml.inside(clock, 'rates');
        const prior = xml.all('distributionLikelihood').find((likelihood) => rates !== undefined && this.parametersIn(elementsOf(likelihood, 'data')[0] ?? likelihood).includes(rates));
        model = prior && xml.inside(prior, 'distribution');
        xml.use(prior);
      }
      const distribution =
        model?.name === 'logNormalDistributionModel' ? 'lognormal' : model?.name === 'gammaDistributionModel' ? 'gamma' : model?.name === 'exponentialDistributionModel' ? 'exponential' : undefined;
      if (!distribution) {
        this.unknown('clock', model ?? clock, (this.instance(instanceId) as ModelInstance).module);
        return;
      }
      setInstanceModule(doc, instanceId, 'clock.uncorrelated');
      (this.instance(instanceId) as ModelInstance).options.distribution = distribution;
      // the overall rate is the mean of the distribution, or what the rates are multiplied by
      rate = xml.inside(clock, 'location') ?? (model && xml.inside(model, 'mean'));
    } else {
      this.unknown('clock', clock, (this.instance(instanceId) as ModelInstance).module);
      return;
    }
    xml.use(clock);
    this.recognised.add(instanceId);
    // the analysis estimates the rate where the tips are dated and has it as 1 where they are not, unless the file does otherwise
    if (!rate || !this.hasOperators) return;
    const options = (this.instance(instanceId) as ModelInstance).options;
    const [value] = numbers(attr(rate, 'value'));
    if (this.estimated(rate)) {
      if (!this.dated) options.rateMode = 'estimate';
    } else if (Number.isFinite(value) && value > 0 && (this.dated || value !== 1)) {
      options.rateMode = 'fixed';
      options.fixedRate = value;
    }
  }

  // ---- the tree prior and the starting tree --------------------------------

  /** The height that the file gives the root of its starting tree, where it gives one. */
  private startingHeight: number | undefined;

  /**
   * The timeline of a skygrid's grid: the one whose transition times it takes as its grid points, a new one
   * with transitions at the grid points it gives, or with as many epochs as it has grid points, of the same
   * length up to its cut-off. Undefined when the file gives no grid that can be read.
   */
  private skygridGrid(skygrid: XmlElement): Timeline | undefined {
    const { xml, doc } = this;
    const timelines = (doc.timelines ??= []);
    const add = (made: Omit<Timeline, 'id' | 'name'>): Timeline => {
      const { name } = skygridTimeline(doc);
      const timeline = { id: `timeline-${name}`, name, ...made } as Timeline;
      timelines.push(timeline);
      this.loaded.push(msg('import.loaded.timelines', { count: 1, names: [name] }));
      return timeline;
    };
    const grid = xml.inside(skygrid, 'gridPoints');
    if (grid) {
      const id = attr(grid, 'id');
      const of = timelines.find((timeline) => id !== undefined && id === `${timeline.name}.epochs.times`);
      if (of) return of;
      const heights = numbers(attr(grid, 'value'));
      return heights.length > 0 && heights.every((h) => Number.isFinite(h) && h > 0) ? add({ kind: 'heights', heights }) : undefined;
    }
    const [points] = numbers(attr(xml.inside(skygrid, 'numGridPoints') ?? skygrid, 'value'));
    const [cutOff] = numbers(attr(xml.inside(skygrid, 'cutOff') ?? skygrid, 'value'));
    if (!Number.isInteger(points) || points < 1 || !Number.isFinite(cutOff) || cutOff <= 0) return undefined;
    // BEAST puts the grid points at equal steps up to the cut-off: one epoch more than there are of them
    return add({ kind: 'regular', epochCount: points + 1, duration: Number((cutOff / points).toPrecision(12)), units: 'years' });
  }

  private readTreePrior(): void {
    const { xml, doc } = this;
    const instance = this.instance(doc.tree.treePrior) as ModelInstance;
    const choose = (module: string, ...used: (XmlElement | undefined)[]): void => {
      setInstanceModule(doc, instance.id, module);
      xml.use(...used);
      this.loaded.push(msg('import.loaded.model', { slot: slotLabel('treePrior'), models: [this.label(module)] }));
    };
    const skygrid = xml.all('gmrfSkyGridLikelihood')[0];
    if (skygrid) {
      choose('treePrior.skygrid', skygrid);
      instance.options.timeline = this.skygridGrid(skygrid)?.id ?? null;
      return;
    }
    for (const likelihood of xml.all('coalescentLikelihood')) {
      const model = xml.inside(likelihood, 'model');
      if (model?.name === 'constantSize') return choose('treePrior.constant', likelihood, model);
      if (model?.name === 'exponentialGrowth' && elementsOf(model, 'growthRate').length > 0) {
        choose('treePrior.exponential', likelihood, model);
        return this.readDoublingTime(instance, model);
      }
      if (model?.name === 'logisticGrowth' && elementsOf(model, 'growthRate').length > 0 && elementsOf(model, 't50').length > 0) {
        choose('treePrior.logistic', likelihood, model);
        return this.readDoublingTime(instance, model);
      }
      if (model) return this.unknown('treePrior', model, instance.module);
    }
    for (const likelihood of xml.all('speciationLikelihood')) {
      const model = xml.inside(likelihood, 'model');
      if (model?.name === 'birthDeathSerialSampling') return choose('treePrior.birthDeathSampling', likelihood, model);
      if (model) return this.unknown('treePrior', model, instance.module);
    }
    this.notLoaded.push(msg('import.model.none', { slot: slotLabel('treePrior'), model: this.label(instance.module) }));
  }

  /**
   * Whether the doubling time of a growth model's growth rate is logged, and in what units: a `doublingTime`
   * statistic of the growth rate, which is in days, and for other units a `productStatistic` of it and how
   * many of the units there are in a day. A statistic of a growth rate that is not per year is left unread.
   */
  private readDoublingTime(instance: ModelInstance, model: XmlElement): void {
    const { xml } = this;
    const rate = xml.inside(model, 'growthRate');
    const statistic = xml.all('doublingTime').find((element) => {
      const holder = elementsOf(element, 'growthRate')[0];
      return rate !== undefined && holder !== undefined && xml.inside(element, 'growthRate') === rate && (attr(holder, 'timeUnits') ?? 'years') === 'years';
    });
    if (!statistic) return;
    instance.options.logDoublingTime = true;
    xml.use(statistic);
    const product = xml.all('productStatistic').find((element) => {
      const parts = elementsOf(element);
      return parts.length === 2 && xml.resolve(parts[0]) === statistic && parts[1].name === 'parameter';
    });
    if (!product) return;
    const [perDay] = numbers(attr(elementsOf(product)[1], 'value'));
    const units = Object.keys(DOUBLING_TIME_UNITS).find((unit) => Math.abs(DOUBLING_TIME_UNITS[unit] / perDay - 1) < 1e-9);
    if (units === undefined) return;
    instance.options.doublingTimeUnits = units;
    xml.use(product);
  }

  private readStartingTree(): void {
    const { xml } = this;
    // what only the simulator of the starting tree refers to (the population it is simulated in) the analysis writes for itself
    const elsewhere = new Set<string>();
    const walk = (element: XmlElement): void => {
      if (element.name === 'coalescentSimulator') return;
      const idref = attr(element, 'idref');
      if (idref !== undefined) elsewhere.add(idref);
      for (const child of elementsOf(element)) walk(child);
    };
    walk(xml.root);
    for (const simulator of xml.all('coalescentSimulator')) {
      xml.use(...elementsOf(simulator).filter((child) => !elsewhere.has(attr(child, 'idref') ?? '')).map((child) => xml.resolve(child)));
    }
    // a random starting tree: the size of the population it is simulated in, where that is the simulator's
    // own and not the model of the tree prior, and the height it is given
    const simulator = xml.get('startingTree');
    const instance = this.instance(this.doc.tree.startingTree);
    if (simulator?.name === 'coalescentSimulator' && instance?.module === 'startingTree.random') {
      const population = elementsOf(simulator, 'constantSize')[0];
      const size = population && !elsewhere.has(xml.idOf(population) ?? '') ? numbers(attr(xml.inside(xml.resolve(population), 'populationSize') ?? population, 'value'))[0] : undefined;
      const usual = this.registry.get(instance.module)?.options?.popSize;
      if (size !== undefined && Number.isFinite(size) && size > 0 && size !== (usual && 'default' in usual ? usual.default : undefined)) instance.options.popSize = size;
      const [height] = numbers(attr(simulator, 'height'));
      if (Number.isFinite(height) && height > 0) this.startingHeight = height;
    }
    const given = GIVEN_TREES.flatMap((name) => xml.all(name));
    if (given.length === 0) return;
    this.notLoaded.push(msg('import.startingTree', { element: `<${given[0].name}>` }));
    xml.use(...given);
  }

  // ---- traits -------------------------------------------------------------

  private readTraits(): void {
    const { xml } = this;
    const names: string[] = [];
    /** The names of the traits of the file that have been looked at. */
    const seen: string[] = [];

    // discrete: a data type of states, the patterns of an attribute of the taxa, and a model of the changes between the states
    for (const patterns of xml.all('attributePatterns')) {
      const name = attr(patterns, 'attribute');
      const columns = name === undefined ? undefined : this.attributeColumns.get(name);
      if (name === undefined || !columns || columns.length !== 1) {
        if (name !== undefined) this.notLoaded.push(msg('import.trait.noValues', { name }));
        continue;
      }
      seen.push(name);
      xml.use(patterns, xml.child(patterns, 'generalDataType'));
      const trait = this.traitFor(name, 'discrete', columns);
      if (!trait) continue;
      names.push(name);
      if (!this.before) this.readDiscreteModel(trait, patterns);
    }

    // continuous: a likelihood of the values of an attribute under a model of diffusion
    for (const likelihood of xml.all('traitDataLikelihood')) {
      const name = attr(likelihood, 'traitName');
      const columns = name === undefined ? undefined : this.attributeColumns.get(name);
      if (name === undefined || !columns || seen.includes(name)) {
        if (name !== undefined && !seen.includes(name)) this.notLoaded.push(msg('import.trait.noValues', { name }));
        continue;
      }
      seen.push(name);
      const trait = this.traitFor(name, 'continuous', columns);
      if (!trait) continue;
      names.push(name);
      if (!this.before) this.readContinuousModel(trait, likelihood);
    }
    if (names.length > 0) this.loaded.push(msg('import.loaded.traits', { count: names.length, names }));
  }

  /**
   * The trait of the analysis that has the values of a trait of the file: a new one, with the model of a
   * new trait of its kind. Where the data of the file is added to an analysis that has a trait of that
   * name, that trait takes the values if it is of the same kind and has none of its own (the trait of a
   * template, which is waiting for its data); any other is left as it is.
   */
  private traitFor(name: string, type: TraitType, columns: string[]): Trait | undefined {
    const { doc, before } = this;
    const table = this.table as MetadataTable;
    const sources = columns.map((column) => ({ kind: 'column' as const, table: table.id, column }));
    const existing = (doc.traits ?? []).find((trait) => trait.name === name);
    if (!existing) {
      // the model that the Traits step gives a new trait
      const module = before ? this.registry.bySlot('trait').find((candidate) => candidate.traitType === type)?.id : undefined;
      return addTrait(doc, { name, type, sources, module: module ?? `trait.${type}` });
    }
    if (before && existing.type === type && resolveTrait(existing, before.data, before.taxa).values.size === 0) {
      existing.sources = sources;
      return existing;
    }
    this.notLoaded.push(msg('import.trait.taken', { name, table: table.name, count: columns.length, columns }));
    return undefined;
  }

  /** How the states of a discrete trait change: the rates between them, and what is reconstructed of its history. */
  private readDiscreteModel(trait: Trait, patterns: XmlElement): void {
    const { xml } = this;
    const { name } = trait;
    const id = attr(patterns, 'id');
    const options = (this.instance(trait.model) as ModelInstance).options;
    const refers = (element: XmlElement): boolean => elementsOf(element).some((child) => (child.name === 'attributePatterns' && xml.idOf(child) === id) || (child.name === 'partition' && refers(child)));
    const likelihood = ['treeDataLikelihood', 'ancestralTreeLikelihood', 'markovJumpsTreeLikelihood'].flatMap((element) => xml.all(element)).find(refers);
    if (!likelihood) return;
    const holders = [likelihood, ...elementsOf(likelihood, 'partition')];
    const siteModel = holders.flatMap((holder) => xml.child(holder, 'siteModel') ?? [])[0];
    const model =
      (siteModel && xml.inside(siteModel, 'substitutionModel')) ?? holders.flatMap((holder) => elementsOf(holder)).map((child) => xml.resolve(child)).find((child) => /SubstitutionModel$/.test(child.name));
    options.markovJumps = likelihood.name === 'markovJumpsTreeLikelihood';
    options.ancestralStates = likelihood.name === 'ancestralTreeLikelihood' || xml.all('trait').some((logged) => attr(logged, 'name') === `${name}.states`);
    xml.use(likelihood, siteModel, ...elementsOf(likelihood).map((child) => xml.resolve(child)).filter((child) => /BranchRates$/.test(child.name)));
    if (model?.name === 'generalSubstitutionModel') {
      xml.use(model);
      const rates = elementsOf(model, 'rates')[0];
      const states = elementsOf(xml.child(patterns, 'generalDataType') ?? patterns, 'state').length;
      const parameter = rates && this.parametersIn(rates)[0];
      const dimension = Number(parameter ? attr(parameter, 'dimension') : undefined);
      // a rate for each pair of states, or one for each direction between them
      const duplicated = rates !== undefined && elementsOf(rates, 'duplicatedParameter').length > 0;
      const asymmetric = !duplicated && states > 1 && (dimension === states * (states - 1) || (dimension !== (states * (states - 1)) / 2 && attr(model, 'randomizeIndicator') === 'false'));
      options.structure = asymmetric ? 'asymmetric' : 'symmetric';
      options.bssvs = elementsOf(model, 'rateIndicator').length > 0;
    } else if (model?.name === 'glmSubstitutionModel') {
      this.notLoaded.push(msg('import.glm', { name }));
    } else if (model) {
      this.unknown('trait', model, 'trait.discrete');
    }
  }

  /** How a continuous trait diffuses: at one rate or at a rate for each branch, and what is made of its values. */
  private readContinuousModel(trait: Trait, likelihood: XmlElement): void {
    const { xml } = this;
    const { name } = trait;
    const options = (this.instance(trait.model) as ModelInstance).options;
    const diffusion = xml.child(likelihood, 'multivariateDiffusionModel');
    const branchRates = xml.child(likelihood, 'arbitraryBranchRates');
    xml.use(likelihood, diffusion, branchRates);
    const precision = diffusion && xml.inside(diffusion, 'precisionMatrix');
    xml.use(...xml.all('multivariateWishartPrior').filter((prior) => precision !== undefined && xml.inside(prior, 'data') === precision));
    options.rates = 'homogeneous';
    if (branchRates) {
      const rates = xml.inside(branchRates, 'rates');
      const prior = xml.all('distributionLikelihood').find((candidate) => rates !== undefined && this.parametersIn(elementsOf(candidate, 'data')[0] ?? candidate).includes(rates));
      const model = prior && xml.inside(prior, 'distribution');
      xml.use(prior);
      if (model?.name === 'logNormalDistributionModel') options.rates = 'lognormal';
      else if (model?.name === 'onePGammaDistributionModel') options.rates = attr(xml.inside(model, 'shape') ?? model, 'id') !== undefined ? 'gamma' : 'cauchy';
      else {
        options.rates = 'cauchy';
        this.unknown('trait', model ?? branchRates, 'trait.continuous');
      }
    }
    const jitter = elementsOf(likelihood, 'jitter')[0];
    const [window] = numbers(jitter && attr(jitter, 'window'));
    options.jitter = jitter && Number.isFinite(window) ? window : 0;
    const statistics = xml.all('traitDataContinuousDiffusionStatistic').filter((statistic) => attr(statistic, 'traitName') === name);
    // the rate over the ground is written for coordinates, in great-circle distance for a latitude and a longitude: without it the values are not a place
    options.space = statistics.some((statistic) => attr(statistic, 'displacementScheme') === 'greatCircleDistance') ? 'latLong' : statistics.length > 0 ? 'planar' : 'multivariate';
    xml.use(...statistics, ...xml.all('correlation'), ...xml.all('matrixInverse'));
  }

  // ---- the chain ----------------------------------------------------------

  private readMcmc(): void {
    const { xml, doc } = this;
    const mcmc = xml.all('mcmc')[0];
    if (!mcmc) return;
    const whole = (value: string | undefined): number | undefined => {
      const n = Number(value);
      return value !== undefined && Number.isInteger(n) && n > 0 ? n : undefined;
    };
    const chainLength = whole(attr(mcmc, 'chainLength'));
    if (chainLength !== undefined) doc.mcmc.chainLength = chainLength;
    doc.mcmc.operatorAnalysis = attr(mcmc, 'operatorAnalysis') !== undefined;
    const logs = elementsOf(mcmc, 'log').map((log) => xml.resolve(log));
    const file = logs.find((log) => attr(log, 'fileName') !== undefined);
    const screen = logs.find((log) => attr(log, 'fileName') === undefined);
    const logEvery = whole(file && attr(file, 'logEvery')) ?? whole(attr(elementsOf(mcmc, 'logTree')[0] ?? mcmc, 'logEvery'));
    const screenLogEvery = whole(screen && attr(screen, 'logEvery'));
    if (logEvery !== undefined) doc.mcmc.logEvery = logEvery;
    if (screenLogEvery !== undefined) doc.mcmc.screenLogEvery = screenLogEvery;

    // checkpoints: as the analysis writes them. A file from elsewhere says nothing of them, and the analysis keeps its own.
    const checkpoint = [...elementsOf(mcmc, 'logCheckpoint'), ...xml.all('logCheckpoint')][0];
    if (checkpoint && chainLength !== undefined) {
      const every = whole(attr(checkpoint, 'checkpointEvery'));
      const final = Number(attr(checkpoint, 'checkpointFinal'));
      doc.mcmc.checkpointFinal = final >= 0;
      // an interval that is the length of the chain is how a checkpoint at the end alone is written
      doc.mcmc.checkpointRegularly = every !== undefined && every !== chainLength;
      if (every !== undefined && every !== chainLength) doc.mcmc.checkpointEvery = every;
    } else if (xml.fromBeautique) {
      doc.mcmc.checkpointFinal = false;
      doc.mcmc.checkpointRegularly = false;
    }
    if (xml.all('hamiltonianMonteCarloOperator').length > 0) doc.mcmc.operatorStrategy = 'hmc';

    // the files are named after the log file, where that is not the name the analysis would give them
    const stem = /^(.*)\.log$/.exec((file && attr(file, 'fileName')) ?? '')?.[1];
    if (stem !== undefined && stem !== '' && stem !== fileStemOf(doc)) doc.fileStem = stem;
    if (chainLength !== undefined) this.loaded.push(msg('import.loaded.mcmc', { chainLength }));
  }

  // ---- priors and initial values ------------------------------------------

  /**
   * A parameter of the analysis that has the id of a parameter of the file is given its prior and its
   * initial value. The ids are those the analysis would write, whatever module the parameter is of.
   */
  private readPriors(): void {
    const { xml, doc } = this;
    // the priors of the file: each element that is a prior on a parameter, by the id of the parameter
    const priors = new Map<string, XmlElement>();
    const elements: XmlElement[] = [];
    for (const holder of xml.all('prior')) {
      for (const child of elementsOf(holder)) {
        const element = xml.resolve(child);
        if (!/Prior$/.test(element.name) || elements.includes(element)) continue;
        const parameters = this.parametersIn(element).flatMap((parameter) => attr(parameter, 'id') ?? []);
        if (parameters.length !== 1) continue;
        elements.push(element);
        priors.set(parameters[0], element);
      }
    }
    const result = generate(doc, this.registry, { elideSequences: true });
    if (result.parameters.length === 0) {
      if (priors.size > 0) this.notLoaded.push(msg('import.priors.skipped'));
      return;
    }
    // the height of the starting tree is asked for only where it is not the one the analysis would give it
    const simulated = result.file?.root.children.find((child) => child.kind === 'element' && child.name === 'coalescentSimulator' && child.attrs.id === 'startingTree');
    const starting = this.instance(doc.tree.startingTree);
    if (this.startingHeight !== undefined && starting && simulated?.kind === 'element' && Number(simulated.attrs.height ?? Number.NaN) !== this.startingHeight) {
      starting.options.rootHeight = this.startingHeight;
    }

    const taken: string[] = [];
    for (const parameter of result.parameters) {
      const element = xml.get(parameter.id);
      if (!element) continue;
      let changed = false;
      const override = { ...doc.parameters[parameter.key] };

      // the initial value, where the file has one of the same shape that is within the bounds of the parameter
      const values = element.name === 'parameter' ? numbers(attr(element, 'value')) : [];
      const { lower = -Infinity, upper = Infinity } = parameter.decl;
      const fits = values.length > 0 && values.every((value) => Number.isFinite(value) && value >= lower && value <= upper);
      if (fits && Array.isArray(parameter.value)) {
        const current = parameter.value;
        if (values.length === current.length && values.some((value, i) => value !== current[i])) {
          override.value = values;
          changed = true;
        }
      } else if (fits && typeof parameter.value === 'number' && values.every((value) => value === values[0]) && values[0] !== parameter.value) {
        override.value = values[0];
        changed = true;
      }

      // the prior, where it is one of the kinds the parameter can have
      const written = priors.get(parameter.id);
      if (written) xml.use(written);
      if (written && parameter.decl.prior && parameter.prior) {
        // the 1/x prior had another name once
        const prior = written.name === 'jeffreysPrior' ? ({ type: 'oneOnX' } as const) : priorFromElement(written);
        if (!prior || validatePrior(prior) !== null) {
          this.notLoaded.push(msg('import.prior.unread', { parameter: parameter.id, element: `<${written.name}>` }));
        } else if (!suitablePriors(parameter.decl).includes(prior.type)) {
          this.notLoaded.push(msg('import.prior.kind', { parameter: parameter.id, element: `<${written.name}>` }));
        } else if (!samePrior(prior, parameter.prior)) {
          override.prior = prior;
          changed = true;
        }
      }
      if (changed) {
        doc.parameters[parameter.key] = override;
        taken.push(parameter.id);
      }
    }
    if (taken.length > 0) this.loaded.push(msg('import.loaded.priors', { count: taken.length, parameters: taken }));
    const others = [...priors].filter(([, element]) => !xml.isUsed(element)).map(([id]) => id);
    if (others.length > 0) this.notLoaded.push(msg('import.priors.other', { count: others.length, parameters: others }));
  }

  // ---- what was not read --------------------------------------------------

  /** The elements at the top of the file that nothing was made of, by name. */
  unread(): ImportReport['unread'] {
    const unread = new Map<string, { element: string; ids: string[]; count: number }>();
    for (const element of elementsOf(this.xml.root)) {
      if (this.xml.isUsed(element) || REGENERATED.has(element.name) || /Prior$/.test(element.name)) continue;
      const entry = unread.get(element.name) ?? { element: element.name, ids: [], count: 0 };
      entry.count++;
      const id = attr(element, 'id');
      if (id !== undefined) entry.ids.push(id);
      unread.set(element.name, entry);
    }
    return [...unread.values()];
  }
}

/** The name that a file gives to what is loaded from it: its own, without the folder it is in or its extension. */
function stemOf(fileName: string): string {
  return (
    fileName
      .replace(/^.*[\\/]/, '')
      .replace(/\.[^.]+$/, '')
      .trim()
      .replace(/\s+/g, '_') || 'analysis'
  );
}

function reportOf(xml: BeastXml, fileName: string, importer: Importer, unread: ImportReport['unread']): ImportReport {
  return {
    file: fileName.replace(/^.*[\\/]/, ''),
    ...(xml.version === undefined ? {} : { version: xml.version }),
    ...(xml.generator === undefined ? {} : { generator: xml.generator }),
    loaded: importer.loaded,
    // a note that several partitions gave rise to is made once
    notLoaded: importer.notLoaded.filter((note, i, notes) => notes.findIndex((other) => other.toString() === note.toString()) === i),
    unread,
  };
}

/**
 * Make an analysis from a BEAST file. `fileName` names the analysis and its data where the file does
 * not. A file that is not a BEAST file, or one with no taxa, is an error; anything else gives an
 * analysis, with a report of what was and was not loaded.
 */
export function importBeastXml(text: string, fileName: string, registry: ModuleRegistry): ImportResult {
  const xml = BeastXml.read(text);
  if (xml.taxa.length === 0) throw new LocalisedError(msg('import.noTaxa'));
  const importer = new Importer(xml, registry, stemOf(fileName));
  importer.run();
  return { doc: importer.doc, report: reportOf(xml, fileName, importer, importer.unread()) };
}

/**
 * Add the data of a BEAST file to an analysis, beside the data it has: the taxa, with their dates and
 * whatever else the file says of them as a table of metadata; the sequences, as partitions; and the
 * traits. The models and the settings of the analysis are left as they are. The partitions have the
 * models that those of any alignment added to the analysis have, a trait has the model of a new trait,
 * and nothing is read of the models of the file, so the report has no elements that were not read.
 *
 * The analysis is changed in place: the alignments and the tables are added to `doc.data`, in new
 * lists. A file that is not a BEAST file, or one with no taxa, is an error, and the analysis is then
 * as it was.
 */
export function addBeastData(doc: AnalysisDocument, text: string, fileName: string, registry: ModuleRegistry): ImportReport {
  const xml = BeastXml.read(text);
  if (xml.taxa.length === 0) throw new LocalisedError(msg('import.noTaxa'));
  const importer = new Importer(xml, registry, stemOf(fileName), doc);
  importer.addData();
  // a skygrid with no timeline yet (of a template) is given one that fits the dates
  giveSkygridTimeline(doc, doc.tree.treePrior);
  return reportOf(xml, fileName, importer, []);
}
