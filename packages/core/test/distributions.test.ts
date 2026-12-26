import { describe, expect, it } from 'vitest';
import {
  betaI,
  gammaP,
  logGamma,
  normalCdf,
  normalQuantile,
  priorDistribution,
  suitablePriors,
  summarisePrior,
  type PriorSpec,
} from '../src/index';

const quantile = (prior: PriorSpec, p: number, dimension?: number): number => priorDistribution(prior, dimension)!.quantile(p);

describe('special functions', () => {
  it('match known values', () => {
    expect(logGamma(5)).toBeCloseTo(Math.log(24), 12);
    expect(logGamma(0.5)).toBeCloseTo(Math.log(Math.sqrt(Math.PI)), 12);
    expect(normalCdf(1.959963984540054)).toBeCloseTo(0.975, 12);
    expect(normalCdf(-6)).toBeCloseTo(9.865876450377e-10, 18);
    expect(normalQuantile(0.975)).toBeCloseTo(1.959963984540054, 10);
    expect(normalQuantile(0.5)).toBeCloseTo(0, 12);
    expect(normalQuantile(1e-6)).toBeCloseTo(-4.753424308822899, 9);
    expect(gammaP(1, 2)).toBeCloseTo(1 - Math.exp(-2), 12);
    expect(gammaP(3, 2.5)).toBeCloseTo(0.4561868841166703, 12);
    expect(betaI(2, 3, 0.4)).toBeCloseTo(0.5248, 12);
    expect(betaI(0.5, 0.5, 0.5)).toBeCloseTo(0.5, 12);
  });
});

describe('the distributions of priors', () => {
  it('give quantiles and means', () => {
    expect(quantile({ type: 'logNormal', mu: 1, sigma: 1.25 }, 0.5)).toBeCloseTo(Math.E, 10);
    expect(quantile({ type: 'logNormal', mu: 1, sigma: 1.25, offset: 2 }, 0.975)).toBeCloseTo(2 + Math.exp(1 + 1.25 * 1.959963984540054), 8);
    expect(priorDistribution({ type: 'logNormal', mu: 0, sigma: 1 })!.mean).toBeCloseTo(Math.exp(0.5), 12);
    expect(quantile({ type: 'exponential', mean: 2 }, 0.5)).toBeCloseTo(2 * Math.LN2, 12);
    expect(quantile({ type: 'gamma', shape: 1, scale: 2 }, 0.5)).toBeCloseTo(2 * Math.LN2, 10);
    // chi-squared with 4 degrees of freedom
    expect(quantile({ type: 'gamma', shape: 2, scale: 2 }, 0.95)).toBeCloseTo(9.487729036781154, 8);
    // a very small shape: the quantiles are (p Γ(shape + 1))^(1/shape) × scale to a very good approximation,
    // hundreds of orders of magnitude apart, and those too small to be a number at all are zero
    const tiny = (p: number): number => quantile({ type: 'gamma', shape: 0.001, scale: 1000 }, p);
    const expected = (p: number): number => Math.exp(1000 * (Math.log(p) + logGamma(1.001)) + Math.log(1000));
    for (const p of [0.5, 0.75, 0.95, 0.975]) expect(tiny(p) / expected(p)).toBeCloseTo(1, 6);
    expect(tiny(0.5)).toBeLessThan(1e-290);
    expect(tiny(0.75)).toBeGreaterThan(1e-125);
    expect(tiny(0.75)).toBeLessThan(1e-120);
    expect(tiny(0.25)).toBe(0);
    expect(tiny(0.025)).toBe(0);
    expect(quantile({ type: 'laplace', mean: 1, scale: 2 }, 0.75)).toBeCloseTo(1 + 2 * Math.LN2, 12);
    expect(quantile({ type: 'uniform', lower: 2, upper: 6 }, 0.25)).toBe(3);
    // each of four values under a flat Dirichlet is Beta(1, 3)
    expect(quantile({ type: 'dirichlet', alpha: 1, sumsTo: 1 }, 0.5, 4)).toBeCloseTo(1 - 0.5 ** (1 / 3), 10);
    expect(priorDistribution({ type: 'dirichlet', alpha: 1, sumsTo: 3 }, 3)!.mean).toBeCloseTo(1, 12);
  });

  it('have cumulative probabilities that undo their quantiles, and densities that sum to them', () => {
    const priors: PriorSpec[] = [
      { type: 'logNormal', mu: 1, sigma: 1.25 },
      { type: 'normal', mean: -1, stdev: 3 },
      { type: 'gamma', shape: 0.5, scale: 2, offset: 1 },
      { type: 'gamma', shape: 20, scale: 0.1 },
      { type: 'exponential', mean: 0.3, offset: 1 },
      { type: 'laplace', mean: 0, scale: 1 },
      { type: 'uniform', lower: -1, upper: 1 },
      { type: 'dirichlet', alpha: 2, sumsTo: 1 },
    ];
    for (const prior of priors) {
      const d = priorDistribution(prior, 4)!;
      for (const p of [0.001, 0.025, 0.3, 0.5, 0.9, 0.999]) expect(d.cdf(d.quantile(p))).toBeCloseTo(p, 9);
      // the density between two quantiles, by the midpoint rule
      const [a, b] = [d.quantile(0.3), d.quantile(0.6)];
      let area = 0;
      for (let i = 0; i < 2000; i++) area += (d.pdf(a + ((i + 0.5) * (b - a)) / 2000) * (b - a)) / 2000;
      expect(area).toBeCloseTo(0.3, 6);
    }
  });

  it('are not given for priors without one', () => {
    expect(priorDistribution({ type: 'ctmcScale' })).toBeUndefined();
    expect(priorDistribution({ type: 'oneOnX' })).toBeUndefined();
    expect(priorDistribution({ type: 'normal', mean: 0, stdev: 0 })).toBeUndefined();
    expect(priorDistribution({ type: 'dirichlet', alpha: 1, sumsTo: 1 })).toBeUndefined();
  });
});

