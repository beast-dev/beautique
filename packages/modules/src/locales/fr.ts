/** The built-in modules and templates in French. The keys of a module are those of its own `translations`. */
import type { BuiltinTranslations } from '../index';

/** The options shared by the clock models (`clock/rate.ts`). */
const rateOptions = {
  'options.rateMode.label': 'Taux de l’horloge',
  'options.rateMode.choices.estimate': 'Estimer',
  'options.rateMode.choices.fixed': 'Fixe',
  'options.fixedRate.label': 'Taux fixé',
  'options.fixedRate.units': 'substitutions par site et par an',
};

/** The options and the parameter shared by the nucleotide substitution models (`substitution/frequencies.ts`). */
const frequencies = {
  'options.frequencies.label': 'Fréquences des bases',
  'options.frequencies.choices.estimated': 'Estimées',
  'options.frequencies.choices.equal': 'Toutes égales (fixées)',
  'parameters.frequencies': 'Fréquences des bases',
};

/** The description of the time of origin of a birth-death process (`treePrior/origin.ts`). */
const doublingTime = {
  'options.logDoublingTime.label': 'Enregistrer le temps de doublement calculé à partir du taux de croissance',
  'options.logDoublingTime.help':
    'Le temps que met la population à doubler au taux de croissance, écrit dans le journal avec les paramètres. Le taux de croissance est supposé être par an. Le temps de doublement est enregistré comme 0 quand le taux de croissance est inférieur à 0.',
  'options.doublingTimeUnits.label': 'Unités du temps de doublement',
  'options.doublingTimeUnits.help': 'Une année compte ici 365 jours, un mois un douzième d’année et une semaine 7 jours.',
  'options.doublingTimeUnits.choices.days': 'Jours',
  'options.doublingTimeUnits.choices.weeks': 'Semaines',
  'options.doublingTimeUnits.choices.months': 'Mois',
  'options.doublingTimeUnits.choices.years': 'Années',
};

const origin = 'Temps d’origine du processus, avant l’échantillon le plus récent (doit être plus ancien que la racine)';

