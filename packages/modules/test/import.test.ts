import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  addTrait,
  alignmentFromFasta,
  alignmentFromText,
  bindData,
  generate,
  LocalisedError,
  parsePredictors,
  parseTable,
  partitionRows,
  setCodonLinks,
  setCodonScheme,
  setInstanceModule,
  setRowClock,
  setRowCodonScheme,
  setSetting,
  unlinkPartition,
  type AnalysisDocument,
  type ImportReport,
  type ModelInstance,
} from '@beautique/core';
import { addBeastData, createRegistry, defaultTemplate, findTemplate, importBeastXml, useSkygrid } from '../src/index';

const registry = createRegistry();

const FASTA = `>A|Guinea|2014-03-01
ACGTACGTACGT
>B|Guinea|2014-06-15
ACGTACGTAAGT
>C|Liberia|2014-09-30
ACGAACGTAAGT
>D|Liberia|2015-01-20
ACGAACGTCAGT
`;
const TABLE = `taxon,country,host,lat,long
A|Guinea|2014-03-01,Guinea,human,9.5,-13.7
B|Guinea|2014-06-15,Guinea,human,9.6,-13.6
C|Liberia|2014-09-30,Liberia,bat,6.3,-10.8
D|Liberia|2015-01-20,Liberia,bat,8.5,-13.2
`;
const NEXUS = `#NEXUS
begin data;
dimensions ntax=3 nchar=12;
format datatype=dna;
matrix
A|2001 ATGAAGCCCGGA
B|2002 ATGAAGCCCGGA
C|2003 ATGAAGCCAGGA
;
end;
begin sets;
charset first = 1-6;
charset second = 7-12;
end;
`;

function project(): AnalysisDocument {
  const template = defaultTemplate();
  template.name = 'Ebola in West Africa';
  template.data.tables = [parseTable(TABLE, 'table-1', 'places')];
  return bindData(template, [alignmentFromFasta(FASTA, 'alignment-1', 'genomes')]);
}

const errorsOf = (doc: AnalysisDocument): string[] =>
  generate(doc, registry).issues.filter((i) => i.severity === 'error').map((i) => i.message);

const notes = (report: ImportReport): string[] => report.notLoaded.map(String);
const loaded = (report: ImportReport): string[] => report.loaded.map(String);

/**
 * Write an analysis as a BEAST file, load the file, and write what was loaded: the two files are to be
 * the same, and nothing of the first is to be left unread.
 */
function roundTrip(doc: AnalysisDocument, fileName = 'analysis.xml'): { doc: AnalysisDocument; report: ImportReport } {
  expect(errorsOf(doc)).toEqual([]);
  const written = generate(doc, registry).xml as string;
  const result = importBeastXml(written, fileName, registry);
  expect(errorsOf(result.doc)).toEqual([]);
  expect(generate(result.doc, registry).xml).toBe(written);
  expect(result.report.unread).toEqual([]);
  expect(notes(result.report)).toEqual(['The operators, with their weights and tuning: the analysis has its own']);
  return result;
}

const set = (doc: AnalysisDocument, settings: Record<string, unknown>): AnalysisDocument => {
  for (const [path, value] of Object.entries(settings)) setSetting(doc, registry, path, value);
  return doc;
};

