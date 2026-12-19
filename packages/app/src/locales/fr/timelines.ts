import type { timelineSteps as en } from '../en/timelines';

/** The Timelines and Traits steps, and the picture of a timeline. */
export const timelineSteps: Partial<Record<keyof typeof en, string>> = {
  // ---- Timelines
  'timelines.about': 'les timelines',
  'timelines.info':
    'Une timeline divise le temps en époques. Les modèles qui changent au cours du temps, tels que Local clocks in epochs et Birth-death-sampling in epochs, en utilisent chacun une. Plusieurs modèles peuvent partager une même timeline.',
  'timelines.name': 'Nom',
  'timelines.epochs': 'Époques',
  'timelines.noName': '(sans nom)',
  'timelines.notComplete': 'incomplète',
  'timelines.describe':
    '{n, plural, one {# époque} other {# époques}}{unused, plural, =0 {} one { (# transition postérieure au tip le plus récent, non utilisée)} other { (# transitions postérieures au tip le plus récent, non utilisées)}}',
  'timelines.remove.of': 'Supprimer {name}',
  'timelines.add': 'Ajouter une timeline',
  'timelines.timesGiven': 'Les temps sont exprimés en {scale} ; ce choix se fait à l’étape <step>Dates des tips</step>.',
  // the names of the time scales as they are written inside a sentence
  'timelines.scale.calendar': 'dates calendaires',
  'timelines.scale.decimal': 'années décimales',
  'timelines.scale.age': 'temps avant le présent',

  // ---- Timelines: the timeline being edited
  'timelines.kind': 'Définition des époques',
  'timelines.kind.regular': 'Époques de durée égale',
  'timelines.kind.dates': 'Transitions à des dates',
  'timelines.kind.dates.calendar': 'Transitions à des dates calendaires',
  'timelines.kind.dates.decimal': 'Transitions à des années décimales',
  'timelines.kind.heights': 'Transitions à des temps avant l’échantillon le plus récent',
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
    '{scale, select, calendar {Une date s’écrit yyyy-MM-dd} decimal {Une date est une année décimale, par exemple 2020.5} other {Une date s’écrit yyyy-MM-dd ou sous forme d’année décimale}} et doit être antérieure à l’échantillon le plus récent.',
  'timelines.date.of': 'Date de la transition {n}',
  'timelines.date.remove': 'Supprimer la date de la transition {n}',
  'timelines.date.add': 'Ajouter une date',
  'timelines.heights': 'Temps des transitions, en années avant l’échantillon le plus récent',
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
    'Un trait est une valeur attribuée à chaque taxon, par exemple le lieu où il a été échantillonné, qui est analysée avec les séquences. Les valeurs proviennent des étiquettes de taxons ou d’une table de métadonnées chargée à l’étape Données.',
  'traits.name': 'Nom',
  'traits.type': 'Type',
  'traits.model': 'Modèle',
  'traits.noName': '(sans nom)',
  'traits.remove.of': 'Supprimer {name}',
  'traits.add': 'Ajouter un trait',

  // ---- Traits: the trait being edited
  'traits.type.discrete': 'Discret : un état parmi un ensemble d’états',
  'traits.type.continuous': 'Continu : un ou plusieurs nombres',
  'traits.values': 'Valeurs',
  'traits.value.first': 'Première valeur (latitude)',
  'traits.value.second': 'Deuxième valeur (longitude)',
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
};
