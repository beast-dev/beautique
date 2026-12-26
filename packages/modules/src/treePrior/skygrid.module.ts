import { defineModule, type ModuleContext, type OperatorDecl } from '@beautique/core';
import { hmcOperator, useHmc } from '../hmc';

/** The number of population sizes: one for each epoch of the timeline. */
const epochCount = (ctx: ModuleContext): number => ctx.timeline(ctx.options.timeline).epochs.length;

/** The standard operators: a block update of the population sizes and precision, and a scale move on the precision. */
function blockUpdateOperators(ctx: ModuleContext): OperatorDecl[] {
  return [
    {
      key: 'skygrid.gridBlockUpdate',
      label: 'gmrfGridBlockUpdate(skygrid.logPopSize, skygrid.precision)',
      element: 'gmrfGridBlockUpdateOperator',
      weight: 2,
      dimension: { size: epochCount(ctx), of: ctx.msg('populationSizes', 'population sizes') },
      children: [ctx.xml.ref('gmrfSkyrideLikelihood', 'skygrid')],
    },
    {
      key: 'skygrid.precision.scale',
      element: 'scaleOperator',
      tuning: { name: 'scaleFactor', value: 0.75 },
      weight: 1,
      children: [ctx.paramRef('skygrid.precision')],
    },
  ];
}

/** One Hamiltonian Monte Carlo operator on the population sizes and the precision together. */
function hmcOperators(ctx: ModuleContext): OperatorDecl[] {
  const { el, ref } = ctx.xml;
  const skygrid = ref('gmrfSkyGridLikelihood', 'skygrid');
  return [
    hmcOperator({
      key: 'skygrid.hmc',
      label: 'HMC(skygrid.logPopSize, skygrid.precision)',
      weight: 2,
      nSteps: 50,
      attrs: { gradientCheckTolerance: 0.1, preconditioning: 'none', preconditioningUpdateFrequency: 100 },
      children: [
        el('compoundGradient', { id: 'full.skygrid.gradient' }, [
          el('jointGradient', { id: 'joint.skygrid.precision' }, [
            el('gmrfSkyrideGradient', { id: 'gmrfGradientPrec', wrtParameter: 'precision' }, [skygrid]),
            el('gradient', {}, [ctx.priorRef('skygrid.precision'), ctx.paramRef('skygrid.precision')]),
          ]),
          el('gmrfSkyrideGradient', { id: 'gmrfGradientPop', wrtParameter: 'logPopulationSizes' }, [skygrid]),
        ]),
        el('compoundParameter', { id: 'skygrid.parameters' }, [
          ctx.paramRef('skygrid.precision'),
          ctx.paramRef('skygrid.logPopSize'),
        ]),
        // the precision, the first of the parameters, must stay positive
        el('signTransform', { start: 1, end: 1 }, [ref('compoundParameter', 'skygrid.parameters')]),
      ],
    }),
  ];
}

export default defineModule({
  apiVersion: 1,
  id: 'treePrior.skygrid',
  slot: 'treePrior',
  order: 4,
  label: 'Coalescent: Bayesian skygrid',
  description:
    'A non-parametric coalescent prior: the effective population size changes at the transitions of a timeline, from one epoch to the next, smoothed by a Gaussian Markov random field. Further back than the last transition, the size is that of the last epoch.',
  references: [
    {
      text: 'Gill MS, Lemey P, Faria NR, Rambaut A, Shapiro B, Suchard MA (2013) Improving Bayesian population dynamics inference: a coalescent-based model for multiple loci. Mol Biol Evol 30:713–724.',
      doi: '10.1093/molbev/mss265',
    },
    {
      text: 'Baele G, Gill MS, Lemey P, Suchard MA (2020) Hamiltonian Monte Carlo sampling to estimate past population dynamics using the skygrid coalescent model in a Bayesian phylogenetics framework. Wellcome Open Res 5:53.',
      doi: '10.12688/wellcomeopenres.15770.1',
    },
  ],
  supportsHmc: true,
  options: {
    timeline: {
      type: 'timelineRef',
      label: 'Timeline',
      help: 'The times at which the population size can change: it has a value in each epoch of the timeline, and the last transition is the end of the grid. With dated tips a timeline is made to fit the dates; without dates one is to be chosen. Timelines are made in the Timelines step.',
      required: true,
    },
  },
  parameters: (ctx) => [
    {
      name: 'skygrid.logPopSize',
      description: 'Log effective population size in each epoch of the timeline, most recent first',
      dimension: epochCount(ctx),
      value: 1,
    },
    {
      name: 'skygrid.precision',
      description: 'Precision of the smoothing between adjacent population sizes',
      value: 0.1,
      lower: 0,
      prior: { type: 'gamma', shape: 0.001, scale: 1000 },
    },
  ],
  operators: (ctx) => (useHmc(ctx) ? hmcOperators(ctx) : blockUpdateOperators(ctx)),
  generate: (ctx) => {
    const { el, ref, comment } = ctx.xml;
    const likelihood = ref('gmrfSkyGridLikelihood', 'skygrid');
    const timeline = ctx.timeline(ctx.options.timeline);
    return {
      treePrior: [
        comment(
          `The Bayesian skygrid coalescent likelihood (skygrid.logPopSize is in log units): a population size in each of the ${timeline.epochs.length} epochs of the timeline "${timeline.name}", whose transitions are the grid points`,
        ),
        el('gmrfSkyGridLikelihood', { id: 'skygrid' }, [
          el('populationSizes', {}, [ctx.param('skygrid.logPopSize')]),
          el('precisionParameter', {}, [ctx.param('skygrid.precision')]),
          el('gridPoints', {}, [ref('parameter', timeline.timesId)]),
          el('populationTree', {}, [ctx.ref('treeModel')]),
        ]),
      ],
      prior: [likelihood],
      fileLogLikelihoods: [likelihood],
    };
  },
});
