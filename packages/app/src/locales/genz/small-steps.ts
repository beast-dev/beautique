import type { smallSteps as en } from '../en/small-steps';

/** The Generate, MCMC, Settings, Operators, Priors, Save as template and Template steps. */
export const smallSteps: Partial<Record<keyof typeof en, string>> = {
  'generate.notYet': 'big yikes, the analysis cannot be generated yet:',
  'generate.summary':
    '{taxa, plural, one {# taxon} other {# taxa}}, {partitions, plural, one {# partition} other {# partitions}}, {priors, plural, one {# parameter} other {# parameters}} with priors, {operators, plural, one {# operator} other {# operators}}. it ate, no crumbs 🔥',
  'generate.download': 'Download {file} (secure the bag)',
  'generate.priors': 'Priors in this analysis, the full lineup',
  'generate.priors.description': 'Description (the lore)',
  'generate.priors.change': 'Not feeling these? Change them in the <step>Priors</step> step.',

  'mcmc.name.help': 'BEAST will drop {stem}.log, {stem}.trees, {stem}.ops and {stem}.chkpt, say less',
  'mcmc.hmc.inUse': 'Hamiltonian Monte Carlo operators in this analysis (HMC understood the assignment):',
  'mcmc.hmc.available':
    'Models in this analysis with gradient-based operators: {models}. ngl some use them only with particular settings; the Operators step spills what is actually in use.',
  'mcmc.hmc.none': 'No model in this analysis has gradient-based operators. zero gradient rizz, and that’s valid.',

  'settings.nothing': 'This template asks for nothing, so low maintenance: it is ready to generate once it has data.',
  'settings.rest':
    'The template decides everything else, main character behaviour. <all>Show all steps</all> to see or change it, or go on to <generate>Generate</generate>.',

  'operators.about': 'operators, fr',
  'operators.info':
    'Operators propose new values during the MCMC, like a group chat pitching plans. The weight sets how often each one is used; tuning values glow up automatically as the chain runs, no effort from you.',
  'operators.use.of': 'Use {operator} (bet)',
  'operators.weight.of': 'Weight of {operator}, how much we stan it',
  'operators.tuning.of': '{tuning} of {operator}',

  'priors.about': 'priors, fr',
  'priors.info':
    'Each model sets a default prior for its parameters, and tbh the defaults are valid. Changes made here are kept if the model is repartitioned, so your edits won’t get ghosted.',
  'priors.initial': 'Initial value (starter pack)',
  'priors.prior.of': 'Prior for {parameter}, pick your vibe',
  'priors.parameter.of': '{name} of the prior for {parameter}',
  'priors.initial.of': 'Initial value of {parameter} (where it starts its era)',

  'saveTemplate.about': 'saving a template',
  'saveTemplate.info':
    'A template holds the models and settings of this analysis without the data, so the same design can be applied to other datasets, here or on the command line. it’s the vibe without the receipts: sequences, metadata and the taxa in taxon sets are left out.',
  'saveTemplate.description': 'What the template is for (the pitch)',
  'saveTemplate.description.about': 'the description',
  'saveTemplate.description.info': 'Shown to whoever uses the template. Say what kind of data it suits, bestie, don’t leave them guessing.',
  'saveTemplate.expects': 'The template will expect of the data, periodt:',
  'saveTemplate.download': 'Download {file} (it’s yours now)',
  'saveTemplate.ask.title': 'Settings to ask for',
  'saveTemplate.ask.ticked': '{n} ticked ✨',
  'saveTemplate.ask.about': 'the settings to ask for',
  'saveTemplate.ask.info':
    'Tick the settings that whoever uses the template should be asked for. The value here is offered as the starting value. Everything else is decided by the template, no notes.',
  'saveTemplate.ask.for': 'Ask for {setting}, pls',
  'saveTemplate.default': 'default (it’s fine fr)',
  'saveTemplate.yes': 'Yes (bet)',
  'saveTemplate.no': 'No (not it)',

  'start.about': 'templates',
  'start.info':
    'A template is a ready-made design for an analysis, it already understood the assignment. It asks for a few settings and takes care of the rest; you can still see and change everything by showing all the steps. Any analysis can be saved as a template of your own, in the Save as template step when all steps are shown.',
  'start.choose': 'Choose a design for the analysis. vibe check time 👀',
  'start.dataKept': 'The data you have loaded are kept, we would never ghost them.',
  'start.openFile': 'Open a template file (bring your own)',
  'start.stepByStep': 'Design the analysis step by step, main character mode',
  'start.modules': 'Extra modules (side quests)',
  'start.modules.about': 'extra modules',
  'start.modules.info':
    'A module adds a model to BEAUtique: a substitution model, a clock, a tree prior or a trait model. Modules that are not built in come as JavaScript files, and so do translations of modules. Loaded files only last until the page is reloaded, then they’re gone, ghosted; load them again before opening a project that uses them.',
  'start.modules.load': 'Load module files (drop them in)',
  'start.modules.trust': 'A module is a program that runs in this page. Load only files from people you trust. if the file is sus, it’s a no.',
  'start.modules.translations': 'Translations of modules ({languages}), we love to see it',
};
