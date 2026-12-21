import { defineModule, type ModuleContext } from '@beautique/core';
import { doublingTime, doublingTimeOptions } from './doubling-time';
import { startingRootHeight } from './origin';

/**
 * The chain starts from a population that changes little over the tree: half its size at the root of the
 * starting tree (t50 is the height the tree starts at), with the growth rate for which exp(rate × t50) is 3.
 * BEAST needs that to be more than 2 for the population to be logistic, and a population that is far
 * smaller near the root than at the tips makes the likelihood of the starting tree too small to compute.
 */
const startingT50 = (ctx: ModuleContext): number => Number(startingRootHeight(ctx).toPrecision(3));
const startingRate = (ctx: ModuleContext): number => Number((Math.log(3) / startingT50(ctx)).toPrecision(3));

export default defineModule({
  apiVersion: 1,
  id: 'treePrior.logistic',
  slot: 'treePrior',
  order: 3,
  label: 'Coalescent: logistic growth',
  description:
    'A coalescent tree prior with a population that grew logistically: exponentially at first, then more slowly as it approached its size at the most recent sample. t50 is the time before the most recent sample at which the population was half that size.',
  references: [
    {
      text: 'Pybus OG, Rambaut A (2002) GENIE: estimating demographic history from molecular phylogenies. Bioinformatics 18:1404–1405.',
      doi: '10.1093/bioinformatics/18.10.1404',
    },
  ],
  options: { ...doublingTimeOptions },
  parameters: (ctx) => [
    {
      name: 'logistic.popSize',
      description: 'Effective population size at the time of the most recent sample',
      value: 1,
      lower: 0,
      prior: { type: 'gamma', shape: 0.001, scale: 1000 },
    },
    {
      name: 'logistic.growthRate',
      description: 'Logistic growth rate per year',
      value: startingRate(ctx),
      // as BEAUti has it: a wider prior lets the chain reach rates at which BEAST cannot compute the coalescent
      prior: { type: 'laplace', mean: 0, scale: 1 },
    },
    {
      name: 'logistic.t50',
      description: 'Time before the most recent sample at which the population was half its size then',
      value: startingT50(ctx),
      lower: 0,
      prior: { type: 'gamma', shape: 0.001, scale: 1000 },
    },
  ],
  operators: (ctx) => [
    {
      key: 'logistic.popSize.scale',
      element: 'scaleOperator',
      tuning: { name: 'scaleFactor', value: 0.75 },
      weight: 3,
      children: [ctx.paramRef('logistic.popSize')],
    },
    {
      key: 'logistic.growthRate.randomWalk',
      element: 'randomWalkOperator',
      tuning: { name: 'windowSize', value: 1 },
      weight: 3,
      children: [ctx.paramRef('logistic.growthRate')],
    },
    {
      key: 'logistic.t50.scale',
      element: 'scaleOperator',
      tuning: { name: 'scaleFactor', value: 0.75 },
      weight: 3,
      children: [ctx.paramRef('logistic.t50')],
    },
  ],
  generate: (ctx) => {
    const { el, ref, comment } = ctx.xml;
    const likelihood = ref('coalescentLikelihood', 'coalescent');
    const doubling = doublingTime(ctx, 'logistic');
    return {
      treePriorModel: [
        comment('A logistic growth coalescent model'),
        el('logisticGrowth', { id: 'logistic', units: 'years' }, [
          el('populationSize', {}, [ctx.param('logistic.popSize')]),
          el('growthRate', {}, [ctx.param('logistic.growthRate')]),
          el('t50', {}, [ctx.param('logistic.t50')]),
        ]),
        ...doubling.statistic,
      ],
      treePrior: [
        comment('The coalescent likelihood of the tree'),
        el('coalescentLikelihood', { id: 'coalescent' }, [
          el('model', {}, [ref('logisticGrowth', 'logistic')]),
          el('populationTree', {}, [ctx.ref('treeModel')]),
        ]),
      ],
      prior: [likelihood],
      fileLog: doubling.logged,
      fileLogLikelihoods: [likelihood],
    };
  },
});
