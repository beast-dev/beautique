import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  alignmentFromFasta,
  alignmentFromText,
  bindData,
  defineModule,
  fileStemOf,
  generate,
  listFile,
  safeFileStem,
  listSettings,
  outputFileNames,
  renamePartitionRow,
  codonSchemeOf,
  setInstanceModule,
  setRowSiteHeterogeneity,
  setCodonLinks,
  setRowCodonScheme,
  partitionRows,
  makeTemplate,
  openSettings,
  linkPartition,
  setCodonScheme,
  setSetting,
  setSiteHeterogeneity,
  unlinkPartition,
  type AnalysisDocument,
  type ModelInstance,
} from '@beautique/core';
import { builtinModules, createRegistry, defaultTemplate, giveSkygridTimeline, upgradeProject, useSkygrid } from '../src/index';

const registry = createRegistry();

const DATED = `>A|Guinea|2014-03-01
ACGTACGTAC
>B|Guinea|2014-06-15
ACGTACGTAA
>C|Liberia|2014-09-30
ACGAACGTAA
>D|Liberia|2015-01-20
ACGAACGTCA
`;
const UNDATED = '>one\nACGT\n>two\nACGA\n>three\nACCA\n';

function project(fasta = DATED, name = 'test'): AnalysisDocument {
  const doc = bindData(defaultTemplate(), [alignmentFromFasta(fasta, 'a1', 'genomes')]);
  doc.name = name;
  return doc;
}

function xmlOf(doc: AnalysisDocument): string {
  const result = generate(doc, registry);
  expect(result.issues.filter((i) => i.severity === 'error')).toEqual([]);
  return result.xml as string;
}

/** Every idref must point at an id defined earlier in the file, and ids must be unique. */
function checkReferences(xml: string): void {
  const defined = new Set<string>();
  for (const m of xml.matchAll(/\s(id|idref)="([^"]*)"/g)) {
    if (m[1] === 'id') {
      expect(defined.has(m[2]), `duplicate id ${m[2]}`).toBe(false);
      defined.add(m[2]);
    } else {
      expect(defined.has(m[2]), `idref ${m[2]} used before it is defined`).toBe(true);
    }
  }
}

describe('built-in modules', () => {
  it('are discovered from the module files', () => {
    expect(builtinModules.map((m) => m.id)).toEqual([
      'clock.epoch',
      'clock.localClade',
      'clock.shrinkage',
      'clock.strict',
      'clock.uncorrelated',
      'siteHeterogeneity.freerates',
      'siteHeterogeneity.gamma',
      'startingTree.random',
      'substitution.gtr',
      'substitution.hky',
      'trait.continuous',
      'trait.discrete',
      'tree.timeTree',
      'treePrior.birthDeathSampling',
      'treePrior.constant',
      'treePrior.episodicBirthDeathSampling',
      'treePrior.exponential',
      'treePrior.logistic',
      'treePrior.skygrid',
    ]);
  });

  it('are listed for a slot in their order: the tree priors, the coalescents and then the birth-death models', () => {
    expect(registry.bySlot('treePrior').map((m) => m.id)).toEqual([
      'treePrior.constant',
      'treePrior.exponential',
      'treePrior.logistic',
      'treePrior.skygrid',
      'treePrior.birthDeathSampling',
      'treePrior.episodicBirthDeathSampling',
    ]);
    // a module of no order comes after those that have one
    const extra = createRegistry([defineModule({ apiVersion: 1, id: 'treePrior.mine', slot: 'treePrior', label: 'Mine', generate: () => ({}) })]);
    expect(extra.bySlot('treePrior').map((m) => m.id).at(-1)).toBe('treePrior.mine');
  });
});

describe('generate', () => {
  it('writes a complete tip-dated analysis', () => {
    const xml = xmlOf(project());
    checkReferences(xml);
    expect(xml).toMatchSnapshot();
  });

  it('estimates the clock rate only when tips are dated', () => {
    const dated = xmlOf(project());
    expect(dated).toContain('<date value="2014-06-15"/>');
    expect(dated).toContain('<parameter id="clock.rate" value="0.001" lower="0"/>');
    expect(dated).toContain('<ctmcScalePrior>');
    expect(dated).toContain('<upDownOperator');
    expect(dated).toContain('<tmrcaStatistic id="age(root)" absolute="true">');

    const undated = xmlOf(project(UNDATED));
    checkReferences(undated);
    expect(undated).not.toContain('<date ');
    expect(undated).toContain('<parameter id="clock.rate" value="1" lower="0"/>');
    expect(undated).not.toContain('ctmcScalePrior');
    expect(undated).not.toContain('upDownOperator');
    expect(undated).not.toContain('age(root)');
  });

  it('has the clock rate estimated or fixed, by default as the tips are dated or not, and either when asked', () => {
    const rateOf = (doc: AnalysisDocument) => listSettings(doc, registry).find((s) => s.path === 'models.clock.rateMode');
    const field = rateOf(project())?.field;
    expect(field?.type === 'choice' && field.choices.map((c) => [c.value, c.label])).toEqual([
      ['estimate', 'Estimate'],
      ['fixed', 'Fixed'],
    ]);
    expect(rateOf(project())?.value).toBe('estimate');
    expect(rateOf(project(UNDATED))?.value).toBe('fixed');
    // fixed, the rate can be set; with no data yet, the default is for dated tips
    expect(listSettings(project(UNDATED), registry).map((s) => s.path)).toContain('models.clock.fixedRate');
    expect(rateOf(defaultTemplate())?.value).toBe('estimate');

    // asked for, a rate is estimated without dates, and fixed with them
    const estimated = project(UNDATED);
    setSetting(estimated, registry, 'models.clock.rateMode', 'estimate');
    expect(xmlOf(estimated)).toContain('<parameter id="clock.rate" value="0.001" lower="0"/>');
    const fixed = project();
    setSetting(fixed, registry, 'models.clock.rateMode', 'fixed');
    expect(xmlOf(fixed)).toContain('<parameter id="clock.rate" value="1" lower="0"/>');
    expect(() => setSetting(fixed, registry, 'models.clock.rateMode', 'auto')).toThrow(/must be one of/);
  });

  it('brings a project saved by an earlier version up to date', () => {
    const doc = project(UNDATED);
    (doc.components.find((c) => c.id === 'clock') as ModelInstance).options.rateMode = 'auto';
    upgradeProject(doc);
    expect(doc.components.find((c) => c.id === 'clock')?.options).toEqual({});
    expect(xmlOf(doc)).toContain('<parameter id="clock.rate" value="1" lower="0"/>');
  });

  it('follows module options and the optional site heterogeneity slot', () => {
    const doc = project();
    setSetting(doc, registry, 'models.substitution.frequencies', 'equal');
    setSetting(doc, registry, 'models.clock.rateMode', 'fixed');
    setSetting(doc, registry, 'models.clock.fixedRate', '0.0008');
    doc.partitions[0].siteHeterogeneity = null;
    const xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml).not.toContain('dirichletPrior');
    expect(xml).not.toContain('deltaExchange');
    expect(xml).not.toContain('gammaShape');
    expect(xml).not.toContain('"alpha"');
    expect(xml).toContain('<parameter id="clock.rate" value="0.0008" lower="0"/>');
  });

  it('applies MCMC settings and names the output files after the analysis', () => {
    const doc = project(DATED, 'ebov');
    doc.mcmc = { chainLength: 5000, logEvery: 50 };
    const xml = xmlOf(doc);
    expect(xml).toContain('<mcmc id="mcmc" chainLength="5000" autoOptimize="true" operatorAnalysis="ebov.ops">');
    expect(xml).toContain('<log id="fileLog" logEvery="50" fileName="ebov.log" overwrite="false">');
    expect(xml).toContain('checkpointEvery="1000000" checkpointFinal="5000" fileName="ebov.chkpt"');
    expect(outputFileNames(doc)).toEqual(['ebov.log', 'ebov.trees', 'ebov.ops', 'ebov.chkpt']);
  });

  it('writes the operator analysis to a file only when asked to', () => {
    const doc = project(DATED, 'ebov');
    doc.mcmc = { chainLength: 5000, operatorAnalysis: false };
    const xml = xmlOf(doc);
    expect(xml).toContain('<mcmc id="mcmc" chainLength="5000" autoOptimize="true">');
    expect(xml).not.toContain('.ops');
    expect(outputFileNames(doc)).toEqual(['ebov.log', 'ebov.trees', 'ebov.chkpt']);
  });

  it('saves checkpoints at the end of the chain, as it runs, both or not at all', () => {
    const doc = project(DATED, 'ebov');
    const checkpoint = (mcmc: AnalysisDocument['mcmc']): string | undefined => {
      doc.mcmc = { chainLength: 5000, ...mcmc };
      return /<logCheckpoint [^>]*>/.exec(xmlOf(doc))?.[0];
    };
    expect(checkpoint({ checkpointEvery: 250 })).toBe(
      '<logCheckpoint id="checkpointFileLog" checkpointEvery="250" checkpointFinal="5000" fileName="ebov.chkpt" overwrite="false"/>',
    );
    // only at the end: the number of states to save every is the length of the chain
    expect(checkpoint({ checkpointRegularly: false, checkpointEvery: 250 })).toContain('checkpointEvery="5000" checkpointFinal="5000"');
    // not at the end: a state that the chain never reaches
    expect(checkpoint({ checkpointFinal: false, checkpointEvery: 250 })).toContain('checkpointEvery="250" checkpointFinal="-1"');
    expect(checkpoint({ checkpointFinal: false, checkpointRegularly: false })).toBeUndefined();
    expect(xmlOf(doc)).not.toContain('chkpt');
    expect(outputFileNames(doc)).toEqual(['ebov.log', 'ebov.trees', 'ebov.ops']);
  });

  it('lists the number of states between checkpoints only when checkpoints are saved as the chain runs', () => {
    const doc = project(DATED, 'ebov');
    const paths = (): string[] => listSettings(doc, registry).map((s) => s.path).filter((path) => path.startsWith('mcmc.checkpoint'));
    expect(paths()).toEqual(['mcmc.checkpointFinal', 'mcmc.checkpointRegularly', 'mcmc.checkpointEvery']);
    doc.mcmc = { checkpointRegularly: false, checkpointEvery: 0 };
    expect(paths()).toEqual(['mcmc.checkpointFinal', 'mcmc.checkpointRegularly']);
    // a setting that is not shown is not checked
    expect(generate(doc, registry).issues.filter((i) => i.severity === 'error')).toEqual([]);
    doc.mcmc = { checkpointEvery: 0 };
    expect(generate(doc, registry).issues.map((i) => i.path)).toEqual(['mcmc.checkpointEvery']);
  });

  it('applies user overrides of priors, initial values and operator weights', () => {
    const doc = project();
    doc.parameters['substitution/kappa'] = { value: 4, prior: { type: 'exponential', mean: 2 } };
    doc.operators['substitution/kappa.scale'] = { weight: 5 };
    doc.operators['tree/subtreeLeap'] = { disabled: true };
    const xml = xmlOf(doc);
    expect(xml).toContain('<parameter id="kappa" value="4" lower="0"/>');
    expect(xml).toMatch(/<exponentialPrior mean="2" offset="0">\s*<parameter idref="kappa"\/>/);
    expect(xml).toContain('<scaleOperator scaleFactor="0.75" weight="5">');
    expect(xml).not.toContain('<subtreeLeap');
  });

  it('writes the union of taxa, padding partitions that lack a taxon', () => {
    const doc = bindData(defaultTemplate(), [
      alignmentFromFasta('>A|2001\nACGT\n>B|2002\nACGA\n', 'a1', 'gene1'),
      alignmentFromFasta('>B|2002\nTTTTTT\n>C|2003\nTTTTAA\n', 'a2', 'gene2'),
    ]);
    const result = generate(doc, registry);
    expect(result.issues.map((i) => i.severity)).toEqual(['warning', 'warning']);
    const xml = result.xml as string;
    checkReferences(xml);
    expect(result.taxa.map((t) => t.key)).toEqual(['A', 'B', 'C']);
    expect(xml).toContain('<alignment id="gene1.alignment" dataType="nucleotide">');
    expect(xml).toMatch(/<taxon idref="C\|2003"\/>\s*\?\?\?\?\s*<\/sequence>/);
    expect(xml).toMatch(/<taxon idref="A\|2001"\/>\s*\?\?\?\?\?\?\s*<\/sequence>/);
    // both partitions share the models, in one likelihood
    expect(xml.match(/<partition>/g)).toHaveLength(2);
    expect(xml.match(/<siteModel id=/g)).toHaveLength(1);
    expect(xml).toContain('<patterns idref="gene2.patterns"/>');
  });

  it('can elide sequence data for previews', () => {
    const xml = generate(project(), registry, { elideSequences: true }).xml as string;
    expect(xml).toContain('[10 sites]');
    expect(xml).not.toContain('ACGTACGTAC');
  });

  it('lists the file for a screen with a long list folded to its first element, and in full it is the file', () => {
    // twenty taxa: as few as are folded
    const names = Array.from({ length: 20 }, (_, i) => `T${String(i + 1).padStart(2, '0')}|Guinea|2014-01-${String(i + 1).padStart(2, '0')}`);
    const result = generate(project(names.map((name, i) => `>${name}\nACGTACGT${'ACGT'[i % 4]}A\n`).join('')), registry, { elideSequences: true });
    expect(result.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const file = result.file as NonNullable<typeof result.file>;
    // every run open: the text is the file, and each run is marked
    const full = listFile(file, () => true);
    expect(full.filter((part) => typeof part === 'string').join('')).toBe(result.xml);
    const runs = full.filter((part) => typeof part !== 'string');
    expect(runs.map((run) => run.key)).toEqual(['/taxa#taxa/taxon~0', '/alignment#alignment/sequence~0']);
    expect(runs[0]).toEqual({ key: '/taxa#taxa/taxon~0', name: 'taxon', count: 20, open: true, depth: 2 });
    expect(runs[1]).toMatchObject({ name: 'sequence', count: 20 });

    // folded: the first taxon and the first sequence are there, and the others are not
    const folded = listFile(file, () => false);
    const text = folded.filter((part) => typeof part === 'string').join('');
    expect(text).toMatch(/^<\?xml version="1.0" standalone="yes"\?>\n/);
    expect(text.endsWith('</beast>\n')).toBe(true);
    expect(text).toContain(`<taxon id="${names[0]}">`);
    expect(text).not.toContain(`<taxon id="${names[1]}">`);
    expect(text.match(/<sequence>/g)).toHaveLength(1);
    expect(folded.find((part) => typeof part !== 'string' && part.name === 'taxon')).toMatchObject({ count: 20, open: false });
    // the short lists of the file are in full: the columns of the screen log, the parameters of the log file
    expect(text.match(/<column /g)?.length).toBeGreaterThan(2);

    // one run can be open and the others folded
    const taxa = listFile(file, (key) => key === '/taxa#taxa/taxon~0').filter((part) => typeof part === 'string').join('');
    expect(taxa).toContain(`<taxon id="${names[19]}">`);
    expect(taxa.match(/<sequence>/g)).toHaveLength(1);

    // a file with fewer taxa has nothing to fold
    const small = generate(project(), registry, { elideSequences: true });
    expect(listFile(small.file as NonNullable<typeof small.file>, () => false)).toEqual([small.xml]);
  });

  it('reports problems instead of writing XML', () => {
    const empty = generate(defaultTemplate(), registry);
    expect(empty.xml).toBeUndefined();
    expect(empty.issues.map((i) => i.message)).toContain('No sequence data has been loaded');

    const doc = project();
    doc.components.find((c) => c.id === 'clock')!.module = 'clock.missing';
    doc.mcmc.chainLength = 0;
    doc.components.find((c) => c.id === 'siteHeterogeneity')!.options.categories = 1;
    const result = generate(doc, registry);
    expect(result.xml).toBeUndefined();
    expect(result.issues.map((i) => i.message)).toEqual([
      'Chain length must be at least 1',
      'Gamma: Number of rate categories must be at least 2',
      'The clock module "clock.missing" is not available',
    ]);
  });
});

