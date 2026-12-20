import { describe, expect, it } from 'vitest';
import {
  addTrait,
  alignmentFromFasta,
  bindData,
  deriveTaxa,
  describeValueSource,
  generate,
  guessTraitType,
  inEnglish,
  listSettings,
  looksLikeTable,
  makeTemplate,
  modelChoice,
  modelChoices,
  traitValueLabels,
  parsePredictors,
  parseTable,
  parseValueSource,
  removeTrait,
  resolveTrait,
  setSetting,
  setTraitType,
  templateRequirements,
  type AnalysisDocument,
  type Predictor,
  type Trait,
  dateColumns,
} from '@beautique/core';
import { createRegistry, defaultTemplate, upgradeProject } from '../src/index';

const registry = createRegistry();

const FASTA = `>A|Guinea|2014-03-01
ACGTACGTAC
>B|Guinea|2014-06-15
ACGTACGTAA
>C|Liberia|2014-09-30
ACGAACGTAA
>D|Sierra Leone|2015-01-20
ACGAACGTCA
`;
const TABLE = `taxon,sampled,host,lat,long,"notes, free text"
A,2014-03-01,human,9.5,-13.7,"first, ""index"" case"
B,2014-06-15,human,9.5,-13.7,
C,2014-09-30,bat,6.3,-10.8,
D,2015-01-20,?,8.5,-13.2,
`;

function project(withTable = true): AnalysisDocument {
  const template = defaultTemplate();
  if (withTable) template.data.tables = [parseTable(TABLE, 't1', 'meta')];
  return bindData(template, [alignmentFromFasta(FASTA, 'a1', 'genomes')]);
}

const errorsOf = (doc: AnalysisDocument): string[] =>
  generate(doc, registry).issues.filter((i) => i.severity === 'error').map((i) => i.message);

function xmlOf(doc: AnalysisDocument): string {
  expect(errorsOf(doc)).toEqual([]);
  const xml = generate(doc, registry).xml as string;
  const defined = new Set<string>();
  for (const m of xml.matchAll(/\s(id|idref)="([^"]*)"/g)) {
    if (m[1] === 'id') {
      expect(defined.has(m[2]), `duplicate id ${m[2]}`).toBe(false);
      defined.add(m[2]);
    } else {
      expect(defined.has(m[2]), `idref ${m[2]} used before it is defined`).toBe(true);
    }
  }
  return xml;
}

