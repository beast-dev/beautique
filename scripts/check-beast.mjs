#!/usr/bin/env node
/**
 * Integration check: generate a set of analyses covering the available
 * models and run each briefly in a local BEAST X build. Fails if BEAST
 * rejects any file. Usage: node scripts/check-beast.mjs [BEAST dir]
 * Build the CLI first (npm run build:cli).
 *
 * The last cases take files written by earlier ones as their data (--data
 * with a BEAST file), under the models of a new analysis or of a template.
 *
 * Each file is then loaded as an analysis ("import") and written again. Where
 * every model of the analysis is one that import recognises, the two files are
 * the same; where one is not, the second file is run in BEAST as well, since
 * it is an analysis of the same data with other models.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const CLI = 'packages/cli/dist/beautique.js';
const DATA = 'examples/data/YFV.fasta';
// The example data with labels as name|country|year, which the discrete phylogeography template expects.
const PIPED = 'out/check/YFV_piped.fasta';
mkdirSync('out/check', { recursive: true });
writeFileSync(PIPED, readFileSync(DATA, 'utf8').replace(/^>(\d+)_(.*)_([^_\n]+)$/gm, '>$2|$3|$1'));

const M = (id, module) => ['-s', `models.${id}.module=${module}`];
const S = (path, value) => ['-s', `${path}=${value}`];

// A discrete trait from the example metadata, and example predictors for a GLM of its rates in each layout of file.
const COUNTRY = ['--metadata', 'examples/data/YFV_metadata.tsv', '--discrete-trait', 'country=country'];
const GLM = ['YFV_distances.tsv', 'YFV_country_predictors.tsv', 'YFV_same_continent.csv'].flatMap((file) => ['--predictors', `country=examples/data/${file}`]);

const cases = {
  'hky-strict-constant': [],
  'gtr-strict-constant': [...M('substitution', 'substitution.gtr')],
  'hky-equalfreq-fixedrate': [...S('models.substitution.frequencies', 'equal'), ...S('models.clock.rateMode', 'fixed'), ...S('models.clock.fixedRate', '0.0003')],
  'ucln-constant': [...M('clock', 'clock.uncorrelated')],
  'ucgd-constant': [...M('clock', 'clock.uncorrelated'), ...S('models.clock.distribution', 'gamma')],
  'uced-constant': [...M('clock', 'clock.uncorrelated'), ...S('models.clock.distribution', 'exponential')],
  'strict-exponential': [...M('treePrior', 'treePrior.exponential')],
  'strict-logistic': [...M('treePrior', 'treePrior.logistic')],
  'exponential-doubling-time': [...M('treePrior', 'treePrior.exponential'), ...S('models.treePrior.logDoublingTime', 'true')],
  'logistic-doubling-time-in-weeks': [...M('treePrior', 'treePrior.logistic'), ...S('models.treePrior.logDoublingTime', 'true'), ...S('models.treePrior.doublingTimeUnits', 'weeks')],
  'undated-logistic': ['--no-dates', ...M('treePrior', 'treePrior.logistic')],
  'strict-skygrid': [...M('treePrior', 'treePrior.skygrid')],
  'strict-skygrid-own-timeline': ['--timeline', 'decades=8x10years', ...M('treePrior', 'treePrior.skygrid'), ...S('models.treePrior.timeline', 'decades')],
  'skygrid-timeline-of-dates': ['--timeline', 'eras=1960-01-01,1980-01-01,1995-06-15', ...M('treePrior', 'treePrior.skygrid'), ...S('models.treePrior.timeline', 'eras')],
  'codon12+3-hky': ['--codon', '12+3'],
  'codon1+2+3-gtr-ucln-skygrid': ['--codon', '1+2+3', ...M('substitution', 'substitution.gtr'), ...M('clock', 'clock.uncorrelated'), ...M('treePrior', 'treePrior.skygrid')],
  // a skygrid of taxa without dates is given a timeline: in years before the present, or of dates with an origin for the tips
  'undated-skygrid': ['--no-dates', '--timeline', 'grid=ago:0.01,0.02,0.05,0.1', ...M('treePrior', 'treePrior.skygrid'), ...S('models.treePrior.timeline', 'grid')],
  'undated-skygrid-equal-epochs': ['--no-dates', '--timeline', 'grid=10x4days', ...M('treePrior', 'treePrior.skygrid'), ...S('models.treePrior.timeline', 'grid')],
  'undated-skygrid-origin-dates': ['--no-dates', '--origin', '2010-06-01', '--timeline', 'eras=2010-01-01,2009-06-15,2005-01-01', ...M('treePrior', 'treePrior.skygrid'), ...S('models.treePrior.timeline', 'eras')],
  'undated-skygrid-origin-decimal': ['--no-dates', '--origin', '2010.5', '--time-scale', 'decimal', '--timeline', 'eras=2010.1,2009.5,2005', ...M('treePrior', 'treePrior.skygrid'), ...S('models.treePrior.timeline', 'eras')],
  'clade-constraints': ['--clade', 'Trinidad=_Trinidad$', '--clade', 'Trinidad70s80s=^19[78].*_Trinidad$', '--taxon-set', 'Brazil=_Brazil$'],
  'local-clock-clades': ['--clade', 'Trinidad=_Trinidad$', '--taxon-set', 'Brazil=_Brazil$', ...M('clock', 'clock.localClade'), ...S('models.clock.clades', 'Trinidad,Brazil')],
  'local-clock-clades-relative': ['--taxon-set', 'Brazil=_Brazil$', ...M('clock', 'clock.localClade'), ...S('models.clock.clades', 'Brazil'), ...S('models.clock.relative', 'true'), ...S('models.clock.includeStem', 'false')],
  'local-clock-epochs': ['--timeline', 'eras=1980-01-01,1995-06-15', ...M('clock', 'clock.epoch'), ...S('models.clock.timeline', 'eras')],
  'birth-death-sampling': [...M('treePrior', 'treePrior.birthDeathSampling')],
  'birth-death-sampling-constant-epoch': [...M('treePrior', 'treePrior.episodicBirthDeathSampling')],
  'birth-death-sampling-epochs': ['--timeline', 'decades=5x10years', ...M('treePrior', 'treePrior.episodicBirthDeathSampling'), ...S('models.treePrior.timeline', 'decades')],
  'discrete-symmetric-bssvs': ['--metadata', 'examples/data/YFV_metadata.tsv', '--discrete-trait', 'country=country'],
  'discrete-asymmetric': ['--metadata', 'examples/data/YFV_metadata.tsv', '--discrete-trait', 'country=country', ...S('models.trait-country.structure', 'asymmetric')],
  'discrete-ancestral-states': ['--metadata', 'examples/data/YFV_metadata.tsv', '--discrete-trait', 'country=country', ...S('models.trait-country.ancestralStates', 'true')],
  'discrete-ancestral-states-markov-jumps': ['--metadata', 'examples/data/YFV_metadata.tsv', '--discrete-trait', 'country=country', ...S('models.trait-country.ancestralStates', 'true'), ...S('models.trait-country.markovJumps', 'true')],
  'discrete-asymmetric-markov-jumps': ['--metadata', 'examples/data/YFV_metadata.tsv', '--discrete-trait', 'country=country', ...S('models.trait-country.structure', 'asymmetric'), ...S('models.trait-country.markovJumps', 'true')],
  'discrete-glm': [...COUNTRY, ...GLM],
  'discrete-glm-no-selection-ancestral-states-markov-jumps': [...COUNTRY, ...GLM, ...S('models.trait-country.selectPredictors', 'false'), ...S('models.trait-country.ancestralStates', 'true'), ...S('models.trait-country.markovJumps', 'true')],
  'discrete-glm-random-effects-normal': [...COUNTRY, ...GLM, ...S('models.trait-country.randomEffects', 'normal')],
  'discrete-glm-random-effects-laplace': [...COUNTRY, ...GLM, ...S('models.trait-country.randomEffects', 'laplace')],
  'discrete-glm-random-effects-hierarchical': [...COUNTRY, ...GLM, ...S('models.trait-country.randomEffects', 'hierarchical')],
  'discrete-glm-random-effects-alone': [...COUNTRY, ...S('models.trait-country.structure', 'glm'), ...S('models.trait-country.randomEffects', 'hierarchical')],
  'discrete-from-label-no-bssvs': ['--discrete-trait', 'country=field:-1:_', ...S('models.trait-country.bssvs', 'false')],
  'continuous-cauchy-latlong': ['--metadata', 'examples/data/YFV_metadata.tsv', '--continuous-trait', 'location=latitude,longitude'],
  'continuous-spatial-2d': ['--metadata', 'examples/data/YFV_metadata.tsv', '--continuous-trait', 'location=latitude,longitude', ...S('models.trait-location.space', 'planar')],
  'continuous-multivariate': ['--metadata', 'examples/data/YFV_metadata.tsv', '--continuous-trait', 'values=latitude,longitude,year', ...S('models.trait-values.rates', 'homogeneous')],
  'continuous-multivariate-two-values': ['--metadata', 'examples/data/YFV_metadata.tsv', '--continuous-trait', 'location=latitude,longitude', ...S('models.trait-location.space', 'multivariate')],
  'continuous-gamma': ['--metadata', 'examples/data/YFV_metadata.tsv', '--continuous-trait', 'location=latitude,longitude', ...S('models.trait-location.rates', 'gamma')],
  'continuous-lognormal': ['--metadata', 'examples/data/YFV_metadata.tsv', '--continuous-trait', 'location=latitude,longitude', ...S('models.trait-location.rates', 'lognormal')],
  'continuous-homogeneous-one-dimension': ['--metadata', 'examples/data/YFV_metadata.tsv', '--date-column', 'year', '--continuous-trait', 'latitude=latitude', ...S('models.trait-latitude.rates', 'homogeneous')],
  'discrete-and-continuous-skygrid-ucln': ['--metadata', 'examples/data/YFV_metadata.tsv', '--discrete-trait', 'country=country', '--continuous-trait', 'location=latitude,longitude', ...M('treePrior', 'treePrior.skygrid'), ...M('clock', 'clock.uncorrelated')],
  'hmc-skygrid': [...S('mcmc.operatorStrategy', 'hmc'), ...M('treePrior', 'treePrior.skygrid')],
  'hmc-relaxed-clock': [...S('mcmc.operatorStrategy', 'hmc'), ...M('clock', 'clock.uncorrelated')],
  'hmc-shrinkage-clock': [...M('clock', 'clock.shrinkage')],
  'hmc-birth-death-epochs': [...S('mcmc.operatorStrategy', 'hmc'), '--timeline', 'decades=5x10years', ...M('treePrior', 'treePrior.episodicBirthDeathSampling'), ...S('models.treePrior.timeline', 'decades')],
  'hmc-relaxed-random-walk': [...S('mcmc.operatorStrategy', 'hmc'), '--metadata', 'examples/data/YFV_metadata.tsv', '--continuous-trait', 'location=latitude,longitude', ...S('models.trait-location.rates', 'lognormal')],
  'hmc-everything': [...S('mcmc.operatorStrategy', 'hmc'), '--codon', '12+3', '--metadata', 'examples/data/YFV_metadata.tsv', '--continuous-trait', 'location=latitude,longitude', ...S('models.trait-location.rates', 'lognormal'), '--discrete-trait', 'country=country', ...M('clock', 'clock.uncorrelated'), ...M('treePrior', 'treePrior.skygrid')],
  'module-file-tn93': ['-m', 'examples/modules/tn93.module.js', ...M('substitution', 'substitution.tn93')],
  'module-file-jc69-template': ['-m', 'examples/modules/jc69.module.js', '-t', 'examples/templates/jc69-strict-constant.json'],
  'template-outbreak-growth': ['-t', 'outbreak-growth'],
  'template-skygrid-relaxed': ['-t', 'skygrid-relaxed'],
  'template-coding-skygrid': ['-t', 'coding-skygrid'],
  'template-discrete-phylogeography': ['-t', 'discrete-phylogeography', '-d', PIPED],
  'template-continuous-phylogeography': ['-t', 'continuous-phylogeography', '--metadata', 'examples/data/YFV_metadata.tsv'],
  'template-birth-death-epochs': ['-t', 'birth-death-epochs'],
  'time-scale-decimal-epochs': ['--time-scale', 'decimal', '--timeline', 'eras=1980-01-01,1995-06-15', '--timeline', 'mixed=1980.5,1995-06-15', '--timeline', 'decades=5x10years', '--timeline', 'ago=ago:15,30', ...M('clock', 'clock.epoch'), ...S('models.clock.timeline', 'mixed')],
  'time-scale-age-epochs': ['--time-scale', 'age', '--timeline', 'eras=1980-01-01,1995-06-15', '--timeline', 'decades=5x10years', '--timeline', 'ago=ago:15,30', ...M('treePrior', 'treePrior.episodicBirthDeathSampling'), ...S('models.treePrior.timeline', 'eras')],
  'time-scale-calendar-mixed-epochs': ['--timeline', 'mixed=1980.5,1995-06-15', '--timeline', 'ago=ago:15,30', '--clade', 'Trinidad=_Trinidad$'],
  'time-scale-calendar-metadata-dates': ['--metadata', 'examples/data/YFV_metadata.tsv', '--date-column', 'year', '--timeline', 'eras=1980-01-01,1995-06-15'],
  'origin-calendar': ['--origin', '2010-01-01', '--timeline', 'decades=5x10years', '--timeline', 'ago=ago:15,30', '--timeline', 'eras=1980-01-01,1995-06-15', '--timeline', 'mixed=1980.5,1995-06-15', ...M('clock', 'clock.epoch'), ...S('models.clock.timeline', 'decades')],
  'origin-decimal': ['--origin', '2010.5', '--time-scale', 'decimal', '--timeline', 'decades=5x10years', '--timeline', 'ago=ago:15,30', '--timeline', 'mixed=1980.5,1995-06-15', ...M('treePrior', 'treePrior.episodicBirthDeathSampling'), ...S('models.treePrior.timeline', 'ago')],
  'origin-age': ['--origin', '2010-01-01', '--time-scale', 'age', '--timeline', 'decades=5x10years', '--timeline', 'ago=ago:15,30', '--timeline', 'eras=1980-01-01,1995-06-15', '--clade', 'Trinidad=_Trinidad$', ...M('clock', 'clock.epoch'), ...S('models.clock.timeline', 'eras')],
  'origin-transitions-after-tips': ['--origin', '2012-06-01', '--timeline', 'pairs=6x2years', '--timeline', 'ago=ago:1,2,15,30', '--timeline', 'eras=1980-01-01,2010-06-15', ...M('clock', 'clock.epoch'), ...S('models.clock.timeline', 'pairs'), ...M('treePrior', 'treePrior.episodicBirthDeathSampling'), ...S('models.treePrior.timeline', 'ago')],
  'codon-linked-substitution': ['--codon', '1+2+3', '--codon-link', 'substitution'],
  'codon-linked-all-gtr': ['--codon', '1+2+3', '--codon-link', 'substitution,frequencies,heterogeneity', ...M('substitution', 'substitution.gtr')],
  'codon12+3-linked-frequencies-heterogeneity-ucln': ['--codon', '12+3', '--codon-link', 'frequencies,heterogeneity', ...M('clock', 'clock.uncorrelated')],
  'codon-linked-all-hmc': ['--codon', '1+2+3', '--codon-link', 'substitution,frequencies,heterogeneity', ...S('mcmc.operatorStrategy', 'hmc'), ...M('treePrior', 'treePrior.skygrid')],
  'free-rates': [...M('siteHeterogeneity', 'siteHeterogeneity.freerates')],
  'free-rates-6-gtr-ucln-skygrid': [...M('siteHeterogeneity', 'siteHeterogeneity.freerates'), ...S('models.siteHeterogeneity.categories', '6'), ...M('substitution', 'substitution.gtr'), ...M('clock', 'clock.uncorrelated'), ...M('treePrior', 'treePrior.skygrid')],
  'free-rates-codon': [...M('siteHeterogeneity', 'siteHeterogeneity.freerates'), '--codon', '1+2+3'],
  'free-rates-codon-linked': [...M('siteHeterogeneity', 'siteHeterogeneity.freerates'), '--codon', '12+3', '--codon-link', 'heterogeneity,frequencies'],
  'free-rates-hmc': [...M('siteHeterogeneity', 'siteHeterogeneity.freerates'), ...S('mcmc.operatorStrategy', 'hmc'), ...M('clock', 'clock.uncorrelated'), ...M('treePrior', 'treePrior.skygrid')],
  'excluded-taxa': ['--exclude', '_Brazil$', '--exclude', '^19[45]', '--clade', 'Trinidad=_Trinidad$', '--metadata', 'examples/data/YFV_metadata.tsv', '--discrete-trait', 'country=country', '--timeline', 'eras=1980-01-01,1995-06-15'],
  'epochs-clock-and-birth-death-ucln': ['--codon', '12+3', '--clade', 'Trinidad=_Trinidad$', '--timeline', 'eras=ago:15,30', ...M('treePrior', 'treePrior.episodicBirthDeathSampling'), ...S('models.treePrior.timeline', 'eras'), ...M('clock', 'clock.uncorrelated')],
  'checkpoint-at-the-end-only': [...S('mcmc.checkpointRegularly', 'false')],
  'checkpoint-every-500-not-at-the-end': [...S('mcmc.checkpointFinal', 'false'), ...S('mcmc.checkpointEvery', '500')],
  'no-checkpoints-no-operator-analysis': [...S('mcmc.checkpointFinal', 'false'), ...S('mcmc.checkpointRegularly', 'false'), ...S('mcmc.operatorAnalysis', 'false')],
  // BEAST files that were written above, given as data: their taxa, sequences and traits, with the models of a new analysis or of a template
  'beast-file-as-data': ['-d', 'out/check/discrete-and-continuous-skygrid-ucln.xml'],
  'beast-file-as-data-ages': ['-d', 'out/check/time-scale-age-epochs.xml'],
  'beast-file-as-data-coding-template': ['-t', 'coding-skygrid', '-d', 'out/check/codon1+2+3-gtr-ucln-skygrid.xml'],
  'beast-file-as-data-discrete-template': ['-t', 'discrete-phylogeography', '-d', 'out/check/template-discrete-phylogeography.xml'],
  'beast-file-as-data-continuous-template': ['-t', 'continuous-phylogeography', '-d', 'out/check/continuous-lognormal.xml'],
};

/** Run a file in BEAST: what went wrong, or nothing. */
function beastProblem(xml) {
  const run = spawnSync('node', ['scripts/run-beast.mjs', xml, ...process.argv.slice(2)], { encoding: 'utf8' });
  const output = run.stdout + run.stderr;
  if (run.status === 0 && /^2000\t/m.test(output)) return '';
  return output.split('\n').filter((l) => /error|exception|illegal|invalid|not found|unknown/i.test(l)).slice(0, 8).join('\n') || output.slice(-1500);
}

