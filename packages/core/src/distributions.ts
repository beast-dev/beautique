import type { PriorSpec } from './module-api';
import { priorParam, validatePrior } from './priors';

/**
 * The probability distributions behind the priors: their densities, cumulative
 * probabilities and quantiles, for drawing a prior and listing its mean, median
 * and quantiles. Nothing here is used to write the BEAST file.
 */

/** A continuous distribution of one number. */
export interface Distribution {
  /** The least and greatest values that have any density; infinite when there is no limit. */
  lower: number;
  upper: number;
  pdf(x: number): number;
  /** The probability of a value of `x` or less. */
  cdf(x: number): number;
  /** The value that a proportion `p` of the distribution lies below. */
  quantile(p: number): number;
  mean: number;
}

// ---- special functions --------------------------------------------------------

const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

/** The logarithm of the gamma function, for `x` greater than zero. */
export function logGamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  const z = x - 1;
  let sum = LANCZOS[0];
  for (let i = 1; i < LANCZOS.length; i++) sum += LANCZOS[i] / (z + i);
  const t = z + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum);
}

const TINY = 1e-300;
const EPSILON = 1e-15;

/** The regularised incomplete gamma function P(a, x): the cumulative probability of a gamma with shape `a` and scale 1. */
export function gammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  if (x === Infinity) return 1;
  return x < a + 1 ? gammaSeries(a, x) : 1 - gammaFraction(a, x);
}

/** Its complement, 1 - P(a, x), worked out directly so that it stays accurate when it is very small. */
export function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  if (x === Infinity) return 0;
  return x < a + 1 ? 1 - gammaSeries(a, x) : gammaFraction(a, x);
}

function gammaSeries(a: number, x: number): number {
  let term = 1 / a;
  let sum = term;
  for (let n = 1; n < 1000; n++) {
    term *= x / (a + n);
    sum += term;
    if (Math.abs(term) < Math.abs(sum) * EPSILON) break;
  }
  return sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
}

/** Q(a, x) as a continued fraction (the modified Lentz method). */
function gammaFraction(a: number, x: number): number {
  let b = x + 1 - a;
  let c = 1 / TINY;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < EPSILON) break;
  }
  return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

/** The regularised incomplete beta function: the cumulative probability at `x` of a beta distribution. */
export function betaI(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x));
  return x < (a + 1) / (a + b + 2) ? (front * betaFraction(a, b, x)) / a : 1 - (front * betaFraction(b, a, 1 - x)) / b;
}

function betaFraction(a: number, b: number, x: number): number {
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m < 1000; m++) {
    const m2 = 2 * m;
    let an = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + an * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    an = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + an * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < EPSILON) break;
  }
  return h;
}

/** The cumulative probability of the standard normal distribution. */
export function normalCdf(z: number): number {
  const tail = 0.5 * gammaQ(0.5, (z * z) / 2);
  return z < 0 ? tail : 1 - tail;
}

function normalPdf(z: number): number {
  return Math.exp(-(z * z) / 2) / Math.sqrt(2 * Math.PI);
}

/** The quantile of the standard normal distribution (Acklam's approximation, then one step of refinement). */
export function normalQuantile(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p > 0.5) return -normalQuantile(1 - p);
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  let z: number;
  if (p < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(p));
    z = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else {
    const q = p - 0.5;
    const r = q * q;
    z = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  // one step of Halley's method against the accurate cumulative probability
  const error = normalCdf(z) - p;
  const u = error / normalPdf(z);
  return z - u / (1 + (z * u) / 2);
}