describe('overrides', () => {
  it('rejects invalid priors, initial values and operator weights', () => {
    const doc = project();
    doc.parameters['substitution/kappa'] = { value: -1, prior: { type: 'logNormal', mu: 1, sigma: 0 } };
    doc.operators['substitution/kappa.scale'] = { weight: 0 };
    const result = generate(doc, registry);
    expect(result.xml).toBeUndefined();
    expect(result.issues.map((i) => [i.path, i.message])).toEqual([
      ['parameters.substitution/kappa', 'kappa: Lognormal prior: sigma must be greater than 0'],
      ['parameters.substitution/kappa', 'kappa: the initial value -1 is outside its bounds (0 to ∞)'],
      ['operators.substitution/kappa.scale', 'scale(kappa): the weight must be greater than 0'],
    ]);
  });

  it('keep applying when partitioning changes the XML ids', () => {
    const doc = project();
    doc.parameters['substitution/kappa'] = { value: 7 };
    setCodonScheme(doc, doc.data.alignments[0], '12+3');
    expect(xmlOf(doc)).toContain('<parameter id="CP1+2.kappa" value="7" lower="0"/>');
  });
});

describe('models', () => {
  const withModule = (id: string, module: string, options: Record<string, unknown> = {}): AnalysisDocument => {
    const doc = project();
    setSetting(doc, registry, `models.${id}.module`, module);
    Object.assign(doc.components.find((c) => c.id === id)!.options, options);
    return doc;
  };

  it('GTR', () => {
    const xml = xmlOf(withModule('substitution', 'substitution.gtr'));
    checkReferences(xml);
    expect(xml).toContain('<gtrModel id="gtr">');
    expect(xml).toContain('<parameter id="gtr.rates" dimension="6" value="1" lower="0"/>');
    expect(xml).toMatch(/<dirichletPrior alpha="1" sumsTo="6">\s*<parameter idref="gtr.rates"\/>/);
    expect(xml).toContain('<gtrModel idref="gtr"/>');
    expect(xml).not.toContain('kappa');
  });

  it('uncorrelated relaxed clocks', () => {
    const lognormal = xmlOf(withModule('clock', 'clock.uncorrelated'));
    checkReferences(lognormal);
    expect(lognormal).toContain('<logNormalDistributionModel meanInRealSpace="true">');
    expect(lognormal).toContain('<parameter id="ucld.mean" value="0.001" lower="0"/>');
    expect(lognormal).toMatch(/<ctmcScale>\s*<parameter idref="ucld.mean"\/>/);
    expect(lognormal).toContain('<swapOperator size="1" autoOptimize="false" weight="10">');
    expect(lognormal).toContain('<rateStatistic idref="coefficientOfVariation"/>');
    expect(lognormal).toMatch(/<treeDataLikelihood id="treeLikelihood"[^>]*>[\s\S]*?<discretizedBranchRates idref="branchRates"\/>/);

    const gamma = xmlOf(withModule('clock', 'clock.uncorrelated', { distribution: 'gamma' }));
    expect(gamma).toContain('<gammaDistributionModel>');
    expect(gamma).toContain('"ucgd.shape"');
    const exponential = xmlOf(withModule('clock', 'clock.uncorrelated', { distribution: 'exponential' }));
    checkReferences(exponential);
    expect(exponential).toContain('<exponentialDistributionModel>');
    expect(exponential).not.toMatch(/ucld|ucgd/);
  });

  it('exponential growth coalescent', () => {
    const xml = xmlOf(withModule('treePrior', 'treePrior.exponential'));
    checkReferences(xml);
    expect(xml).toContain('<exponentialGrowth id="exponential" units="years">');
    expect(xml).toMatch(/<laplacePrior mean="0" scale="100">\s*<parameter idref="exponential.growthRate"\/>/);
    expect(xml).toContain('<randomWalkOperator windowSize="1" weight="3">');
  });

  it('logistic growth coalescent', () => {
    const xml = xmlOf(withModule('treePrior', 'treePrior.logistic'));
    checkReferences(xml);
    expect(xml).toMatch(
      /<logisticGrowth id="logistic" units="years">\s*<populationSize>\s*<parameter id="logistic.popSize" value="1" lower="0"\/>\s*<\/populationSize>\s*<growthRate>\s*<parameter id="logistic.growthRate" value="([^"]+)"\/>\s*<\/growthRate>\s*<t50>\s*<parameter id="logistic.t50" value="([^"]+)" lower="0"\/>/,
    );
    // BEAST needs exp(growth rate x t50) above 2 for a logistic population
    const [, rate, t50] = /id="logistic.growthRate" value="([^"]+)"[\s\S]*id="logistic.t50" value="([^"]+)"/.exec(xml) ?? [];
    expect(Math.exp(Number(rate) * Number(t50))).toBeGreaterThan(2);
    expect(xml).toMatch(/<coalescentLikelihood id="coalescent">\s*<model>\s*<logisticGrowth idref="logistic"\/>/);
    expect(xml).toMatch(/<randomWalkOperator windowSize="1" weight="3">\s*<parameter idref="logistic.growthRate"\/>/);
    expect(xml).toMatch(/<scaleOperator scaleFactor="0.75" weight="3">\s*<parameter idref="logistic.t50"\/>/);
    expect(xml).toMatch(/<gammaPrior shape="0.001" scale="1000" offset="0">\s*<parameter idref="logistic.t50"\/>/);
  });

  it.each([
    ['treePrior.exponential', 'exponential'],
    ['treePrior.logistic', 'logistic'],
  ])('logs the doubling time of the growth rate of %s when asked to', (module, model) => {
    const doc = withModule('treePrior', module);
    const paths = (): string[] => listSettings(doc, registry).map((s) => s.path);
    // not unless it is asked for, and the units are an option only then
    expect(xmlOf(doc)).not.toContain('doublingTime');
    expect(paths()).toContain('models.treePrior.logDoublingTime');
    expect(paths()).not.toContain('models.treePrior.doublingTimeUnits');

    // BEAST's statistic, given the growth rate per year, is the doubling time in days
    setSetting(doc, registry, 'models.treePrior.logDoublingTime', true);
    expect(paths()).toContain('models.treePrior.doublingTimeUnits');
    const days = xmlOf(doc);
    checkReferences(days);
    expect(days).toMatch(
      new RegExp(
        `</${model}Growth>\\s*<!--[^>]*in days[^>]*-->\\s*<doublingTime id="${model}.doublingTime" timeUnits="days">\\s*<growthRate timeUnits="years">\\s*<parameter idref="${model}.growthRate"/>\\s*</growthRate>\\s*</doublingTime>`,
      ),
    );
    expect(days).not.toContain('<productStatistic');
    // it is in the log file after the parameters of the model, and not on the screen
    expect(days).toMatch(new RegExp(`<log id="fileLog"[^>]*>[\\s\\S]*<parameter idref="${model}.growthRate"/>[\\s\\S]*<doublingTime idref="${model}.doublingTime"/>[\\s\\S]*?</log>`));
    expect(/<log id="screenLog"[\s\S]*?<\/log>/.exec(days)?.[0]).not.toContain('doublingTime');

    // other units are that statistic times how many of them there are in a day (a year being 365 days to BEAST)
    for (const [units, perDay] of [['weeks', 1 / 7], ['months', 12 / 365], ['years', 1 / 365]] as const) {
      setSetting(doc, registry, 'models.treePrior.doublingTimeUnits', units);
      const xml = xmlOf(doc);
      checkReferences(xml);
      expect(xml).toMatch(
        new RegExp(
          `<!--[^>]*in ${units}[^>]*-->\\s*<doublingTime id="${model}.doublingTime.days" timeUnits="days">\\s*<growthRate timeUnits="years">\\s*<parameter idref="${model}.growthRate"/>\\s*</growthRate>\\s*</doublingTime>\\s*` +
            `<productStatistic id="${model}.doublingTime">\\s*<doublingTime idref="${model}.doublingTime.days"/>\\s*<parameter value="${perDay}"/>\\s*</productStatistic>`,
        ),
      );
      expect(xml).toMatch(new RegExp(`<log id="fileLog"[^>]*>[\\s\\S]*<productStatistic idref="${model}.doublingTime"/>[\\s\\S]*?</log>`));
      expect(xml).not.toContain(`<doublingTime idref="${model}.doublingTime"/>`);
    }
    expect(() => setSetting(doc, registry, 'models.treePrior.doublingTimeUnits', 'hours')).toThrow();
  });

  it('Bayesian skygrid', () => {
    const doc = project();
    doc.timelines = [{ id: 'timeline-1', name: 'grid', kind: 'regular', epochCount: 20, duration: 0.05, units: 'years' }];
    setSetting(doc, registry, 'models.treePrior.module', 'treePrior.skygrid');
    // the timeline must be chosen
    expect(generate(doc, registry).issues.find((i) => i.severity === 'error')?.message).toBe('Coalescent: Bayesian skygrid: Timeline needs a timeline');
    setSetting(doc, registry, 'models.treePrior.timeline', 'grid');
    const xml = xmlOf(doc);
    checkReferences(xml);
    // a population size in each epoch, with the transitions of the timeline as the grid points
    expect(xml).toContain('<parameter id="skygrid.logPopSize" dimension="20" value="1"/>');
    expect(xml).toMatch(/<epochs id="grid.epochs" epochCount="20" duration="0.05" units="years">\s*<transitionTimes>\s*<parameter id="grid.epochs.times"\/>/);
    expect(xml).toMatch(/<gridPoints>\s*<parameter idref="grid.epochs.times"\/>\s*<\/gridPoints>/);
    expect(xml).not.toContain('numGridPoints');
    expect(xml).not.toContain('cutOff');
    expect(xml).toContain('<gmrfGridBlockUpdateOperator weight="2">');
    // the timeline is written before the skygrid, which reads its transition times
    expect(xml.indexOf('<epochs id="grid.epochs"')).toBeLessThan(xml.indexOf('<gmrfSkyGridLikelihood'));
  });

  it('skygrid made with a timeline of its own, as long as one and a half times the span of the dates; without dates it asks for one', () => {
    const doc = project();
    useSkygrid(doc, 'treePrior');
    const [timeline] = doc.timelines ?? [];
    // the dates go from 2014-03-01 to 2015-01-20
    expect(timeline).toEqual({
      id: 'timeline-skygrid',
      name: 'skygrid',
      kind: 'regular',
      epochCount: 50,
      duration: Number(((1.5 * (2015 + 19 / 365 - (2014 + 59 / 365))) / 49).toPrecision(2)),
      units: 'years',
    });
    expect(doc.components.find((c) => c.id === 'treePrior')?.options).toEqual({ timeline: 'timeline-skygrid' });
    expect(xmlOf(doc)).toContain('<parameter id="skygrid.logPopSize" dimension="50" value="1"/>');
    // the timeline it has is kept
    useSkygrid(doc, 'treePrior');
    expect(doc.timelines).toHaveLength(1);

    // tips without dates say nothing of how long a time the tree spans, or in what units: no timeline is made
    const undated = project(UNDATED);
    useSkygrid(undated, 'treePrior');
    expect(undated.timelines ?? []).toEqual([]);
    expect(undated.components.find((c) => c.id === 'treePrior')).toMatchObject({ module: 'treePrior.skygrid', options: {} });
    const asked = generate(undated, registry);
    expect(asked.xml).toBeUndefined();
    expect(asked.issues[0]).toMatchObject({ severity: 'error', message: 'Coalescent: Bayesian skygrid: Timeline needs a timeline', path: 'models.treePrior.timeline' });
    // one that is chosen for it is in years before the present
    undated.timelines = [{ id: 'timeline-grid', name: 'grid', kind: 'heights', heights: [0.01, 0.02, 0.05] }];
    setSetting(undated, registry, 'models.treePrior.timeline', 'grid');
    const xml = xmlOf(undated);
    checkReferences(xml);
    expect(xml).toContain('<epochs id="grid.epochs" transitionTimes="0.01 0.02 0.05" units="years">');
    expect(xml).toContain('<parameter id="skygrid.logPopSize" dimension="4" value="1"/>');
    // and no timeline is made for it afterwards, with or without dates
    giveSkygridTimeline(undated, 'treePrior');
    expect(undated.timelines).toHaveLength(1);
  });

  it('skygrid of a project saved with a number of population sizes and a time of the last grid point', () => {
    const doc = project();
    setInstanceModule(doc, 'treePrior', 'treePrior.skygrid');
    doc.components.find((c) => c.id === 'treePrior')!.options = { gridPoints: 20, cutOff: 5 };
    upgradeProject(doc);
    expect(doc.timelines?.[0]).toMatchObject({ kind: 'regular', epochCount: 20, units: 'years' });
    expect(doc.timelines?.[0].duration).toBeCloseTo(5 / 19, 10);
    expect(doc.components.find((c) => c.id === 'treePrior')?.options).toEqual({ timeline: doc.timelines?.[0].id });
    expect(xmlOf(doc)).toContain('<parameter id="skygrid.logPopSize" dimension="20" value="1"/>');
  });
});

