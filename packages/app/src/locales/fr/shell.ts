import type { shell as en } from '../en/shell';

/** The frame of the app, the names of the steps, and words used in many places. */
export const shell: Partial<Record<keyof typeof en, string>> = {
  'app.tagline': 'analyse de pathogènes',
  'app.new': 'Nouveau',
  'app.new.confirm': 'Commencer une nouvelle analyse ? Les modifications qui n’ont pas été enregistrées dans un projet seront perdues.',
  'app.open': 'Ouvrir',
  'app.saveProject': 'Enregistrer le projet',
  'app.xmlPreview': 'Aperçu XML',
  'app.xmlPreview.noSequences': 'séquences non affichées',
  'app.language': 'Langue',
  'app.steps': 'Étapes',
  'app.ready': 'Prêt',
  'app.problems': 'Problèmes à corriger',
  'app.guided': 'Seul ce que demande le template est affiché. <all>Afficher toutes les étapes</all>',

  // the names of the steps, in the words the rest of the French uses: a step named for a term that is kept in English keeps it
  'step.start': 'Projet',
  'step.data': 'Données',
  'step.settings': 'Réglages',
  'step.dates': 'Dates des tips',
  'step.taxonSets': 'Taxon sets',
  'step.timelines': 'Timelines',
  'step.traits': 'Traits',
  'step.partitions': 'Partitions',
  'step.clock': 'Horloge',
  'step.tree': 'Tree prior',
  'step.priors': 'Priors',
  'step.operators': 'Opérateurs',
  'step.mcmc': 'MCMC',
  'step.generate': 'Générer',
  'step.saveTemplate': 'Enregistrer comme template',

  'common.none': 'Aucun',
  'common.choose': 'Choisir…',
  'common.reset': 'Réinitialiser',
  'common.remove': 'Supprimer',
  'common.taxa': '{n, plural, one {# taxon} other {# taxons}}',

  'info.more': 'Plus d’informations',
  'info.about': 'À propos : {about}',
  'error.dismiss': 'Fermer ce message',
  'error.dismiss.short': 'Fermer',
  'error.inFile': '{file} : {error}',
  'error.moduleDropped': '{file} semble être un module : les modules se chargent à l’étape Projet',

  'model.model': 'Modèle',
  'model.unavailable': '{module} (non disponible)',
  'field.noTaxonSets': 'Il n’y a pas encore de taxon sets. Créez-les à l’étape <step>Taxon sets</step>.',
  'field.editTaxonSets': 'Modifier les taxon sets',
  'field.editTimelines': 'Modifier les timelines',

  'needs.expects': 'Il attend des données :',
  'needs.different': 'Si vos données sont organisées autrement, <all>affichez toutes les étapes</all> et modifiez l’endroit où sont lus les dates et les traits.',
};
