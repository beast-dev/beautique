/** The built-in modules and templates in Gen-Z: a comedy language, and a demonstration that languages work. */
import type { BuiltinTranslations } from '../index';

/** The options shared by the clock models (`clock/rate.ts`). */
const rateOptions = {
  'options.rateMode.label': 'Clock rate (the tempo, bestie)',
  'options.rateMode.choices.auto': 'Estimate it if the tips have dates, otherwise fix it to 1, no drama',
  'options.rateMode.choices.estimate': 'Estimate it (let it cook)',
  'options.rateMode.choices.fixed': 'Fix it to a value, periodt',
  'options.fixedRate.label': 'The fixed rate, locked in',
  'options.fixedRate.units': 'substitutions per site per year, fr',
};

/** The options and the parameter shared by the nucleotide substitution models (`substitution/frequencies.ts`). */
const frequencies = {
  'options.frequencies.label': 'Base frequencies (who’s popular)',
  'options.frequencies.choices.estimated': 'Estimated: let the data spill the tea',
  'options.frequencies.choices.equal': 'All equal (fixed), no favourites',
  'parameters.frequencies': 'Base frequencies: how much screen time A, C, G and T each get',
};

/** The description of the time of origin of a birth-death process (`treePrior/origin.ts`). */
const origin =
  'Time of origin of the process, before the most recent sample: its villain origin story (must be older than the root, no cap)';

/** The note on a rate of the episodic birth-death model that has a value in each epoch. */
const perEpoch = '{epochs, plural, =1 {} one {} other { (one for each of the # epochs, most recent first, iykyk)}}';

