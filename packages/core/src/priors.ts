import { msg, type Msg } from './i18n';
import type { ParameterDecl, PriorSpec } from './module-api';
import { el, type XmlElement } from './xml';

export type PriorType = PriorSpec['type'];

interface PriorParam {
  name: string;
  default: number;
  /** Must be greater than zero. */
  positive?: boolean;
}

/** The prior distributions on offer, with their parameters. Drives the prior editor and validation. */
export const PRIOR_TYPES: Record<PriorType, { label: string; params: PriorParam[] }> = {
  logNormal: {
    label: 'Lognormal',
    params: [
      { name: 'mu', default: 1 },
      { name: 'sigma', default: 1, positive: true },
      { name: 'offset', default: 0 },
    ],
  },
  normal: {
    label: 'Normal',
    params: [
      { name: 'mean', default: 0 },
      { name: 'stdev', default: 1, positive: true },
    ],
  },
  gamma: {
    label: 'Gamma',
    params: [
      { name: 'shape', default: 1, positive: true },
      { name: 'scale', default: 1, positive: true },
      { name: 'offset', default: 0 },
    ],
  },
  exponential: {
    label: 'Exponential',
    params: [
      { name: 'mean', default: 1, positive: true },
      { name: 'offset', default: 0 },
    ],
  },
  laplace: {
    label: 'Laplace',
    params: [
      { name: 'mean', default: 0 },
      { name: 'scale', default: 1, positive: true },
    ],
  },
  uniform: {
    label: 'Uniform',
    params: [
      { name: 'lower', default: 0 },
      { name: 'upper', default: 1 },
    ],
  },
  dirichlet: {
    label: 'Dirichlet',
    params: [
      { name: 'alpha', default: 1, positive: true },
      { name: 'sumsTo', default: 1, positive: true },
    ],
  },
  ctmcScale: { label: 'CTMC rate reference', params: [] },
  oneOnX: { label: '1/x', params: [] },
};

/** The number of values a parameter has. */
export function parameterDimension(decl: ParameterDecl): number {
  return decl.dimension ?? (Array.isArray(decl.value) ? decl.value.length : 1);
}

/**
 * The kinds of prior that suit a parameter, in the order of `PRIOR_TYPES`: those
 * its module lists or, when it lists none, those that fit its bounds. The
 * default is always among them, and so is `current`, the kind it has now.
 *
 * Without a list, a parameter whose default is a Dirichlet prior (values with a
 * fixed sum) is offered that or a uniform prior; any other is offered every
 * prior on one number that has some density within its bounds. The CTMC rate
 * reference prior is only for rates, so it is offered only where it is the default.
 */
export function suitablePriors(decl: ParameterDecl, current?: PriorType): PriorType[] {
  const suitable = new Set<PriorType>(decl.priors);
  if (!decl.priors) {
    if (decl.prior?.type === 'dirichlet') suitable.add('uniform');
    else {
      for (const type of ['normal', 'laplace', 'uniform'] as const) suitable.add(type);
      if ((decl.upper ?? Infinity) > 0) for (const type of ['logNormal', 'gamma', 'exponential'] as const) suitable.add(type);
      if ((decl.lower ?? -Infinity) >= 0) suitable.add('oneOnX');
    }
  }
  if (decl.prior) suitable.add(decl.prior.type);
  if (current) suitable.add(current);
  return (Object.keys(PRIOR_TYPES) as PriorType[]).filter((type) => suitable.has(type));
}

/** A prior of the given type with default parameter values. */
export function defaultPrior(type: PriorType): PriorSpec {
  const prior: Record<string, unknown> = { type };
  for (const param of PRIOR_TYPES[type].params) prior[param.name] = param.default;
  return prior as PriorSpec;
}

/** The value of a prior's parameter, with the default for optional ones that are not set. */
export function priorParam(prior: PriorSpec, name: string): number {
  const value = (prior as Record<string, unknown>)[name];
  if (typeof value === 'number') return value;
  return PRIOR_TYPES[prior.type].params.find((p) => p.name === name)?.default ?? Number.NaN;
}

/** The name of a kind of prior. */
export function priorLabel(type: PriorType): Msg {
  return msg(`prior.${type}`);
}