describe('partitions', () => {
  const CODING = '>A|2001\nATGAAACCCGGG\n>B|2002\nATGAAGCCCGGA\n>C|2003\nATGAAGCCAGGA\n';
  const coding = (): AnalysisDocument => bindData(defaultTemplate(), [alignmentFromFasta(CODING, 'a1', 'gene')]);

  it('splits by codon position with unlinked models and relative rates', () => {
    const doc = coding();
    setCodonScheme(doc, doc.data.alignments[0], '12+3');
    expect(doc.partitions.map((p) => p.name)).toEqual(['CP1+2', 'CP3']);
    const xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml).toMatch(/<mergePatterns id="CP1\+2.patterns">\s*<patterns from="1" every="3" strip="false">[\s\S]*?<patterns from="2" every="3" strip="false">/);
    expect(xml).toContain('<patterns id="CP3.patterns" from="3" every="3" strip="false">');
    for (const id of ['CP1+2.hky', 'CP3.hky', 'CP1+2.kappa', 'CP3.alpha', 'CP1+2.siteModel']) {
      expect(xml).toContain(`id="${id}"`);
    }
    // weights are total sites / sites in the partition: 12/8 and 12/4
    expect(xml).toMatch(/<relativeRate weight="1.5">\s*<parameter id="CP1\+2.nu" value="0.5" lower="0" upper="1"\/>/);
    expect(xml).toMatch(/<relativeRate weight="3">\s*<parameter id="CP3.nu"/);
    expect(xml).toMatch(/<compoundParameter id="allNus">\s*<parameter idref="CP1\+2.nu"\/>\s*<parameter idref="CP3.nu"\/>/);
    expect(xml).toMatch(/<dirichletPrior alpha="1" sumsTo="1">\s*<parameter idref="allNus"\/>/);
    expect(xml).toContain('<statistic idref="CP3.mu"/>');
    expect(xml.match(/<treeDataLikelihood id=/g)).toHaveLength(1);
    expect(xml).toContain('<mergePatterns idref="CP1+2.patterns"/>');
  });

  it('supports three codon classes and undoing the split', () => {
    const doc = coding();
    setCodonScheme(doc, doc.data.alignments[0], '1+2+3');
    expect(doc.partitions.map((p) => p.name)).toEqual(['CP1', 'CP2', 'CP3']);
    expect(doc.components.filter((c) => c.slot === 'substitution')).toHaveLength(3);
    expect(xmlOf(doc)).toContain('<relativeRate weight="3">');
    setCodonScheme(doc, doc.data.alignments[0], 'none');
    expect(doc.partitions).toHaveLength(1);
    expect(doc.components.filter((c) => c.slot === 'substitution')).toHaveLength(1);
    const xml = xmlOf(doc);
    expect(xml).toContain('<patterns id="patterns" from="1" strip="false">');
    expect(xml).not.toContain('relativeRate');
  });

  it('shows the classes of a codon split as one partition', () => {
    const doc = coding();
    expect(partitionRows(doc).map((r) => [r.id, r.name, r.scheme, r.partitions.length])).toEqual([['a1', 'gene', 'none', 1]]);
    setRowCodonScheme(doc, 'a1', '1+2+3');
    const [row] = partitionRows(doc);
    expect([row.id, row.name, row.scheme, row.partitions.length]).toEqual(['a1', 'gene', '1+2+3', 3]);
    expect(row.links).toEqual({ substitution: false, frequencies: false, heterogeneity: false });
    expect(codonSchemeOf(doc, 'a1')).toBe('1+2+3');
    // from one split to the other, and back to none, keeps the partition what it was
    setRowCodonScheme(doc, 'a1', '12+3');
    expect(doc.partitions.map((p) => p.name)).toEqual(['CP1+2', 'CP3']);
    setRowCodonScheme(doc, 'a1', 'none');
    expect(doc.partitions.map((p) => [p.id, p.name, p.codon])).toEqual([['a1', 'gene', undefined]]);
  });

  it('shares what the codon positions are told to share, and keeps a relative rate for each', () => {
    const doc = coding();
    setRowCodonScheme(doc, 'a1', '1+2+3');
    const ids = (xml: string, name: string): string[] => [...xml.matchAll(new RegExp(`<parameter id="([^"]*${name})"`, 'g'))].map((m) => m[1]);

    // nothing shared, as BEAUti has it to begin with
    let xml = xmlOf(doc);
    expect(ids(xml, 'kappa')).toEqual(['CP1.kappa', 'CP2.kappa', 'CP3.kappa']);
    expect(ids(xml, 'frequencies')).toHaveLength(3);
    expect(ids(xml, 'alpha')).toHaveLength(3);

    // the rates of the substitution model shared: one kappa, used by the model of every position
    setCodonLinks(doc, 'a1', { substitution: true });
    xml = xmlOf(doc);
    checkReferences(xml);
    expect(ids(xml, 'kappa')).toEqual(['CP1.kappa']);
    expect(xml).toMatch(/<HKYModel id="CP2.hky">[\s\S]*?<kappa>\s*<parameter idref="CP1.kappa"\/>\s*<\/kappa>/);
    expect(xml.match(/<scaleOperator[^>]*>\s*<parameter idref="CP\d.kappa"\/>/g)).toHaveLength(1);
    expect(xml.match(/<parameter idref="CP1.kappa"\/>\s*<\/logNormalPrior>/g)).toHaveLength(1);
    // the frequencies and the rate heterogeneity are still each position's own, as are the relative rates
    expect(ids(xml, 'frequencies')).toHaveLength(3);
    expect(ids(xml, 'alpha')).toHaveLength(3);
    expect(ids(xml, 'nu')).toEqual(['CP1.nu', 'CP2.nu', 'CP3.nu']);
    expect(xml.match(/<siteModel id=/g)).toHaveLength(3);

    // everything shared: one of each, and still three relative rates
    setCodonLinks(doc, 'a1', { frequencies: true, heterogeneity: true });
    xml = xmlOf(doc);
    checkReferences(xml);
    expect(ids(xml, 'kappa')).toEqual(['CP1.kappa']);
    expect(ids(xml, 'frequencies')).toEqual(['CP1.frequencies']);
    expect(ids(xml, 'alpha')).toEqual(['CP1.alpha']);
    expect(xml).toMatch(/<siteModel id="CP3.siteModel">[\s\S]*?<gammaShape gammaCategories="4">\s*<parameter idref="CP1.alpha"\/>/);
    expect(xml.match(/<deltaExchange[^>]*>\s*<parameter idref="CP\d.frequencies"\/>/g)).toHaveLength(1);
    expect(ids(xml, 'nu')).toHaveLength(3);
    expect(generate(doc, registry).parameters.map((p) => p.id).filter((id) => /kappa|alpha|frequencies/.test(id))).toEqual([
      'CP1.kappa',
      'CP1.frequencies',
      'CP1.alpha',
    ]);

    // unlinking the base frequencies alone gives each position its own again
    setCodonLinks(doc, 'a1', { frequencies: false });
    expect(ids(xmlOf(doc), 'frequencies')).toHaveLength(3);
    expect(partitionRows(doc)[0].links).toEqual({ substitution: true, frequencies: false, heterogeneity: true });
  });

  it('gives every codon position the models of the partition', () => {
    const doc = coding();
    setRowCodonScheme(doc, 'a1', '12+3');
    const [row] = partitionRows(doc);
    // the model is chosen once, for the partition: it is that of the first class
    setInstanceModule(doc, row.partitions[0].substitution, 'substitution.gtr');
    let xml = xmlOf(doc);
    expect(xml.match(/<gtrModel id=/g)).toHaveLength(2);
    expect(xml).not.toContain('<HKYModel');
    // its settings are listed once
    expect(listSettings(doc, registry).filter((s) => /^models\.substitution[^.]*\.module$/.test(s.path))).toHaveLength(1);
    // rate heterogeneity is taken off, or put on, for every position
    setRowSiteHeterogeneity(doc, 'a1', null);
    xml = xmlOf(doc);
    expect(xml).not.toContain('gammaShape');
    setRowSiteHeterogeneity(doc, 'a1', 'siteHeterogeneity.gamma');
    xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml.match(/<gammaShape /g)).toHaveLength(2);
    expect(doc.partitions.every((p) => p.siteHeterogeneity !== null)).toBe(true);
  });

  it('splits a character set by codon position within its own sites', () => {
    const nexus = `#NEXUS
begin data;
dimensions ntax=3 nchar=12;
format datatype=dna;
matrix
A|2001 ATGAAACCCGGG
B|2002 ATGAAGCCCGGA
C|2003 ATGAAGCCAGGA
;
end;
begin sets;
charset first = 1-6;
charset second = 7-12;
end;
`;
    const doc = bindData(defaultTemplate(), [alignmentFromText(nexus, 'a1', 'genes')]);
    expect(partitionRows(doc).map((r) => r.name)).toEqual(['first', 'second']);
    const second = partitionRows(doc)[1];
    unlinkPartition(doc, second.partitions[0].id, 'substitution');
    setRowCodonScheme(doc, second.id, '12+3');
    expect(partitionRows(doc).map((r) => [r.name, r.scheme])).toEqual([['first', 'none'], ['second', '12+3']]);
    const split = doc.partitions.filter((p) => p.codon);
    expect(split.map((p) => p.name)).toEqual(['second.CP1+2', 'second.CP3']);
    expect(split[1].sites).toEqual([{ from: 9, to: 12, every: 3 }]);
    const xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml).toContain('from="9" to="12" every="3"');
    expect(xml.match(/<siteModel id=/g)).toHaveLength(3);
    // the other character set is as it was
    setRowCodonScheme(doc, second.id, 'none');
    expect(doc.partitions.map((p) => [p.name, p.sites])).toEqual([
      ['first', [{ from: 1, to: 6 }]],
      ['second', [{ from: 7, to: 12 }]],
    ]);
  });

  it('renames a partition, its codon classes and the ids that begin with its name', () => {
    const doc = bindData(defaultTemplate(), [alignmentFromFasta(CODING, 'a1', 'gene'), alignmentFromFasta(CODING, 'a2', 'other')]);
    unlinkPartition(doc, 'a2', 'substitution');
    renamePartitionRow(doc, 'a2', 'polymerase');
    expect(partitionRows(doc).map((r) => r.name)).toEqual(['gene', 'polymerase']);
    expect(xmlOf(doc)).toContain('id="polymerase.kappa"');
    setRowCodonScheme(doc, 'a2', '12+3');
    renamePartitionRow(doc, 'a2', 'pol');
    expect(doc.partitions.map((p) => p.name)).toEqual(['gene', 'pol.CP1+2', 'pol.CP3']);
    expect(partitionRows(doc).map((r) => [r.id, r.name, r.scheme])).toEqual([['a1', 'gene', 'none'], ['a2', 'pol', '12+3']]);
    const xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml).toContain('id="pol.CP3.kappa"');
    // undoing the split keeps the new name
    setRowCodonScheme(doc, 'a2', 'none');
    expect(doc.partitions.map((p) => p.name)).toEqual(['gene', 'pol']);
  });

  it('links and unlinks substitution models and clocks between partitions', () => {
    const doc = coding();
    setCodonScheme(doc, doc.data.alignments[0], '12+3');
    const [first, second] = doc.partitions;

    unlinkPartition(doc, second.id, 'clock');
    let xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml).toContain('<strictClockBranchRates id="CP1+2.branchRates">');
    expect(xml).toContain('<parameter id="CP3.clock.rate" value="0.001" lower="0"/>');
    expect(xml.match(/<treeDataLikelihood id=/g)).toHaveLength(2);
    expect(xml).not.toContain('relativeRate');

    linkPartition(doc, second.id, 'clock', first.clock);
    linkPartition(doc, second.id, 'substitution', first.substitution);
    expect(second.siteHeterogeneity).toBe(first.siteHeterogeneity);
    expect(doc.components.filter((c) => c.slot !== 'tree' && c.slot !== 'startingTree' && c.slot !== 'treePrior')).toHaveLength(3);
    xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml.match(/<siteModel id=/g)).toHaveLength(1);
    expect(xml).toContain('<parameter id="kappa"');
    expect(xml).not.toContain('relativeRate');
  });

  it('removes or changes rate heterogeneity for one substitution model', () => {
    const doc = coding();
    setCodonScheme(doc, doc.data.alignments[0], '12+3');
    setSiteHeterogeneity(doc, doc.partitions[1].substitution, null);
    let xml = xmlOf(doc);
    expect(xml).toContain('id="alpha"');
    expect(xml).not.toContain('CP3.alpha');
    setSiteHeterogeneity(doc, doc.partitions[1].substitution, 'siteHeterogeneity.gamma');
    xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml).toContain('id="CP3.alpha"');
  });

  it('makes a partition for each NEXUS charset and checks site ranges', () => {
    const nexus = `#NEXUS
begin data;
  dimensions ntax=3 nchar=12;
  format datatype=dna missing=? gap=-;
  matrix
    'A|2001' ATGAAACCCGGG
    'B|2002' ATGAAGCCCGGA
    'C|2003' ATGAAGCCAGGA
  ;
end;
begin sets;
  charset geneA = 1-6;
  charset geneB = 7-12;
end;`;
    const doc = bindData(defaultTemplate(), [alignmentFromText(nexus, 'a1', 'genes')]);
    expect(doc.partitions.map((p) => [p.name, p.sites])).toEqual([
      ['geneA', [{ from: 1, to: 6 }]],
      ['geneB', [{ from: 7, to: 12 }]],
    ]);
    const xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml).toContain('<patterns id="geneA.patterns" from="1" to="6" strip="false">');
    expect(xml).toContain('<patterns id="geneB.patterns" from="7" to="12" strip="false">');
    expect(xml.match(/<siteModel id=/g)).toHaveLength(1);

    doc.partitions[1].sites = [{ from: 7, to: 20 }];
    expect(generate(doc, registry).issues.map((i) => i.message)).toContain(
      'Partition "geneB" has a site range outside its alignment (1 to 12)',
    );
  });
});