describe('metadata tables', () => {
  it('parses CSV and TSV with quoted fields', () => {
    const table = parseTable(TABLE, 't1', 'meta');
    expect(table.columns).toEqual(['taxon', 'sampled', 'host', 'lat', 'long', 'notes, free text']);
    expect(table.rows[0][5]).toBe('first, "index" case');
    expect(table.rows[1]).toHaveLength(6);
    expect(parseTable('﻿id\tx\r\na\t1\r\n\r\nb\t2\r\n', 't', 'tsv').rows).toEqual([
      ['a', '1'],
      ['b', '2'],
    ]);
    expect(() => parseTable('id,x\n', 't', 'empty')).toThrow(/at least one row/);
    expect(() => parseTable('id,id\na,1\n', 't', 'dup')).toThrow(/same name/);
    expect(() => parseTable('id,x\na,1,2\n', 't', 'wide')).toThrow(/row 2: 3 values but only 2 columns/);
  });

  it('tells tables from sequence files', () => {
    expect(looksLikeTable(TABLE)).toBe(true);
    expect(looksLikeTable('id\tdate\n')).toBe(true);
    expect(looksLikeTable(FASTA)).toBe(false);
    expect(looksLikeTable('#NEXUS\nbegin data;')).toBe(false);
    expect(looksLikeTable('{"a": 1, "b": 2}')).toBe(false);
  });

  it('finds the columns that plausibly hold dates', () => {
    const table = project().data.tables![0];
    // not the taxon column, the host, the coordinates (9.5 is not a decimal year) or the notes
    expect(dateColumns(table)).toEqual(['sampled']);
    const mixed = parseTable(
      'id,year,decimal,month,mostly,rarely,blank,count\n' +
        Array.from({ length: 10 }, (_, i) => `t${i},20${10 + i},20${10 + i}.5,2020-0${(i % 9) + 1},${i === 0 ? 'NA' : `2020-01-1${i}`},${i < 5 ? 'unknown' : '2020-01-01'},,${i * 7}`).join('\n'),
      't2',
      'mixed',
    );
    // "mostly" has one entry in ten that is not a date; "rarely" has five; "blank" has none at all
    expect(dateColumns(mixed)).toEqual(['year', 'decimal', 'month', 'mostly']);
  });

  it('links rows to taxa by key or by whole label, and adds or ignores the rest', () => {
    const doc = project();
    const table = doc.data.tables![0];
    table.rows.push(['E', '2015-02-01', 'human', '7', '-11', '']);
    // the key is the first field of the label; a row that gives the whole label is for the same taxon
    table.rows[0][0] = 'A|Guinea|2014-03-01';
    const derived = deriveTaxa(doc.data);
    expect(derived.taxa.map((t) => t.key)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(derived.taxa[0].sources).toEqual(['a1', 't1']);
    expect(derived.issues.map((i) => i.message)).toEqual([
      '1 rows of "meta" are for taxa with no sequence; they are added to the analysis',
      // dates are read from the labels here, and a taxon known only from the table has no label
      'No date could be read from 1 of 5 taxon labels (E)',
      '1 taxa have no sequence in "genomes" and will be written as missing data',
    ]);

    table.addsTaxa = false;
    const ignoring = deriveTaxa(doc.data);
    expect(ignoring.taxa).toHaveLength(4);
    expect(ignoring.issues.map((i) => i.message)).toEqual([
      '1 rows of "meta" are for taxa with no sequence and are ignored',
    ]);

    table.rows.push(['A', '2014-03-02', 'human', '9', '-13', '']);
    expect(deriveTaxa(doc.data).issues[0].message).toBe('"meta" has more than one row for taxon "A"');
  });

  it('gives sampling dates from a column', () => {
    const doc = project();
    const fromLabels = generate(doc, registry).taxa.map((t) => t.date);
    doc.data.dates = { mode: 'column', delimiter: '|', field: -1, table: 't1', column: 'sampled' };
    expect(generate(doc, registry).taxa.map((t) => t.date)).toEqual(fromLabels);

    doc.data.dates.column = 'host';
    expect(errorsOf(doc)[0]).toBe('No date could be read for 4 of 4 taxa (A|Guinea|2014-03-01, B|Guinea|2014-06-15, C|Liberia|2014-09-30, ...)');
    doc.data.dates.column = 'gone';
    expect(errorsOf(doc)[0]).toBe('Choose the metadata column that holds the sampling dates');
  });
});

describe('traits', () => {
  it('reads values from label fields and columns', () => {
    const doc = project();
    const taxa = deriveTaxa(doc.data).taxa;
    const country: Trait = { id: 'x', name: 'country', type: 'discrete', sources: [parseValueSource('field:2', doc.data)], model: null };
    const resolved = resolveTrait(country, doc.data, taxa);
    expect(resolved.states).toEqual(['Guinea', 'Liberia', 'Sierra_Leone']);
    expect(resolved.counts.get('Guinea')).toBe(2);
    expect(resolved.values.get('D')).toBe('Sierra_Leone');
    expect(resolved.missing).toBe(0);

    const host = resolveTrait({ ...country, sources: [parseValueSource('host', doc.data)] }, doc.data, taxa);
    expect(host.states).toEqual(['bat', 'human']);
    expect(host.missing).toBe(1);

    const location = resolveTrait(
      { ...country, type: 'continuous', sources: ['lat', 'long'].map((s) => parseValueSource(s, doc.data)) },
      doc.data,
      taxa,
    );
    expect(location.dimension).toBe(2);
    expect(location.values.get('C')).toBe('6.3 -10.8');
    // what the values of each are like: the range, the mean, and the standard deviation of a sample
    expect(location.ranges.map(({ min, max }) => [min, max])).toEqual([
      [6.3, 9.5],
      [-13.7, -10.8],
    ]);
    expect(location.ranges[0].mean).toBeCloseTo(8.45, 10);
    expect(location.ranges[0].stdev).toBeCloseTo(Math.sqrt(6.83 / 3), 10);
    expect(location.ranges[1].mean).toBeCloseTo(-12.85, 10);
    expect(location.ranges[1].stdev).toBeCloseTo(Math.sqrt(5.77 / 3), 10);
    // one value is not spread at all
    const [alone] = resolveTrait({ ...country, type: 'continuous', sources: [parseValueSource('lat', doc.data)] }, doc.data, taxa.slice(0, 1)).ranges;
    expect(alone).toEqual({ min: 9.5, max: 9.5, mean: 9.5, stdev: 0 });

    expect(parseValueSource('field:-1:_', doc.data)).toEqual({ kind: 'labelField', delimiter: '_', field: -1 });
    expect(() => parseValueSource('nowhere', doc.data)).toThrow('No metadata table has a column called "nowhere"');
    expect(() => parseValueSource('field:0', doc.data)).toThrow(/counted from 1/);
    expect(String(describeValueSource(parseValueSource('lat', doc.data), doc.data))).toBe('lat (meta)');
    expect(String(describeValueSource(parseValueSource('field:-1', doc.data), doc.data))).toBe('label field last, split on "|"');
    expect(guessTraitType(parseValueSource('lat', doc.data), doc.data, taxa)).toBe('continuous');
    expect(guessTraitType(parseValueSource('host', doc.data), doc.data, taxa)).toBe('discrete');
  });

  it('explains what is wrong with a trait', () => {
    const doc = project();
    const taxa = deriveTaxa(doc.data).taxa;
    const trait: Trait = { id: 'x', name: 'x', type: 'continuous', sources: [], model: null };
    expect(resolveTrait(trait, doc.data, taxa).problems.map(String)).toEqual(['Trait \"x\" needs to be told where its values come from']);
    trait.sources = [parseValueSource('host', doc.data)];
    expect(resolveTrait(trait, doc.data, taxa).problems.map(String)).toEqual(['Trait \"x\" has 3 values that are not numbers (human, human, bat)']);
    trait.sources = [{ kind: 'column', table: 't1', column: 'gone' }];
    expect(resolveTrait(trait, doc.data, taxa).problems.map(String)).toEqual(['Trait \"x\" needs a metadata table with a column called "gone"']);
    trait.sources = [{ kind: 'labelField', delimiter: '|', field: 7 }];
    expect(resolveTrait(trait, doc.data, taxa).problems.map(String)).toEqual(['Trait \"x\" has no value for any taxon']);
  });

  it('adds, retypes and removes a trait with its model', () => {
    const doc = project();
    const trait = addTrait(doc, { name: 'host', type: 'discrete', sources: [parseValueSource('host', doc.data)], module: 'trait.discrete' });
    expect(trait.id).toBe('trait-host');
    expect(doc.components.find((c) => c.id === 'trait-host')?.module).toBe('trait.discrete');
    setSetting(doc, registry, 'models.trait-host.bssvs', 'false');
    setTraitType(doc, trait.id, 'continuous', 'trait.continuous');
    expect(doc.components.find((c) => c.id === 'trait-host')).toMatchObject({ module: 'trait.continuous', options: {} });
    removeTrait(doc, trait.id);
    expect(doc.traits).toEqual([]);
    expect(doc.components.some((c) => c.slot === 'trait')).toBe(false);
  });
});

describe('discrete phylogeography', () => {
  function withCountry(options: Record<string, string> = {}): AnalysisDocument {
    const doc = project();
    addTrait(doc, { name: 'country', type: 'discrete', sources: [parseValueSource('field:2', doc.data)], module: 'trait.discrete' });
    for (const [key, value] of Object.entries(options)) setSetting(doc, registry, `models.trait-country.${key}`, value);
    return doc;
  }

  it('writes the symmetric model with BSSVS', () => {
    const xml = xmlOf(withCountry());
    expect(xml).toMatch(/<taxon id="D\|Sierra Leone\|2015-01-20">\s*<date [^>]*\/>\s*<attr name="country">\s*Sierra_Leone\s*<\/attr>/);
    expect(xml).toMatch(/<generalDataType id="country.dataType">\s*<state code="Guinea"\/>\s*<state code="Liberia"\/>\s*<state code="Sierra_Leone"\/>/);
    expect(xml).toMatch(/<attributePatterns id="country.pattern" attribute="country">\s*<taxa idref="taxa"\/>/);
    expect(xml).toMatch(/<rates>\s*<duplicatedParameter copies="2">\s*<parameter id="country.rates" dimension="3" value="1" lower="0"\/>/);
    expect(xml).toMatch(/<rateIndicator>\s*<duplicatedParameter copies="2">\s*<parameter id="country.indicators" dimension="3" value="1"\/>/);
    expect(xml).toMatch(/<poissonPrior mean="0.6931471805599453" offset="2">\s*<statistic idref="country.nonZeroRates"\/>/);
    expect(xml).toMatch(/<gammaPrior shape="1" scale="1" offset="0">\s*<parameter idref="country.rates"\/>/);
    expect(xml).toMatch(/<ctmcScalePrior>\s*<ctmcScale>\s*<parameter idref="country.clock.rate"\/>/);
    // the likelihood of the trait is the standard one, as for the sequences: its model comes by its site model
    expect(xml).toMatch(
      /<treeDataLikelihood id="country.treeLikelihood" useAmbiguities="false" usePreOrder="false">\s*<partition>\s*<attributePatterns idref="country.pattern"\/>\s*<siteModel idref="country.siteModel"\/>\s*<\/partition>\s*<treeModel idref="treeModel"\/>\s*<strictClockBranchRates idref="country.branchRates"\/>\s*<\/treeDataLikelihood>/,
    );
    expect(xml).toMatch(/<likelihood id="likelihood">\s*<treeDataLikelihood idref="treeLikelihood"\/>\s*<treeDataLikelihood idref="country.treeLikelihood"\/>/);
    expect(xml).not.toMatch(/ancestralTreeLikelihood|markovJumpsTreeLikelihood/);
    expect(xml).toMatch(/<bitFlipOperator weight="7">\s*<parameter idref="country.indicators"\/>/);
    // which does not reconstruct the states of ancestors: unless they are asked for, the trees have the rate of the trait but not its states
    expect(xml).toMatch(/<trait name="rate" tag="country.rate">\s*<strictClockBranchRates idref="country.branchRates"\/>/);
    expect(xml).not.toContain('country.states');
    // the trait model comes after the likelihood of the sequence data
    expect(xml.indexOf('<generalSubstitutionModel id="country.model"')).toBeGreaterThan(xml.indexOf('<treeDataLikelihood id="treeLikelihood"'));
    // the sequence models keep their plain ids
    expect(xml).toContain('<parameter id="clock.rate"');
  });

  it('reconstructs the states of ancestors when asked, with the likelihood that can', () => {
    const xml = xmlOf(withCountry({ ancestralStates: 'true' }));
    expect(xml).toMatch(
      /<ancestralTreeLikelihood id="country.treeLikelihood" stateTagName="country.states" useUniformization="true" saveCompleteHistory="false" logCompleteHistory="false">\s*<attributePatterns idref="country.pattern"\/>\s*<treeModel idref="treeModel"\/>\s*<siteModel idref="country.siteModel"\/>\s*<generalSubstitutionModel idref="country.model"\/>\s*<generalSubstitutionModel idref="country.model"\/>\s*<strictClockBranchRates idref="country.branchRates"\/>\s*<\/ancestralTreeLikelihood>/,
    );
    expect(xml).toMatch(/<likelihood id="likelihood">\s*<treeDataLikelihood idref="treeLikelihood"\/>\s*<ancestralTreeLikelihood idref="country.treeLikelihood"\/>/);
    expect(xml).toMatch(/<trait name="country.states" tag="country">\s*<ancestralTreeLikelihood idref="country.treeLikelihood"\/>/);
    expect(xml).not.toContain('<treeDataLikelihood id="country.treeLikelihood"');
    expect(xml).not.toContain('country.count');
    // with the changes of state counted as well, the one likelihood does both
    const both = xmlOf(withCountry({ ancestralStates: 'true', markovJumps: 'true' }));
    expect(both).toMatch(/<trait name="country.states" tag="country">\s*<markovJumpsTreeLikelihood idref="country.treeLikelihood"\/>/);
    expect(both).toContain('<parameter id="country.count"');
    expect(both).not.toContain('ancestralTreeLikelihood');
  });

  it('writes asymmetric rates, no BSSVS and Markov jumps when asked', () => {
    const xml = xmlOf(withCountry({ structure: 'asymmetric', bssvs: 'false', markovJumps: 'true' }));
    expect(xml).toContain('<generalSubstitutionModel id="country.model" randomizeIndicator="false">');
    expect(xml).toMatch(/<rates>\s*<parameter id="country.rates" dimension="6" value="1" lower="0"\/>/);
    expect(xml).not.toContain('indicators');
    expect(xml).not.toContain('poissonPrior');
    // counting the changes of state takes its own likelihood; the trees have the states of ancestors only if those are asked for
    expect(xml).toMatch(/<markovJumpsTreeLikelihood id="country.treeLikelihood" stateTagName="country.states"[^>]*>[\s\S]*?<parameter id="country.count" value="0 1 1 1 0 1 1 1 0"\/>\s*<\/markovJumpsTreeLikelihood>/);
    expect(xml).toMatch(/<likelihood id="likelihood">\s*<treeDataLikelihood idref="treeLikelihood"\/>\s*<markovJumpsTreeLikelihood idref="country.treeLikelihood"\/>/);
    expect(xml).not.toContain('<trait name="country.states"');
    expect(xml).not.toContain('<treeDataLikelihood id="country.treeLikelihood"');
    expect(xmlOf(withCountry({ structure: 'asymmetric' }))).toContain('<poissonPrior mean="2" offset="0">');
  });

  it('reports traits that cannot be analysed', () => {
    const doc = withCountry();
    doc.traits![0].sources = [parseValueSource('field:1', doc.data)];
    expect(errorsOf(doc)).toEqual([]);
    doc.data.alignments[0].sequences.forEach((s) => (s.label = s.label.replace(/\|[^|]+\|/, '|Guinea|')));
    doc.traits![0].sources = [parseValueSource('field:2', doc.data)];
    expect(errorsOf(doc)).toEqual(['Trait "country" needs at least two different states']);

    const unknown = withCountry();
    unknown.traits![0].sources = [parseValueSource('host', unknown.data)];
    const result = generate(unknown, registry);
    expect(result.issues.map((i) => i.message)).toEqual([
      'Trait "country" has no value for 1 of 4 taxa; they are treated as unknown',
    ]);
    expect(result.xml).toMatch(/<attr name="country">\s*\?\s*<\/attr>/);

    const clash = withCountry();
    clash.taxonSets = [{ id: 's', name: 'country', taxa: ['A', 'B'] }];
    expect(errorsOf(clash)).toEqual(['Trait "country" has the same name as another']);

    const wrong = withCountry();
    wrong.components.find((c) => c.id === 'trait-country')!.module = 'trait.continuous';
    expect(errorsOf(wrong)).toEqual(['"Continuous trait model" cannot be used for the discrete trait "country"']);
  });
});

describe('a GLM of the rates of a discrete trait', () => {
  // the states of the trait are Guinea, Liberia and Sierra_Leone, in that order; the files have Mali as well
  const DISTANCES = `\tGuinea\tSierra Leone\tLiberia\tMali
Guinea\t0\t13\t12\t14
Sierra Leone\t31\t0\t32\t34
Liberia\t21\t23\t0\t24
Mali\t41\t43\t42\t0
`;
  const COUNTRIES = `country,population,french
Mali,18,1
Liberia,4,0
Guinea,12,1
Sierra Leone,7.5,0
`;
  const options = (doc: AnalysisDocument): Record<string, unknown> => doc.components.find((c) => c.id === 'trait-country')!.options;
  function withGlm(settings: Record<string, string> = {}, predictors: Predictor[] = parsePredictors(DISTANCES, 'distance.tsv')): AnalysisDocument {
    const doc = project();
    addTrait(doc, { name: 'country', type: 'discrete', sources: [parseValueSource('field:2', doc.data)], module: 'trait.discrete' });
    options(doc).predictors = predictors;
    for (const [key, value] of Object.entries({ structure: 'glm', ...settings })) setSetting(doc, registry, `models.trait-country.${key}`, value);
    return doc;
  }
  const untransformed = (predictors: Predictor[]): Predictor[] => predictors.map((p) => ({ ...p, log: false, standardize: false }));

  it('writes the model, with a column of the design matrix for each predictor and BSSVS of the predictors', () => {
    const predictors = untransformed([...parsePredictors(DISTANCES, 'distance.tsv'), ...parsePredictors(COUNTRIES, 'countries.csv')]);
    const xml = xmlOf(withGlm({}, predictors));
    expect(xml).toContain('<!-- Generalized linear model of the rates of change of "country": 5 predictors, with BSSVS -->');
    expect(xml).toMatch(
      /<glmSubstitutionModel id="country.model">\s*<generalDataType idref="country.dataType"\/>\s*<rootFrequencies>\s*<frequencyModel id="country.frequencyModel" normalize="true">\s*<generalDataType idref="country.dataType"\/>\s*<frequencies>\s*<parameter id="country.frequencies" dimension="3"\/>/,
    );
    expect(xml).toMatch(
      /<glmModel id="country.glmModel" family="logLinear" checkIdentifiability="true">\s*<independentVariables>\s*<parameter id="country.coefficients" dimension="5" value="0"\/>\s*<indicator>\s*<parameter id="country.coefIndicators" dimension="5" value="1"\/>\s*<\/indicator>\s*<designMatrix id="country.designMatrix">/,
    );
    // a value for each rate: from Guinea to Liberia and to Sierra Leone, from Liberia to Sierra Leone, and then each the other way
    expect(xml).toContain('<parameter id="country.distance" value="12 13 23 21 31 32"/>');
    // a value for each state is used for the state a change is from, and for the state it is to
    expect(xml).toContain('<parameter id="country.population_origin" value="12 12 4 4 7.5 7.5"/>');
    expect(xml).toContain('<parameter id="country.population_destination" value="4 7.5 7.5 12 12 4"/>');
    expect(xml).toContain('<parameter id="country.french_origin" value="1 1 0 0 0 0"/>');
    expect(xml).toMatch(/<parameter id="country.french_destination" value="0 0 0 1 1 0"\/>\s*<\/designMatrix>\s*<\/independentVariables>\s*<\/glmModel>\s*<\/glmSubstitutionModel>/);
    expect(xml).toMatch(/<productStatistic id="country.coefficientsTimesIndicators">\s*<parameter idref="country.coefficients"\/>\s*<parameter idref="country.coefIndicators"\/>/);
    expect(xml).toMatch(/<sumStatistic id="country.includedPredictors">\s*<parameter idref="country.coefIndicators"\/>/);
    expect(xml).toMatch(/<siteModel id="country.siteModel">\s*<substitutionModel>\s*<glmSubstitutionModel idref="country.model"\/>/);
    expect(xml).toContain('<treeDataLikelihood id="country.treeLikelihood"');
    // the coefficients have a normal prior, and there is an even chance that no predictor is switched on
    expect(xml).toMatch(/<normalPrior mean="0" stdev="2">\s*<parameter idref="country.coefficients"\/>/);
    expect(xml).toMatch(
      new RegExp(
        `<binomialLikelihood>\\s*<proportion>\\s*<parameter id="country.proportion" value="${1 - 0.5 ** (1 / 5)}"/>\\s*</proportion>\\s*<trials>\\s*<parameter id="country.trials" value="1"/>\\s*</trials>\\s*<counts>\\s*<parameter idref="country.coefIndicators"/>`,
      ),
    );
    expect(xml).toMatch(/<mvnOperator scaleFactor="1" formXtXInverse="true" weight="5">\s*<parameter idref="country.coefficients"\/>\s*<varMatrix>\s*<designMatrix idref="country.designMatrix"\/>/);
    expect(xml).toMatch(/<bitFlipOperator weight="5">\s*<parameter idref="country.coefIndicators"\/>/);
    expect(xml).toMatch(/<column label="country.incPredictors" dp="0" width="6">\s*<sumStatistic idref="country.includedPredictors"\/>/);
    expect(xml).toMatch(/<parameter idref="country.coefIndicators"\/>\s*<sumStatistic idref="country.includedPredictors"\/>\s*<productStatistic idref="country.coefficientsTimesIndicators"\/>/);
    // there is no rate for each pair of states, and no BSSVS of the rates
    expect(xml).not.toMatch(/country\.rates|country\.indicators|poissonPrior|generalSubstitutionModel|randomEffects/);
  });

  it('transforms the predictors as they say, and leaves out those that are not included', () => {
    const [distance] = parsePredictors(DISTANCES, 'distance.tsv');
    const [population, french] = parsePredictors(COUNTRIES, 'countries.csv');
    expect(distance).toMatchObject({ log: true, standardize: true });
    expect(french).toMatchObject({ log: false, standardize: false });
    const xml = xmlOf(withGlm({}, [distance, { ...population, included: false }, { ...french, name: 'French spoken', origin: false }]));
    const values = /<parameter id="country.distance" value="([^"]*)"/.exec(xml)![1].split(' ').map(Number);
    const logs = [12, 13, 23, 21, 31, 32].map(Math.log);
    const mean = logs.reduce((a, b) => a + b) / 6;
    const stdev = Math.sqrt(logs.reduce((sum, v) => sum + (v - mean) ** 2, 0) / 5);
    values.forEach((v, i) => expect(v).toBeCloseTo((logs[i] - mean) / stdev, 9));
    expect(xml).toContain('<parameter id="country.coefficients" dimension="2" value="0"/>');
    expect(xml).toContain('<parameter id="country.French_spoken_destination" value="0 0 0 1 1 0"/>');
    expect(xml).not.toContain('country.population');
    expect(xmlOf(withGlm({}, [distance, { ...population, destination: false }]))).toMatch(
      /<parameter id="country.distance" [^>]*\/>\s*<parameter id="country.population_origin" [^>]*\/>\s*<\/designMatrix>/,
    );
  });

  it('can have every predictor always in the model', () => {
    const xml = xmlOf(withGlm({ selectPredictors: 'false' }));
    expect(xml).toContain('<!-- Generalized linear model of the rates of change of "country": 1 predictor -->');
    expect(xml).toMatch(/<independentVariables>\s*<parameter id="country.coefficients" dimension="1" value="0"\/>\s*<designMatrix id="country.designMatrix">/);
    expect(xml).not.toMatch(/coefIndicators|binomialLikelihood|bitFlipOperator|includedPredictors|coefficientsTimesIndicators/);
  });

  it('is used by the likelihoods that reconstruct ancestors and count changes', () => {
    const xml = xmlOf(withGlm({ ancestralStates: 'true', markovJumps: 'true' }));
    expect(xml).toMatch(
      /<markovJumpsTreeLikelihood id="country.treeLikelihood"[^>]*>\s*<attributePatterns idref="country.pattern"\/>\s*<treeModel idref="treeModel"\/>\s*<siteModel idref="country.siteModel"\/>\s*<glmSubstitutionModel idref="country.model"\/>\s*<glmSubstitutionModel idref="country.model"\/>/,
    );
    expect(xml).toMatch(/<strictClockBranchRates idref="country.branchRates"\/>\s*<glmSubstitutionModel idref="country.model"\/>\s*<\/prior>/);
  });

  it('adds random effects, with a normal or a Laplace prior of a fixed spread', () => {
    const normal = xmlOf(withGlm({ randomEffects: 'normal' }));
    expect(normal).toContain('<!-- Generalized linear model of the rates of change of "country": 1 predictor, with BSSVS and random effects -->');
    expect(normal).toMatch(/<\/independentVariables>\s*<randomEffects>\s*<parameter id="country.randomEffects" dimension="6" value="0"\/>\s*<\/randomEffects>\s*<\/glmModel>/);
    expect(normal).toMatch(/<normalPrior mean="0" stdev="2">\s*<parameter idref="country.randomEffects"\/>/);
    expect(normal).toMatch(/<randomWalkOperator windowSize="0.5" weight="20">\s*<parameter idref="country.randomEffects"\/>/);
    expect(normal).not.toMatch(/distributionLikelihood|normalGammaPrecisionGibbsOperator/);
    const laplace = xmlOf(withGlm({ randomEffects: 'laplace' }));
    expect(laplace).toMatch(/<laplacePrior mean="0" scale="1">\s*<parameter idref="country.randomEffects"\/>/);
    // the spread is set with the prior, which stays of its kind
    const result = generate(withGlm({ randomEffects: 'laplace' }), registry);
    expect(result.parameters.find((p) => p.id === 'country.randomEffects')?.decl.priors).toEqual(['laplace']);
  });

  it('adds random effects whose spread is estimated', () => {
    const xml = xmlOf(withGlm({ randomEffects: 'hierarchical' }));
    expect(xml).toMatch(
      /<distributionLikelihood id="country.randomEffects.prior">\s*<data>\s*<parameter idref="country.randomEffects"\/>\s*<\/data>\s*<distribution>\s*<normalDistributionModel>\s*<mean>\s*<parameter value="0"\/>\s*<\/mean>\s*<precision>\s*<parameter id="country.randomEffects.precision" value="1" lower="0"\/>/,
    );
    // the prior on the precision is named, for the Gibbs operator that samples it
    expect(xml).toMatch(/<gammaPrior id="country.randomEffects.precision.prior" shape="0.001" scale="1000" offset="0">\s*<parameter idref="country.randomEffects.precision"\/>/);
    expect(xml).toMatch(
      /<normalGammaPrecisionGibbsOperator weight="2">\s*<likelihood>\s*<distributionLikelihood idref="country.randomEffects.prior"\/>\s*<\/likelihood>\s*<prior>\s*<gammaPrior idref="country.randomEffects.precision.prior"\/>/,
    );
    expect(xml).toMatch(/<prior id="prior">[\s\S]*<gammaPrior idref="country.randomEffects.precision.prior"\/>[\s\S]*<distributionLikelihood idref="country.randomEffects.prior"\/>[\s\S]*<\/prior>/);
    expect(xml).not.toMatch(/<normalPrior[^>]*>\s*<parameter idref="country.randomEffects"\/>/);
    // random effects can stand alone, with no predictors
    const alone = xmlOf(withGlm({ randomEffects: 'hierarchical' }, []));
    expect(alone).toContain('<!-- Generalized linear model of the rates of change of "country": random effects -->');
    expect(alone).toMatch(/<glmModel id="country.glmModel" family="logLinear" checkIdentifiability="true">\s*<randomEffects>/);
    expect(alone).not.toMatch(/independentVariables|coefficients|mvnOperator|binomialLikelihood/);
  });

  it('reports what is missing or wrong, for the predictors', () => {
    const none = generate(withGlm({}, []), registry).issues;
    expect(none.map((i) => [i.message, i.path])).toEqual([
      ['The GLM of the rates of "country" needs at least one predictor, or random effects', 'models.trait-country.predictors'],
    ]);
    const [distance] = parsePredictors(DISTANCES, 'distance.tsv');
    expect(errorsOf(withGlm({}, [{ ...distance, included: false }]))).toEqual([
      'The GLM of the rates of "country" needs at least one predictor, or random effects',
    ]);
    const partial = parsePredictors('\tGuinea\tLiberia\nGuinea\t0\t1\nLiberia\t2\t0\n', 'partial.tsv');
    const issues = generate(withGlm({}, partial), registry).issues;
    expect(issues.map((i) => [i.message, i.path])).toEqual([
      ['Discrete trait model (country): Predictor "partial" has no values for the state "Sierra_Leone"', 'models.trait-country.predictors'],
    ]);
    // Mali is not a state of the trait, and the other three are all by the sea: the predictor is the same for every rate
    const [coastal] = parsePredictors('country,coastal\nMali,0\nLiberia,1\nGuinea,1\nSierra Leone,1\n', 'coast.csv');
    expect(errorsOf(withGlm({}, [distance, coastal]))).toEqual([
      'Discrete trait model (country): Predictor "coastal" has the same value for every rate, so can explain nothing',
    ]);
    // the predictors are kept, and not checked, while the rates are not predicted
    expect(errorsOf(withGlm({ structure: 'symmetric' }, partial))).toEqual([]);
    expect(xmlOf(withGlm({ structure: 'symmetric' }, partial))).not.toMatch(/glm|partial/);
    // predictors are given as a list, not as text
    expect(() => setSetting(withGlm(), registry, 'models.trait-country.predictors', 'distance.tsv')).toThrow('Predictors of the rates must be a list of predictors');
  });

  it('offers its settings only when the rates are predicted, and keeps its predictors in a template', () => {
    const paths = (doc: AnalysisDocument): string[] => listSettings(doc, registry).map((s) => s.path.replace('models.trait-country.', '')).filter((p) => !p.includes('.'));
    expect(paths(withGlm({ structure: 'asymmetric' }))).toEqual(expect.arrayContaining(['structure', 'bssvs', 'ancestralStates']));
    expect(paths(withGlm({ structure: 'asymmetric' }))).not.toEqual(expect.arrayContaining(['predictors']));
    expect(paths(withGlm())).toEqual(expect.arrayContaining(['structure', 'predictors', 'selectPredictors', 'randomEffects', 'ancestralStates', 'markovJumps']));
    expect(paths(withGlm())).not.toEqual(expect.arrayContaining(['bssvs']));

    const predictors = [...parsePredictors(DISTANCES, 'distance.tsv'), ...parsePredictors(COUNTRIES, 'countries.csv')];
    const template = makeTemplate(withGlm({}, predictors));
    expect(template.components.find((c) => c.id === 'trait-country')?.options.predictors).toEqual(predictors);
    expect(templateRequirements(template).map(String)).toContain(
      'States of "country" from among those its 3 predictors have values for: Guinea, Sierra_Leone, Liberia and Mali',
    );
    // it survives a round trip through JSON, and gives the same file with the same data
    const again = bindData(JSON.parse(JSON.stringify(template)) as AnalysisDocument, [alignmentFromFasta(FASTA, 'a1', 'genomes')]);
    const direct = withGlm({}, predictors);
    direct.name = again.name;
    expect(xmlOf(again)).toBe(xmlOf(direct));
  });
});