const genz: BuiltinTranslations = {
  modules: {
    // substitution models
    'substitution.hky': {
      description:
        'Two substitution rates, bestie: transitions and transversions, with unequal base frequencies. Simple, valid, understood the assignment.',
      ...frequencies,
      'parameters.kappa': 'HKY transition-transversion rate ratio: how much transitions are out-slaying transversions',
    },
    'substitution.gtr': {
      description:
        'The general time-reversible model: a separate rate for each of the six pairs of bases. Highkey extra, every pair gets its own main character moment ✨',
      ...frequencies,
      'parameters.gtr.rates': 'GTR relative substitution rates (AC, AG, AT, CG, CT, GT), the whole squad',
    },

    // among-site rate heterogeneity
    'siteHeterogeneity.gamma': {
      description:
        'Rates vary among sites following a discretised gamma distribution, because ngl not every site is on the same grind.',
      'options.categories.label': 'Number of rate categories (how many vibes)',
      'parameters.alpha':
        'Shape parameter of the gamma distribution of rates among sites: small means a few sites are doing the most, big means everyone’s kinda the same',
    },
    'siteHeterogeneity.freerates': {
      description:
        'Rates vary among sites over a number of categories, each with a rate and a proportion of the sites that are both estimated, with no distribution assumed for them. No gamma, no rules, we’re in our free era. The mean rate over sites is 1 tho, we’re not delulu.',
      'options.categories.label': 'Number of rate categories (how many vibes)',
      'messages.rates': 'Relative rate of each of the {k} rate categories (their mean over sites is 1, keep it humble)',
      'messages.weights': 'Proportion of sites in each of the {k} rate categories: who sits at which table',
    },

    // molecular clocks
    'clock.strict': {
      description:
        'One single rate of evolution for every branch of the tree. No exceptions, no main characters, everyone matches the vibe.',
      ...rateOptions,
      'parameters.clock.rate': 'Substitution rate: how fast the genome is glowing up',
    },
    'clock.uncorrelated': {
      description:
        'Each branch has its own rate, drawn independently from a shared distribution: the clock is in its relaxed clock era. With gradient-based operators (the MCMC step), the lognormal relaxed clock is sampled by Hamiltonian Monte Carlo, which lowkey ate 🔥',
      'options.distribution.label': 'Distribution of rates among branches (pick your vibe)',
      ...rateOptions,
      'parameters.ucld.mean': 'Mean substitution rate of the relaxed clock, the average vibe',
      'parameters.ucgd.mean': 'Mean substitution rate of the relaxed clock, the average vibe',
      'parameters.uced.mean': 'Mean substitution rate of the relaxed clock, the average vibe',
      'parameters.ucld.stdev':
        'Scale of the relaxed clock: how much rates vary among branches, aka how unhinged the branches are being',
      'parameters.branchRates.rates': 'Relative rate of each branch, because everyone’s on their own journey',
      'messages.spread.ucld.stdev':
        'Standard deviation of the relaxed clock: how much rates vary among branches, aka how unhinged the branches are being',
      'messages.spread.ucgd.shape':
        'Shape parameter of the relaxed clock: how much rates vary among branches, aka how unhinged the branches are being',
    },
    'clock.shrinkage': {
      description:
        'Rates are inherited down the tree and only change between a branch and its parent where the data demand it: a prior that shrinks most changes to zero finds the local clocks without you having to say where, bet. Always sampled by Hamiltonian Monte Carlo, it doesn’t know any other way.',
      ...rateOptions,
      'parameters.clock.rate': 'Overall substitution rate, the big-picture tempo',
      'parameters.substBranchRates.rates': 'Relative rate of each branch, because everyone’s on their own journey',
      'parameters.globalScale':
        'Overall size of the rate changes between a branch and its parent: how different the kids turned out, tbh',
    },
    'clock.localClade': {
      description:
        'A background rate for the tree, with a different rate on the branches of each clade you pick: certain clades get main character treatment. Clades are taxon sets; the rate applies below the most recent common ancestor of the taxon set.',
      'options.clades.label': 'Clades with their own rate (the main characters)',
      'options.clades.help': 'Taxon sets get made in the Taxon sets step, go manifest some there.',
      'options.includeStem.label': 'The clade’s rate also applies to the branch leading to the clade (the stem gets an invite too)',
      'options.relative.label': 'Clade rates are multiples of the background rate',
      'options.relative.help': 'Otherwise each clade’s rate is a whole rate in its own right, independent era.',
      ...rateOptions,
      'parameters.clock.rate': 'Background substitution rate: the rate for everyone not on the list',
      'messages.cladeSize':
        'Local clocks on clades: the taxon set “{name}” needs at least two taxa. One taxon is not a clade bestie, that’s just a guy 💀',
      'messages.relativeCladeRate': 'Rate in the clade {name}, as a multiple of the background rate (how much it’s outpacing the rest)',
      'messages.cladeRate': 'Substitution rate in the clade {name}, its own personal tempo',
    },
    'clock.epoch': {
      description:
        'The rate changes at fixed times: every lineage has the same rate within an epoch of the chosen timeline, the clock has eras fr. A branch that crosses a transition gets the time-weighted average of the rates, so nobody gets shortchanged.',
      'options.timeline.label': 'Timeline (the eras tour)',
      'options.timeline.help': 'Timelines get made in the Timelines step, say less.',
      'messages.needsDates':
        'Local clocks in epochs needs dated tips, so the epochs and the rates are on a time scale. No dates = no eras, that’s just a vibe with no calendar 😭',
      'messages.epochRate': 'Substitution rate in epoch {n} ({epoch}), the tempo of that era',
    },

    // the tree and the starting tree
    'tree.timeTree': {
      description:
        'A rooted tree whose branch lengths are in units of time, sampled by subtree leap moves: grab a subtree, yeet it somewhere nearby, see if it slays.',
    },
    'startingTree.random': {
      description:
        'A starting tree simulated under a constant-size coalescent, respecting the tip dates and the taxon sets constrained to be clades. It’s random but it understood the assignment.',
      'options.popSize.label': 'Population size for the simulation',
      'options.popSize.help': 'Bigger values give a deeper starting tree. Go big, get deep, that’s the tea.',
      'options.rootHeight.label': 'Root height',
      'options.rootHeight.help':
        'The simulated tree is rescaled to this height. Leave it empty to keep the simulated height, unless the tree prior needs the tree to start below a time of origin, in which case we handle it, don’t stress.',
      'options.rootHeight.units': 'years before the most recent sample, fr',
    },

    // tree priors
    'treePrior.constant': {
      description:
        'A coalescent tree prior, with a population of constant effective size. Nothing changes, ever. Unbothered. Moisturised. In its lane.',
      'parameters.constant.popSize': 'Effective population size (scaled by generation time), same as it ever was',
    },
    'treePrior.exponential': {
      description:
        'A coalescent tree prior, with a population growing (or shrinking, big yikes) exponentially. For when the outbreak is in its glow up era.',
      'parameters.exponential.popSize': 'Effective population size at the time of the most recent sample, the current follower count',
      'parameters.exponential.growthRate': 'Exponential growth rate per year: how fast it’s going viral, literally',
    },
    'treePrior.skygrid': {
      description:
        'A nonparametric coalescent prior: the effective population size changes at fixed grid points in time, smoothed by a Gaussian Markov random field so it doesn’t get too chaotic. No assumptions about the shape, it just vibes with the data 👀',
      'options.gridPoints.label': 'Number of population sizes',
      'options.gridPoints.help': 'How many intervals get their own population size, their own little era.',
      'options.cutOff.label': 'Time of the last grid point',
      'options.cutOff.help':
        'How far back the grid goes from the most recent sample. Leave it empty to use 1.5 times the span of the sampling dates, which is lowkey a solid default.',
      'options.cutOff.units': 'years before the most recent sample, fr',
      'parameters.skygrid.logPopSize': 'Log effective population size in each interval of the grid, the population’s whole lore',
      'parameters.skygrid.precision':
        'Precision of the smoothing between adjacent population sizes: how hard neighbours are told to match each other’s vibe',
      'messages.needsCutOff':
        'Bayesian skygrid: give the time of the last grid point (it can’t be worked out without a span of tip dates, we’re not psychic bestie)',
    },
    'treePrior.birthDeathSampling': {
      description:
        'A birth-death tree prior, with birth, death and sampling rates that stay constant through time. It’s giving outbreak sampled the whole way through, and for trees like that it’s highkey valid.',
      'parameters.bdss.birthRate': 'Birth (transmission) rate, per lineage per year: how fast lineages are making new besties',
      'parameters.bdss.relativeDeathRate': 'Death rate as a fraction of the birth rate: how fast lineages get ghosted, relatively speaking',
      'parameters.bdss.psi': 'Rate of sampling lineages through time, per lineage per year: how often somebody gets caught in 4K',
      'parameters.bdss.origin': origin,
    },
    'treePrior.episodicBirthDeathSampling': {
      description:
        'A birth-death-sampling tree prior, where the birth, death and sampling rates each have a value in each epoch of a timeline: the outbreak has eras. The effective reproduction number in each epoch is logged, so you get the tea on every era 🔥',
      'options.timeline.label': 'Timeline (the eras tour)',
      'options.timeline.help':
        'The epochs between which the rates change; they get made in the Timelines step. No timeline, no eras: the rates stay constant.',
      'options.treatmentProbability.label': 'Probability that a sampled lineage is removed',
      'options.treatmentProbability.help':
        'With 1, a lineage stops transmitting the moment it’s sampled (caught and immediately ghosted), so no sample is the ancestor of another.',
      'options.conditionOnSurvival.label': 'Condition on the process surviving until it’s sampled (no flop timelines)',
      'messages.rate.ebds.birthRate': `Birth (transmission) rate, per lineage per year: how fast lineages are making new besties${perEpoch}`,
      'messages.rate.ebds.deathRate': `Death rate (the end of being infectious), per lineage per year: how fast lineages get ghosted${perEpoch}`,
      'messages.rate.ebds.samplingRate': `Sampling rate, per lineage per year: how often somebody gets caught in 4K${perEpoch}`,
      'parameters.ebds.origin': origin,
    },

    // traits
    'trait.discrete': {
      description:
        'The trait changes along the branches of the tree as a continuous-time Markov chain between its states, and the states of the ancestors get reconstructed, so we know where everybody’s been. For locations, this is discrete phylogeography, iykyk.',
      'options.structure.label': 'Rates between states',
      'options.structure.choices.symmetric': 'Symmetric: same rate both ways, mutuals only',
      'options.structure.choices.asymmetric': 'Asymmetric: one rate for each direction, it’s complicated',
      'options.bssvs.label': 'Find the rates that are actually needed (BSSVS)',
      'options.bssvs.help':
        'Bayesian stochastic search variable selection: each rate can be switched off, with a prior that favours a small number of rates. Basically a vibe check for rates, and most of them don’t pass.',
      'options.markovJumps.label': 'Count the changes of state (Markov jumps)',
      'options.markovJumps.help': 'Logs the expected number of changes of state over the tree. We’re keeping receipts.',
      'parameters.indicators': 'Rates switched on (1) or off (0): passed the vibe check or got ghosted',
      'messages.needsStates':
        'The trait “{name}” needs at least two different states. If everyone’s the same there’s nothing to model, that’s not a trait that’s a uniform 💀',
      'messages.rate': 'Overall rate of change of {name}, in changes per year: how often it switches up',
      'messages.relativeRates': 'Relative rates of change between the states of {name}: which moves are popular',
    },
    'trait.continuous': {
      description:
        'The trait changes along the branches of the tree as a random walk (Brownian diffusion), with a diffusion rate that can differ from branch to branch: it just wanders, no thoughts, only vibes. For coordinates, this is continuous phylogeography.',
      'options.rates.label': 'Diffusion rates among branches',
      'options.rates.choices.homogeneous': 'The same on every branch (homogeneous Brownian), everyone walks at one pace',
      'options.latLong.label': 'The values are latitude and longitude',
      'options.latLong.help':
        'Then the diffusion rate is in great-circle distance (km per year), because the Earth is round, no cap.',
      'options.jitter.label': 'Jitter for tips with the same values',
      'options.jitter.help':
        'Tips with identical values get nudged apart at random within a window of this size, which the model needs: two tips in the exact same spot gives it the ick. Set 0 for none.',
      'parameters.stdev':
        'Standard deviation of the lognormal distribution of diffusion rates among branches: how differently the branches are wandering',
      'parameters.halfDF':
        'Shape parameter of the gamma distribution of diffusion rates among branches: how differently the branches are wandering',
      'messages.needsCoordinates':
        'The trait “{name}” needs two values, latitude then longitude, to be treated as coordinates. One number is not a location bestie, touch grass (at a specific latitude AND longitude) 😭',
    },
  },
  templates: {
    default: {
      description:
        'HKY + gamma, strict clock, constant-size coalescent. A quick first look at a data set: lowkey basic, but it gets the job done, no notes.',
    },
    'outbreak-growth': {
      description:
        'For a recent outbreak sampled over weeks or months that’s going viral, literally: HKY + gamma, strict clock and an exponentially growing population. Tells you the growth rate, aka how hard it’s blowing up.',
    },
    'skygrid-relaxed': {
      description:
        'For a virus that’s endemic or sampled over a long time and lives in the population rent free: GTR + gamma, uncorrelated lognormal relaxed clock and a Bayesian skygrid of population size through time. The full lore ✨',
    },
    'coding-skygrid': {
      description:
        'For an in-frame coding alignment: codon positions 1+2 and 3 each get their own HKY + gamma model and relative rate (third position is built different, iykyk), with a strict clock and a Bayesian skygrid.',
    },
    'discrete-phylogeography': {
      description:
        'Where the lineages moved between a set of locations: the travel vlog. Taxon names are fields separated by “|”, with the location in the second field and the date in the last: name|location|date. HKY + gamma, strict clock, skygrid, and a symmetric model of movement with BSSVS.',
    },
    'continuous-phylogeography': {
      description:
        'How lineages spread across a landscape, main character road trip style. Needs a metadata table whose first column is the taxon and that has columns named latitude and longitude, or it’s cooked. HKY + gamma, strict clock, skygrid, and a Cauchy relaxed random walk.',
    },
    'birth-death-epochs': {
      description:
        'For an outbreak in its eras: birth-death-sampling with rates that change every month over a year going back from the last sample, logging the effective reproduction number of each month so you get the monthly tea. HKY + gamma and strict clock.',
    },
  },
};

export default genz;