/** Returns a message when the prior's parameters are not valid, otherwise null. */
export function validatePrior(prior: PriorSpec): Msg | null {
  const info = PRIOR_TYPES[prior.type];
  if (!info) return msg('prior.unknown', { type: String(prior.type) });
  for (const param of info.params) {
    const value = priorParam(prior, param.name);
    if (!Number.isFinite(value)) return msg('prior.number', { prior: priorLabel(prior.type), param: param.name });
    if (param.positive && value <= 0) return msg('prior.positive', { prior: priorLabel(prior.type), param: param.name });
  }
  if (prior.type === 'uniform' && prior.lower >= prior.upper) return msg('prior.uniformOrder');
  return null;
}

/**
 * A short description such as "Lognormal(mu=1, sigma=1.25)". The names of the
 * parameters are those of the BEAST file; `name` gives the name of the kind of
 * prior, in another language when a translator is passed.
 */
export function describePrior(prior: PriorSpec, name: (label: Msg) => string = String): string {
  const info = PRIOR_TYPES[prior.type];
  const shown = info.params
    .filter((p) => !(p.name === 'offset' && priorParam(prior, 'offset') === 0))
    .map((p) => `${p.name}=${priorParam(prior, p.name)}`);
  const label = name(priorLabel(prior.type));
  return shown.length > 0 ? `${label}(${shown.join(', ')})` : label;
}

const PRIOR_ELEMENTS: Record<PriorType, string> = {
  logNormal: 'logNormalPrior',
  normal: 'normalPrior',
  gamma: 'gammaPrior',
  exponential: 'exponentialPrior',
  laplace: 'laplacePrior',
  uniform: 'uniformPrior',
  dirichlet: 'dirichletPrior',
  ctmcScale: 'ctmcScalePrior',
  oneOnX: 'oneOnXPrior',
};

/** The name of the XML element that `priorElement` writes for a prior. */
export function priorElementName(prior: PriorSpec): string {
  return PRIOR_ELEMENTS[prior.type];
}

/** The prior's XML element around a reference to its parameter. */
export function priorElement(prior: PriorSpec, parameter: XmlElement, treeModel: () => XmlElement): XmlElement {
  const value = (name: string): number => priorParam(prior, name);
  switch (prior.type) {
    case 'logNormal':
      return el('logNormalPrior', { mu: value('mu'), sigma: value('sigma'), offset: value('offset') }, [parameter]);
    case 'normal':
      return el('normalPrior', { mean: value('mean'), stdev: value('stdev') }, [parameter]);
    case 'gamma':
      return el('gammaPrior', { shape: value('shape'), scale: value('scale'), offset: value('offset') }, [parameter]);
    case 'exponential':
      return el('exponentialPrior', { mean: value('mean'), offset: value('offset') }, [parameter]);
    case 'laplace':
      return el('laplacePrior', { mean: value('mean'), scale: value('scale') }, [parameter]);
    case 'uniform':
      return el('uniformPrior', { lower: value('lower'), upper: value('upper') }, [parameter]);
    case 'dirichlet':
      return el('dirichletPrior', { alpha: value('alpha'), sumsTo: value('sumsTo') }, [parameter]);
    case 'ctmcScale':
      return el('ctmcScalePrior', {}, [el('ctmcScale', {}, [parameter]), treeModel()]);
    case 'oneOnX':
      return el('oneOnXPrior', {}, [parameter]);
  }
}

/**
 * The prior that an XML element is: what `priorElement` would have been given to write it. Null for an
 * element that is not one of the priors there are, or that lacks a value a prior needs. A value the
 * element leaves out that the prior can do without (an offset) is left out of the prior too.
 */
export function priorFromElement(element: XmlElement): PriorSpec | null {
  const type = (Object.keys(PRIOR_ELEMENTS) as PriorType[]).find((name) => PRIOR_ELEMENTS[name] === element.name);
  if (!type) return null;
  const prior: Record<string, unknown> = { type };
  for (const param of PRIOR_TYPES[type].params) {
    const written = element.attrs[param.name];
    const value = written === null || written === undefined || String(written).trim() === '' ? Number.NaN : Number(written);
    if (Number.isFinite(value)) prior[param.name] = value;
    else if (param.name !== 'offset') return null;
  }
  return prior as PriorSpec;
}

/** Whether two priors are the same distribution: the same kind, with the same values (an offset left out is 0). */
export function samePrior(a: PriorSpec, b: PriorSpec): boolean {
  return a.type === b.type && PRIOR_TYPES[a.type].params.every((param) => priorParam(a, param.name) === priorParam(b, param.name));
}