describe('continuous phylogeography', () => {
  function withLocation(options: Record<string, string> = {}, sources = ['lat', 'long']): AnalysisDocument {
    const doc = project();
    addTrait(doc, {
      name: 'location',
      type: 'continuous',
      sources: sources.map((s) => parseValueSource(s, doc.data)),
      module: 'trait.continuous',
    });
    for (const [key, value] of Object.entries(options)) setSetting(doc, registry, `models.trait-location.${key}`, value);
    return doc;
  }

  it('writes the Cauchy relaxed random walk', () => {
    // a latitude and a longitude, unless told otherwise
    const xml = xmlOf(withLocation());
    expect(xml).toMatch(/<attr name="location">\s*9.5 -13.7\s*<\/attr>/);
    expect(xml).toMatch(/<matrixParameter id="location.precision">\s*<parameter id="location.precision.col1" value="0.05 0.002"\/>\s*<parameter id="location.precision.col2" value="0.002 0.05"\/>/);
    expect(xml).toMatch(/<multivariateWishartPrior id="location.precisionPrior" df="2">/);
    expect(xml).toContain('<arbitraryBranchRates id="location.diffusion.branchRates" reciprocal="true">');
    expect(xml).toMatch(/<onePGammaDistributionModel>\s*<shape>\s*<parameter value="0.5"\/>/);
    expect(xml).toMatch(/<jitter window="0.001 0.001" duplicatesOnly="true">\s*<parameter idref="leaf.location"\/>/);
    expect(xml).toContain('displacementScheme="greatCircleDistance"');
    expect(xml).toMatch(/<precisionGibbsOperator weight="2">\s*<wishartStatistics traitName="location">/);
    expect(xml).toMatch(/<scaleOperator scaleFactor="0.75" weight="30">\s*<parameter idref="location.diffusion.rates"\/>/);
    expect(xml).toMatch(/<likelihood id="likelihood">[\s\S]*?<traitDataLikelihood idref="location.traitLikelihood"\/>\s*<\/likelihood>/);
    expect(xml).toMatch(/<trait name="location" tag="location">\s*<traitDataLikelihood idref="location.traitLikelihood"\/>/);
  });

  it('writes the other diffusion models', () => {
    const lognormal = xmlOf(withLocation({ space: 'planar', rates: 'lognormal', jitter: '0' }));
    expect(lognormal).toContain('<arbitraryBranchRates id="location.diffusion.branchRates" reciprocal="false">');
    expect(lognormal).toMatch(/<stdev>\s*<parameter id="location.stdev" value="1" lower="0"\/>/);
    expect(lognormal).toMatch(/<exponentialPrior mean="1" offset="0">\s*<parameter idref="location.stdev"\/>/);
    expect(lognormal).not.toContain('<jitter');
    expect(lognormal).toContain('displacementScheme="linear"');

    expect(xmlOf(withLocation({ rates: 'gamma' }))).toMatch(/<shape>\s*<parameter id="location.halfDF" value="0.5" lower="0"\/>/);

    const homogeneous = xmlOf(withLocation({ rates: 'homogeneous' }));
    expect(homogeneous).not.toContain('arbitraryBranchRates');
    expect(homogeneous).not.toContain('diffusion.rates');
  });

  it('handles any number of values that are not coordinates, and needs two for coordinates', () => {
    const one = xmlOf(withLocation({ space: 'multivariate' }, ['lat']));
    expect(one).toMatch(/<attr name="location">\s*9.5\s*<\/attr>/);
    expect(one).toContain('<multivariateWishartPrior id="location.precisionPrior" df="1">');
    expect(one).not.toContain('<correlation');
    expect(one).not.toContain('traitDataContinuousDiffusionStatistic');

    const three = xmlOf(withLocation({ space: 'multivariate' }, ['lat', 'long', 'lat']));
    expect(three).toMatch(/<attr name="location">\s*9.5 -13.7 9.5\s*<\/attr>/);
    expect(three).toContain('<multivariateWishartPrior id="location.precisionPrior" df="3">');
    expect(three).not.toContain('traitDataContinuousDiffusionStatistic');

    // two values that are not a place have no rate over the ground, but are still correlated
    const two = xmlOf(withLocation({ space: 'multivariate' }));
    expect(two).not.toContain('traitDataContinuousDiffusionStatistic');
    expect(two).toContain('<correlation');

    expect(errorsOf(withLocation({}, ['lat']))).toEqual(['Trait "location" needs two values, latitude then longitude, to be treated as coordinates']);
    expect(errorsOf(withLocation({ space: 'planar' }, ['lat', 'long', 'lat']))).toEqual([
      'Trait "location" needs two values, its two coordinates, for a spatial model',
    ]);
  });

  it('of a project saved before the values could be said to be other than a place, is what the box said', () => {
    const old = (latLong: boolean, sources?: string[]): unknown => {
      const doc = withLocation({}, sources);
      doc.components.find((c) => c.id === 'trait-location')!.options.latLong = latLong;
      return upgradeProject(doc).components.find((c) => c.id === 'trait-location')?.options;
    };
    expect(old(true)).toEqual({ space: 'latLong' });
    expect(old(false)).toEqual({ space: 'planar' });
    expect(old(false, ['lat'])).toEqual({ space: 'multivariate' });
  });

  it('can be combined with a discrete trait, and survives a round trip through JSON', () => {
    const doc = withLocation();
    addTrait(doc, { name: 'host', type: 'discrete', sources: [parseValueSource('host', doc.data)], module: 'trait.discrete' });
    const xml = xmlOf(doc);
    expect(xml).toMatch(/<attr name="location">\s*8.5 -13.2\s*<\/attr>\s*<attr name="host">\s*\?\s*<\/attr>/);
    expect(xmlOf(JSON.parse(JSON.stringify(doc)) as AnalysisDocument)).toBe(xml);
  });
});