describe('a file that BEAUtique wrote', () => {
  it('comes back as the analysis it was written from', () => {
    const { doc, report } = roundTrip(project());
    expect(doc.name).toBe('Ebola in West Africa');
    expect(doc.kind).toBe('project');
    expect(doc.data.alignments.map((a) => [a.name, a.sequences.length])).toEqual([['genomes', 4]]);
    expect(doc.data.alignments[0].sequences[0]).toEqual({ label: 'A|Guinea|2014-03-01', sequence: 'ACGTACGTACGT' });
    expect(doc.partitions.map((p) => p.name)).toEqual(['genomes']);
    // the dates are in a table made from the file, and the analysis reads them from it
    expect(doc.data.tables).toEqual([
      {
        id: 'table-1',
        name: 'analysis_taxa',
        columns: ['taxon', 'date'],
        rows: [
          ['A|Guinea|2014-03-01', '2014-03-01'],
          ['B|Guinea|2014-06-15', '2014-06-15'],
          ['C|Liberia|2014-09-30', '2014-09-30'],
          ['D|Liberia|2015-01-20', '2015-01-20'],
        ],
        keyColumn: 0,
      },
    ]);
    expect(doc.data.dates).toEqual({ mode: 'column', delimiter: '|', field: -1, table: 'table-1', column: 'date' });
    expect(doc.timeScale).toBe('calendar');
    expect(report).toMatchObject({ file: 'analysis.xml', version: '10.7.0' });
    expect(report.generator).toMatch(/^BEAUtique v/);
    expect(loaded(report)).toEqual([
      '4 taxa, 4 with a date',
      'The alignment "genomes": 4 sequences of 12 sites',
      'A table of what the file says of each taxon, "analysis_taxa": date',
      '1 partition: genomes',
      'Substitution model: HKY',
      'Among-site rate heterogeneity: Gamma',
      'Molecular clock: Strict clock',
      'Tree prior: Coalescent: constant size',
      'The length of the chain (10000000 states) and how often it is logged',
    ]);
  });

  it('keeps who made the analysis and what it is', () => {
    const doc = project();
    doc.authors = 'A. Author\nB. Author';
    doc.description = 'A first look.\n\nTwo paragraphs of it.';
    doc.fileStem = 'ebola_run1';
    const back = roundTrip(doc).doc;
    expect(back).toMatchObject({ authors: doc.authors, description: doc.description, fileStem: 'ebola_run1' });
  });

  it('keeps the models of the sequences and their options', () => {
    const doc = project();
    setInstanceModule(doc, 'substitution', 'substitution.gtr');
    setInstanceModule(doc, 'siteHeterogeneity', 'siteHeterogeneity.freerates');
    setInstanceModule(doc, 'clock', 'clock.uncorrelated');
    doc.timelines = [{ id: 'timeline-grid', name: 'grid', kind: 'regular', epochCount: 20, duration: 0.125, units: 'years' }];
    setInstanceModule(doc, 'treePrior', 'treePrior.skygrid');
    set(doc, {
      'models.substitution.frequencies': 'equal',
      'models.siteHeterogeneity.categories': 5,
      'models.clock.distribution': 'gamma',
      'models.treePrior.timeline': 'grid',
    });
    const back = roundTrip(doc).doc;
    expect(back.components.map((c) => [c.module, c.options])).toEqual([
      ['substitution.gtr', { frequencies: 'equal' }],
      ['siteHeterogeneity.freerates', { categories: 5 }],
      ['clock.uncorrelated', { distribution: 'gamma' }],
      ['tree.timeTree', {}],
      ['startingTree.random', {}],
      ['treePrior.skygrid', { timeline: 'timeline-grid' }],
    ]);
    // the skygrid's grid is the timeline whose transition times it takes
    expect(back.timelines).toEqual(doc.timelines);
  });

  it.each([
    ['numGridPoints and cutOff', '<numGridPoints><parameter value="19"/></numGridPoints><cutOff><parameter value="2.5"/></cutOff>', { kind: 'regular', epochCount: 20, duration: Number((2.5 / 19).toPrecision(12)), units: 'years' }],
    ['gridPoints', '<gridPoints><parameter value="0.5 1 2"/></gridPoints>', { kind: 'heights', heights: [0.5, 1, 2] }],
  ])('makes a timeline of the grid of a skygrid that has its own (%s)', (_, grid, timeline) => {
    const doc = project();
    useSkygrid(doc, 'treePrior');
    const xml = (generate(doc, registry).xml as string)
      .replace(/<epochs id="skygrid.epochs"[\s\S]*?<\/epochs>/, '')
      .replace(/<gridPoints>[\s\S]*?<\/gridPoints>/, grid);
    const back = importBeastXml(xml, 'old.xml', registry).doc;
    expect(back.timelines).toEqual([{ id: 'timeline-skygrid', name: 'skygrid', ...timeline }]);
    expect(back.components.find((c) => c.id === 'treePrior')).toMatchObject({ module: 'treePrior.skygrid', options: { timeline: 'timeline-skygrid' } });
  });

  it.each([
    ['clock.uncorrelated', { distribution: 'exponential' }, 'treePrior.exponential'],
    ['clock.uncorrelated', { distribution: 'lognormal' }, 'treePrior.birthDeathSampling'],
    ['clock.strict', { rateMode: 'fixed', fixedRate: 0.002 }, 'treePrior.constant'],
    ['clock.strict', {}, 'treePrior.logistic'],
  ])('keeps the clock %s %j and the tree prior %s', (clock, options, treePrior) => {
    const doc = project();
    setInstanceModule(doc, 'clock', clock);
    setInstanceModule(doc, 'treePrior', treePrior);
    for (const [name, value] of Object.entries(options)) setSetting(doc, registry, `models.clock.${name}`, value);
    const back = roundTrip(doc).doc;
    expect(back.components.find((c) => c.id === 'clock')).toMatchObject({ module: clock, options });
    expect(back.components.find((c) => c.id === 'treePrior')?.module).toBe(treePrior);
  });

  it.each([
    ['treePrior.exponential', 'days'],
    ['treePrior.exponential', 'years'],
    ['treePrior.logistic', 'weeks'],
    ['treePrior.logistic', 'months'],
  ])('keeps the logging of the doubling time of %s, in %s', (treePrior, units) => {
    const doc = project();
    setInstanceModule(doc, 'treePrior', treePrior);
    set(doc, { 'models.treePrior.logDoublingTime': true, 'models.treePrior.doublingTimeUnits': units });
    const options = roundTrip(doc).doc.components.find((c) => c.id === 'treePrior')?.options;
    expect(options?.logDoublingTime).toBe(true);
    expect(options?.doublingTimeUnits ?? 'days').toBe(units);
  });

  it('reads the doubling time statistic that BEAUti writes, and leaves one of a growth rate that is not per year', () => {
    const doc = project();
    setInstanceModule(doc, 'treePrior', 'treePrior.exponential');
    const plain = generate(doc, registry).xml as string;
    expect(importBeastXml(plain, 'plain.xml', registry).doc.components.find((c) => c.id === 'treePrior')?.options.logDoublingTime).toBeUndefined();

    set(doc, { 'models.treePrior.logDoublingTime': true });
    const written = generate(doc, registry).xml as string;
    const beauti = written.replace(/"exponential\.doublingTime"/g, '"doublingTime"');
    expect(beauti).toContain('<doublingTime id="doublingTime" timeUnits="days">');
    const read = importBeastXml(beauti, 'beauti.xml', registry);
    expect(read.doc.components.find((c) => c.id === 'treePrior')?.options).toMatchObject({ logDoublingTime: true });
    expect(read.report.unread).toEqual([]);

    const perDay = importBeastXml(written.replace('<growthRate timeUnits="years">', '<growthRate timeUnits="days">'), 'days.xml', registry);
    expect(perDay.doc.components.find((c) => c.id === 'treePrior')).toMatchObject({ module: 'treePrior.exponential' });
    expect(perDay.doc.components.find((c) => c.id === 'treePrior')?.options.logDoublingTime).toBeUndefined();
    expect(perDay.report.unread).toEqual([{ element: 'doublingTime', ids: ['exponential.doublingTime'], count: 1 }]);
  });

  it.each([
    ['calendar', '2015-03-01', ['2014-07-01', '2014-12-01']],
    ['decimal', '2015.5', ['2014.25', '2015']],
  ] as const)('keeps the origin that dates tips without dates, and a timeline of dates that it allows (%s)', (scale, origin, dates) => {
    const doc = project();
    doc.data.dates = { mode: 'none', delimiter: '|', field: -1 };
    doc.timeScale = scale;
    doc.timeOrigin = origin;
    doc.timelines = [
      { id: 'timeline-eras', name: 'eras', kind: 'dates', dates: [...dates] },
      { id: 'timeline-ago', name: 'ago', kind: 'heights', heights: [0.25, 0.5] },
    ];
    setInstanceModule(doc, 'treePrior', 'treePrior.skygrid');
    set(doc, { 'models.treePrior.timeline': 'eras' });
    expect(generate(doc, registry).xml).toContain(`<epochs id="eras.epochs" origin="${origin}">`);
    const back = roundTrip(doc).doc;
    expect(back.data.dates.mode).toBe('none');
    expect(back.timeOrigin).toBe(origin);
    expect(back.timeScale).toBe(scale);
    expect(back.timelines).toEqual([
      { id: 'timeline-eras', name: 'eras', kind: 'dates', dates: [...dates] },
      { id: 'timeline-ago', name: 'ago', kind: 'heights', heights: [0.25, 0.5] },
    ]);
    expect(back.components.find((c) => c.id === 'treePrior')).toMatchObject({ module: 'treePrior.skygrid', options: { timeline: 'timeline-eras' } });
  });

  it('has no rate heterogeneity where the file has none', () => {
    const doc = project();
    doc.partitions[0].siteHeterogeneity = null;
    doc.components = doc.components.filter((c) => c.slot !== 'siteHeterogeneity');
    const back = roundTrip(doc).doc;
    expect(back.partitions[0].siteHeterogeneity).toBeNull();
    expect(back.components.some((c) => c.slot === 'siteHeterogeneity')).toBe(false);
  });

  it.each(['12+3', '1+2+3'] as const)('keeps a split by codon position (%s) and what the positions share', (scheme) => {
    const doc = project();
    setCodonScheme(doc, doc.data.alignments[0], scheme);
    expect(partitionRows(roundTrip(doc).doc).map((r) => [r.name, r.scheme, r.links])).toEqual([
      ['genomes', scheme, { substitution: false, frequencies: false, heterogeneity: false }],
    ]);

    setCodonLinks(doc, partitionRows(doc)[0].id, { substitution: true });
    expect(partitionRows(roundTrip(doc).doc)[0].links).toEqual({ substitution: true, frequencies: false, heterogeneity: false });

    setCodonLinks(doc, partitionRows(doc)[0].id, { substitution: false, frequencies: true, heterogeneity: true });
    expect(partitionRows(roundTrip(doc).doc)[0].links).toEqual({ substitution: false, frequencies: true, heterogeneity: true });

    // free rates that the positions share are theirs to share as the shape of a gamma is
    for (const partition of doc.partitions) setInstanceModule(doc, partition.siteHeterogeneity as string, 'siteHeterogeneity.freerates');
    expect(partitionRows(roundTrip(doc).doc)[0].links).toEqual({ substitution: false, frequencies: true, heterogeneity: true });
  });

  it('keeps partitions of stretches of an alignment, with the models each has', () => {
    const doc = bindData(defaultTemplate(), [alignmentFromText(NEXUS, 'alignment-1', 'genes')]);
    // linked: one substitution model and one clock for the two
    let back = roundTrip(doc).doc;
    expect(back.data.alignments[0].charsets).toEqual([
      { name: 'first', ranges: [{ from: 1, to: 6 }] },
      { name: 'second', ranges: [{ from: 7, to: 12 }] },
    ]);
    expect(back.partitions.map((p) => [p.name, p.substitution, p.siteHeterogeneity, p.clock])).toEqual([
      ['first', 'substitution', 'siteHeterogeneity', 'clock'],
      ['second', 'substitution', 'siteHeterogeneity', 'clock'],
    ]);

    // the second with a model and a clock of its own, split by codon position
    const second = partitionRows(doc)[1];
    unlinkPartition(doc, second.partitions[0].id, 'substitution');
    setInstanceModule(doc, second.partitions[0].substitution, 'substitution.gtr');
    setRowClock(doc, second.id, null);
    setInstanceModule(doc, doc.partitions[1].clock, 'clock.uncorrelated');
    setRowCodonScheme(doc, second.id, '12+3');
    back = roundTrip(doc).doc;
    expect(partitionRows(back).map((r) => [r.name, r.scheme, r.sites])).toEqual([
      ['first', 'none', [{ from: 1, to: 6 }]],
      ['second', '12+3', [{ from: 7, to: 12 }]],
    ]);
    const module = (id: string | null): string | undefined => back.components.find((c) => c.id === id)?.module;
    expect(back.partitions.map((p) => [p.name, module(p.substitution), module(p.clock)])).toEqual([
      ['first', 'substitution.hky', 'clock.strict'],
      ['second.CP1+2', 'substitution.gtr', 'clock.uncorrelated'],
      ['second.CP3', 'substitution.gtr', 'clock.uncorrelated'],
    ]);
    expect(back.partitions[1].clock).toBe(back.partitions[2].clock);
    expect(back.partitions[0].clock).not.toBe(back.partitions[1].clock);
  });

  it('keeps several alignments', () => {
    const other = FASTA.replace(/ACG/g, 'TTG');
    const doc = bindData(defaultTemplate(), [alignmentFromFasta(FASTA, 'alignment-1', 'ha'), alignmentFromFasta(other, 'alignment-2', 'na')]);
    unlinkPartition(doc, doc.partitions[1].id, 'substitution');
    const back = roundTrip(doc).doc;
    expect(back.data.alignments.map((a) => [a.id, a.name, a.sequences[0].sequence])).toEqual([
      ['alignment-1', 'ha', 'ACGTACGTACGT'],
      ['alignment-2', 'na', 'TTGTTTGTTTGT'],
    ]);
    expect(back.partitions.map((p) => [p.name, p.alignment, p.substitution === back.partitions[0].substitution])).toEqual([
      ['ha', 'alignment-1', true],
      ['na', 'alignment-2', false],
    ]);
  });

  it.each([
    [{}],
    [{ structure: 'asymmetric', bssvs: false }],
    [{ ancestralStates: true }],
    [{ markovJumps: true }],
    [{ structure: 'asymmetric', ancestralStates: true, markovJumps: true }],
  ])('keeps a discrete trait %j', (options) => {
    const doc = project();
    addTrait(doc, { name: 'country', type: 'discrete', sources: [{ kind: 'column', table: 'table-1', column: 'country' }], module: 'trait.discrete' });
    for (const [name, value] of Object.entries(options)) setSetting(doc, registry, `models.trait-country.${name}`, value);
    const { doc: back, report } = roundTrip(doc);
    expect(back.traits).toEqual([
      { id: 'trait-country', name: 'country', type: 'discrete', sources: [{ kind: 'column', table: 'table-1', column: 'country' }], model: 'trait-country' },
    ]);
    expect(back.data.tables?.[0].columns).toEqual(['taxon', 'date', 'country']);
    expect(back.data.tables?.[0].rows[2]).toEqual(['C|Liberia|2014-09-30', '2014-09-30', 'Liberia']);
    expect(back.components.find((c) => c.id === 'trait-country')?.options).toMatchObject(options);
    expect(loaded(report)).toContain('1 trait: country');
  });

  it.each([
    [{ rates: 'homogeneous' }],
    [{ rates: 'cauchy' }],
    [{ rates: 'gamma' }],
    [{ rates: 'lognormal', jitter: 0 }],
    [{ rates: 'cauchy', space: 'latLong', jitter: 0.01 }],
    [{ rates: 'cauchy', space: 'planar' }],
    [{ rates: 'gamma', space: 'multivariate' }],
  ])('keeps a continuous trait %j', (options) => {
    const doc = project();
    const sources = ['lat', 'long'].map((column) => ({ kind: 'column' as const, table: 'table-1', column }));
    addTrait(doc, { name: 'location', type: 'continuous', sources, module: 'trait.continuous' });
    for (const [name, value] of Object.entries(options)) setSetting(doc, registry, `models.trait-location.${name}`, value);
    const back = roundTrip(doc).doc;
    // the two values of each taxon are two columns
    expect(back.data.tables?.[0].columns).toEqual(['taxon', 'date', 'location.1', 'location.2']);
    expect(back.data.tables?.[0].rows[0]).toEqual(['A|Guinea|2014-03-01', '2014-03-01', '9.5', '-13.7']);
    expect(back.traits?.[0]).toMatchObject({
      name: 'location',
      type: 'continuous',
      sources: [
        { kind: 'column', table: 'table-1', column: 'location.1' },
        { kind: 'column', table: 'table-1', column: 'location.2' },
      ],
    });
    expect(back.components.find((c) => c.id === 'trait-location')?.options).toMatchObject(options);
  });

  it('says that the predictors of a trait are not loaded', () => {
    const doc = project();
    addTrait(doc, { name: 'country', type: 'discrete', sources: [{ kind: 'column', table: 'table-1', column: 'country' }], module: 'trait.discrete' });
    (doc.components.find((c) => c.id === 'trait-country') as ModelInstance).options.predictors = parsePredictors('\tGuinea\tLiberia\nGuinea\t0\t12\nLiberia\t21\t0\n', 'distance.tsv');
    set(doc, { 'models.trait-country.structure': 'glm' });
    expect(errorsOf(doc)).toEqual([]);
    const { doc: back, report } = importBeastXml(generate(doc, registry).xml as string, 'glm.xml', registry);
    expect(back.traits?.map((t) => t.name)).toEqual(['country']);
    expect(back.components.find((c) => c.id === 'trait-country')?.options.structure).toBeUndefined();
    expect(notes(report)).toContain('The predictors of the trait "country" (a generalised linear model): its rates are those of a new trait');
    expect(errorsOf(back)).toEqual([]);
  });

  it('keeps taxon sets, and which of them are clades', () => {
    const doc = project();
    doc.taxonSets = [
      { id: 's1', name: 'Guinea', taxa: ['A', 'B'] },
      { id: 's2', name: 'Liberia', taxa: ['C', 'D'], monophyletic: true },
    ];
    const { doc: back, report } = roundTrip(doc);
    expect(back.taxonSets).toEqual([
      { id: 'taxonset-Guinea', name: 'Guinea', taxa: ['A|Guinea|2014-03-01', 'B|Guinea|2014-06-15'] },
      { id: 'taxonset-Liberia', name: 'Liberia', taxa: ['C|Liberia|2014-09-30', 'D|Liberia|2015-01-20'], monophyletic: true },
    ]);
    expect(loaded(report)).toContain('2 taxon sets: Guinea and Liberia');
  });

  it('keeps timelines, as they are written', () => {
    const doc = project();
    doc.timelines = [
      { id: 't1', name: 'eras', kind: 'dates', dates: ['2014-07-01', '2014-12-01'] },
      { id: 't2', name: 'mixed', kind: 'dates', dates: ['2014.5', '2014-12-01'] },
      { id: 't3', name: 'months', kind: 'regular', epochCount: 4, duration: 2, units: 'months' },
      { id: 't4', name: 'ago', kind: 'heights', heights: [0.25, 0.5] },
    ];
    const { doc: back, report } = roundTrip(doc);
    expect(back.timelines).toEqual([
      { id: 'timeline-eras', name: 'eras', kind: 'dates', dates: ['2014-07-01', '2014-12-01'] },
      { id: 'timeline-mixed', name: 'mixed', kind: 'dates', dates: ['2014.5', '2014-12-01'] },
      { id: 'timeline-months', name: 'months', kind: 'regular', epochCount: 4, duration: 2, units: 'months' },
      { id: 'timeline-ago', name: 'ago', kind: 'heights', heights: [0.25, 0.5] },
    ]);
    expect(loaded(report)).toContain('4 timelines: eras, mixed, months and ago');

    // where times are written as ages, a timeline of dates is one of times before the present
    doc.timeScale = 'age';
    expect(roundTrip(doc).doc.timelines?.map((timeline) => timeline.kind)).toEqual(['heights', 'heights', 'regular', 'heights']);
  });

  it('keeps the dates as ages, and the date that stands as the present', () => {
    const doc = project();
    doc.timeScale = 'age';
    let back = roundTrip(doc).doc;
    expect(back.timeScale).toBe('age');
    // times before the most recent sample, kept as times after the oldest
    const ages = back.data.tables?.[0].rows.map((row) => Number(row[1])) as number[];
    expect(ages[0]).toBe(0);
    expect(ages[3]).toBeCloseTo(ages[0] + 325 / 365, 2);

    doc.timeScale = 'decimal';
    doc.timeOrigin = '2015.5';
    back = roundTrip(doc).doc;
    expect(back.timeScale).toBe('decimal');
    expect(back.timeOrigin).toBe('2015.5');
  });

  it('keeps sequences that have no dates', () => {
    const doc = bindData(defaultTemplate(), [alignmentFromFasta(FASTA.replace(/\|\d{4}-\d\d-\d\d/g, ''), 'alignment-1', 'genomes')]);
    expect(doc.data.dates.mode).toBe('none');
    let back = roundTrip(doc).doc;
    expect(back.data.dates.mode).toBe('none');
    expect(back.data.tables).toBeUndefined();

    set(doc, { 'models.clock.rateMode': 'estimate' });
    back = roundTrip(doc).doc;
    expect(back.components.find((c) => c.id === 'clock')?.options).toEqual({ rateMode: 'estimate' });
  });

  it('keeps how the starting tree is simulated', () => {
    const doc = set(project(), { 'models.startingTree.popSize': 12.5, 'models.startingTree.rootHeight': 3 });
    expect(roundTrip(doc).doc.components.find((c) => c.id === 'startingTree')?.options).toEqual({ popSize: 12.5, rootHeight: 3 });
    // a height that the tree prior asks for is not one that was chosen
    const born = project();
    setInstanceModule(born, 'treePrior', 'treePrior.birthDeathSampling');
    expect(generate(born, registry).xml).toMatch(/<coalescentSimulator id="startingTree" height="[\d.]+">/);
    expect(roundTrip(born).doc.components.find((c) => c.id === 'startingTree')?.options).toEqual({});
  });

  it('keeps the settings of the chain', () => {
    const doc = set(project(), {
      'mcmc.chainLength': 2_000_000,
      'mcmc.logEvery': 500,
      'mcmc.screenLogEvery': 5000,
      'mcmc.operatorAnalysis': false,
      'mcmc.checkpointFinal': false,
      'mcmc.checkpointRegularly': true,
      'mcmc.checkpointEvery': 250_000,
    });
    let { doc: back, report } = roundTrip(doc);
    expect(back.mcmc).toEqual({
      chainLength: 2_000_000,
      logEvery: 500,
      screenLogEvery: 5000,
      operatorAnalysis: false,
      checkpointFinal: false,
      checkpointRegularly: true,
      checkpointEvery: 250_000,
    });
    expect(loaded(report)).toContain('The length of the chain (2000000 states) and how often it is logged');

    set(doc, { 'mcmc.checkpointRegularly': false });
    back = roundTrip(doc).doc;
    expect(back.mcmc).toMatchObject({ checkpointFinal: false, checkpointRegularly: false });

    set(doc, { 'mcmc.checkpointFinal': true, 'mcmc.operatorStrategy': 'hmc' });
    setInstanceModule(doc, 'clock', 'clock.uncorrelated');
    useSkygrid(doc, 'treePrior');
    back = roundTrip(doc).doc;
    expect(back.mcmc).toMatchObject({ checkpointFinal: true, checkpointRegularly: false, operatorStrategy: 'hmc' });
    expect(back.components.find((c) => c.id === 'clock')).toMatchObject({ module: 'clock.uncorrelated', options: { distribution: 'lognormal' } });
  });

  it('keeps the priors and the initial values that were changed', () => {
    const doc = project();
    doc.parameters = {
      'substitution/kappa': { value: 4, prior: { type: 'gamma', shape: 2, scale: 3 } },
      'treePrior/constant.popSize': { prior: { type: 'exponential', mean: 50, offset: 1 } },
      'clock/clock.rate': { value: 0.0005 },
    };
    const { doc: back, report } = roundTrip(doc);
    expect(back.parameters).toEqual({
      'substitution/kappa': { value: 4, prior: { type: 'gamma', shape: 2, scale: 3, offset: 0 } },
      'treePrior/constant.popSize': { prior: { type: 'exponential', mean: 50, offset: 1 } },
      'clock/clock.rate': { value: 0.0005 },
    });
    expect(loaded(report)).toContain('The priors or initial values of 3 parameters: kappa, clock.rate and constant.popSize');
  });
});

