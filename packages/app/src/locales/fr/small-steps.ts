import type { smallSteps as en } from '../en/small-steps';

/** The Generate, MCMC, Settings, Operators, Priors, Save as template and Template steps. */
export const smallSteps: Partial<Record<keyof typeof en, string>> = {
  'generate.notYet': 'L’analyse ne peut pas encore être générée :',
  'generate.summary':
    '{taxa, plural, one {# taxon} other {# taxons}}, {partitions, plural, one {# partition} other {# partitions}}, {priors, plural, one {# paramètre} other {# paramètres}} avec prior, {operators, plural, one {# opérateur} other {# opérateurs}}.',
  'generate.download': 'Télécharger {file}',
  'generate.priors': 'Priors de cette analyse',
  'generate.priors.parameter': 'Paramètre',
  'generate.priors.description': 'Description',
  'generate.priors.change': 'Ils se modifient à l’étape <step>Priors</step>.',

  'mcmc.analysis': 'Analyse',
  'mcmc.name.help': 'BEAST écrira {stem}.log, {stem}.trees, {stem}.ops et {stem}.chkpt',
  'mcmc.hmc.inUse': 'Opérateurs Hamiltonian Monte Carlo dans cette analyse :',
  'mcmc.hmc.available':
    'Modèles de cette analyse disposant d’opérateurs fondés sur le gradient : {models}. Certains ne les emploient qu’avec des réglages particuliers ; l’étape Operators montre ce qui est utilisé.',
  'mcmc.hmc.none': 'Aucun modèle de cette analyse ne dispose d’opérateurs fondés sur le gradient.',

  'settings.nothing': 'Ce template ne demande rien : il est prêt à être généré dès qu’il a des données.',
  'settings.rest': 'Le template décide de tout le reste. <all>Affichez toutes les étapes</all> pour le voir ou le modifier, ou passez à <generate>Generate</generate>.',

  'operators.about': 'les opérateurs',
  'operators.info':
    'Les opérateurs proposent de nouvelles valeurs au cours de la MCMC. Le poids fixe la fréquence d’utilisation de chacun ; les valeurs d’ajustement sont adaptées automatiquement pendant l’exécution de la chaîne.',
  'operators.use': 'Utiliser',
  'operators.operator': 'Opérateur',
  'operators.model': 'Modèle',
  'operators.weight': 'Poids',
  'operators.tuning': 'Ajustement',
  'operators.use.of': 'Utiliser {operator}',
  'operators.weight.of': 'Poids de {operator}',
  'operators.tuning.of': '{tuning} de {operator}',

  'priors.about': 'les priors',
  'priors.info': 'Chaque modèle fixe un prior par défaut pour ses paramètres. Les modifications faites ici sont conservées si le modèle est repartitionné.',
  'priors.parameter': 'Paramètre',
  'priors.parameters': 'Paramètres du prior',
  'priors.initial': 'Valeur initiale',
  'priors.prior.of': 'Prior de {parameter}',
  'priors.parameter.of': '{name} du prior de {parameter}',
  'priors.initial.of': 'Valeur initiale de {parameter}',

  'saveTemplate.about': 'l’enregistrement d’un template',
  'saveTemplate.info':
    'Un template contient les modèles et les réglages de cette analyse sans les données, de sorte que le même plan d’analyse puisse être appliqué à d’autres jeux de données, ici ou en ligne de commande. Les séquences, les métadonnées et les taxons des taxon sets n’y figurent pas.',
  'saveTemplate.description': 'À quoi sert le template',
  'saveTemplate.description.about': 'la description',
  'saveTemplate.description.info': 'Présentée à la personne qui utilise le template. Indiquez à quel type de données il convient.',
  'saveTemplate.expects': 'Le template attendra des données :',
  'saveTemplate.download': 'Télécharger {file}',
  'saveTemplate.ask.title': 'Réglages à demander',
  'saveTemplate.ask.ticked': '{n, plural, one {# coché} other {# cochés}}',
  'saveTemplate.ask.about': 'les réglages à demander',
  'saveTemplate.ask.info':
    'Cochez les réglages à demander à la personne qui utilisera le template. La valeur indiquée ici est proposée comme valeur de départ. Tout le reste est décidé par le template.',
  'saveTemplate.ask': 'Demander',
  'saveTemplate.setting': 'Réglage',
  'saveTemplate.value': 'Valeur',
  'saveTemplate.ask.for': 'Demander {setting}',
  'saveTemplate.default': 'par défaut',
  'saveTemplate.yes': 'Oui',
  'saveTemplate.no': 'Non',

  'start.about': 'les templates',
  'start.info':
    'Un template est un plan d’analyse prêt à l’emploi. Il demande quelques réglages et se charge du reste ; vous pouvez toujours tout voir et tout modifier en affichant toutes les étapes. Toute analyse peut être enregistrée comme template personnel, à l’étape Save as template lorsque toutes les étapes sont affichées.',
  'start.choose': 'Choisissez un plan pour l’analyse.',
  'start.dataKept': 'Les données que vous avez chargées sont conservées.',
  'start.openFile': 'Ouvrir un fichier de template',
  'start.stepByStep': 'Concevoir l’analyse étape par étape',
  'start.modules': 'Modules supplémentaires',
  'start.modules.about': 'les modules supplémentaires',
  'start.modules.info':
    'Un module ajoute un modèle à BEAUtique : un modèle de substitution, une horloge, un tree prior ou un modèle de trait. Les modules qui ne sont pas intégrés se présentent sous forme de fichiers JavaScript, de même que les traductions de modules. Les fichiers chargés sont conservés jusqu’au rechargement de la page ; chargez-les de nouveau avant d’ouvrir un projet qui les utilise.',
  'start.modules.load': 'Charger des fichiers de module',
  'start.modules.trust': 'Un module est un programme qui s’exécute dans cette page. Ne chargez que des fichiers provenant de personnes de confiance.',
  'start.modules.module': 'Module',
  'start.modules.kind': 'Type',
  'start.modules.file': 'Fichier',
  'start.modules.translations': 'Traductions de modules ({languages})',
};
