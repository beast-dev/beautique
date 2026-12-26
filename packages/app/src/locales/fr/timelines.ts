import type { timelineSteps as en } from '../en/timelines';

/** The Timelines and Traits steps, and the picture of a timeline. */
export const timelineSteps: Partial<Record<keyof typeof en, string>> = {
  // ---- Timelines
  'timelines.about': 'les timelines',
  'timelines.info':
    'Une timeline divise le temps en époques. Les modèles qui changent au cours du temps, tels que Local clocks in epochs et Birth-death-sampling in epochs, en utilisent chacun une. Plusieurs modèles peuvent partager une même timeline.',
  'timelines.name': 'Nom',
  'timelines.name.about': 'le nom de la timeline',
  'timelines.name.info':
    'Le nom distingue les timelines entre elles, et c’est sous ce nom qu’un modèle qui change au cours du temps les propose. Il ne peut pas contenir d’espaces.',
  'timelines.epochs': 'Époques',
  'timelines.noName': '(sans nom)',
  'timelines.notComplete': 'incomplète',
  'timelines.describe':
    '{n, plural, one {# époque} other {# époques}}{unused, plural, =0 {} one { (# transition postérieure au tip le plus récent, non utilisée)} other { (# transitions postérieures au tip le plus récent, non utilisées)}}',
  'timelines.remove.of': 'Supprimer {name}',
  'timelines.add': 'Ajouter une timeline',
  'timelines.timesGiven': 'Les temps sont exprimés en {scale} ; ce choix se fait à l’étape <step>Dates des tips</step>.',
  'timelines.timesGiven.undated':
    'Les tips n’ont pas de dates : les temps sont donc exprimés en années avant le présent. Avec une date d’origine, définie à l’étape <step>Dates des tips</step>, ils peuvent être donnés sous forme de dates.',
  // the names of the time scales as they are written inside a sentence
  'timelines.scale.calendar': 'dates calendaires',
  'timelines.scale.decimal': 'années décimales',
  'timelines.scale.age': 'temps avant le présent',

  // ---- Timelines: the timeline being edited
  'timelines.kind': 'Définition des époques',
  'timelines.kind.about': 'la définition des époques',
  'timelines.kind.info':
    'Une timeline se définit de l’une de deux façons. En **époques de durée égale**, elle est un nombre d’époques et la durée de chacune, comptées en remontant depuis le présent. Par ses **transitions**, elle est le moment de chaque passage d’une époque à la suivante, et les époques peuvent alors être de n’importe quelle durée. Les transitions sont des dates ou des temps avant le présent, selon l’échelle de temps de l’étape Dates des tips ; lorsque le présent n’a pas de date, ce sont des temps avant le présent.',
  'timelines.kind.regular': 'Époques de durée égale',
  'timelines.kind.dates': 'Transitions à des dates',
  'timelines.kind.dates.calendar': 'Transitions à des dates calendaires',
  'timelines.kind.dates.decimal': 'Transitions à des années décimales',
  'timelines.kind.heights': 'Transitions à des temps avant l’échantillon le plus récent',
  'timelines.kind.heights.undated': 'Transitions à des temps avant le présent',
  'timelines.count': 'Nombre d’époques',
  'timelines.count.about': 'le nombre d’époques',
  'timelines.count.info': 'Y compris l’époque la plus ancienne, qui n’a pas de fin.',
  'timelines.duration': 'Durée de chaque époque',
  'timelines.duration.about': 'la durée',
  'timelines.duration.info':
    'Les époques sont comptées en remontant depuis l’origine de l’échelle de temps si elle est définie à l’étape Dates des tips, sinon depuis l’échantillon le plus récent.',
  'timelines.duration.units': 'Unité de la durée',
  'timelines.dates': 'Dates des transitions',
  'timelines.dates.about': 'les dates des transitions',
  'timelines.dates.info':
    '{scale, select, calendar {Une date s’écrit yyyy-MM-dd} decimal {Une date est une année décimale, par exemple 2020.5} other {Une date s’écrit yyyy-MM-dd ou sous forme d’année décimale}} et doit être antérieure à {before, select, origin {l’origine, qui est la date des tips} other {l’échantillon le plus récent}}.',
  'timelines.date.of': 'Date de la transition {n}',
  'timelines.date.remove': 'Supprimer la date de la transition {n}',
  'timelines.date.add': 'Ajouter une date',
  'timelines.heights': 'Temps des transitions, en années avant l’échantillon le plus récent',
  'timelines.heights.undated': 'Temps des transitions, en années avant le présent',
  'timelines.heights.about': 'les temps des transitions',
  'timelines.heights.info':
    'Un temps est un nombre d’années avant {before, select, present {le présent} other {l’échantillon le plus récent}}, et doit être supérieur à zéro. Les temps peuvent être donnés dans n’importe quel ordre, et deux d’entre eux ne peuvent pas être identiques.',
  'timelines.height.of': 'Temps de la transition {n}',
  'timelines.height.remove': 'Supprimer le temps de la transition {n}',
  'timelines.height.add': 'Ajouter un temps',

  // ---- Timelines: the table of epochs
  'timelines.table.epoch': 'Époque',
  'timelines.table.from': 'De',
  'timelines.table.from.year': 'De (année décimale)',
  'timelines.table.from.ago': 'De (années en arrière)',
  'timelines.table.to': 'À',
  'timelines.table.to.year': 'À (année décimale)',
  'timelines.table.to.ago': 'À (années en arrière)',
  'timelines.after':
    '{n, plural, one {Une transition se situe} other {# transitions se situent}} après le tip le plus récent, là où il n’y a pas d’arbre. {n, plural, one {Elle est représentée en pointillés et exclue} other {Elles sont représentées en pointillés et exclues}} de l’analyse ; l’époque 1 est donc l’époque la plus récente que l’arbre atteint.',
  'timelines.showingFirst': 'Affichage des {shown} premières sur {n, plural, one {# époque} other {# époques}}.',

  // ---- The picture of a timeline
  'chart.label': 'Timeline à {n, plural, one {# époque} other {# époques}}',
  'chart.mostRecent': 'Le tip le plus récent',
  'chart.present': '{from, select, origin {L’origine} other {Le tip le plus récent}} : {date}',
  'chart.transition': 'Transition à {date}',
  'chart.transition.unused': 'Transition à {date} : postérieure au tip le plus récent, donc non utilisée',
  'chart.yearsBefore': 'années avant {from, select, origin {l’origine} other {le tip le plus récent}}',

  // ---- Traits
  'traits.noData': 'Chargez d’abord des données de séquences.',
  'traits.about': 'les traits',
  'traits.info':
    'Un trait est une valeur attribuée à chaque taxon, par exemple le lieu où il a été échantillonné, qui est analysée avec les séquences. Un trait discret est un état parmi un ensemble d’états, par exemple un pays ; un trait continu est un ou plusieurs nombres, par exemple une latitude et une longitude. Les valeurs proviennent des étiquettes de taxons ou d’une table de métadonnées chargée à l’étape Données.',
  'traits.name': 'Nom',
  'traits.name.about': 'le nom du trait',
  'traits.name.info':
    'Le nom distingue les traits entre eux. Il figure au début des noms des paramètres du trait dans le fichier BEAST et dans le journal, et désigne le trait dans les arbres qu’écrit BEAST. Il ne peut pas contenir d’espaces, ni être le nom d’un taxon set.',
  'traits.type': 'Type',
  'traits.model': 'Modèle',
  'traits.noName': '(sans nom)',
  'traits.remove.of': 'Supprimer {name}',
  'traits.add.discrete': 'Ajouter discret',
  'traits.add.continuous': 'Ajouter continu',

  // ---- Traits: the trait being edited
  'traits.values': 'Valeurs',
  'traits.values.about': 'les valeurs du trait',
  'traits.values.info':
    'D’où est lue la valeur de chaque taxon : une colonne d’une table de métadonnées chargée à l’étape Données, ou un champ des étiquettes de taxons, divisées par `|`, `_` ou `/`. Chaque choix donne un exemple de ce qu’il contient. {type, select, discrete {Chaque valeur différente est un état du trait.} other {Les valeurs doivent être des nombres ; un trait de plusieurs nombres, par exemple une latitude et une longitude, a une source pour chacun.}} Un taxon sans valeur est conservé dans l’analyse, avec une valeur inconnue.',
  'traits.value.nth': 'Valeur {n}',
  'traits.source.column': '{column} ({table} ; p. ex. {example})',
  'traits.source.labelField': 'Champ {n} de l’étiquette, séparée par {delimiter} (p. ex. {example})',

  // ---- Traits: what the values are
  'traits.states.summary':
    '{states, plural, one {<strong>#</strong> état} other {<strong>#</strong> états}} parmi {taxa, plural, one {# taxon} other {# taxons}}{missing, plural, =0 {} one { ; # taxon n’a pas de valeur} other { ; # taxons n’ont pas de valeur}}.',
  'traits.states.state': 'État',
  'traits.states.taxa': 'Taxons',
  'traits.states.showingFirst': '{n, plural, one {Affichage du premier état} other {Affichage des # premiers états}}.',
  'traits.values.summary':
    '{taxa, plural, one {# taxon a des valeurs} other {# taxons ont des valeurs}}{missing, plural, =0 {} one { ; # n’en a pas} other { ; # n’en ont pas}}.',
  'traits.values.value': 'Valeur',
  'traits.values.lowest': 'Minimum',
  'traits.values.highest': 'Maximum',
  'traits.values.mean': 'Moyenne',
  'traits.values.stdev': 'Écart-type',
  'traits.summary': 'Valeurs du trait',
  'traits.plot.map': 'Une carte des lieux {n, plural, one {d’# taxon} other {de # taxons}}',
  'traits.plot.scatter': 'Les valeurs {n, plural, one {d’# taxon} other {de # taxons}} : {x} en abscisse et {y} en ordonnée',
  'traits.plot.line': 'Les valeurs de {x} {n, plural, one {d’# taxon} other {de # taxons}}',
  'traits.plot.point': '{n, plural, one {# taxon} other {# taxons}} : {taxa}{more, plural, =0 {} one { et # autre} other { et # autres}}',
  'traits.plot.across': 'Abscisse',
  'traits.plot.up': 'Ordonnée',

  // ---- Le concepteur de GLM : les prédicteurs des taux entre les états d’un trait discret
  'predictors.include': 'Inclure',
  'predictors.include.help': 'Indique si le prédicteur fait partie du modèle',
  'predictors.include.of': 'Inclure {name}',
  'predictors.name': 'Prédicteur',
  'predictors.name.of': 'Nom du prédicteur {n}',
  'predictors.unnamed': 'prédicteur {n}',
  'predictors.values': 'Valeurs',
  'predictors.values.matrix': 'Chaque paire d’états',
  'predictors.values.vector': 'Chaque état',
  'predictors.values.range': 'de {min} à {max}',
  'predictors.source': 'Lu dans {file}',
  'predictors.log': 'Log',
  'predictors.log.help': 'Logarithme : utiliser le logarithme des valeurs. Elles doivent toutes être supérieures à zéro.',
  'predictors.log.of': 'Utiliser le logarithme de {name}',
  'predictors.standardize': 'Std',
  'predictors.standardize.help':
    'Standardiser : soustraire la moyenne des valeurs et diviser par leur écart-type, après passage au logarithme. Les coefficients de prédicteurs standardisés sont comparables entre eux.',
  'predictors.standardize.of': 'Standardiser {name}',
  'predictors.origin': 'Origine',
  'predictors.origin.help': 'Origine. Pour une valeur par état : utiliser la valeur de l’état de départ du changement',
  'predictors.origin.of': 'Utiliser {name} de l’état de départ du changement',
  'predictors.destination': 'Dest',
  'predictors.destination.help': 'Destination. Pour une valeur par état : utiliser la valeur de l’état d’arrivée du changement',
  'predictors.destination.of': 'Utiliser {name} de l’état d’arrivée du changement',
  'predictors.remove.of': 'Supprimer {name}',
  'predictors.none': 'Aucun prédicteur pour l’instant.',
  'predictors.summary':
    '{columns, plural, =0 {Aucun coefficient} one {# coefficient} other {# coefficients}} à estimer, pour les {rates} taux entre {states} états.',
  'predictors.add': 'Ajouter des prédicteurs…',
  'predictors.formats':
    'Un fichier de prédicteurs est une table dont les valeurs sont séparées par des tabulations, des virgules ou des espaces. Ce peut être une matrice avec les états en haut et sur le côté, chaque valeur portant sur un changement de l’état de sa ligne vers l’état de sa colonne ; une ligne par état avec une colonne par prédicteur ; ou une liste de paires d’états (départ, puis arrivée) avec une colonne par prédicteur. Les états sont nommés comme dans le trait. Un fichier peut contenir plus d’états que le trait n’en a.',
};