/** The value in `lower` to `upper` at which an increasing function reaches `target`, by bisection. */
function solve(f: (x: number) => number, target: number, lower: number, upper: number): number {
  let lo = lower;
  let hi = upper;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (f(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// ---- the distributions ---------------------------------------------------------

function normal(mean: number, stdev: number): Distribution {
  return {
    lower: -Infinity,
    upper: Infinity,
    pdf: (x) => normalPdf((x - mean) / stdev) / stdev,
    cdf: (x) => normalCdf((x - mean) / stdev),
    quantile: (p) => mean + stdev * normalQuantile(p),
    mean,
  };
}

/** The distribution of `offset` plus a number whose logarithm is normal with mean `mu` and standard deviation `sigma`. */
function logNormal(mu: number, sigma: number, offset: number): Distribution {
  return {
    lower: offset,
    upper: Infinity,
    pdf: (x) => (x > offset ? normalPdf((Math.log(x - offset) - mu) / sigma) / (sigma * (x - offset)) : 0),
    cdf: (x) => (x > offset ? normalCdf((Math.log(x - offset) - mu) / sigma) : 0),
    quantile: (p) => offset + Math.exp(mu + sigma * normalQuantile(p)),
    mean: offset + Math.exp(mu + (sigma * sigma) / 2),
  };
}

function gamma(shape: number, scale: number, offset: number): Distribution {
  const norm = -logGamma(shape) - shape * Math.log(scale);
  const cdf = (x: number): number => gammaP(shape, (x - offset) / scale);
  return {
    lower: offset,
    upper: Infinity,
    pdf: (x) => {
      const y = x - offset;
      if (y < 0) return 0;
      if (y === 0) return shape < 1 ? Infinity : shape === 1 ? 1 / scale : 0;
      return Math.exp(norm + (shape - 1) * Math.log(y) - y / scale);
    },
    cdf,
    quantile: (p) => {
      if (p <= 0) return offset;
      if (p >= 1) return Infinity;
      // With a small shape most of the probability is very close to zero, and the quantiles are many
      // orders of magnitude apart: the search is in the logarithm of the distance from the offset (in scales),
      // which finds a quantile of 1e-200 as exactly as one of 1. One that is smaller than the
      // smallest number there is, is the offset itself.
      const at = (logX: number): number => gammaP(shape, Math.exp(logX));
      // (a little above the smallest, whose logarithm does not come back as it exactly)
      const least = Math.log(Number.MIN_VALUE) + 1;
      if (at(least) >= p) return offset;
      let hi = shape;
      while (gammaP(shape, hi) < p) hi *= 2;
      return offset + scale * Math.exp(solve(at, p, least, Math.log(hi)));
    },
    mean: offset + shape * scale,
  };
}

function exponential(mean: number, offset: number): Distribution {
  return {
    lower: offset,
    upper: Infinity,
    pdf: (x) => (x >= offset ? Math.exp(-(x - offset) / mean) / mean : 0),
    cdf: (x) => (x >= offset ? -Math.expm1(-(x - offset) / mean) : 0),
    quantile: (p) => offset - mean * Math.log1p(-p),
    mean: offset + mean,
  };
}

function laplace(mean: number, scale: number): Distribution {
  return {
    lower: -Infinity,
    upper: Infinity,
    pdf: (x) => Math.exp(-Math.abs(x - mean) / scale) / (2 * scale),
    cdf: (x) => (x < mean ? 0.5 * Math.exp((x - mean) / scale) : 1 - 0.5 * Math.exp(-(x - mean) / scale)),
    quantile: (p) => (p < 0.5 ? mean + scale * Math.log(2 * p) : mean - scale * Math.log(2 * (1 - p))),
    mean,
  };
}

function uniform(lower: number, upper: number): Distribution {
  return {
    lower,
    upper,
    pdf: (x) => (x >= lower && x <= upper ? 1 / (upper - lower) : 0),
    cdf: (x) => Math.min(1, Math.max(0, (x - lower) / (upper - lower))),
    quantile: (p) => lower + p * (upper - lower),
    mean: (lower + upper) / 2,
  };
}

/** A beta distribution stretched to run from zero to `total`. */
function beta(a: number, b: number, total: number): Distribution {
  const norm = logGamma(a + b) - logGamma(a) - logGamma(b);
  const cdf = (x: number): number => betaI(a, b, x / total);
  return {
    lower: 0,
    upper: total,
    pdf: (x) => {
      const y = x / total;
      if (y < 0 || y > 1) return 0;
      if (y === 0) return a < 1 ? Infinity : a === 1 ? b / total : 0;
      if (y === 1) return b < 1 ? Infinity : b === 1 ? a / total : 0;
      return Math.exp(norm + (a - 1) * Math.log(y) + (b - 1) * Math.log1p(-y)) / total;
    },
    cdf,
    quantile: (p) => (p <= 0 ? 0 : p >= 1 ? total : solve(cdf, p, 0, total)),
    mean: (total * a) / (a + b),
  };
}

/**
 * The distribution of a prior, for the priors that have one that can be drawn.
 * A Dirichlet prior is on several numbers at once: what is given is the
 * distribution of each of them alone, which needs their number, `dimension`.
 * Undefined for a prior that is not valid, that is not a proper distribution
 * (1/x) or that depends on the tree (the CTMC rate reference prior).
 */
export function priorDistribution(prior: PriorSpec, dimension = 1): Distribution | undefined {
  if (validatePrior(prior)) return undefined;
  const value = (name: string): number => priorParam(prior, name);
  switch (prior.type) {
    case 'logNormal':
      return logNormal(value('mu'), value('sigma'), value('offset'));
    case 'normal':
      return normal(value('mean'), value('stdev'));
    case 'gamma':
      return gamma(value('shape'), value('scale'), value('offset'));
    case 'exponential':
      return exponential(value('mean'), value('offset'));
    case 'laplace':
      return laplace(value('mean'), value('scale'));
    case 'uniform':
      return uniform(value('lower'), value('upper'));
    case 'dirichlet':
      return dimension >= 2 ? beta(value('alpha'), (dimension - 1) * value('alpha'), value('sumsTo')) : undefined;
    default:
      return undefined;
  }
}

/**
 * A distribution kept to the values from `lower` to `upper`, as a prior is by
 * the bounds of its parameter. Undefined when it has nothing between them.
 */
export function truncate(d: Distribution, lower = -Infinity, upper = Infinity): (Distribution & { inside: number }) | undefined {
  const lo = Math.max(lower, d.lower);
  const hi = Math.min(upper, d.upper);
  if (!(lo < hi)) return undefined;
  const below = lo > d.lower ? d.cdf(lo) : 0;
  const inside = (hi < d.upper ? d.cdf(hi) : 1) - below;
  if (!(inside > 0)) return undefined;
  if (inside > 1 - 1e-9) return { ...d, lower: lo, upper: hi, inside: 1 };
  const quantile = (p: number): number => (p <= 0 ? lo : p >= 1 ? hi : Math.min(hi, Math.max(lo, d.quantile(below + p * inside))));
  // the mean, as the integral of the quantiles; the points are close together at both ends, where the quantiles change fastest
  const STEPS = 1000;
  let mean = 0;
  for (let i = 0; i < STEPS; i++) {
    const angle = (Math.PI * (i + 0.5)) / STEPS;
    mean += quantile((1 - Math.cos(angle)) / 2) * Math.sin(angle);
  }
  mean *= Math.PI / (2 * STEPS);
  return {
    lower: lo,
    upper: hi,
    pdf: (x) => (x >= lo && x <= hi ? d.pdf(x) / inside : 0),
    cdf: (x) => Math.min(1, Math.max(0, (d.cdf(x) - below) / inside)),
    quantile,
    mean,
    inside,
  };
}

/** The proportions at which the quantiles of a prior are listed. */
export const PRIOR_QUANTILES = [0.025, 0.05, 0.25, 0.5, 0.75, 0.95, 0.975];

export interface PriorSummary {
  /** The distribution, kept to the bounds of the parameter. */
  distribution: Distribution;
  mean: number;
  median: number;
  /** The quantiles at the proportions of `PRIOR_QUANTILES`. */
  quantiles: { p: number; value: number }[];
  /** Whether the bounds of the parameter cut some of the prior off, so that what is described is what is left. */
  truncated: boolean;
  /** Set for a prior on several numbers at once: their number. What is described is the distribution of each alone. */
  dimension?: number;
  /** A range of values that shows the shape of the distribution: most of it, and the bounds if they are near. */
  range: [number, number];
}

/**
 * The mean, median and quantiles of a prior as it applies to a parameter with
 * the given bounds. Undefined when the prior has no distribution to describe
 * (see `priorDistribution`) or none of it is within the bounds.
 */
export function summarisePrior(prior: PriorSpec, bounds: { lower?: number; upper?: number; dimension?: number } = {}): PriorSummary | undefined {
  const whole = priorDistribution(prior, bounds.dimension);
  if (!whole) return undefined;
  const distribution = truncate(whole, bounds.lower, bounds.upper);
  if (!distribution) return undefined;
  const quantiles = PRIOR_QUANTILES.map((p) => ({ p, value: distribution.quantile(p) }));
  const low = quantiles[0].value;
  const high = quantiles[quantiles.length - 1].value;
  const span = high - low;
  const edge = (bound: number, quantile: number, outwards: number): number =>
    Number.isFinite(bound) && Math.abs(quantile - bound) < 0.35 * span ? bound + outwards * 0.04 * span : quantile + outwards * 0.3 * span;
  return {
    distribution,
    mean: distribution.mean,
    median: distribution.quantile(0.5),
    quantiles,
    truncated: distribution.inside < 1,
    dimension: prior.type === 'dirichlet' ? bounds.dimension : undefined,
    range: [edge(distribution.lower, low, -1), edge(distribution.upper, high, 1)],
  };
}