describe('a file that BEAUti wrote', () => {
  const text = readFileSync(new URL('./fixtures/beauti-10.5.xml', import.meta.url), 'utf8');

  it('gives its data, the models that are known and its priors', () => {
    const { doc, report } = importBeastXml(text, '/somewhere/WNV small.xml', registry);
    expect(report).toMatchObject({ file: 'WNV small.xml', version: '10.5.0', generator: 'BEAUti v10.5.0' });
    expect(doc.name).toBe('WNV_small');
    // the log file is not named after the file that was loaded
    expect(doc.fileStem).toBe('WNV');
    expect(doc.data.alignments.map((a) => [a.name, a.sequences.length, a.sequences[0].sequence.length])).toEqual([['WNV_small', 6, 60]]);
    expect(doc.data.tables?.[0].rows[0]).toEqual(['WG007_Hs_31.82_106.56_2005.59', '2005.59']);
    expect(doc.timeScale).toBe('decimal');
    expect(doc.partitions).toEqual([
      { id: 'alignment-1', name: 'WNV_small', alignment: 'alignment-1', substitution: 'substitution', siteHeterogeneity: null, clock: 'clock' },
    ]);
    expect(doc.components.map((c) => [c.module, c.options])).toEqual([
      ['substitution.hky', { frequencies: 'estimated' }],
      ['clock.uncorrelated', { distribution: 'lognormal' }],
      ['tree.timeTree', {}],
      ['startingTree.random', {}],
      ['treePrior.constant', {}],
    ]);
    expect(doc.mcmc).toEqual({
      chainLength: 10_000_000,
      logEvery: 1000,
      screenLogEvery: 1000,
      operatorAnalysis: true,
      checkpointFinal: true,
      checkpointRegularly: true,
      checkpointEvery: 1_000_000,
    });
    // the priors of the file are those of a new analysis; the rate starts where the file has it start
    expect(doc.parameters).toEqual({ 'clock/ucld.mean': { value: 1 } });
    expect(notes(report)).toEqual(['The operators, with their weights and tuning: the analysis has its own']);
    expect(report.unread).toEqual([]);
    expect(errorsOf(doc)).toEqual([]);
  });

  it('takes the priors and initial values of the parameters it has, by their ids', () => {
    const changed = text
      .replace('<parameter id="constant.popSize" value="1.0" lower="0.0"/>', '<parameter id="constant.popSize" value="380.0" lower="0.0"/>')
      .replace('<gammaPrior shape="0.001" scale="1000.0" offset="0.0">', '<logNormalPrior mu="5.0" sigma="2.0" offset="0.0">')
      .replace('</gammaPrior>', '</logNormalPrior>')
      .replace('<exponentialPrior mean="0.3333333333333333" offset="0.0">', '<betaPrior shape="1.0" shapeB="2.0">')
      .replace('</exponentialPrior>', '</betaPrior>')
      .replace('<logNormalPrior mu="1.0" sigma="1.25" offset="0.0">', '<logNormalPrior mean="1.0" stdev="1.25" meanInRealSpace="false">')
      .replace('<prior id="prior">', '<prior id="prior">\n\t\t\t\t<normalPrior mean="0.0" stdev="1.0">\n\t\t\t\t\t<parameter idref="other.thing"/>\n\t\t\t\t</normalPrior>')
      .replace('<operators id="operators1"', '<parameter id="other.thing" value="1.0"/>\n\t<operators id="operators1"');
    const { doc, report } = importBeastXml(changed, 'WNV.xml', registry);
    expect(doc.parameters).toEqual({
      'clock/ucld.mean': { value: 1 },
      'treePrior/constant.popSize': { value: 380, prior: { type: 'logNormal', mu: 5, sigma: 2, offset: 0 } },
    });
    expect(loaded(report)).toContain('The priors or initial values of 2 parameters: ucld.mean and constant.popSize');
    expect(notes(report)).toEqual([
      'The prior on kappa (<logNormalPrior>): it is not written in a way that can be read',
      'The prior on ucld.stdev (<betaPrior>): it is not written in a way that can be read',
      'The prior on other.thing: the analysis has no parameter of that name',
      'The operators, with their weights and tuning: the analysis has its own',
    ]);
    expect(errorsOf(doc)).toEqual([]);
  });

  it('says what it did not make anything of', () => {
    const changed = text
      .replace('<HKYModel id="hky">', '<TN93Model id="hky">')
      .replace('</HKYModel>', '</TN93Model>')
      .replace('<HKYModel idref="hky"/>', '<TN93Model idref="hky"/>')
      .replace('<constantSize id="constant" units="years">', '<logisticGrowth id="constant" units="years">')
      .replace('</constantSize>', '</logisticGrowth>')
      .replace(/<constantSize idref="constant"\/>/g, '<logisticGrowth idref="constant"/>')
      .replace('<operators id="operators1"', '<newick id="startingTree">((A,B),C);</newick>\n\t<somethingNew id="thing"/>\n\t<operators id="operators1"');
    const { doc, report } = importBeastXml(changed, 'WNV.xml', registry);
    // a model that is left as it was is not among what was loaded
    expect(loaded(report).filter((note) => /model|clock|prior:/i.test(note))).toEqual(['Molecular clock: Uncorrelated relaxed clock']);
    expect(notes(report)).toEqual([
      'Substitution model: <TN93Model> is not a model that can be read, so it is left as "HKY"',
      'Tree prior: <logisticGrowth> is not a model that can be read, so it is left as "Coalescent: constant size"',
      'The starting tree (<newick>): the analysis starts from a random tree',
      'The operators, with their weights and tuning: the analysis has its own',
    ]);
    expect(report.unread).toEqual([
      { element: 'logisticGrowth', ids: ['constant'], count: 1 },
      { element: 'coalescentLikelihood', ids: ['coalescent'], count: 1 },
      { element: 'TN93Model', ids: ['hky'], count: 1 },
      { element: 'somethingNew', ids: ['thing'], count: 1 },
    ]);
    // the data are there all the same
    expect(doc.data.alignments[0].sequences).toHaveLength(6);
    expect(errorsOf(doc)).toEqual([]);
  });
});