const fr: BuiltinTranslations = {
  modules: {
    // substitution models
    'substitution.hky': {
      description: 'Deux taux de substitution : transitions et transversions, avec des fréquences des bases inégales.',
      ...frequencies,
      'parameters.kappa': 'Rapport des taux de transition et de transversion de HKY',
    },
    'substitution.gtr': {
      description: 'Le modèle général réversible dans le temps : un taux distinct pour chacune des six paires de bases.',
      ...frequencies,
      'parameters.gtr.rates': 'Taux de substitution relatifs de GTR (AC, AG, AT, CG, CT, GT)',
    },

    // among-site rate heterogeneity
    'siteHeterogeneity.gamma': {
      description: 'Les taux varient entre sites selon une loi gamma discrétisée.',
      'options.categories.label': 'Nombre de catégories de taux',
      'parameters.alpha': 'Paramètre de forme de la loi gamma des taux entre sites',
    },
    'siteHeterogeneity.freerates': {
      description:
        'Les taux varient entre sites selon un nombre de catégories, chacune ayant un taux et une proportion des sites qui sont estimés, sans qu’aucune loi ne leur soit supposée. La moyenne des taux sur les sites vaut 1.',
      'options.categories.label': 'Nombre de catégories de taux',
      'messages.rates': 'Taux relatif de chacune des {k} catégories de taux (leur moyenne sur les sites vaut 1)',
      'messages.weights': 'Proportion des sites dans chacune des {k} catégories de taux',
    },

    // molecular clocks
    'clock.strict': {
      description: 'Un seul taux d’évolution pour toutes les branches de l’arbre.',
      ...rateOptions,
      'parameters.clock.rate': 'Taux de substitution',
    },
    'clock.uncorrelated': {
      description:
        'Chaque branche a son propre taux, tiré indépendamment d’une loi commune. Avec les opérateurs fondés sur le gradient (étape MCMC), le relaxed clock lognormal est échantillonné par Hamiltonian Monte Carlo.',
      'options.distribution.label': 'Loi des taux entre branches',
      ...rateOptions,
      'parameters.ucld.mean': 'Taux de substitution moyen du relaxed clock',
      'parameters.ucgd.mean': 'Taux de substitution moyen du relaxed clock',
      'parameters.uced.mean': 'Taux de substitution moyen du relaxed clock',
      'parameters.ucld.stdev': 'Échelle du relaxed clock : ampleur de la variation des taux entre branches',
      'parameters.branchRates.rates': 'Taux relatif de chaque branche',
      'messages.spread.ucld.stdev': 'Écart-type du relaxed clock : ampleur de la variation des taux entre branches',
      'messages.spread.ucgd.shape': 'Paramètre de forme du relaxed clock : ampleur de la variation des taux entre branches',
    },
    'clock.shrinkage': {
      description:
        'Les taux sont hérités le long de l’arbre et ne changent entre une branche et sa branche parente que là où les données l’exigent : un prior qui rétrécit la plupart des changements vers zéro trouve les local clocks sans qu’il faille les spécifier. Toujours échantillonné par Hamiltonian Monte Carlo.',
      ...rateOptions,
      'parameters.clock.rate': 'Taux de substitution global',
      'parameters.substBranchRates.rates': 'Taux relatif de chaque branche',
      'parameters.globalScale': 'Ampleur globale des changements de taux entre une branche et sa branche parente',
    },
    'clock.localClade': {
      description:
        'Un taux de fond pour l’arbre, avec un taux différent sur les branches de chaque clade choisi. Les clades sont des taxon sets ; le taux s’applique en dessous de l’ancêtre commun le plus récent du taxon set.',
      'options.clades.label': 'Clades ayant leur propre taux',
      'options.clades.help': 'Les taxon sets se créent à l’étape Taxon sets.',
      'options.includeStem.label': 'Le taux du clade s’applique aussi à la branche menant au clade',
      'options.relative.label': 'Les taux des clades sont des multiples du taux de fond',
      'options.relative.help': 'Sinon, le taux de chaque clade est un taux à part entière.',
      ...rateOptions,
      'parameters.clock.rate': 'Taux de substitution de fond',
      'messages.cladeSize': 'Local clocks on clades : le taxon set « {name} » doit compter au moins deux taxons',
      'messages.relativeCladeRate': 'Taux dans le clade {name}, en multiple du taux de fond',
      'messages.cladeRate': 'Taux de substitution dans le clade {name}',
    },
    'clock.epoch': {
      description:
        'Le taux change à des temps fixés : toutes les lignées ont le même taux au sein d’une époque de la timeline choisie. Une branche qui traverse une transition reçoit la moyenne des taux pondérée par le temps.',
      'options.timeline.label': 'Timeline',
      'options.timeline.help': 'Les timelines se créent à l’étape Timelines.',
      'messages.needsDates':
        'Le modèle Local clocks in epochs exige des tips datés, afin que les époques et les taux soient sur une échelle de temps',
      'messages.epochRate': 'Taux de substitution dans l’époque {n} ({epoch})',
    },

    // the tree and the starting tree
    'tree.timeTree': {
      'messages.tips': 'tips',
      description:
        'Un arbre enraciné dont les longueurs de branche sont en unités de temps, échantillonné par des mouvements subtree leap.',
    },
    'startingTree.random': {
      description:
        'Un arbre initial simulé sous un coalescent à taille constante, respectant les tip dates et les taxon sets contraints à former des clades.',
      'options.popSize.label': 'Taille de population pour la simulation',
      'options.popSize.help': 'Des valeurs plus grandes donnent un arbre initial plus profond.',
      'options.rootHeight.label': 'Hauteur de la racine',
      'options.rootHeight.help':
        'L’arbre simulé est remis à l’échelle à cette hauteur. Laisser vide pour conserver la hauteur simulée, sauf si le tree prior exige que l’arbre commence en dessous d’un temps d’origine.',
      'options.rootHeight.units': 'années avant l’échantillon le plus récent',
    },

    // tree priors
    'treePrior.constant': {
      description: 'Un tree prior coalescent, avec une population de taille efficace constante.',
      'parameters.constant.popSize': 'Taille efficace de population (à l’échelle du temps de génération)',
    },
    'treePrior.exponential': {
      description: 'Un tree prior coalescent, avec une population en croissance (ou en déclin) exponentielle.',
      'parameters.exponential.popSize': 'Taille efficace de population au moment de l’échantillon le plus récent',
      'parameters.exponential.growthRate': 'Taux de croissance exponentielle par an',
      ...doublingTime,
    },
    'treePrior.logistic': {
      description:
        'Un tree prior coalescent, avec une population en croissance logistique : exponentielle d’abord, puis plus lente à l’approche de sa taille au moment de l’échantillon le plus récent. t50 est le temps avant l’échantillon le plus récent auquel la population avait la moitié de cette taille.',
      'parameters.logistic.popSize': 'Taille efficace de population au moment de l’échantillon le plus récent',
      'parameters.logistic.growthRate': 'Taux de croissance logistique par an',
      'parameters.logistic.t50': 'Temps avant l’échantillon le plus récent auquel la population avait la moitié de sa taille d’alors',
      ...doublingTime,
    },
    'treePrior.skygrid': {
      'messages.populationSizes': 'tailles de population',
      description:
        'Un prior coalescent non paramétrique : la taille efficace de population change aux transitions d’une timeline, d’une époque à la suivante, lissée par un champ aléatoire de Markov gaussien. Au-delà de la dernière transition, la taille est celle de la dernière époque.',
      'options.timeline.label': 'Timeline',
      'options.timeline.help':
        'Les moments où la taille de population peut changer : elle a une valeur dans chaque époque de la timeline, et la dernière transition est la fin de la grille. Avec des tips datés, une timeline est créée d’après les dates ; sans dates, il faut en choisir une. Les timelines se créent à l’étape Timelines.',
      'parameters.skygrid.logPopSize': 'Logarithme de la taille efficace de population dans chaque époque de la timeline, la plus récente d’abord',
      'parameters.skygrid.precision': 'Précision du lissage entre tailles de population adjacentes',
    },
    'treePrior.birthDeathSampling': {
      description:
        'Un tree prior birth-death, avec des taux de naissance, de mort et d’échantillonnage constants au cours du temps. Adaptée aux arbres d’une épidémie échantillonnée tout au long de son déroulement.',
      'parameters.bdss.birthRate': 'Taux de naissance (transmission), par lignée et par an',
      'parameters.bdss.relativeDeathRate': 'Taux de mort en fraction du taux de naissance',
      'parameters.bdss.psi': 'Taux d’échantillonnage des lignées au cours du temps, par lignée et par an',
      'parameters.bdss.origin': origin,
    },
    'treePrior.episodicBirthDeathSampling': {
      description:
        'Un tree prior birth-death-sampling, dont les taux de naissance, de mort et d’échantillonnage ont chacun une valeur dans chaque époque d’une timeline. Le nombre de reproduction effectif dans chaque époque est enregistré.',
      'options.timeline.label': 'Timeline',
      'options.timeline.help':
        'Les époques entre lesquelles les taux changent ; elles se créent à l’étape Timelines. Sans timeline, les taux sont constants.',
      'options.treatmentProbability.label': 'Probabilité qu’une lignée échantillonnée soit retirée',
      'options.treatmentProbability.help':
        'Avec 1, une lignée cesse de transmettre lorsqu’elle est échantillonnée, de sorte qu’aucun échantillon n’est l’ancêtre d’un autre.',
      'options.conditionOnSurvival.label': 'Conditionner sur la survie du processus jusqu’à son échantillonnage',
      'messages.rate.ebds.birthRate':
        'Taux de naissance (transmission), par lignée et par an{epochs, plural, =1 {} one {} other { (un pour chacune des # époques, la plus récente en premier)}}',
      'messages.rate.ebds.deathRate':
        'Taux de mort (fin de l’infectiosité), par lignée et par an{epochs, plural, =1 {} one {} other { (un pour chacune des # époques, la plus récente en premier)}}',
      'messages.rate.ebds.samplingRate':
        'Taux d’échantillonnage, par lignée et par an{epochs, plural, =1 {} one {} other { (un pour chacune des # époques, la plus récente en premier)}}',
      'parameters.ebds.origin': origin,
    },

    // traits
    'trait.discrete': {
      description:
        'Le trait change le long des branches de l’arbre selon une chaîne de Markov en temps continu entre ses états, et les états des ancêtres peuvent être reconstruits. Pour des lieux, il s’agit de phylogéographie discrète.',
      'options.structure.label': 'Taux entre états',
      'options.structure.choices.symmetric': 'Symétrique : le même taux dans les deux sens',
      'options.structure.choices.asymmetric': 'Asymétrique : un taux pour chaque sens',
      'options.structure.choices.glm': 'Prédit : un modèle linéaire généralisé (GLM) des taux',
      'options.bssvs.label': 'Trouver les taux nécessaires (BSSVS)',
      'options.bssvs.help':
        'Bayesian stochastic search variable selection : chaque taux peut être désactivé, avec un prior qui favorise un petit nombre de taux.',
      'options.predictors.label': 'Prédicteurs des taux',
      'options.predictors.help':
        'Le logarithme du taux d’un état vers un autre est une somme des prédicteurs, chacun multiplié par un coefficient qui est estimé. Un prédicteur est une valeur pour chaque paire d’états (la distance entre deux lieux), ou une valeur pour chaque état (la taille de sa population) utilisée pour l’état de départ d’un changement, pour son état d’arrivée, ou pour les deux.',
      'options.selectPredictors.label': 'Trouver les prédicteurs nécessaires (BSSVS)',
      'options.selectPredictors.help':
        'Chaque prédicteur peut être désactivé, avec un prior qui donne une chance sur deux qu’aucun ne soit nécessaire. La fréquence à laquelle un prédicteur est activé mesure son soutien. Sans cette option, tous les prédicteurs sont toujours dans le modèle.',
      'options.randomEffects.label': 'Effets aléatoires',
      'options.randomEffects.help':
        'Un effet propre à chaque taux, pour ce que les prédicteurs n’expliquent pas. Son prior le maintient près de zéro : une loi normale ou de Laplace de dispersion fixée (à régler à l’étape Priors), ou une loi normale dont la dispersion est estimée en même temps que les effets.',
      'options.randomEffects.choices.none': 'Aucun',
      'options.randomEffects.choices.normal': 'Prior normal',
      'options.randomEffects.choices.hierarchical': 'Prior normal de précision estimée',
      'options.randomEffects.choices.laplace': 'Prior de Laplace',
      'options.ancestralStates.label': 'Reconstruire les états des ancêtres',
      'options.ancestralStates.help':
        'Enregistre l’état reconstruit à chaque nœud des arbres. Sans cette option, les arbres ne comportent pas les états des ancêtres.',
      'options.markovJumps.label': 'Compter les changements d’état (Markov jumps)',
      'options.markovJumps.help': 'Enregistre le nombre attendu de changements d’état sur l’arbre.',
      'parameters.indicators': 'Taux activés (1) ou désactivés (0)',
      'parameters.coefIndicators': 'Prédicteurs activés (1) ou désactivés (0)',
      'messages.needsStates': 'Le trait « {name} » doit avoir au moins deux états différents',
      'messages.rate': 'Taux global de changement de {name}, en changements par an',
      'messages.relativeRates': 'Taux relatifs de changement entre les états de {name}',
      'messages.needsPredictors': 'Le GLM des taux de « {name} » nécessite au moins un prédicteur, ou des effets aléatoires',
      'messages.coefficients': 'Effet de chaque prédicteur sur le logarithme des taux entre les états de {name}',
      'messages.randomEffects': 'Effet aléatoire sur le logarithme de chaque taux entre les états de {name}',
      'messages.precision': 'Précision (1/variance) des effets aléatoires de {name}',
    },
    'trait.continuous': {
      description:
        'Les valeurs changent le long des branches de l’arbre selon une marche aléatoire (diffusion brownienne), avec un taux de diffusion qui peut différer d’une branche à l’autre. Un modèle spatial porte sur deux valeurs, les coordonnées d’un lieu : une latitude et une longitude, pour lesquelles le taux de diffusion est exprimé en distance orthodromique (km par an), ou deux coordonnées dans un plan. Il s’agit de phylogéographie continue. Un modèle multivarié porte sur un nombre quelconque de valeurs qui changent ensemble.',
      'options.rates.label': 'Taux de diffusion entre branches',
      'options.rates.choices.homogeneous': 'Le même sur toutes les branches (brownien homogène)',
      'options.space.label': 'Ce que sont les valeurs',
      'options.space.choices.multivariate': 'Multivarié',
      'values.x': 'Coordonnée X',
      'values.y': 'Coordonnée Y',
      'options.jitter.label': 'Jitter pour les tips de mêmes valeurs',
      'options.jitter.help':
        'Les tips de valeurs identiques sont écartés au hasard dans une fenêtre de cette taille, ce dont le modèle a besoin. Mettre 0 pour aucun.',
      'parameters.stdev': 'Écart-type de la loi log-normale des taux de diffusion entre branches',
      'parameters.halfDF': 'Paramètre de forme de la loi gamma des taux de diffusion entre branches',
      'messages.needsCoordinates':
        'Le trait « {name} » doit avoir deux valeurs, la latitude puis la longitude, pour être traité comme des coordonnées',
      'messages.needsPoint': 'Le trait « {name} » doit avoir deux valeurs, ses deux coordonnées, pour un modèle spatial',
    },
  },
  blocks: {
    'substitution.hky': {
      description: 'Transitions et transversions à des taux différents, avec des taux variables entre les sites. Un bon premier choix.',
    },
    'substitution.gtr': {
      description: 'Chaque paire de bases a son propre taux, avec des taux variables entre les sites. Pour les jeux de données plus grands.',
    },
    'substitution.codon': {
      title: 'Positions de codon (1+2), 3',
      description:
        'Pour des séquences codantes en phase : les positions 1 et 2 ensemble, et la position 3, ont chacune leur modèle et leur taux relatif.',
    },
    'clock.strict': { description: 'Un seul taux d’évolution sur tout l’arbre.' },
    'clock.relaxed': { description: 'Chaque branche a son propre taux, tiré d’une distribution lognormale.' },
    'tree.constant': {
      title: 'Population constante',
      description: 'Un coalescent avec une population de taille constante. Un premier aperçu rapide.',
    },
    'tree.exponential': {
      title: 'Croissance exponentielle',
      description: 'Un coalescent avec une population en croissance exponentielle, pour une épidémie récente. Donne le taux de croissance.',
    },
    'tree.skygrid': {
      description:
        'Un coalescent dont la taille de population change au cours du temps, sans supposer comment : d’une époque à l’autre d’une timeline, créée pour lui à moins que le modèle en ait déjà une.',
    },
    'tree.birthDeath': {
      description: 'Les lignées naissent, meurent et sont échantillonnées à des taux constants.',
    },
    'tree.birthDeathEpochs': {
      title: 'Nombre de reproduction au cours du temps',
      description:
        'Birth-death-sampling dont les taux changent d’une époque à l’autre d’une timeline : chaque mois pendant un an, sauf s’il existe déjà une timeline.',
    },
    'traits.discrete': {
      title: 'Phylogéographie discrète',
      description:
        'Où les lignées se sont déplacées entre un ensemble de lieux : un trait discret, lu au départ dans le deuxième champ des étiquettes de taxon, séparées par « | ».',
    },
    'traits.continuous': {
      title: 'Phylogéographie continue',
      description:
        'Comment les lignées se sont répandues dans un paysage : une relaxed random walk sur les colonnes de latitude et de longitude d’une table de métadonnées.',
    },
  },
  templates: {
    default: {
      description: 'HKY + gamma, strict clock, coalescent à taille constante. Un premier aperçu rapide d’un jeu de données.',
    },
    'outbreak-growth': {
      description:
        'Pour une épidémie récente échantillonnée sur des semaines ou des mois : HKY + gamma, strict clock et population en croissance exponentielle. Donne le taux de croissance.',
    },
    'skygrid-relaxed': {
      description:
        'Pour un virus endémique ou échantillonné sur une longue période : GTR + gamma, uncorrelated relaxed clock lognormal et Bayesian skygrid de la taille de population au cours du temps.',
    },
    'coding-skygrid': {
      description:
        'Pour un alignement codant en phase : les positions de codon 1+2 et 3 ont chacune leur propre modèle HKY + gamma et leur taux relatif, avec un strict clock et un Bayesian skygrid.',
    },
    'discrete-phylogeography': {
      description:
        'Où les lignées se sont déplacées entre un ensemble de lieux. Les noms des taxons sont des champs séparés par « | », avec le lieu dans le deuxième champ et la date dans le dernier : nom|lieu|date. HKY + gamma, strict clock, skygrid, et un modèle symétrique de déplacement avec BSSVS.',
    },
    'continuous-phylogeography': {
      description:
        'Comment les lignées se propagent dans un paysage. Nécessite une table de métadonnées dont la première colonne est le taxon et qui comporte des colonnes nommées latitude et longitude. HKY + gamma, strict clock, skygrid, et un relaxed random walk de Cauchy.',
    },
    'birth-death-epochs': {
      description:
        'Pour une épidémie : birth-death-sampling avec des taux qui changent chaque mois sur un an en remontant depuis le dernier échantillon, en enregistrant le nombre de reproduction effectif de chaque mois. HKY + gamma et strict clock.',
    },
  },
};

export default fr;