describe('free rates among sites', () => {
  const withFreeRates = (categories?: number): AnalysisDocument => {
    const doc = project();
    setSiteHeterogeneity(doc, doc.partitions[0].substitution, 'siteHeterogeneity.freerates');
    if (categories !== undefined) setSetting(doc, registry, `models.${doc.partitions[0].siteHeterogeneity}.categories`, String(categories));
    return doc;
  };

  it('is a site model of its own, with rates and weights that start at a mean rate of 1', () => {
    const xml = xmlOf(withFreeRates());
    checkReferences(xml);
    expect(xml).not.toContain('<siteModel ');
    expect(xml).not.toContain('gammaShape');
    expect(xml).toMatch(
      /<freeRateSiteRateModel id="siteModel" categories="4">\s*<substitutionModel>\s*<HKYModel idref="hky"\/>\s*<\/substitutionModel>\s*<rates>\s*<parameter id="freeRates.rates" value="0.25 0.75 1.25 1.75" lower="0"\/>\s*<\/rates>\s*<weights>\s*<parameter id="freeRates.weights" value="0.25 0.25 0.25 0.25" lower="0" upper="1"\/>\s*<\/weights>\s*<\/freeRateSiteRateModel>/,
    );
    // the tree likelihood uses it as its site model
    expect(xml).toContain('<freeRateSiteRateModel idref="siteModel"/>');
    // the operators that keep the weights summing to 1 and the mean rate at 1, and no others on these parameters
    expect(xml).toMatch(/<freeRateDeltaExchange delta="0.5" weight="2">\s*<weights>\s*<parameter idref="freeRates.weights"\/>\s*<\/weights>\s*<rates>\s*<parameter idref="freeRates.rates"\/>/);
    expect(xml).toMatch(/<freeRateUpDownOperator scaleFactor="0.75" weight="2">\s*<weights>/);
    expect(xml).not.toMatch(/<scaleOperator[^>]*>\s*<parameter idref="freeRates/);
    // priors and logging
    expect(xml).toMatch(/<dirichletPrior alpha="1" sumsTo="1">\s*<parameter idref="freeRates.weights"\/>/);
    expect(xml).toMatch(/<exponentialPrior mean="1" offset="0">\s*<parameter idref="freeRates.rates"\/>/);
    expect(xml.match(/<parameter idref="freeRates.(rates|weights)"\/>/g)!.length).toBeGreaterThanOrEqual(8);
  });

  it('starts any number of categories at a mean rate of 1', () => {
    for (const k of [2, 3, 7]) {
      const xml = xmlOf(withFreeRates(k));
      expect(xml).toContain(`<freeRateSiteRateModel id="siteModel" categories="${k}">`);
      const rates = /id="freeRates.rates" value="([^"]+)"/.exec(xml)![1].split(' ').map(Number);
      const weights = /id="freeRates.weights" value="([^"]+)"/.exec(xml)![1].split(' ').map(Number);
      expect(rates).toHaveLength(k);
      expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      expect(rates.reduce((sum, rate, i) => sum + rate * weights[i], 0)).toBeCloseTo(1, 9);
    }
  });

  it('has a relative rate for each codon position, and shares its rates and weights when they are linked', () => {
    const doc = withFreeRates();
    setRowCodonScheme(doc, partitionRows(doc)[0].id, '12+3');
    let xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml.match(/<freeRateSiteRateModel id=/g)).toHaveLength(2);
    expect(xml).toMatch(/<freeRateSiteRateModel id="CP3.siteModel" categories="4">[\s\S]*?<relativeRate weight="[^"]+">\s*<parameter id="CP3.nu"/);
    expect(xml).toMatch(/<statistic id="CP3.mu" name="mu">\s*<freeRateSiteRateModel idref="CP3.siteModel"\/>/);
    expect(xml).toContain('id="CP3.freeRates.rates"');
    setCodonLinks(doc, partitionRows(doc)[0].id, { heterogeneity: true });
    xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml).not.toContain('id="CP3.freeRates.rates"');
    expect(xml).toMatch(/<freeRateSiteRateModel id="CP3.siteModel" categories="4">[\s\S]*?<rates>\s*<parameter idref="CP1\+2.freeRates.rates"\/>/);
    expect(xml.match(/<freeRateDeltaExchange /g)).toHaveLength(1);
  });
});

