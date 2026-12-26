import { defineModule } from '@beautique/core';

export default defineModule({
  apiVersion: 1,
  id: 'siteHeterogeneity.gamma',
  slot: 'siteHeterogeneity',
  label: 'Gamma',
  description: 'Rates vary among sites following a discretised gamma distribution.',
  references: [
    {
      text: 'Yang Z (1994) Maximum likelihood phylogenetic estimation from DNA sequences with variable rates over sites: approximate methods. J Mol Evol 39:306–314.',
      doi: '10.1007/BF00160154',
    },
  ],
  options: {
    categories: {
      type: 'integer',
      label: 'Number of rate categories',
      help: 'How many categories the gamma distribution is approximated by. More follow the distribution more closely, and the likelihood takes longer to compute in proportion.',
      default: 4,
      min: 2,
      max: 32,
    },
  },
  parameters: () => [
    {
      name: 'alpha',
      description: 'Shape of the gamma distribution of rates among sites',
      value: 0.5,
      lower: 0,
      prior: { type: 'exponential', mean: 0.5 },
    },
  ],
  operators: (ctx) => [
    {
      key: 'alpha.scale',
      element: 'scaleOperator',
      tuning: { name: 'scaleFactor', value: 0.75 },
      weight: 1,
      children: [ctx.paramRef('alpha')],
    },
  ],
  generate: (ctx) => ({
    siteModel: [ctx.xml.el('gammaShape', { gammaCategories: ctx.options.categories as number }, [ctx.param('alpha')])],
  }),
});
