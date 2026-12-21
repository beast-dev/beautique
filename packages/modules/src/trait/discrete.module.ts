import { defineModule, type ModuleContext, type OperatorDecl, type ParameterDecl, type TraitInfo } from '@beautique/core';

const traitOf = (ctx: ModuleContext): TraitInfo => {
  if (!ctx.trait) throw new Error('this model needs a trait');
  return ctx.trait;
};
const symmetric = (ctx: ModuleContext): boolean => ctx.options.structure === 'symmetric';
/** The number of rates: one for each pair of states, or for each ordered pair. */
const rateCount = (ctx: ModuleContext): number => {
  const k = traitOf(ctx).states.length;
  return symmetric(ctx) ? (k * (k - 1)) / 2 : k * (k - 1);
};
/**
 * With a generalized linear model the log of each rate is a sum of predictors, each times a coefficient,
 * in place of a rate of its own. Then BSSVS is of the predictors, not of the rates.
 */
const glm = (ctx: ModuleContext): boolean => ctx.options.structure === 'glm';
const bssvs = (ctx: ModuleContext): boolean => !glm(ctx) && ctx.options.bssvs === true;
/** The columns of the design matrix of the GLM. */
const predictors = (ctx: ModuleContext) => ctx.predictors(ctx.options.predictors);
const selection = (ctx: ModuleContext): boolean => ctx.options.selectPredictors === true;
/** The prior on the random effects of the GLM, or `none` when it has none. */
const randomEffects = (ctx: ModuleContext): string => (glm(ctx) ? String(ctx.options.randomEffects) : 'none');
const ancestralStates = (ctx: ModuleContext): boolean => ctx.options.ancestralStates === true;
const markovJumps = (ctx: ModuleContext): boolean => ctx.options.markovJumps === true;
/**
 * The likelihood of the trait on the tree is BEAST's standard one, as for the sequences, unless more is asked
 * of it: the standard one neither reconstructs the states of ancestors nor counts the changes of state. The
 * ancestral likelihood does the first, and the Markov jumps likelihood does both.
 */
const likelihoodName = (ctx: ModuleContext): string =>
  markovJumps(ctx) ? 'markovJumpsTreeLikelihood' : ancestralStates(ctx) ? 'ancestralTreeLikelihood' : 'treeDataLikelihood';