describe('excluded taxa', () => {
  /** The key of the taxon whose label starts with a name. */
  const keyOf = (doc: AnalysisDocument, name: string): string =>
    [...generate(doc, registry).taxa, ...generate(doc, registry).excluded].find((t) => t.label.startsWith(`${name}|`))!.key;

  it('leaves excluded taxa and their data out of the file', () => {
    const doc = project();
    doc.data.excluded = [keyOf(doc, 'D')];
    doc.taxonSets = [{ id: 's1', name: 'Liberia', taxa: [keyOf(doc, 'C'), keyOf(doc, 'D')] }];
    const result = generate(doc, registry);
    expect(result.issues).toEqual([]);
    expect(result.taxa.map((t) => t.label)).toEqual(['A|Guinea|2014-03-01', 'B|Guinea|2014-06-15', 'C|Liberia|2014-09-30']);
    expect(result.excluded.map((t) => t.label)).toEqual(['D|Liberia|2015-01-20']);
    // the excluded taxon still has its date, for showing in the table of taxa
    expect(result.excluded[0].datePrecision).toBe('day');
    const xml = result.xml as string;
    checkReferences(xml);
    expect(xml).toContain('ntax=3');
    expect(xml).not.toContain('D|Liberia');
    expect(xml).not.toContain('ACGAACGTCA');
    expect(xml.match(/<sequence>/g)).toHaveLength(3);
    expect(xml).toMatch(/<taxa id="Liberia">\s*<taxon idref="C\|Liberia\|2014-09-30"\/>\s*<\/taxa>/);
  });

  it('takes the most recent sample from the taxa that are left', () => {
    const doc = project();
    doc.timeScale = 'age';
    doc.data.excluded = [keyOf(doc, 'D')];
    const xml = xmlOf(doc);
    expect(xml).toMatch(/<taxon id="C\|Liberia\|2014-09-30">\s*<date value="0" direction="backwards"/);
  });

  it('does not complain about an excluded taxon without a date, but does when too few taxa are left', () => {
    const doc = project(DATED.replace('2015-01-20', 'unknown'));
    doc.data.dates = { mode: 'labelField', delimiter: '|', field: -1 };
    expect(generate(doc, registry).issues.some((i) => /No date could be read/.test(i.message))).toBe(true);
    doc.data.excluded = [keyOf(doc, 'D')];
    expect(generate(doc, registry).issues).toEqual([]);
    doc.data.excluded = ['A', 'B', 'C'].map((name) => keyOf(doc, name));
    expect(generate(doc, registry).issues.map((i) => i.message)).toContain(
      'Only 1 of 4 taxa are left in the analysis; the others are excluded',
    );
  });

  it('is not kept in a template', () => {
    const doc = project();
    doc.data.excluded = [keyOf(doc, 'D')];
    expect(makeTemplate(doc).data.excluded).toBeUndefined();
  });
});