const OLD = `<?xml version="1.0" standalone="yes"?>
<!-- Generated by BEAUTi v1.10.4 -->
<beast version="1.10.4">
	<taxa id="taxa">
		<taxon id="a"><date value="12.5" direction="backwards" units="years"/><attr name="host">bat</attr><attr name="where">1.5 -3</attr></taxon>
		<taxon id="b"><date value="0" direction="backwards" units="years"/><attr name="host">human</attr><attr name="where">2.5 -4</attr></taxon>
		<taxon id="c"><date value="3" direction="backwards" units="years"/><attr name="host">bat</attr><attr name="where">3.5 -5</attr></taxon>
		<taxon id="d"><date value="1" direction="backwards" units="years"/><attr name="host">bat</attr><attr name="where">4.5 -6</attr></taxon>
	</taxa>
	<taxa id="the bats">
		<taxon idref="a"/>
		<taxon idref="c"/>
	</taxa>
	<alignment id="alignment" dataType="nucleotide">
		<sequence><taxon idref="a"/>ACGT AC</sequence>
		<sequence><taxon idref="b"/>ACGTAA</sequence>
		<sequence><taxon idref="c"/>
			ACGTAT
		</sequence>
	</alignment>
	<alignment id="proteins" dataType="amino acid">
		<sequence><taxon idref="a"/>MK</sequence>
	</alignment>
	<patterns id="patterns" from="1" strip="false">
		<alignment idref="alignment"/>
	</patterns>
	<hkyModel id="hky"/>
	<treeLikelihood id="treeLikelihood"/>
	<mcmc id="mcmc" chainLength="5000">
		<log id="screenLog" logEvery="50"/>
		<log id="fileLog" logEvery="100" fileName="old.log"/>
	</mcmc>
</beast>
`;

