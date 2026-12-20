import { describe, expect, it } from 'vitest';
import { alignmentFromFasta, bindData, generate, setSetting, type AnalysisDocument, type GenerateResult, type ResolvedOperator } from '@beautique/core';
import { createRegistry, defaultTemplate } from '../src/index';

const registry = createRegistry();

const FASTA = `>A|Guinea|2014-03-01
ACGTACGTAC
>B|Guinea|2014-06-15
ACGTACGTAA
>C|Liberia|2014-09-30
ACGAACGTAA
>D|Liberia|2015-01-20
ACGAACGTCA
`;

function project(settings: Record<string, string> = {}): AnalysisDocument {
  const doc = bindData(defaultTemplate(), [alignmentFromFasta(FASTA, 'a1', 'genomes')]);
  // a timeline of ten epochs, for a skygrid
  doc.timelines = [{ id: 'timeline-grid', name: 'grid', kind: 'regular', epochCount: 10, duration: 0.1, units: 'years' }];
  for (const [path, value] of Object.entries(settings)) setSetting(doc, registry, path, value);
  return doc;
}
const operator = (result: GenerateResult, key: string): ResolvedOperator => result.operators.find((o) => o.key === key) as ResolvedOperator;
const errors = (result: GenerateResult): string[] => result.issues.filter((i) => i.severity === 'error').map((i) => i.message);

describe('the weight of an operator', () => {
  it('is a multiple of the number of tips for the tree moves, by default', () => {
    const result = generate(project(), registry);
    const leap = operator(result, 'tree/subtreeLeap');
    expect(leap).toMatchObject({ weight: 4, weightGiven: 1, perDimension: true, dimension: { size: 4 } });
    expect(String(leap.dimension?.of)).toBe('tips');
    expect(operator(result, 'tree/fixedHeightSubtreePruneRegraft')).toMatchObject({ weight: 0.4, weightGiven: 0.1, perDimension: true });
    expect(result.xml).toContain('<subtreeLeap size="1" weight="4">');
    expect(result.xml).toContain('<fixedHeightSubtreePruneRegraft weight="0.4">');
  });

  it('can be given as a multiple or as a whole', () => {
    const doc = project();
    doc.operators['tree/subtreeLeap'] = { weight: 2.5, perDimension: true };
    doc.operators['tree/fixedHeightSubtreePruneRegraft'] = { perDimension: false };
    const result = generate(doc, registry);
    expect(result.xml).toContain('<subtreeLeap size="1" weight="10">');
    expect(result.xml).toContain('<fixedHeightSubtreePruneRegraft weight="0.1">');
  });

  it('is the whole weight when it was saved before weights could be multiples', () => {
    const doc = project();
    doc.operators['tree/subtreeLeap'] = { weight: 30 };
    const result = generate(doc, registry);
    expect(operator(result, 'tree/subtreeLeap')).toMatchObject({ weight: 30, perDimension: false });
    expect(result.xml).toContain('<subtreeLeap size="1" weight="30">');
  });

  it('can be a multiple of the number of values of the parameters the operator moves', () => {
    const doc = project({ 'models.treePrior.module': 'treePrior.skygrid', 'models.treePrior.timeline': 'grid' });
    const before = generate(doc, registry);
    // the frequencies are four values; kappa is one, so its operator has no dimension to multiply by
    const frequencies = before.operators.find((o) => o.label.startsWith('deltaExchange')) as ResolvedOperator;
    expect(frequencies.dimension).toEqual({ size: 4 });
    expect(frequencies.perDimension).toBe(false);
    expect(before.operators.find((o) => o.label === 'scale(kappa)')?.dimension).toBeUndefined();
    const block = before.operators.find((o) => o.decl.element === 'gmrfGridBlockUpdateOperator') as ResolvedOperator;
    expect(block.dimension?.size).toBe(10);
    expect(String(block.dimension?.of)).toBe('population sizes');

    doc.operators[frequencies.key] = { perDimension: true };
    doc.operators[block.key] = { weight: 0.5, perDimension: true };
    const after = generate(doc, registry);
    expect(operator(after, frequencies.key).weight).toBe(4 * frequencies.weightGiven);
    expect(operator(after, block.key).weight).toBe(0.5 * (block.dimension?.size as number));
    // a multiple of nothing is not a multiple
    doc.operators['substitution/kappa.scale'] = { perDimension: true };
    expect(operator(generate(doc, registry), 'substitution/kappa.scale')).toMatchObject({ perDimension: false, weight: 1 });
  });
});