describe('the origin of the time scale', () => {
  // the most recent sample is 2015-01-20
  const withOrigin = (origin: string): AnalysisDocument => {
    const doc = project();
    doc.timeOrigin = origin;
    doc.timelines = [
      { id: 't1', name: 'eras', kind: 'dates', dates: ['2014-07-01', '2014-12-01'] },
      { id: 't2', name: 'quarters', kind: 'regular', epochCount: 3, duration: 3, units: 'months' },
      { id: 't3', name: 'ago', kind: 'heights', heights: [0.5, 0.25] },
      { id: 't4', name: 'mixed', kind: 'dates', dates: ['2014.5', '2014-12-01'] },
    ];
    return doc;
  };

  it('is written as a date at the top, and the epochs are counted back from it', () => {
    const xml = xmlOf(withOrigin('2015-03-01'));
    checkReferences(xml);
    expect(xml).toContain('<date id="origin" value="2015-03-01"/>');
    expect(xml.indexOf('<date id="origin"')).toBeLessThan(xml.indexOf('<taxa id="taxa">'));
    // the taxa keep their dates
    expect(xml).toContain('<date value="2015-01-20"/>');
    expect(xml).toContain('<epochs id="quarters.epochs" epochCount="3" duration="3" units="months" origin="2015-03-01">');
    expect(xml).toContain('<epochs id="ago.epochs" transitionTimes="0.25 0.5" units="years" origin="2015-03-01">');
    // dates are where they are, whatever the origin
    expect(xml).toContain('<epochs id="eras.epochs" transitionTimes="2014-12-01 2014-07-01">');
    expect(xml).toMatch(/<epochs id="mixed.epochs" origin="2015-03-01">\s*<date value="2014-12-01"\/>/);
  });

  it('moves the heights that models are given: they are from the most recent sample', () => {
    const doc = withOrigin('2015-03-01');
    setSetting(doc, registry, 'models.clock.module', 'clock.epoch');
    setSetting(doc, registry, 'models.clock.timeline', 'ago');
    const xml = xmlOf(doc);
    // the origin is 40 days after the most recent sample, so 0.25 and 0.5 years before it are 40 days less
    const heights = [...xml.matchAll(/<epoch transitionTime="([^"]+)">/g)].map((m) => Number(m[1]));
    expect(heights).toEqual([0.25 - 40 / 365, 0.5 - 40 / 365].map((h) => Number(h.toFixed(5))));
  });

  it('is not used with times before present, which are counted back from the most recent sample', () => {
    const doc = withOrigin('2015.2');
    doc.timeScale = 'age';
    const { xml, issues } = generate(doc, registry);
    expect(issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(xml).not.toContain('origin');
    expect(xml).toMatch(/<taxon id="D\|Liberia\|2015-01-20">\s*<date value="0" direction="backwards" units="years"\/>/);
    expect(xml).toContain('<epochs id="ago.epochs" transitionTimes="0.25 0.5" units="years">');
    // an origin that could not be used otherwise is no error either
    doc.timeOrigin = '2014-12-25';
    expect(generate(doc, registry).issues.filter((issue) => issue.severity === 'error')).toEqual([]);
  });

  it('is written as a decimal year with decimal years', () => {
    const doc = withOrigin('2015-03-01');
    doc.timeScale = 'decimal';
    const xml = xmlOf(doc);
    expect(xml).toContain('<date id="origin" value="2015.16164" direction="forwards" units="years"/>');
    expect(xml).toContain('<epochs id="quarters.epochs" epochCount="3" duration="3" units="months" origin="2015.16164">');
  });

  it('cannot be before the most recent sample, or put every transition after it', () => {
    const early = project();
    early.timeOrigin = '2014-12-25';
    expect(generate(early, registry).issues.map((i) => i.message)).toEqual([
      'The origin date (2014-12-25) is before the date of the most recent sample (2015.05205); it must be the same or later',
    ]);
    early.timeOrigin = 'next year';
    expect(generate(early, registry).issues[0].message).toBe('The origin date "next year" is not a date (use yyyy-MM-dd or a decimal year)');

    const late = withOrigin('2016-01-01');
    setSetting(late, registry, 'models.clock.module', 'clock.epoch');
    setSetting(late, registry, 'models.clock.timeline', 'ago');
    expect(generate(late, registry).issues.map((i) => i.message).join(' ')).toContain(
      'every transition is at or after the most recent sample, so the whole tree is in one epoch',
    );
    // without an origin nothing is added
    expect(xmlOf(project())).not.toContain('origin');
  });

  it('may put transitions after the most recent sample, which are left out of the file', () => {
    // the origin is 132 days after the most recent sample (2015-01-20)
    const doc = withOrigin('2015-06-01');
    doc.timelines!.push({ id: 't5', name: 'spring', kind: 'dates', dates: ['2015-03-01', '2014-12-01'] });
    setSetting(doc, registry, 'models.clock.module', 'clock.epoch');
    setSetting(doc, registry, 'models.clock.timeline', 'ago');
    const result = generate(doc, registry);
    expect(result.issues).toEqual([]);
    const xml = result.xml as string;
    checkReferences(xml);
    // 0.25 years before the origin is after the most recent sample; 0.5 years before it is not
    expect(xml).toContain('<epochs id="ago.epochs" transitionTimes="0.5" units="years" origin="2015-06-01">');
    expect(xml).toContain('Timeline "ago": 2 epochs');
    expect(xml).toContain('A transition after the most recent sample, where there is no tree, is left out');
    // the model has the one transition that is in the tree, as a height from the most recent sample
    const heights = [...xml.matchAll(/<epoch transitionTime="([^"]+)">/g)].map((m) => Number(m[1]));
    expect(heights).toEqual([Number((0.5 - 132 / 365).toFixed(5))]);
    expect(xml.match(/<parameter id="clock\.epoch\d+\.rate"/g)).toHaveLength(2);
    // epochs of equal duration that lose a transition are written as the times of those that are left
    expect(xml).toContain('<epochs id="quarters.epochs" transitionTimes="0.5" units="years" origin="2015-06-01">');
    // and a date after the most recent sample is left out too
    expect(xml).toContain('<epochs id="spring.epochs" transitionTimes="2014-12-01">');
  });

  it('cannot have a transition date after the origin', () => {
    const doc = withOrigin('2015-06-01');
    doc.timelines = [{ id: 't1', name: 'eras', kind: 'dates', dates: ['2015-07-01', '2014-12-01'] }];
    setSetting(doc, registry, 'models.clock.module', 'clock.epoch');
    setSetting(doc, registry, 'models.clock.timeline', 'eras');
    expect(generate(doc, registry).issues.map((i) => i.message).join(' ')).toContain('2015-07-01 is not before the origin');
  });

  it('is not kept in a template', () => {
    const doc = withOrigin('2015-03-01');
    expect(makeTemplate(doc).timeOrigin).toBeUndefined();
  });

  it('is the date of tips that have none: without it a timeline is in years before the present, with it it can be of dates', () => {
    const undated = project(UNDATED);
    undated.timelines = [
      { id: 't1', name: 'eras', kind: 'dates', dates: ['2014-07-01', '2014-12-01'] },
      { id: 't2', name: 'quarters', kind: 'regular', epochCount: 3, duration: 3, units: 'months' },
      { id: 't3', name: 'ago', kind: 'heights', heights: [0.5, 0.25] },
    ];
    // a skygrid, which is given no timeline of its own without dates
    setSetting(undated, registry, 'models.treePrior.module', 'treePrior.skygrid');
    const messages = (): string => generate(undated, registry).issues.map((i) => i.message).join(' ');
    // no origin: nothing dates the present, so times before it are all that can be given
    setSetting(undated, registry, 'models.treePrior.timeline', 'eras');
    expect(messages()).toContain('transitions given as dates need the tips to be dated, or an origin date');
    setSetting(undated, registry, 'models.treePrior.timeline', 'ago');
    const before = xmlOf(undated);
    expect(before).not.toContain('origin');
    expect(before).toContain('<epochs id="ago.epochs" transitionTimes="0.25 0.5" units="years">');
    expect(before).toContain('<epochs id="quarters.epochs" epochCount="3" duration="3" units="months">');
    expect(before).not.toContain('id="eras.epochs"');

    // an origin: the tips are at it, and the transitions of a timeline can be at dates before it
    undated.timeOrigin = '2015-03-01';
    setSetting(undated, registry, 'models.treePrior.timeline', 'eras');
    const result = generate(undated, registry);
    expect(result.issues).toEqual([]);
    const xml = result.xml as string;
    checkReferences(xml);
    expect(xml).toMatch(/<!-- The origin of the time scale: the date that the tips, which have no dates, are taken to have -->\s*<date id="origin" value="2015-03-01"\/>/);
    expect(xml).not.toMatch(/<taxon id="[^"]*">\s*<date/);
    // BEAST takes the origin of dates as the time of tips that have none
    expect(xml).toMatch(/<epochs id="eras.epochs" origin="2015-03-01">\s*<date value="2014-12-01"\/>\s*<date value="2014-07-01"\/>\s*<transitionTimes>/);
    expect(xml).toContain('Timeline "eras": 3 epochs, with epoch 1 the most recent. Transitions are at these dates, with the tips at the origin');
    expect(xml).toMatch(/<gridPoints>\s*<parameter idref="eras.epochs.times"\/>/);
    expect(xml).toContain('<parameter id="skygrid.logPopSize" dimension="3" value="1"/>');
    // the others are counted back from the tips as before, and are not told of the origin (BEAST would look for a dated tip)
    expect(xml).toContain('<epochs id="ago.epochs" transitionTimes="0.25 0.5" units="years">');
    expect(xml).toContain('<epochs id="quarters.epochs" epochCount="3" duration="3" units="months">');

    // a date that is not before the origin is not before the tips
    undated.timelines[0].dates = ['2015-07-01', '2014-12-01'];
    expect(messages()).toContain('2015-07-01 is not before the origin');
    undated.timelines[0].dates = ['2014-07-01', '2014-12-01'];

    // as decimal years
    undated.timeScale = 'decimal';
    const decimal = xmlOf(undated);
    expect(decimal).toContain('<date id="origin" value="2015.16164" direction="forwards" units="years"/>');
    expect(decimal).toContain('<epochs id="eras.epochs" origin="2015.16164">');
    // with times before present the origin is not used, as with dated tips, and nor can dates be
    undated.timeScale = 'age';
    expect(messages()).toContain('transitions given as dates need the tips to be dated, or an origin date');
  });
});

describe('time scales and epochs', () => {
  const withTimelines = (): AnalysisDocument => {
    const doc = project();
    doc.timelines = [
      { id: 't1', name: 'eras', kind: 'dates', dates: ['2014-7-1', '2014-12-01'] },
      { id: 't2', name: 'quarters', kind: 'regular', epochCount: 3, duration: 3, units: 'months' },
      { id: 't3', name: 'ago', kind: 'heights', heights: [0.5, 0.25] },
      { id: 't4', name: 'mixed', kind: 'dates', dates: ['2014.5', '2014-12-01'] },
    ];
    return doc;
  };

  it('writes calendar dates by default, and an epochs element for each timeline', () => {
    const xml = xmlOf(withTimelines());
    checkReferences(xml);
    expect(xml).toContain('<beast version="10.7.0">');
    expect(xml).toContain('<date value="2015-01-20"/>');
    expect(xml).toContain('<epochs id="eras.epochs" transitionTimes="2014-12-01 2014-07-01">');
    expect(xml).toContain('<parameter id="eras.epochs.times"/>');
    expect(xml).toContain('<epochs id="quarters.epochs" epochCount="3" duration="3" units="months">');
    expect(xml).toContain('<epochs id="ago.epochs" transitionTimes="0.25 0.5" units="years">');
    expect(xml).toMatch(
      /<epochs id="mixed.epochs" origin="2015.05\d+">\s*<date value="2014-12-01"\/>\s*<date value="2014.5" direction="forwards" units="years"\/>\s*<transitionTimes>/,
    );
    // the epochs come after the taxa, whose dates they are placed against, and before the models
    expect(xml.indexOf('<epochs')).toBeGreaterThan(xml.indexOf('</taxa>'));
    expect(xml.indexOf('<epochs')).toBeLessThan(xml.indexOf('<alignment'));
  });

  it('writes a date that was not given to the day as a decimal year', () => {
    const xml = xmlOf(project(DATED.replace('2014-03-01', '2014-03').replace('2014-06-15', '2014.45')));
    expect(xml).toMatch(/<taxon id="A\|Guinea\|2014-03">\s*<date value="2014.2\d+" direction="forwards" units="years"\/>/);
    expect(xml).toContain('<date value="2014.45" direction="forwards" units="years"/>');
    expect(xml).toContain('<date value="2014-09-30"/>');
  });

  it('writes decimal years', () => {
    const doc = withTimelines();
    doc.timeScale = 'decimal';
    const xml = xmlOf(doc);
    // decimal years keep five decimal places: enough for the hour
    expect(xml).toContain('<date value="2014.45205" direction="forwards" units="years"/>');
    expect(xml).not.toContain('<date value="2015-01-20"/>');
    expect(xml).toContain('<epochs id="eras.epochs" transitionTimes="2014-12-01 2014-07-01">');
  });

  it('writes times before the most recent sample, with dates in timelines as heights', () => {
    const doc = withTimelines();
    doc.timeScale = 'age';
    const xml = xmlOf(doc);
    expect(xml).toContain('<date value="0" direction="backwards" units="years"/>');
    expect(xml).toContain('<date value="0.30685" direction="backwards" units="years"/>');
    expect(xml).not.toContain('direction="forwards"');
    expect(xml).toContain('<epochs id="eras.epochs" transitionTimes="0.13699 0.55616" units="years">');
    expect(xml).toContain('<epochs id="mixed.epochs" transitionTimes="0.13699 0.55205" units="years">');
  });

  it('leaves out a timeline that is not complete and rejects an unknown time scale', () => {
    const doc = project();
    doc.timelines = [{ id: 't1', name: 'eras', kind: 'dates', dates: [] }];
    expect(xmlOf(doc)).not.toContain('<epochs');
    (doc as { timeScale: string }).timeScale = 'weeks';
    expect(generate(doc, registry).issues.map((i) => i.message)).toContain('Unknown time scale "weeks"');
  });
});

describe('taxon sets and timelines', () => {
  const errorsOf = (doc: AnalysisDocument): string[] =>
    generate(doc, registry).issues.filter((i) => i.severity === 'error').map((i) => i.message);

  /** The dated example with a taxon set for each country and a timeline. */
  function designed(): AnalysisDocument {
    const doc = project();
    doc.taxonSets = [
      { id: 's1', name: 'Guinea', taxa: ['A', 'B'] },
      { id: 's2', name: 'Liberia', taxa: ['C', 'D'], monophyletic: true },
    ];
    doc.timelines = [{ id: 't1', name: 'eras', kind: 'dates', dates: ['2014-07-01', '2014-12-01'] }];
    return doc;
  }

  it('writes each taxon set with its tMRCA, and constrains clades', () => {
    const xml = xmlOf(designed());
    checkReferences(xml);
    expect(xml).toMatch(/<taxa id="Guinea">\s*<taxon idref="A\|Guinea\|2014-03-01"\/>\s*<taxon idref="B\|Guinea\|2014-06-15"\/>\s*<\/taxa>/);
    expect(xml).toMatch(/<tmrcaStatistic id="tmrca\(Guinea\)">\s*<mrca>\s*<taxa idref="Guinea"\/>/);
    expect(xml).toContain('<tmrcaStatistic id="age(Liberia)" absolute="true">');
    expect(xml).toMatch(/<booleanLikelihood>\s*<monophylyStatistic idref="monophyly\(Liberia\)"\/>/);
    expect(xml).not.toContain('monophyly(Guinea)');
    expect(xml).toMatch(/<log id="fileLog"[^>]*>[\s\S]*<tmrcaStatistic idref="tmrca\(Guinea\)"\/>\s*<tmrcaStatistic idref="age\(Guinea\)"\/>/);
    // the starting tree is simulated with the clade as a subtree
    expect(xml).toMatch(
      /<coalescentSimulator id="startingTree">\s*<coalescentSimulator>\s*<taxa idref="Liberia"\/>\s*<constantSize idref="initialDemo"\/>\s*<\/coalescentSimulator>\s*<taxa idref="taxa"\/>/,
    );
  });

  it('nests the starting trees of nested clades', () => {
    const doc = designed();
    doc.taxonSets!.push({ id: 's3', name: 'later', taxa: ['B', 'C', 'D'], monophyletic: true });
    expect(xmlOf(doc)).toMatch(
      /<coalescentSimulator id="startingTree">\s*<coalescentSimulator>\s*<coalescentSimulator>\s*<taxa idref="Liberia"\/>[\s\S]*?<\/coalescentSimulator>\s*<taxa idref="later"\/>/,
    );
  });

  it('reports taxon sets that cannot be used', () => {
    const doc = designed();
    doc.taxonSets!.push(
      { id: 's3', name: 'Liberia', taxa: ['B', 'C'], monophyletic: true },
      { id: 's4', name: 'my set', taxa: ['nobody'] },
    );
    const result = generate(doc, registry);
    expect(result.issues.map((i) => `${i.severity}: ${i.message}`)).toEqual([
      'error: Taxon set "Liberia" has the same name as another',
      'error: Taxon set "my set" has a name with spaces or the characters " \' < > &',
      'warning: Taxon set "my set" lists 1 taxa that are not in the data; they are left out',
      'error: Taxon set "my set" is empty',
      'error: Taxon sets "Liberia" and "Liberia" cannot both be clades: they overlap without one containing the other',
    ]);
    expect(result.issues.every((i) => i.path === 'taxonSets')).toBe(true);
  });

  it('rejects a taxon set named like another element of the analysis', () => {
    const doc = designed();
    doc.taxonSets![0].name = 'treeModel';
    expect(errorsOf(doc)).toEqual([
      'The id "treeModel" is used by more than one element of the analysis; rename one of them',
    ]);
  });

  it('local clocks on clades', () => {
    const doc = designed();
    setSetting(doc, registry, 'models.clock.module', 'clock.localClade');
    expect(errorsOf(doc)).toEqual(['Local clocks on clades: Clades with their own rate needs at least one taxon set']);

    setSetting(doc, registry, 'models.clock.clades', 'Guinea,Liberia');
    expect(doc.components.find((c) => c.id === 'clock')?.options.clades).toEqual(['s1', 's2']);
    const xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml).toMatch(
      /<localClockModel id="branchRates">\s*<treeModel idref="treeModel"\/>\s*<rate>\s*<parameter id="clock.rate" value="0.001" lower="0"\/>\s*<\/rate>\s*<clade includeStem="true" relative="false">\s*<parameter id="Guinea.rate" value="0.001" lower="0"\/>\s*<taxa idref="Guinea"\/>/,
    );
    expect(xml).toMatch(/<ctmcScalePrior>\s*<ctmcScale>\s*<parameter idref="Liberia.rate"\/>/);
    expect(xml).toMatch(/<down>\s*<parameter idref="clock.rate"\/>\s*<parameter idref="Guinea.rate"\/>\s*<parameter idref="Liberia.rate"\/>\s*<\/down>/);

    // as multiples of the background rate, with their own prior and no part in the up-down move
    setSetting(doc, registry, 'models.clock.relative', 'true');
    setSetting(doc, registry, 'models.clock.includeStem', 'false');
    const relative = xmlOf(doc);
    expect(relative).toContain('<clade includeStem="false" relative="true">');
    expect(relative).toContain('<parameter id="Guinea.rate" value="1" lower="0"/>');
    expect(relative).toMatch(/<logNormalPrior mu="0" sigma="1" offset="0">\s*<parameter idref="Guinea.rate"\/>/);
    expect(relative).toMatch(/<down>\s*<parameter idref="clock.rate"\/>\s*<\/down>/);

    // a deleted taxon set is reported, not silently dropped
    doc.taxonSets = doc.taxonSets!.filter((s) => s.id !== 's1');
    expect(errorsOf(doc)).toContain(
      'Local clocks on clades: Clades with their own rate refers to a taxon set that no longer exists',
    );
  });

  it('local clocks in epochs', () => {
    const doc = designed();
    setSetting(doc, registry, 'models.clock.module', 'clock.epoch');
    expect(errorsOf(doc)[0]).toBe('Local clocks in epochs: Timeline needs a timeline');

    setSetting(doc, registry, 'models.clock.timeline', 'eras');
    const result = generate(doc, registry);
    const xml = result.xml as string;
    checkReferences(xml);
    const heights = [...xml.matchAll(/<epoch transitionTime="([^"]+)">/g)].map((m) => Number(m[1]));
    expect(heights).toHaveLength(2);
    // the most recent sample is 2015-01-20; the transitions are 2014-12-01 and 2014-07-01
    expect(heights[0]).toBeCloseTo(50 / 365, 5);
    expect(heights[1]).toBeCloseTo(203 / 365, 5);
    expect(xml).toMatch(/<epoch transitionTime="[^"]+">\s*<parameter id="clock.epoch1.rate" value="0.001" lower="0"\/>/);
    expect(xml).toMatch(/<rate>\s*<parameter id="clock.epoch3.rate" value="0.001" lower="0"\/>\s*<\/rate>\s*<\/rateEpochBranchRates>/);
    expect(xml).toMatch(/<down>\s*<parameter idref="clock.epoch1.rate"\/>\s*<parameter idref="clock.epoch2.rate"\/>\s*<parameter idref="clock.epoch3.rate"\/>/);
    expect(String(result.parameters.find((p) => p.id === 'clock.epoch2.rate')?.description)).toBe(
      'Substitution rate in epoch 2 (2014-07-01 to 2014-12-01)',
    );

    doc.timelines![0].dates = ['2016-01-01'];
    expect(errorsOf(doc)[0]).toBe(
      'Local clocks in epochs (parameters): timeline "eras": 2016-01-01 is not before the most recent sample',
    );

    const undated = project(UNDATED);
    undated.timelines = [{ id: 't1', name: 'eras', kind: 'heights', heights: [0.1] }];
    setSetting(undated, registry, 'models.clock.module', 'clock.epoch');
    setSetting(undated, registry, 'models.clock.timeline', 'eras');
    expect(errorsOf(undated)).toEqual([
      'Local clocks in epochs need dated tips, so that the epochs and the rates are on a scale of time',
    ]);
  });

  it('birth-death with serial sampling starts the tree below the origin', () => {
    const doc = designed();
    setSetting(doc, registry, 'models.treePrior.module', 'treePrior.birthDeathSampling');
    const xml = xmlOf(doc);
    checkReferences(xml);
    // the sampling dates span 325 days; the tree starts at twice that and the origin a quarter above
    const height = Number(/<coalescentSimulator id="startingTree" height="([^"]+)">/.exec(xml)?.[1]);
    const origin = Number(/<parameter id="bdss.origin" value="([^"]+)"/.exec(xml)?.[1]);
    expect(height).toBeCloseTo((2 * 325) / 365, 5);
    expect(origin).toBeCloseTo(1.25 * height, 5);
    expect(xml).toMatch(/<speciationLikelihood id="speciation">\s*<model>\s*<birthDeathSerialSampling idref="bdss"\/>/);
    expect(xml).toMatch(/<randomWalkOperator windowSize="0.1" boundaryCondition="reflecting" weight="1">\s*<parameter idref="bdss.relativeDeathRate"\/>/);
    expect(xml).toMatch(/<prior id="prior">[\s\S]*<speciationLikelihood idref="speciation"\/>\s*<\/prior>/);
    expect(xml).not.toContain('coalescentLikelihood');

    // a height set for the starting tree is kept
    setSetting(doc, registry, 'models.startingTree.rootHeight', '5');
    expect(xmlOf(doc)).toContain('<coalescentSimulator id="startingTree" height="5">');
    // and other tree priors leave the simulated height alone
    expect(xmlOf(designed())).toContain('<coalescentSimulator id="startingTree">');
  });

  it('birth-death-sampling in epochs', () => {
    const doc = designed();
    setSetting(doc, registry, 'models.treePrior.module', 'treePrior.episodicBirthDeathSampling');
    const constant = xmlOf(doc);
    checkReferences(constant);
    expect(constant).toContain('<parameter id="ebds.birthRate" value="3" lower="0"/>');
    expect(constant).not.toContain('<grids>');

    setSetting(doc, registry, 'models.treePrior.timeline', 'eras');
    setSetting(doc, registry, 'models.treePrior.treatmentProbability', '0.5');
    const xml = xmlOf(doc);
    checkReferences(xml);
    expect(xml).toContain('<parameter id="ebds.birthRate" dimension="3" value="3" lower="0"/>');
    expect(xml).toContain('<parameter id="ebds.deathRate" dimension="3" value="1" lower="0"/>');
    expect(xml).toMatch(/<treatmentProbability>\s*<parameter dimension="3" value="0.5" lower="0" upper="1"\/>/);
    expect(xml).toMatch(/<numGridPoints>\s*<parameter value="3"\/>/);
    const grid = /<grids>\s*<parameter value="([^"]+)"\/>/.exec(xml)?.[1].split(' ').map(Number) ?? [];
    expect(grid).toHaveLength(3);
    expect(grid[0]).toBe(0);
    expect(grid[2]).toBeCloseTo(203 / 365, 5);
    expect(xml).toMatch(/<birthDeathLikelihood id="birthDeathLikelihood" useNewLoop="true">/);
    expect(xml).toMatch(/<log id="fileLog"[^>]*>[\s\S]*<birthDeathCompoundParameterLogger idref="ebds.Re"\/>/);
  });

  it('survive a round trip through JSON and are optional in older documents', () => {
    const doc = designed();
    setSetting(doc, registry, 'models.clock.module', 'clock.localClade');
    setSetting(doc, registry, 'models.clock.clades', 'Liberia');
    const copy = JSON.parse(JSON.stringify(doc)) as AnalysisDocument;
    expect(xmlOf(copy)).toBe(xmlOf(doc));

    const older = project();
    delete older.taxonSets;
    delete older.timelines;
    expect(xmlOf(older)).toBe(xmlOf(project()));
  });
});