describe('the models to choose for a trait', () => {
  const of = (type: string) => registry.bySlot('trait').filter((module) => module.traitType === type);

  it('are, for a discrete trait, the ways its one module has of having the rates', () => {
    const [discrete] = of('discrete');
    expect(discrete.variants).toBe('structure');
    expect(modelChoices(of('discrete'), inEnglish).map((choice) => [choice.module, choice.option, choice.label])).toEqual([
      ['trait.discrete', { name: 'structure', value: 'symmetric' }, 'Symmetric: the same rate in both directions'],
      ['trait.discrete', { name: 'structure', value: 'asymmetric' }, 'Asymmetric: a rate for each direction'],
      ['trait.discrete', { name: 'structure', value: 'glm' }, 'Predicted: a generalized linear model (GLM) of the rates'],
    ]);
    // each has a key of its own; the one in use is the one the option says, or its default
    expect(new Set(modelChoices(of('discrete'), inEnglish).map((choice) => choice.key)).size).toBe(3);
    expect(modelChoice(discrete, {}, inEnglish).option?.value).toBe('symmetric');
    expect(modelChoice(discrete, { structure: 'glm' }, inEnglish).label).toBe('Predicted: a generalized linear model (GLM) of the rates');
    // the name of the module is no longer that of one use of it
    expect(discrete.label).toBe('Discrete trait model');
  });

  it('are, for a continuous trait, what its values are: two coordinates, which are named, or any number of values', () => {
    const [continuous] = of('continuous');
    expect(continuous.label).toBe('Continuous trait model');
    expect(modelChoices(of('continuous'), inEnglish).map((choice) => [choice.option?.value, choice.label])).toEqual([
      ['latLong', 'Spatial - Latitude/Longitude'],
      ['planar', 'Spatial 2D'],
      ['multivariate', 'Multivariate'],
    ]);
    expect(modelChoice(continuous, {}, inEnglish).label).toBe('Spatial - Latitude/Longitude');
    expect(traitValueLabels(continuous, {}, inEnglish)).toEqual(['Latitude', 'Longitude']);
    expect(traitValueLabels(continuous, { space: 'planar' }, inEnglish)).toEqual(['X coordinate', 'Y coordinate']);
    expect(traitValueLabels(continuous, { space: 'multivariate' }, inEnglish)).toBeUndefined();
    // a model that says nothing of its values takes as many as it is given
    expect(traitValueLabels(of('discrete')[0], {}, inEnglish)).toBeUndefined();
  });

  it('are, for a module that has no variants, the module', () => {
    const [strict] = registry.bySlot('clock').filter((module) => module.id === 'clock.strict');
    expect(modelChoices([strict], inEnglish)).toEqual([{ key: 'clock.strict', module: 'clock.strict', label: strict.label }]);
    expect(modelChoice(strict, {}, inEnglish).key).toBe('clock.strict');
  });
});
