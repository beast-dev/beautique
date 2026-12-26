import type { ModuleContext, OperatorDecl, OptionsSchema, ParameterDecl } from '@beautique/core';

/** The "estimate or fix the overall rate" options shared by the clock models. */
export const rateOptions: OptionsSchema = {
  rateMode: {
    type: 'choice',
    label: 'Clock rate',
    help: 'The overall rate of evolution, in substitutions per site per year. It can be estimated when the tips are dated. Fixed, it is held at a value given here.',
    // estimated when the tips are dated, which is what tells the rate; fixed (at 1, unless set) when they are not
    default: 'estimate',
    undatedDefault: 'fixed',
    choices: [
      { value: 'estimate', label: 'Estimate' },
      { value: 'fixed', label: 'Fixed' },
    ],
  },
  fixedRate: {
    type: 'real',
    label: 'Fixed rate',
    help: 'With a rate of 1 the branches of the tree are in substitutions per site. With a rate known from elsewhere they are in years.',
    default: 1,
    min: 0,
    exclusiveMin: true,
    units: 'substitutions per site per year',
    visibleWhen: { field: 'rateMode', equals: 'fixed' },
  },
};

/** The rate is estimated when asked for, which by default it is when the tips are dated. */
export function rateEstimated(ctx: ModuleContext): boolean {
  return ctx.options.rateMode === 'estimate';
}

/** The declaration of the overall rate parameter under the given name. */
export function rateParameter(ctx: ModuleContext, name: string, description: string): ParameterDecl {
  const estimate = rateEstimated(ctx);
  const fixed = ctx.options.rateMode === 'fixed' ? (ctx.options.fixedRate as number) : 1;
  return {
    name,
    description,
    value: estimate ? 0.001 : fixed,
    lower: 0,
    prior: estimate ? { type: 'ctmcScale' } : undefined,
    screen: estimate,
  };
}

/**
 * Operators on the overall rate: a scale move, and one that trades rates against
 * tree height. `alsoDown` names further rate parameters that move with the rate.
 */
export function rateOperators(ctx: ModuleContext, name: string, alsoDown: string[] = []): OperatorDecl[] {
  if (!rateEstimated(ctx)) return [];
  const { el } = ctx.xml;
  const down = [name, ...alsoDown];
  return [
    {
      key: `${name}.scale`,
      element: 'scaleOperator',
      tuning: { name: 'scaleFactor', value: 0.75 },
      weight: 3,
      children: [ctx.paramRef(name)],
    },
    {
      key: `${name}.upDown`,
      label: `upDown(node heights / ${down.map((d) => ctx.id(d)).join(', ')})`,
      element: 'upDownOperator',
      tuning: { name: 'scaleFactor', value: 0.75 },
      weight: 3,
      children: [
        el('up', {}, [ctx.ref('allInternalNodeHeights')]),
        el('down', {}, down.map((d) => ctx.paramRef(d))),
      ],
    },
  ];
}