export default defineModule({
  apiVersion: 1,
  id: 'trait.discrete',
  slot: 'trait',
  traitType: 'discrete',
  label: 'Discrete trait model',
  description:
    'The trait changes along the branches of the tree as a continuous-time Markov chain between its states, and the states of ancestors can be reconstructed. For locations, this is discrete phylogeography.',
  references: [
    {
      text: 'Lemey P, Rambaut A, Drummond AJ, Suchard MA (2009) Bayesian phylogeography finds its roots. PLoS Comput Biol 5:e1000520.',
      doi: '10.1371/journal.pcbi.1000520',
    },
    {
      text: 'Lemey P, Rambaut A, Bedford T, Faria N, Bielejec F, Baele G, Russell CA, Smith DJ, Pybus OG, Brockmann D, Suchard MA (2014) Unifying viral genetics and human transportation data to predict the global transmission dynamics of human influenza H3N2. PLoS Pathog 10:e1003932.',
      doi: '10.1371/journal.ppat.1003932',
    },
    {
      text: 'Minin VN, Suchard MA (2008) Counting labeled transitions in continuous-time Markov models of evolution. J Math Biol 56:391–412.',
      doi: '10.1007/s00285-007-0120-8',
    },
  ],
  // each way of having the rates is a model to choose: a trait is not a place only, and the model is not named for one
  variants: 'structure',
  options: {
    structure: {
      type: 'choice',
      label: 'Rates between states',
      default: 'symmetric',
      choices: [
        { value: 'symmetric', label: 'Symmetric: the same rate in both directions' },
        { value: 'asymmetric', label: 'Asymmetric: a rate for each direction' },
        { value: 'glm', label: 'Predicted: a generalized linear model (GLM) of the rates' },
      ],
    },
    bssvs: {
      type: 'boolean',
      label: 'Find the rates that are needed (BSSVS)',
      help: 'Bayesian stochastic search variable selection: each rate can be switched off, with a prior that favours few rates.',
      default: true,
      visibleWhen: { field: 'structure', notEquals: 'glm' },
    },
    predictors: {
      type: 'predictors',
      label: 'Predictors of the rates',
      help: 'The log of the rate from one state to another is a sum of the predictors, each multiplied by a coefficient that is estimated. A predictor is a value for each pair of states (the distance between two places), or a value for each state (the size of its population) that is used for the state a change is from, the state it is to, or both.',
      visibleWhen: { field: 'structure', equals: 'glm' },
    },
    selectPredictors: {
      type: 'boolean',
      label: 'Find the predictors that are needed (BSSVS)',
      help: 'Each predictor can be switched off, with a prior that gives an even chance that none is needed. How often a predictor is on is the support for it. Without this every predictor is always in the model.',
      default: true,
      visibleWhen: { field: 'structure', equals: 'glm' },
    },
    randomEffects: {
      type: 'choice',
      label: 'Random effects',
      help: 'An effect on each rate of its own, for what the predictors do not explain. Its prior keeps it near zero: a normal or a Laplace distribution with a spread that is fixed (set in the Priors step), or a normal distribution whose spread is estimated along with the effects.',
      default: 'none',
      choices: [
        { value: 'none', label: 'None' },
        { value: 'normal', label: 'Normal prior' },
        { value: 'hierarchical', label: 'Normal prior with an estimated precision' },
        { value: 'laplace', label: 'Laplace prior' },
      ],
      visibleWhen: { field: 'structure', equals: 'glm' },
    },
    ancestralStates: {
      type: 'boolean',
      label: 'Reconstruct the states of ancestors',
      help: 'Logs the reconstructed state at each node of the trees. Without it the trees do not have the states of ancestors.',
      default: false,
    },
    markovJumps: {
      type: 'boolean',
      label: 'Count the changes of state (Markov jumps)',
      help: 'Logs the expected number of changes of state over the tree.',
      default: false,
    },
  },
  validate: (ctx) => [
    ...(traitOf(ctx).states.length < 2
      ? [
          {
            severity: 'error' as const,
            message: ctx.msg('needsStates', 'Trait "{name}" needs at least two different states', { name: traitOf(ctx).name }),
            path: 'traits',
          },
        ]
      : []),
    // a predictor with something wrong with it is reported for itself, and is not counted here
    ...(glm(ctx) && randomEffects(ctx) === 'none' && !(Array.isArray(ctx.options.predictors) && ctx.options.predictors.some((p: { included?: boolean }) => p?.included))
      ? [
          {
            severity: 'error' as const,
            message: ctx.msg('needsPredictors', 'The GLM of the rates of "{name}" needs at least one predictor, or random effects', {
              name: traitOf(ctx).name,
            }),
            path: ctx.optionPath('predictors'),
          },
        ]
      : []),
  ],
  parameters: (ctx) => {
    const n = rateCount(ctx);
    const k = traitOf(ctx).states.length;
    const name = traitOf(ctx).name;
    const shared: ParameterDecl[] = [
      {
        name: 'clock.rate',
        description: ctx.msg('rate', 'Overall rate of change of {name}, in changes per year', { name }),
        value: ctx.data.hasDates ? 0.001 : 1,
        lower: 0,
        prior: { type: 'ctmcScale' },
        screen: true,
      },
      { name: 'frequencies', dimension: k, log: false },
    ];
    if (glm(ctx)) {
      const columns = predictors(ctx).length;
      const effects = randomEffects(ctx);
      const effect: ParameterDecl = {
        name: 'randomEffects',
        description: ctx.msg('randomEffects', 'Random effect on the log of each rate between the states of {name}', { name }),
        value: 0,
        dimension: k * (k - 1),
      };
      return [
        ...shared,
        ...(columns > 0
          ? [
              {
                name: 'coefficients',
                description: ctx.msg('coefficients', 'Effect of each predictor on the log of the rates between the states of {name}', { name }),
                value: 0,
                dimension: columns,
                prior: { type: 'normal', mean: 0, stdev: 2 },
                priors: ['normal', 'laplace', 'uniform'],
              } satisfies ParameterDecl,
            ]
          : []),
        ...(columns > 0 && selection(ctx)
          ? [{ name: 'coefIndicators', description: 'Which predictors are switched on (1) or off (0)', value: 1, dimension: columns }]
          : []),
        ...(effects === 'normal' ? [{ ...effect, prior: { type: 'normal', mean: 0, stdev: 2 }, priors: ['normal'] } satisfies ParameterDecl] : []),
        ...(effects === 'laplace' ? [{ ...effect, prior: { type: 'laplace', mean: 0, scale: 1 }, priors: ['laplace'] } satisfies ParameterDecl] : []),
        ...(effects === 'hierarchical'
          ? [
              effect,
              {
                name: 'randomEffects.precision',
                description: ctx.msg('precision', 'Precision (1/variance) of the random effects of {name}', { name }),
                value: 1,
                lower: 0,
                // sampled by a Gibbs operator that is for a gamma prior
                prior: { type: 'gamma', shape: 0.001, scale: 1000 },
                priors: ['gamma'],
              } satisfies ParameterDecl,
            ]
          : []),
      ];
    }
    return [
      ...shared,
      {
        name: 'rates',
        description: ctx.msg('relativeRates', 'Relative rates of change between the states of {name}', { name: traitOf(ctx).name }),
        value: 1,
        dimension: n,
        lower: 0,
        prior: { type: 'gamma', shape: 1, scale: 1 },
      },
      ...(bssvs(ctx) ? [{ name: 'indicators', description: 'Which rates are switched on (1) or off (0)', value: 1, dimension: n }] : []),
    ];
  },
  operators: (ctx) => {
    const { el, ref } = ctx.xml;
    const rate: OperatorDecl = {
      key: 'clock.rate.scale',
      element: 'scaleOperator',
      tuning: { name: 'scaleFactor', value: 0.75 },
      weight: 3,
      children: [ctx.paramRef('clock.rate')],
    };
    if (glm(ctx)) {
      const columns = predictors(ctx).length;
      const effects = randomEffects(ctx);
      return [
        rate,
        ...(columns > 0
          ? [
              {
                key: 'coefficients.mvn',
                element: 'mvnOperator',
                tuning: { name: 'scaleFactor', value: 1 },
                // moves the coefficients together, by how the predictors vary with one another
                attrs: { formXtXInverse: true },
                weight: 5,
                children: [ctx.paramRef('coefficients'), el('varMatrix', {}, [ref('designMatrix', ctx.id('designMatrix'))])],
              } satisfies OperatorDecl,
            ]
          : []),
        ...(columns > 0 && selection(ctx)
          ? [{ key: 'coefIndicators.bitFlip', element: 'bitFlipOperator', weight: 5, children: [ctx.paramRef('coefIndicators')] }]
          : []),
        ...(effects !== 'none'
          ? [
              {
                key: 'randomEffects.randomWalk',
                element: 'randomWalkOperator',
                tuning: { name: 'windowSize', value: 0.5 },
                weight: 20,
                children: [ctx.paramRef('randomEffects')],
              } satisfies OperatorDecl,
            ]
          : []),
        ...(effects === 'hierarchical'
          ? [
              {
                key: 'randomEffects.precision.gibbs',
                label: `normalGammaPrecisionGibbs(${ctx.id('randomEffects.precision')})`,
                element: 'normalGammaPrecisionGibbsOperator',
                weight: 2,
                children: [
                  el('likelihood', {}, [ref('distributionLikelihood', ctx.id('randomEffects.prior'))]),
                  el('prior', {}, [ctx.priorRef('randomEffects.precision')]),
                ],
              } satisfies OperatorDecl,
            ]
          : []),
      ];
    }
    return [
      rate,
      {
        key: 'rates.scale',
        element: 'scaleOperator',
        tuning: { name: 'scaleFactor', value: 0.75 },
        attrs: { scaleAllIndependently: true },
        weight: 15,
        children: [ctx.paramRef('rates')],
      },
      ...(bssvs(ctx) ? [{ key: 'indicators.bitFlip', element: 'bitFlipOperator', weight: 7, children: [ctx.paramRef('indicators')] }] : []),
    ];
  },
  generate: (ctx) => {
    const { el, ref, comment } = ctx.xml;
    const trait = traitOf(ctx);
    const k = trait.states.length;
    const withBssvs = bssvs(ctx);
    const id = (local: string): string => ctx.id(local);
    const dataType = ref('generalDataType', id('dataType'));
    const model = ref(glm(ctx) ? 'glmSubstitutionModel' : 'generalSubstitutionModel', id('model'));
    const frequencyModel = el('frequencyModel', { id: id('frequencyModel'), normalize: true }, [
      dataType,
      el('frequencies', {}, [ctx.param('frequencies')]),
    ]);
    // the GLM: its design matrix, and the statistics and priors that go with it
    const columns = glm(ctx) ? predictors(ctx) : [];
    const selected = columns.length > 0 && selection(ctx);
    const effects = randomEffects(ctx);
    const fixed = (name: string, value: number) => el(name, {}, [el('parameter', { value })]);
    const effectsPrior =
      effects === 'hierarchical'
        ? [
            comment('The random effects have a normal distribution about zero, with a precision that is estimated'),
            el('distributionLikelihood', { id: id('randomEffects.prior') }, [
              el('data', {}, [ctx.paramRef('randomEffects')]),
              el('distribution', {}, [
                el('normalDistributionModel', {}, [fixed('mean', 0), el('precision', {}, [ctx.param('randomEffects.precision')])]),
              ]),
            ]),
          ]
        : [];
    const glmModel = glm(ctx)
      ? [
          comment(
            `Generalized linear model of the rates of change of "${trait.name}": ` +
              [
                columns.length > 0 ? `${columns.length} ${columns.length === 1 ? 'predictor' : 'predictors'}${selected ? ', with BSSVS' : ''}` : '',
                effects !== 'none' ? 'random effects' : '',
              ]
                .filter((part) => part !== '')
                .join(' and '),
          ),
          el('glmSubstitutionModel', { id: id('model') }, [
            dataType,
            el('rootFrequencies', {}, [frequencyModel]),
            el('glmModel', { id: id('glmModel'), family: 'logLinear', checkIdentifiability: true }, [
              columns.length > 0
                ? el('independentVariables', {}, [
                    ctx.param('coefficients'),
                    selected ? el('indicator', {}, [ctx.param('coefIndicators')]) : [],
                    // a column for each predictor, with a value for each rate
                    el(
                      'designMatrix',
                      { id: id('designMatrix') },
                      columns.map((column) => el('parameter', { id: id(column.name), value: column.values.join(' ') })),
                    ),
                  ])
                : [],
              effects !== 'none' ? el('randomEffects', {}, [ctx.param('randomEffects')]) : [],
            ]),
          ]),
          selected
            ? [
                comment('The coefficients of the predictors that are switched on, and how many are'),
                el('productStatistic', { id: id('coefficientsTimesIndicators') }, [
                  ctx.paramRef('coefficients'),
                  ctx.paramRef('coefIndicators'),
                ]),
                el('sumStatistic', { id: id('includedPredictors') }, [ctx.paramRef('coefIndicators')]),
              ]
            : [],
          effectsPrior,
        ]
      : [];
    const branchRates = ref('strictClockBranchRates', id('branchRates'));
    const likelihood = ref(likelihoodName(ctx), id('treeLikelihood'));
    // A symmetric model has one parameter for each pair of states, used for both directions.
    const paired = (parameter: ReturnType<typeof el>) =>
      symmetric(ctx) ? el('duplicatedParameter', { copies: 2 }, [parameter]) : parameter;
    // For counting changes: 1 for every change between different states.
    const allChanges = Array.from({ length: k * k }, (_, i) => (Math.floor(i / k) === i % k ? 0 : 1)).join(' ');
    // The fewest rates that keep every state reachable.
    const poisson = symmetric(ctx) ? { mean: Math.LN2, offset: k - 1 } : { mean: k - 1, offset: 0 };

    return {
      dataType: [
        comment(`The ${k} states of the discrete trait "${trait.name}"`),
        el('generalDataType', { id: id('dataType') }, trait.states.map((code) => el('state', { code }))),
        el('attributePatterns', { id: id('pattern'), attribute: trait.name }, [ref('taxa', 'taxa'), dataType]),
      ],
      clock: [
        comment(`The rate of change of "${trait.name}"`),
        el('strictClockBranchRates', { id: id('branchRates') }, [el('rate', {}, [ctx.param('clock.rate')])]),
      ],
      traitModel: [
        glm(ctx)
          ? glmModel
          : [
              comment(
                `${symmetric(ctx) ? 'Symmetric' : 'Asymmetric'} CTMC model of changes of "${trait.name}"${withBssvs ? ', with BSSVS' : ''}`,
              ),
              el('generalSubstitutionModel', { id: id('model'), randomizeIndicator: symmetric(ctx) ? undefined : false }, [
                dataType,
                el('frequencies', {}, [frequencyModel]),
                el('rates', {}, [paired(ctx.param('rates'))]),
                withBssvs ? el('rateIndicator', {}, [paired(ctx.param('indicators'))]) : [],
              ]),
              withBssvs
                ? [
                    el('sumStatistic', { id: id('nonZeroRates'), elementwise: true }, [ctx.paramRef('indicators')]),
                    el('productStatistic', { id: id('actualRates'), elementwise: false }, [
                      ctx.paramRef('indicators'),
                      ctx.paramRef('rates'),
                    ]),
                  ]
                : [],
            ],
        el('siteModel', { id: id('siteModel') }, [el('substitutionModel', {}, [model])]),
        comment(`Likelihood of the tree given the values of "${trait.name}" at the tips`),
        likelihoodName(ctx) === 'treeDataLikelihood'
          ? el('treeDataLikelihood', { id: id('treeLikelihood'), useAmbiguities: false, usePreOrder: false }, [
              el('partition', {}, [ref('attributePatterns', id('pattern')), ref('siteModel', id('siteModel'))]),
              ctx.ref('treeModel'),
              branchRates,
            ])
          : el(
              likelihoodName(ctx),
              {
                id: id('treeLikelihood'),
                stateTagName: `${trait.name}.states`,
                useUniformization: true,
                saveCompleteHistory: false,
                logCompleteHistory: false,
              },
              [
                ref('attributePatterns', id('pattern')),
                ctx.ref('treeModel'),
                ref('siteModel', id('siteModel')),
                model,
                model,
                branchRates,
                markovJumps(ctx) ? el('parameter', { id: id('count'), value: allChanges }) : [],
              ],
            ),
      ],
      prior: [
        withBssvs
          ? el('poissonPrior', { mean: poisson.mean, offset: poisson.offset }, [ref('statistic', id('nonZeroRates'))])
          : [],
        selected
          ? [
              comment('An even chance that no predictor is switched on'),
              el('binomialLikelihood', {}, [
                el('proportion', {}, [el('parameter', { id: id('proportion'), value: 1 - Math.exp(Math.log(0.5) / columns.length) })]),
                // the number of trials is made one for each predictor
                el('trials', {}, [el('parameter', { id: id('trials'), value: 1 })]),
                el('counts', {}, [ctx.paramRef('coefIndicators')]),
              ]),
            ]
          : [],
        effects === 'hierarchical' ? ref('distributionLikelihood', id('randomEffects.prior')) : [],
        branchRates,
        model,
      ],
      likelihood: [likelihood],
      screenLog: [
        withBssvs ? el('column', { label: id('nonZeroRates'), dp: 0, width: 6 }, [ref('sumStatistic', id('nonZeroRates'))]) : [],
        selected ? el('column', { label: id('incPredictors'), dp: 0, width: 6 }, [ref('sumStatistic', id('includedPredictors'))]) : [],
      ],
      fileLog: [
        withBssvs ? ref('sumStatistic', id('nonZeroRates')) : [],
        selected ? [ref('sumStatistic', id('includedPredictors')), ref('productStatistic', id('coefficientsTimesIndicators'))] : [],
      ],
      fileLogLikelihoods: [likelihood],
      treeLog: [
        el('trait', { name: 'rate', tag: id('rate') }, [branchRates]),
        ancestralStates(ctx) ? el('trait', { name: `${trait.name}.states`, tag: trait.name }, [likelihood]) : [],
      ],
    };
  },
});
