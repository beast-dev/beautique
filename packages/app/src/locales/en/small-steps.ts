/** The Generate, MCMC, Settings, Operators, Priors, Save as template and Template steps. */
export const smallSteps = {
  'generate.notYet': 'The analysis cannot be generated yet:',
  'generate.summary':
    '{taxa, plural, one {# taxon} other {# taxa}}, {partitions, plural, one {# partition} other {# partitions}}, {priors, plural, one {# parameter} other {# parameters}} with priors, {operators, plural, one {# operator} other {# operators}}.',
  'generate.download': 'Download {file}',
  'generate.priors': 'Priors in this analysis',
  'generate.priors.parameter': 'Parameter',
  'generate.priors.prior': 'Prior',
  'generate.priors.description': 'Description',
  'generate.priors.change': 'Change these in the <step>Priors</step> step.',

  'mcmc.analysis': 'Analysis',
  'mcmc.name.help': 'BEAST will write {stem}.log, {stem}.trees, {stem}.ops and {stem}.chkpt',
  'mcmc.hmc.inUse': 'Hamiltonian Monte Carlo operators in this analysis:',
  'mcmc.hmc.available':
    'Models in this analysis with gradient-based operators: {models}. Some use them only with particular settings; the Operators step shows what is in use.',
  'mcmc.hmc.none': 'No model in this analysis has gradient-based operators.',

  'settings.nothing': 'This template asks for nothing: it is ready to generate once it has data.',
  'settings.rest': 'The template decides everything else. <all>Show all steps</all> to see or change it, or go on to <generate>Generate</generate>.',

  'operators.about': 'operators',
  'operators.info':
    'Operators propose new values during the MCMC. The weight sets how often each one is used; tuning values are adjusted automatically as the chain runs.',
  'operators.use': 'Use',
  'operators.operator': 'Operator',
  'operators.model': 'Model',
  'operators.weight': 'Weight',
  'operators.tuning': 'Tuning',
  'operators.use.of': 'Use {operator}',
  'operators.weight.of': 'Weight of {operator}',
  'operators.tuning.of': '{tuning} of {operator}',

  'priors.about': 'priors',
  'priors.info': 'Each model sets a default prior for its parameters. Changes made here are kept if the model is repartitioned.',
  'priors.parameter': 'Parameter',
  'priors.prior': 'Prior',
  'priors.parameters': 'Prior parameters',
  'priors.initial': 'Initial value',
  'priors.prior.of': 'Prior for {parameter}',
  'priors.parameter.of': '{name} of the prior for {parameter}',
  'priors.initial.of': 'Initial value of {parameter}',

  'saveTemplate.about': 'saving a template',
  'saveTemplate.info':
    'A template holds the models and settings of this analysis without the data, so that the same design can be applied to other datasets, here or on the command line. Sequences, metadata and the taxa in taxon sets are left out.',
  'saveTemplate.description': 'What the template is for',
  'saveTemplate.description.about': 'the description',
  'saveTemplate.description.info': 'Shown to whoever uses the template. Say what kind of data it suits.',
  'saveTemplate.expects': 'The template will expect of the data:',
  'saveTemplate.download': 'Download {file}',
  'saveTemplate.ask.title': 'Settings to ask for',
  'saveTemplate.ask.ticked': '{n} ticked',
  'saveTemplate.ask.about': 'the settings to ask for',
  'saveTemplate.ask.info':
    'Tick the settings that whoever uses the template should be asked for. The value here is offered as the starting value. Everything else is decided by the template.',
  'saveTemplate.ask': 'Ask',
  'saveTemplate.setting': 'Setting',
  'saveTemplate.value': 'Value',
  'saveTemplate.ask.for': 'Ask for {setting}',
  'saveTemplate.default': 'default',
  'saveTemplate.yes': 'Yes',
  'saveTemplate.no': 'No',

  'start.about': 'templates',
  'start.info':
    'A template is a ready-made design for an analysis. It asks for a few settings and takes care of the rest; you can still see and change everything by showing all the steps. Any analysis can be saved as a template of your own, in the Save as template step when all steps are shown.',
  'start.choose': 'Choose a design for the analysis.',
  'start.dataKept': 'The data you have loaded are kept.',
  'start.openFile': 'Open a template file',
  'start.stepByStep': 'Design the analysis step by step',
  'start.modules': 'Extra modules',
  'start.modules.about': 'extra modules',
  'start.modules.info':
    'A module adds a model to BEAUtique: a substitution model, a clock, a tree prior or a trait model. Modules that are not built in come as JavaScript files, and so do translations of modules. Loaded files last until the page is reloaded; load them again before opening a project that uses them.',
  'start.modules.load': 'Load module files',
  'start.modules.trust': 'A module is a program that runs in this page. Load only files from people you trust.',
  'start.modules.module': 'Module',
  'start.modules.kind': 'Kind',
  'start.modules.file': 'File',
  'start.modules.translations': 'Translations of modules ({languages})',
} satisfies Record<string, string>;