describe('module registry', () => {
  const extra = defineModule({
    apiVersion: 1,
    id: 'substitution.jc',
    slot: 'substitution',
    label: 'JC69',
    refs: (ctx) => ({ substitutionModel: ctx.xml.ref('HKYModel', ctx.id('jc')) }),
    generate: (ctx) => ({
      substitutionModel: [
        ctx.xml.el('HKYModel', { id: ctx.id('jc') }, [
          ctx.xml.el('frequencies', {}, [
            ctx.xml.el('frequencyModel', { dataType: 'nucleotide' }, [
              ctx.xml.el('frequencies', {}, [ctx.xml.el('parameter', { value: '0.25 0.25 0.25 0.25' })]),
            ]),
          ]),
          ctx.xml.el('kappa', {}, [ctx.xml.el('parameter', { value: 1 })]),
        ]),
      ],
    }),
  });

  it('accepts drop-in modules that use only their context', () => {
    const withExtra = createRegistry([extra]);
    const doc = project();
    doc.components.find((c) => c.id === 'substitution')!.module = 'substitution.jc';
    const xml = generate(doc, withExtra).xml as string;
    checkReferences(xml);
    expect(xml).toContain('<HKYModel id="jc">');
    expect(xml).not.toContain('"kappa"');
  });

  it('rejects modules it cannot use', () => {
    expect(() => createRegistry([{ ...extra, apiVersion: 2 }])).toThrow(/module API 2/);
    expect(() => createRegistry([{ ...extra, id: 'substitution.hky' }])).toThrow(/already registered/);
    expect(() => createRegistry([{ ...extra, slot: 'nonsense' as never }])).toThrow(/unknown slot/);
  });
});

