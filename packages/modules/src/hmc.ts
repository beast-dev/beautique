import type { AttrValue, ModuleContext, OperatorDecl, OptionsSchema, XmlChild } from '@beautique/core';

/**
 * The settings of a Hamiltonian Monte Carlo operator that can be changed in the Operators step,
 * by the name of the attribute. An operator has those of them that its XML gives a value.
 */
const HMC_OPTIONS: OptionsSchema = {
  nSteps: {
    type: 'integer',
    label: 'Number of steps',
    help: 'The number of leapfrog steps in each proposal. More steps move further, and take longer.',
    default: 10,
    min: 1,
  },
  preconditioningUpdateFrequency: {
    type: 'integer',
    label: 'Preconditioning update frequency',
    help: 'How often, in uses of the operator, the scaling of the parameters is worked out again. Zero for never.',
    default: 0,
    min: 0,
  },
  preconditioningDelay: {
    type: 'integer',
    label: 'Preconditioning delay',
    help: 'The number of uses of the operator before the scaling of the parameters is first worked out.',
    default: 0,
    min: 0,
  },
  gradientCheckCount: {
    type: 'integer',
    label: 'Gradient checks',
    help: 'The number of proposals at the start of the chain for which the gradient is checked against a numerical one. Zero for none.',
    default: 0,
    min: 0,
  },
  gradientCheckTolerance: {
    type: 'real',
    label: 'Gradient check tolerance',
    help: 'How far the gradient may be from the numerical one before the check fails.',
    default: 0.001,
    min: 0,
    exclusiveMin: true,
  },
};

export interface HmcSpec {
  key: string;
  label: string;
  weight: number;
  nSteps: number;
  /** Initial step size; tuned as the chain runs. */
  stepSize?: number;
  /** Further attributes, such as preconditioning. */
  attrs?: Record<string, AttrValue>;
  /** The gradient, the parameter, and any transform or preconditioner, in that order. */
  children: XmlChild[];
}

/** True when the analysis asks for gradient-based (Hamiltonian Monte Carlo) operators where a model has them. */
export function useHmc(ctx: ModuleContext): boolean {
  return ctx.operatorStrategy === 'hmc';
}

/** A Hamiltonian Monte Carlo operator. */
export function hmcOperator(spec: HmcSpec): OperatorDecl {
  const attrs: Record<string, AttrValue> = { nSteps: spec.nSteps, mode: 'vanilla', autoOptimize: true, gradientCheckCount: 0, ...spec.attrs };
  // the settings that this operator's XML has, with the values it gives them as their defaults
  const options: OptionsSchema = {};
  for (const [name, field] of Object.entries(HMC_OPTIONS)) {
    if (typeof attrs[name] === 'number') options[name] = { ...field, default: attrs[name] } as OptionsSchema[string];
  }
  return {
    key: spec.key,
    label: spec.label,
    element: 'hamiltonianMonteCarloOperator',
    tuning: { name: 'stepSize', value: spec.stepSize ?? 0.01, target: { name: 'targetAcceptanceProbability', value: 0.8 } },
    options,
    attrs,
    weight: spec.weight,
    children: spec.children,
  };
}