let failed = 0;
let same = 0;
for (const [name, args] of Object.entries(cases)) {
  const xml = `out/check/${name}.xml`;
  const gen = spawnSync('node', [CLI, 'generate', ...(args.includes('-d') ? [] : ['-d', DATA]), '-n', name, '-s', 'mcmc.chainLength=2000', ...args, '-o', xml], { encoding: 'utf8' });
  let status = 'ok';
  let detail = '';
  if (gen.status !== 0) {
    status = 'GENERATE FAILED';
    detail = gen.stderr;
  } else if ((detail = beastProblem(xml)) !== '') {
    status = 'BEAST FAILED';
  } else {
    // the file loaded as an analysis, with the module files it was written with, and written again
    const modules = args.flatMap((arg, i) => (arg === '-m' ? ['-m', args[i + 1]] : []));
    const project = `out/check/${name}.imported.json`;
    const again = `out/check/${name}.imported.xml`;
    const imported = spawnSync('node', [CLI, 'import', xml, ...modules, '-o', project], { encoding: 'utf8' });
    const regenerated = imported.status === 0 ? spawnSync('node', [CLI, 'generate', '-t', project, ...modules, '-o', again], { encoding: 'utf8' }) : undefined;
    if (imported.status !== 0) {
      status = 'IMPORT FAILED';
      detail = imported.stderr;
    } else if (regenerated.status !== 0) {
      status = 'IMPORTED: GENERATE FAILED';
      detail = regenerated.stderr;
    } else if (readFileSync(again, 'utf8') === readFileSync(xml, 'utf8')) {
      same++;
    } else if ((detail = beastProblem(again)) !== '') {
      status = 'IMPORTED: BEAST FAILED';
    } else {
      status = 'ok (imported: other models)';
    }
  }
  if (!status.startsWith('ok')) failed++;
  console.log(`${status.padEnd(28)} ${name}${detail ? `\n${detail}` : ''}`);
}
const total = Object.keys(cases).length;
console.log(failed === 0 ? `All ${total} analyses ran in BEAST; ${same} were the same file when loaded and written again, and the other ${total - same} ran as well` : `${failed} analyses failed`);
process.exit(failed === 0 ? 0 : 1);
