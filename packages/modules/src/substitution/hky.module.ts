import { defineModule } from '@beautique/core';
import { frequencyModel, frequencyOperators, frequencyOptions, frequencyParameter } from './frequencies';

export default defineModule({
  apiVersion: 1,
  id: 'substitution.hky',
  slot: 'substitution',
  label: 'HKY',
  description: 'Two substitution rates: transitions and transversions, with unequal base frequencies.',
  references: [
    {
      text: 'Hasegawa M, Kishino H, Yano T (1985) Dating of the human-ape splitting by a molecular clock of mitochondrial DNA. J Mol Evol 22:160–174.',
      doi: '10.1007/BF02101694',
    },
  ],
  options: { ...frequencyOptions },
  parameters: (ctx) => [
    {
      name: 'kappa',
      description: 'HKY transition-transversion rate ratio',
      value: 2,
      lower: 0,
      prior: { type: 'logNormal', mu: 1, sigma: 1.25 },
    },
    frequencyParameter(ctx),
  ],
  operators: (ctx) => [
    {
      key: 'kappa.scale',
      element: 'scaleOperator',
      tuning: { name: 'scaleFactor', value: 0.75 },
      weight: 1,
      children: [ctx.paramRef('kappa')],
    },
    ...frequencyOperators(ctx),
  ],
  refs: (ctx) => ({ substitutionModel: ctx.xml.ref('HKYModel', ctx.id('hky')) }),
  generate: (ctx) => {
    const { el, comment } = ctx.xml;
    return {
      substitutionModel: [
        comment('The HKY substitution model (Hasegawa, Kishino & Yano, 1985)'),
        el('HKYModel', { id: ctx.id('hky') }, [frequencyModel(ctx), el('kappa', {}, [ctx.param('kappa')])]),
      ],
    };
  },
});