describe('settings and templates', () => {
  it('lists the applicable settings and those a template asks for', () => {
    const doc = defaultTemplate();
    expect(openSettings(doc, registry).map((s) => s.path)).toEqual(['name', 'mcmc.chainLength']);
    expect(listSettings(doc, registry).map((s) => s.path)).toContain('models.treePrior.module');
    const paths = (): string[] => listSettings(doc, registry).map((s) => s.path);
    expect(paths()).not.toContain('models.clock.fixedRate');
    setSetting(doc, registry, 'models.clock.rateMode', 'fixed');
    expect(paths()).toContain('models.clock.fixedRate');
  });

  it('converts and validates values set by path', () => {
    const doc = defaultTemplate();
    setSetting(doc, registry, 'mcmc.chainLength', '2000');
    expect(doc.mcmc.chainLength).toBe(2000);
    expect(() => setSetting(doc, registry, 'mcmc.chainLength', '0')).toThrow(/at least 1/);
    expect(() => setSetting(doc, registry, 'mcmc.chainLength', 'many')).toThrow(/must be a number/);
    expect(() => setSetting(doc, registry, 'models.clock.rateMode', 'sometimes')).toThrow(/must be one of/);
    expect(() => setSetting(doc, registry, 'models.nothing.x', '1')).toThrow(/Unknown setting/);
    expect(() => setSetting(doc, registry, 'models.clock.module', 'treePrior.skygrid')).toThrow(/must be one of/);
  });

  it('says what the analysis is in a comment at the top of the file, when that is given', () => {
    const doc = project();
    doc.name = 'analysis';
    const plain = xmlOf(doc);
    expect(plain).toMatch(/^<\?xml[^\n]*\n<!-- Generated by BEAUtique v[^\n]* -->\n<beast /);
    doc.name = 'Ebola in West Africa';
    doc.authors = 'A. Author & B. Author';
    doc.description = 'First look -- strict clock.\nSecond line <draft>-';
    const xml = xmlOf(doc);
    expect(xml).toContain(
      '-->\n<!--\n  Analysis: Ebola in West Africa\n  Authors: A. Author & B. Author\n  Description: First look - - strict clock.\n    Second line <draft>-\n-->\n<beast ',
    );
    // nothing else in the file changes
    expect(xml.slice(xml.indexOf('<beast ')).replaceAll('Ebola_in_West_Africa', 'analysis')).toBe(plain.slice(plain.indexOf('<beast ')));
  });

  it('makes the stem of the output file names from the name of the analysis, as a safe file name', () => {
    const doc = project();
    setSetting(doc, registry, 'name', '  Ebola: West Africa (2014/15) "final" ');
    expect(doc.name).toBe('  Ebola: West Africa (2014/15) "final" ');
    expect(fileStemOf(doc)).toBe('Ebola_West_Africa_2014_15_final');
    expect(xmlOf(doc)).toContain('fileName="Ebola_West_Africa_2014_15_final.log"');
    expect(safeFileStem('été – données.v2')).toBe('été_données.v2');
    expect(safeFileStem('.hidden -rf')).toBe('hidden_-rf');
    // a stem that is given stands in place of the one from the name, and is made safe too
    doc.fileStem = 'run 1';
    expect(xmlOf(doc)).toContain('fileName="run_1.trees"');
    expect(fileStemOf({ name: '???' })).toBe('analysis');
    expect(makeTemplate(doc).fileStem).toBeUndefined();
  });

  it('binds data to a template without changing the template', () => {
    const template = defaultTemplate();
    const doc = project();
    expect(template.partitions[0].alignment).toBeNull();
    expect(doc.kind).toBe('project');
    expect(doc.partitions[0].alignment).toBe('a1');
    expect(doc.data.dates).toEqual({ mode: 'labelField', delimiter: '|', field: -1 });
  });
});

describe('YFV example', () => {
  it('has the same model structure as the BEAUti reference', () => {
    const fasta = readFileSync(new URL('../../../examples/data/YFV.fasta', import.meta.url), 'utf8');
    const result = generate(bindData(defaultTemplate(), [alignmentFromFasta(fasta, 'a1', 'YFV')]), registry);
    expect(result.issues).toEqual([]);
    const xml = result.xml as string;
    checkReferences(xml);
    expect(result.taxa).toHaveLength(71);
    const blocks = [...xml.matchAll(/^\t<([A-Za-z]+)/gm)].map((m) => m[1]);
    expect(blocks).toEqual([
      'taxa',
      'alignment',
      'patterns',
      'constantSize',
      'constantSize',
      'coalescentSimulator',
      'treeModel',
      'treeHeightStatistic',
      'treeLengthStatistic',
      'tmrcaStatistic',
      'coalescentLikelihood',
      'strictClockBranchRates',
      'rateStatistic',
      'HKYModel',
      'siteModel',
      'treeDataLikelihood',
      'operators',
      'mcmc',
      'report',
    ]);
    expect(xml).toContain('<subtreeLeap size="1" weight="71">');
    expect(xml).toContain('<fixedHeightSubtreePruneRegraft weight="7.1">');
  });
});