describe('the adaptation of an operator', () => {
  it('is on unless it is switched off, and then the file says so', () => {
    const doc = project();
    const before = generate(doc, registry);
    expect(operator(before, 'substitution/kappa.scale')).toMatchObject({ adapt: true, target: 0.234 });
    expect(operator(before, 'tree/fixedHeightSubtreePruneRegraft').adapt).toBeUndefined();
    expect(before.xml).toContain('<scaleOperator scaleFactor="0.75" weight="1">');

    doc.operators['substitution/kappa.scale'] = { adapt: false, tuning: 0.5 };
    expect(generate(doc, registry).xml).toContain('<scaleOperator scaleFactor="0.5" autoOptimize="false" weight="1">');
  });

  it('aims for a target acceptance rate where the operator takes one', () => {
    const doc = project();
    expect(operator(generate(doc, registry), 'tree/subtreeLeap').target).toBe(0.234);
    doc.operators['tree/subtreeLeap'] = { target: 0.4 };
    expect(generate(doc, registry).xml).toContain('<subtreeLeap size="1" targetAcceptance="0.4" weight="4">');
    // the target means nothing when adaptation is off
    doc.operators['tree/subtreeLeap'] = { target: 0.4, adapt: false };
    expect(generate(doc, registry).xml).toContain('<subtreeLeap size="1" autoOptimize="false" weight="4">');
    doc.operators['tree/subtreeLeap'] = { target: 1.5 };
    expect(errors(generate(doc, registry))).toEqual(['Subtree leap: the target acceptance rate must be between 0 and 1']);
  });
});

describe('the other options of an operator', () => {
  const hmc = (): AnalysisDocument => project({ 'models.treePrior.module': 'treePrior.skygrid', 'models.treePrior.timeline': 'grid', 'mcmc.operatorStrategy': 'hmc' });
  const KEY = 'treePrior/skygrid.hmc';
  const DEFAULT =
    '<hamiltonianMonteCarloOperator stepSize="0.01" nSteps="50" mode="vanilla" autoOptimize="true" gradientCheckCount="0" gradientCheckTolerance="0.1" preconditioning="none" preconditioningUpdateFrequency="100" weight="2">';

  it('are those of its XML, with its values as their defaults', () => {
    const result = generate(hmc(), registry);
    const o = operator(result, KEY);
    expect(o.options).toEqual({ nSteps: 50, preconditioningUpdateFrequency: 100, gradientCheckCount: 0, gradientCheckTolerance: 0.1 });
    expect(o.target).toBe(0.8);
    expect(o.optionsPrefix).toBe('module:treePrior.skygrid:operators.skygrid.hmc.');
    expect(result.xml).toContain(DEFAULT);
  });

  it('are written in place of the attributes of their names', () => {
    const doc = hmc();
    doc.operators[KEY] = { options: { nSteps: 20, gradientCheckCount: 5 }, target: 0.65, adapt: true };
    expect(generate(doc, registry).xml).toContain(
      '<hamiltonianMonteCarloOperator stepSize="0.01" nSteps="20" mode="vanilla" autoOptimize="true" gradientCheckCount="5" gradientCheckTolerance="0.1" preconditioning="none" preconditioningUpdateFrequency="100" targetAcceptanceProbability="0.65" weight="2">',
    );
    doc.operators[KEY] = { adapt: false };
    expect(generate(doc, registry).xml).toContain(DEFAULT.replace('autoOptimize="true"', 'autoOptimize="false"'));
  });

  it('are checked', () => {
    const doc = hmc();
    doc.operators[KEY] = { options: { nSteps: 0 } };
    expect(errors(generate(doc, registry))).toEqual(['HMC(skygrid.logPopSize, skygrid.precision): Number of steps must be at least 1']);
  });
});
