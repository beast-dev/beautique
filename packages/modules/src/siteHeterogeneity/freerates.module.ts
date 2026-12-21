import { defineModule, type ModuleContext } from '@beautique/core';

const categories = (ctx: ModuleContext): number => ctx.options.categories as number;

export default defineModule({
  apiVersion: 1,
  id: 'siteHeterogeneity.freerates',
  slot: 'siteHeterogeneity',
  label: 'Free rates',
  description:
    'Rates vary among sites in a number of categories, each with a rate and a proportion of the sites that are estimated, with no distribution assumed for them. The rates average to 1 over the sites.',
  references: [
    {
      text: 'Yang Z (1995) A space-time process model for the evolution of DNA sequences. Genetics 139:993–1005.',
      doi: '10.1093/genetics/139.2.993',
    },
    {
      text: 'Soubrier J, Steel M, Lee MSY, Der Sarkissian C, Guindon S, Ho SYW, Cooper A (2012) The influence of rate heterogeneity among sites on the time dependence of molecular rates. Mol Biol Evol 29:3345–3358.',
      doi: '10.1093/molbev/mss140',
    },
  ],
  minBeast: '10.7.0',
  options: {
    categories: {
      type: 'integer',
      label: 'Number of rate categories',
      help: 'Each category has a rate and a proportion of the sites to estimate, and the likelihood takes longer to compute in proportion to their number.',
      default: 4,
      min: 2,
      max: 32,
    },
  },
  parameters: (ctx) => {
    const k = categories(ctx);
    return [
      {
        name: 'freeRates.rates',
        description: ctx.msg('rates', 'Relative rate of each of the {k} rate categories (their average over the sites is 1)', { k }),
        // evenly spread about 1, so that with equal weights their mean is 1: 0.25, 0.75, 1.25, 1.75 for four
        value: Array.from({ length: k }, (_, i) => Number(((2 * i + 1) / k).toPrecision(10))),
        lower: 0,
        prior: { type: 'exponential', mean: 1 },
      },
      {
        name: 'freeRates.weights',
        description: ctx.msg('weights', 'Proportion of sites in each of the {k} rate categories', { k }),
        value: Array.from({ length: k }, () => 1 / k),
        lower: 0,
        upper: 1,
        prior: { type: 'dirichlet', alpha: 1, sumsTo: 1 },
      },
    ];
  },
  // The rates and the weights are tied: the weights sum to 1 and the weighted mean of the rates is 1.
  // These two operators move them in ways that keep both true, which the general operators do not.
  operators: (ctx) => {
    const { el } = ctx.xml;
    const both = () => [el('weights', {}, [ctx.paramRef('freeRates.weights')]), el('rates', {}, [ctx.paramRef('freeRates.rates')])];
    return [
      {
        key: 'freeRates.weights.deltaExchange',
        label: `freeRateDeltaExchange(${ctx.id('freeRates.weights')})`,
        element: 'freeRateDeltaExchange',
        tuning: { name: 'delta', value: 0.5 },
        weight: 2,
        children: both(),
      },
      {
        key: 'freeRates.rates.upDown',
        label: `freeRateUpDown(${ctx.id('freeRates.rates')})`,
        element: 'freeRateUpDownOperator',
        tuning: { name: 'scaleFactor', value: 0.75 },
        weight: 2,
        children: both(),
      },
    ];
  },
  // not a child of <siteModel>: a site model element of its own
  siteModel: (ctx) => ({ element: 'freeRateSiteRateModel', attrs: { categories: categories(ctx) } }),
  generate: (ctx) => {
    const { el } = ctx.xml;
    return {
      siteModel: [
        el('rates', {}, [ctx.param('freeRates.rates')]),
        el('weights', {}, [ctx.param('freeRates.weights')]),
      ],
    };
  },
});