describe('other BEAST files', () => {
  it('gives the data of a file for an older BEAST, and says that its models may not be read', () => {
    const { doc, report } = importBeastXml(OLD, 'old.xml', registry);
    expect(report).toMatchObject({ version: '1.10.4', generator: 'BEAUti v1.10.4' });
    expect(doc.data.alignments).toEqual([
      {
        id: 'alignment-1',
        name: 'alignment',
        dataType: 'nucleotide',
        labelRule: { delimiter: '', keyField: 'label' },
        sequences: [
          { label: 'a', sequence: 'ACGTAC' },
          { label: 'b', sequence: 'ACGTAA' },
          { label: 'c', sequence: 'ACGTAT' },
        ],
      },
    ]);
    // ages are kept as times after the oldest; a pair of numbers is two columns; a taxon with no sequence is in the table
    expect(doc.data.tables?.[0]).toMatchObject({
      columns: ['taxon', 'date', 'host', 'where.1', 'where.2'],
      rows: [
        ['a', '0.0', 'bat', '1.5', '-3'],
        ['b', '12.5', 'human', '2.5', '-4'],
        ['c', '9.5', 'bat', '3.5', '-5'],
        ['d', '11.5', 'bat', '4.5', '-6'],
      ],
    });
    expect(doc.timeScale).toBe('age');
    expect(doc.taxonSets).toEqual([{ id: 'taxonset-the_bats', name: 'the_bats', taxa: ['a', 'c'] }]);
    expect(doc.mcmc).toEqual({ chainLength: 5000, logEvery: 100, screenLogEvery: 50, operatorAnalysis: false });
    expect(notes(report)).toEqual([
      'The file is for BEAST 1.10.4. Models are looked for as BEAST 10.5 and later write them, so some may not be recognised; the data are loaded all the same.',
      'The alignment "proteins": its data are of the type "amino acid", and only nucleotide sequences are loaded',
      'Substitution model: none was found in the file, so it is left as "HKY"',
      'Among-site rate heterogeneity: none was found in the file, so it is left as "Gamma"',
      'Molecular clock: none was found in the file, so it is left as "Strict clock"',
      'Tree prior: none was found in the file, so it is left as "Coalescent: constant size"',
    ]);
    expect(report.unread).toEqual([
      { element: 'hkyModel', ids: ['hky'], count: 1 },
      { element: 'treeLikelihood', ids: ['treeLikelihood'], count: 1 },
    ]);
    // the ages come out as they went in
    expect(errorsOf(doc)).toEqual([]);
    const xml = generate(doc, registry).xml as string;
    expect(xml).toMatch(/<taxon id="a">\s*<date value="12.5" direction="backwards" units="years"\/>/);
    expect(xml).toMatch(/<taxon id="b">\s*<date value="0" direction="backwards" units="years"\/>/);
  });

  it('says so when the ages of the file are not counted back from its most recent taxon', () => {
    const { doc, report } = importBeastXml(OLD.replace('<date value="0" direction="backwards"', '<date value="2" direction="backwards"'), 'old.xml', registry);
    expect(doc.data.tables?.[0].rows.map((row) => row[1])).toEqual(['0.0', '10.5', '9.5', '11.5']);
    expect(doc.timeOrigin).toBeUndefined();
    expect(notes(report)).toContain('The time that the ages of the taxa are counted back from: the most recent taxon has the age 1 in the file, and 0 here');
    expect(errorsOf(doc)).toEqual([]);
    // the ages are those of the file less that of the most recent taxon
    const xml = generate(doc, registry).xml as string;
    expect(xml).toMatch(/<taxon id="a">\s*<date value="11.5" direction="backwards" units="years"\/>/);
    expect(xml).toMatch(/<taxon id="d">\s*<date value="0" direction="backwards" units="years"\/>/);
  });

  it('does not load dates that it cannot keep', () => {
    const inDays = importBeastXml(OLD.replaceAll('units="years"', 'units="days"'), 'old.xml', registry);
    expect(inDays.doc.data.dates.mode).toBe('none');
    expect(inDays.doc.data.tables?.[0].columns).toEqual(['taxon', 'host', 'where.1', 'where.2']);
    expect(notes(inDays.report)).toContain('The dates of the taxa: they are in days, and only dates in years are loaded');

    const mixed = importBeastXml(OLD.replace('<date value="3" direction="backwards"', '<date value="2003" direction="forwards"'), 'old.xml', registry);
    expect(mixed.doc.data.dates.mode).toBe('none');
    expect(notes(mixed.report)).toContain('The dates of the taxa: some are dates and others are times before the present');

    const odd = importBeastXml(OLD.replace('value="12.5"', 'value="long ago"'), 'old.xml', registry);
    expect(notes(odd.report)).toContain('The dates of the taxa: "long ago" cannot be read as a date');

    const uncertain = importBeastXml(OLD.replace('value="12.5"', 'value="12.5" uncertainty="1.0"'), 'old.xml', registry);
    expect(uncertain.doc.data.dates.mode).toBe('column');
    expect(notes(uncertain.report)).toContain('The uncertainty of the dates of the taxa: each taxon has the one date');
  });

  it('refuses a file that is not a BEAST file', () => {
    const message = (text: string): string => {
      try {
        importBeastXml(text, 'file.xml', registry);
      } catch (e) {
        expect(e).toBeInstanceOf(LocalisedError);
        return (e as Error).message;
      }
      return 'no error';
    };
    expect(message('<html><body/></html>')).toBe('Not a BEAST file: its root element is "html", not "beast"');
    expect(message('<beast version="10.5.0"><mcmc/></beast>')).toBe('The BEAST file has no taxa');
    expect(message('>A\nACGT\n')).toBe('Not an XML file: line 1 is not part of an element');
    expect(message('<beast><taxa id="taxa"><taxon id="a"/></taxa>')).toBe('The XML cannot be read: the element "beast" that starts on line 1 is never closed');
  });
});