describe('summarisePrior', () => {
  it('lists the mean, median and quantiles', () => {
    const summary = summarisePrior({ type: 'normal', mean: 10, stdev: 2 })!;
    expect(summary.truncated).toBe(false);
    expect(summary.mean).toBe(10);
    expect(summary.median).toBeCloseTo(10, 10);
    expect(summary.quantiles.map((q) => q.p)).toEqual([0.025, 0.05, 0.25, 0.5, 0.75, 0.95, 0.975]);
    expect(summary.quantiles[0].value).toBeCloseTo(10 - 2 * 1.959963984540054, 8);
    expect(summary.range[0]).toBeLessThan(summary.quantiles[0].value);
    expect(summary.range[1]).toBeGreaterThan(summary.quantiles[6].value);
  });

  it('describes what the bounds of the parameter leave of the prior', () => {
    // a normal prior on a parameter that cannot be negative is a half-normal
    const half = summarisePrior({ type: 'normal', mean: 0, stdev: 1 }, { lower: 0 })!;
    expect(half.truncated).toBe(true);
    expect(half.mean).toBeCloseTo(Math.sqrt(2 / Math.PI), 5);
    expect(half.median).toBeCloseTo(0.6744897501960817, 8);
    expect(half.distribution.pdf(-0.1)).toBe(0);
    expect(half.distribution.pdf(0)).toBeCloseTo(2 / Math.sqrt(2 * Math.PI), 10);
    expect(half.distribution.cdf(half.median)).toBeCloseTo(0.5, 10);
    // the axis starts just before the bound
    expect(half.range[0]).toBeLessThan(0);
    expect(half.range[0]).toBeGreaterThan(-0.2);

    const within = summarisePrior({ type: 'logNormal', mu: 1, sigma: 1.25 }, { lower: 0 })!;
    expect(within.truncated).toBe(false);
    expect(within.mean).toBeCloseTo(Math.exp(1 + 1.25 ** 2 / 2), 10);

    const capped = summarisePrior({ type: 'exponential', mean: 1 }, { lower: 0, upper: 1 })!;
    expect(capped.mean).toBeCloseTo((1 - 2 / Math.E) / (1 - 1 / Math.E), 5);
    expect(capped.quantiles[6].value).toBeLessThan(1);

    expect(summarisePrior({ type: 'uniform', lower: -2, upper: -1 }, { lower: 0 })).toBeUndefined();
  });

  it('describes each value of a Dirichlet prior alone', () => {
    const summary = summarisePrior({ type: 'dirichlet', alpha: 1, sumsTo: 1 }, { lower: 0, upper: 1, dimension: 4 })!;
    expect(summary.dimension).toBe(4);
    expect(summary.mean).toBeCloseTo(0.25, 12);
    expect(summary.range).toEqual([expect.any(Number), expect.any(Number)]);
  });
});

describe('suitablePriors', () => {
  it('offers the priors that fit the bounds of the parameter', () => {
    expect(suitablePriors({ name: 'kappa', lower: 0, prior: { type: 'logNormal', mu: 1, sigma: 1.25 } })).toEqual([
      'logNormal',
      'normal',
      'gamma',
      'exponential',
      'laplace',
      'uniform',
      'oneOnX',
    ]);
    expect(suitablePriors({ name: 'x', prior: { type: 'normal', mean: 0, stdev: 1 } })).not.toContain('oneOnX');
    expect(suitablePriors({ name: 'x', upper: 0, prior: { type: 'normal', mean: 0, stdev: 1 } })).toEqual(['normal', 'laplace', 'uniform']);
  });

  it('offers the special priors only where they are the default, or already chosen', () => {
    expect(suitablePriors({ name: 'frequencies', dimension: 4, lower: 0, upper: 1, prior: { type: 'dirichlet', alpha: 1, sumsTo: 1 } })).toEqual(['uniform', 'dirichlet']);
    expect(suitablePriors({ name: 'rate', lower: 0, prior: { type: 'ctmcScale' } })).toContain('ctmcScale');
    expect(suitablePriors({ name: 'kappa', lower: 0, prior: { type: 'gamma', shape: 1, scale: 1 } }, 'dirichlet')).toContain('dirichlet');
  });

  it('follows the list of a module that gives one', () => {
    expect(suitablePriors({ name: 'x', priors: ['exponential', 'gamma'], prior: { type: 'logNormal', mu: 0, sigma: 1 } })).toEqual(['logNormal', 'gamma', 'exponential']);
  });
});