describe('the data of a BEAST file, added to an analysis', () => {
  /** A file with something of every kind of data, and models and settings that are not those of a new analysis. */
  function file(): string {
    const doc = project();
    setInstanceModule(doc, 'substitution', 'substitution.gtr');
    setInstanceModule(doc, 'clock', 'clock.uncorrelated');
    useSkygrid(doc, 'treePrior');
    setCodonScheme(doc, doc.data.alignments[0], '12+3');
    setCodonLinks(doc, partitionRows(doc)[0].id, { substitution: true });
    addTrait(doc, { name: 'country', type: 'discrete', sources: [{ kind: 'column', table: 'table-1', column: 'country' }], module: 'trait.discrete' });
    const sources = ['lat', 'long'].map((column) => ({ kind: 'column' as const, table: 'table-1', column }));
    addTrait(doc, { name: 'place', type: 'continuous', sources, module: 'trait.continuous' });
    set(doc, { 'models.trait-country.structure': 'asymmetric', 'models.trait-place.rates': 'lognormal', 'mcmc.chainLength': 2000000 });
    doc.taxonSets = [{ id: 's1', name: 'Guinea', taxa: ['A', 'B'], monophyletic: true }];
    doc.timeScale = 'decimal';
    expect(errorsOf(doc)).toEqual([]);
    return generate(doc, registry).xml as string;
  }

  /** The models of an analysis: what each is, and its options. */
  const models = (doc: AnalysisDocument) => Object.fromEntries(doc.components.map((c) => [c.id, [c.module, c.options]]));

  it('gives an analysis its taxa, its sequences as partitions and its traits, and none of its models or settings', () => {
    const doc = defaultTemplate();
    const fresh = defaultTemplate();
    const report = addBeastData(doc, file(), 'folder/ebola.xml', registry);

    expect(doc.kind).toBe('project');
    expect(doc.data.alignments).toEqual([
      {
        id: 'alignment-1',
        name: 'genomes',
        dataType: 'nucleotide',
        labelRule: { delimiter: '', keyField: 'label' },
        sequences: project().data.alignments[0].sequences,
      },
    ]);
    expect(doc.data.tables).toMatchObject([{ id: 'table-1', name: 'ebola_taxa', columns: ['taxon', 'date', 'country', 'place.1', 'place.2'], keyColumn: 0 }]);
    expect(doc.data.tables?.[0].rows[2]).toEqual(['C|Liberia|2014-09-30', '2014.74521', 'Liberia', '6.3', '-10.8']);
    // an analysis that was still to find its dates has those of the file
    expect(doc.data.dates).toEqual({ mode: 'column', delimiter: '|', field: -1, table: 'table-1', column: 'date' });

    // the partition is split by codon position as it is in the file; what its positions share is a choice of model
    expect(partitionRows(doc).map((row) => [row.name, row.alignment, row.scheme, row.links])).toEqual([
      ['genomes', 'alignment-1', '12+3', { substitution: false, frequencies: false, heterogeneity: false }],
    ]);
    expect(doc.traits).toEqual([
      { id: 'trait-country', name: 'country', type: 'discrete', sources: [{ kind: 'column', table: 'table-1', column: 'country' }], model: 'trait-country' },
      {
        id: 'trait-place',
        name: 'place',
        type: 'continuous',
        sources: [
          { kind: 'column', table: 'table-1', column: 'place.1' },
          { kind: 'column', table: 'table-1', column: 'place.2' },
        ],
        model: 'trait-place',
      },
    ]);

    // the models are those of a new analysis, and the traits have the models of new traits
    expect(models(doc)).toEqual({
      ...models(fresh),
      'substitution-2': ['substitution.hky', {}],
      'siteHeterogeneity-2': ['siteHeterogeneity.gamma', {}],
      'trait-country': ['trait.discrete', {}],
      'trait-place': ['trait.continuous', {}],
    });
    for (const key of ['name', 'mcmc', 'tree', 'parameters', 'operators', 'taxonSets', 'timelines', 'timeScale', 'timeOrigin', 'template'] as const) {
      expect(doc[key], key).toEqual(fresh[key]);
    }
    expect(doc.data.taxonIdStyle).toBe(fresh.data.taxonIdStyle);

    expect(report).toEqual({
      file: 'ebola.xml',
      version: expect.any(String),
      generator: expect.stringMatching(/^BEAUtique v/),
      loaded: expect.any(Array),
      notLoaded: [],
      unread: [],
    });
    expect(loaded(report)).toEqual([
      '4 taxa, 4 with a date',
      'The alignment "genomes": 4 sequences of 12 sites',
      'A table of what the file says of each taxon, "ebola_taxa": date, country, place.1 and place.2',
      '1 partition: genomes',
      '2 traits: country and place',
    ]);

    expect(errorsOf(doc)).toEqual([]);
    const xml = generate(doc, registry).xml as string;
    expect(xml).toContain('<HKYModel id="CP1+2.hky">');
    expect(xml).toContain('<strictClockBranchRates id="branchRates">');
    expect(xml).toContain('chainLength="10000000"');
    expect(xml).not.toMatch(/gtrModel|discretizedBranchRates|gmrfSkyGridLikelihood|monophylyStatistic/);
  });

  it('adds to the data that an analysis has, and leaves its models and settings as they are', () => {
    const doc = bindData(defaultTemplate(), [alignmentFromText(NEXUS, 'alignment-1', 'genes')]);
    setInstanceModule(doc, 'substitution', 'substitution.gtr');
    set(doc, { 'mcmc.chainLength': 5000000 });
    const before = structuredClone(doc);
    const report = addBeastData(doc, file(), 'genomes.xml', registry);

    expect(doc.data.alignments.map((a) => [a.id, a.name, a.sequences.length])).toEqual([
      ['alignment-1', 'genes', 3],
      ['alignment-2', 'genomes', 4],
    ]);
    expect(partitionRows(doc).map((row) => [row.name, row.alignment, row.scheme])).toEqual([
      ['first', 'alignment-1', 'none'],
      ['second', 'alignment-1', 'none'],
      ['genomes', 'alignment-2', '12+3'],
    ]);
    // what was there is as it was: the partitions, their models, the settings, and where the dates are read from
    expect(doc.partitions.slice(0, 2)).toEqual(before.partitions);
    expect(models(doc)).toMatchObject(models(before));
    expect(doc.mcmc).toEqual(before.mcmc);
    expect(doc.data.dates).toEqual({ mode: 'labelField', delimiter: '|', field: -1 });
    expect(doc.timeScale).toBe(before.timeScale);
    // the new partitions have the models that those of any new alignment have: copies of those of the first
    expect(doc.partitions.slice(2).map((p) => [p.name, doc.components.find((c) => c.id === p.substitution)?.module, p.clock])).toEqual([
      ['genomes.CP1+2', 'substitution.gtr', 'clock'],
      ['genomes.CP3', 'substitution.gtr', 'clock'],
    ]);
    expect(notes(report)).toEqual([
      'The dates of the taxa: they are in the "date" column of the table "genomes_taxa", and the analysis is not set to read its dates from there',
    ]);
    expect(errorsOf(doc)).toEqual([]);

    // the same file again: its alignment and its partition are told apart from those there are, and the traits are there already
    const again = addBeastData(doc, file(), 'genomes.xml', registry);
    expect(doc.data.alignments.map((a) => [a.id, a.name])).toEqual([
      ['alignment-1', 'genes'],
      ['alignment-2', 'genomes'],
      ['alignment-3', 'alignment'],
    ]);
    expect(doc.data.tables?.map((t) => t.id)).toEqual(['table-1', 'table-2']);
    expect(partitionRows(doc).map((row) => row.name)).toEqual(['first', 'second', 'genomes', 'alignment']);
    expect(doc.traits?.map((t) => [t.name, t.sources.map((source) => (source.kind === 'column' ? source.table : ''))])).toEqual([
      ['country', ['table-1']],
      ['place', ['table-1', 'table-1']],
    ]);
    expect(loaded(again)).not.toContain('2 traits: country and place');
    expect(notes(again)).toEqual([
      'The dates of the taxa: they are in the "date" column of the table "genomes_taxa", and the analysis is not set to read its dates from there',
      'The trait "country": the analysis has a trait of that name, which is left as it is. The values of the file are in the column country of the table "genomes_taxa"',
      'The trait "place": the analysis has a trait of that name, which is left as it is. The values of the file are in the columns place.1 and place.2 of the table "genomes_taxa"',
    ]);
    expect(errorsOf(doc)).toEqual([]);
  });

  /** A file whose taxa have nothing in their names: their dates and their places are in the file alone. */
  function plain(): string {
    const template = defaultTemplate();
    template.data.tables = [parseTable('taxon,when,location\na,2001.5,north\nb,2003.25,south\nc,2004.0,north\n', 'table-1', 'about')];
    const doc = bindData(template, [alignmentFromFasta('>a\nACGTAC\n>b\nACGTAA\n>c\nACTTAA\n', 'alignment-1', 'plain')]);
    doc.data.dates = { mode: 'column', delimiter: '|', field: -1, table: 'table-1', column: 'when' };
    addTrait(doc, { name: 'location', type: 'discrete', sources: [{ kind: 'column', table: 'table-1', column: 'location' }], module: 'trait.discrete' });
    set(doc, { 'models.trait-location.structure': 'asymmetric' });
    expect(errorsOf(doc)).toEqual([]);
    return generate(doc, registry).xml as string;
  }

  it('gives a template the data it is waiting for: the values of its trait, and its dates', () => {
    const doc = findTemplate('discrete-phylogeography')?.make() as AnalysisDocument;
    // the template reads the place and the date of each taxon from its name
    expect(doc.data.dates.mode).toBe('labelField');
    expect(doc.traits?.[0].sources).toEqual([{ kind: 'labelField', delimiter: '|', field: 1 }]);
    const design = structuredClone(models(doc));
    const report = addBeastData(doc, plain(), 'plain.xml', registry);

    expect(doc.traits).toEqual([
      { id: 'trait-location', name: 'location', type: 'discrete', sources: [{ kind: 'column', table: 'table-1', column: 'location' }], model: 'trait-location' },
    ]);
    expect(doc.data.dates).toEqual({ mode: 'column', delimiter: '|', field: -1, table: 'table-1', column: 'date' });
    // the models are the template's: that of the trait is not the one in the file; its skygrid is given a timeline that fits the dates
    expect(models(doc)).toEqual({ ...design, treePrior: ['treePrior.skygrid', { timeline: 'timeline-skygrid' }] });
    expect(doc.timelines?.map((t) => t.name)).toEqual(['skygrid']);
    expect(loaded(report)).toContain('1 trait: location');
    expect(notes(report)).toEqual([]);
    expect(errorsOf(doc)).toEqual([]);
  });

  it('leaves a trait that has values, and dates that are read, as they are', () => {
    // the names of these taxa have their places and their dates, as the template expects
    const doc = bindData(findTemplate('discrete-phylogeography')?.make() as AnalysisDocument, [alignmentFromFasta(FASTA, 'alignment-1', 'genomes')]);
    const report = addBeastData(doc, plain().replaceAll('north', 'Guinea').replaceAll('south', 'Liberia'), 'plain.xml', registry);
    expect(doc.traits?.map((t) => [t.name, t.sources])).toEqual([['location', [{ kind: 'labelField', delimiter: '|', field: 1 }]]]);
    expect(doc.data.dates).toEqual({ mode: 'labelField', delimiter: '|', field: -1 });
    expect(notes(report)).toEqual([
      'The dates of the taxa: they are in the "date" column of the table "plain_taxa", and the analysis is not set to read its dates from there',
      'The trait "location": the analysis has a trait of that name, which is left as it is. The values of the file are in the column location of the table "plain_taxa"',
    ]);
    // the taxa of the file are in the analysis, which has still to be told their dates
    expect(generate(doc, registry).taxa.map((t) => t.id)).toEqual(['A|Guinea|2014-03-01', 'B|Guinea|2014-06-15', 'C|Liberia|2014-09-30', 'D|Liberia|2015-01-20', 'a', 'b', 'c']);
    expect(errorsOf(doc)).toContain('No date could be read from 3 of 7 taxon labels (a, b, c)');
  });

  it('keeps the codon positions that a template splits its partition by', () => {
    const doc = findTemplate('coding-skygrid')?.make() as AnalysisDocument;
    const scheme = partitionRows(doc)[0].scheme;
    const written = project();
    setCodonScheme(written, written.data.alignments[0], scheme === '12+3' ? '1+2+3' : '12+3');
    addBeastData(doc, generate(written, registry).xml as string, 'coding.xml', registry);
    expect(partitionRows(doc).map((row) => [row.alignment, row.scheme])).toEqual([['alignment-1', scheme]]);
    expect(errorsOf(doc)).toEqual([]);
  });

  it('reads times before the present as such, in an analysis that had no dates', () => {
    const doc = defaultTemplate();
    const report = addBeastData(doc, OLD, 'old.xml', registry);
    expect(doc.timeScale).toBe('age');
    expect(doc.data.dates).toMatchObject({ mode: 'column', table: 'table-1', column: 'date' });
    expect(doc.data.alignments.map((a) => [a.name, a.sequences.length])).toEqual([['alignment', 3]]);
    // a taxon that has no sequence is in the analysis by being in the table
    expect(doc.data.tables?.[0].rows.map((row) => row[0])).toEqual(['a', 'b', 'c', 'd']);
    // nothing is said of the models of the file, or of what version of BEAST it is for
    expect(notes(report)).toEqual(['The alignment "proteins": its data are of the type "amino acid", and only nucleotide sequences are loaded']);
    expect(report.unread).toEqual([]);
    expect(doc.taxonSets ?? []).toEqual([]);
    expect(doc.mcmc).toEqual(defaultTemplate().mcmc);

    // an analysis whose dates are dates keeps its time scale
    const dated = project();
    addBeastData(dated, OLD, 'old.xml', registry);
    expect(dated.timeScale).toBeUndefined();
    expect(dated.data.dates.mode).toBe('labelField');
  });

  it('adds the taxa of a file that has no sequences, and leaves the dates to be found with the sequences', () => {
    const doc = defaultTemplate();
    const report = addBeastData(doc, OLD.replace(/<alignment[\s\S]*<\/alignment>/, ''), 'old.xml', registry);
    expect(doc.kind).toBe('template');
    expect(doc.data.alignments).toEqual([]);
    expect(doc.data.tables?.[0].columns).toEqual(['taxon', 'date', 'host', 'where.1', 'where.2']);
    expect(doc.data.dates.mode).toBe('auto');
    expect(notes(report)).toEqual(['Sequences: none were loaded from the file']);
  });

  it('refuses a file that is not a BEAST file, and leaves the analysis as it was', () => {
    const doc = project();
    const before = structuredClone(doc);
    expect(() => addBeastData(doc, '<html><body/></html>', 'page.xml', registry)).toThrow('Not a BEAST file: its root element is "html", not "beast"');
    expect(() => addBeastData(doc, '<beast version="10.5.0"><mcmc/></beast>', 'empty.xml', registry)).toThrow('The BEAST file has no taxa');
    expect(doc).toEqual(before);
  });
});
