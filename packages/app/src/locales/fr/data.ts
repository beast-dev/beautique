import type { dataSteps as en } from '../en/data';

/** The Data step and the Taxa and dates step. */
export const dataSteps: Partial<Record<keyof typeof en, string>> = {
  // ---- Data
  'data.drop': '<strong>Choisissez des fichiers FASTA, NEXUS, CSV ou TSV</strong> ou déposez-les ici',
  'data.drop.help': 'Alignements FASTA ou NEXUS ; tables de métadonnées CSV ou TSV.',

  'data.sequences.title': 'Données de séquences',
  'data.sequences.about': 'les fichiers pouvant être chargés',
  'data.sequences.info':
    'Les fichiers FASTA et NEXUS contiennent des séquences alignées ; les ensembles de caractères d’un fichier NEXUS deviennent des partitions. Les fichiers CSV et TSV sont des tables de métadonnées sur les taxons, telles que dates, lieux et coordonnées.',
  'data.sequences.name': 'Nom',
  'data.sequences.sequences': 'Séquences',
  'data.sequences.sites': 'Sites',
  'data.sequences.delimiter': 'Délimiteur d’étiquette',
  'data.sequences.delimiter.for': 'Délimiteur d’étiquette pour {name}',
  'data.sequences.delimiter.none': 'aucun',
  'data.sequences.key': 'Clé de taxon',
  'data.sequences.key.for': 'Clé de taxon pour {name}',
  'data.sequences.key.label': 'Étiquette entière',
  'data.sequences.key.field': 'Champ {n} (p. ex. {example})',

  'data.metadata.title': 'Métadonnées',
  'data.metadata.about': 'les métadonnées',
  'data.metadata.info':
    'La colonne des taxons contient la clé de taxon ou l’étiquette de taxon entière : une ligne est associée au taxon ayant exactement cette clé ou, à défaut, au taxon ayant exactement cette étiquette entière. Les autres colonnes peuvent servir aux dates d’échantillonnage (étape Taxa and dates) et aux traits (étape Traits).',
  'data.metadata.name': 'Nom',
  'data.metadata.rows': 'Lignes',
  'data.metadata.matches': 'Correspondances',
  'data.metadata.key': 'Clé de taxon',
  'data.metadata.key.of': 'Clé de taxon de {name}',
  'data.metadata.other': 'Autres lignes',
  'data.metadata.other.of': 'Lignes de {name} pour des taxons sans séquence',
  'data.metadata.other.add': 'Ajouter comme taxons',
  'data.metadata.other.ignore': 'Ignorer',

  'data.taxa.title': 'Taxons',
  // the space before the full stop when there is one file only is as it has always been shown
  'data.taxa.total':
    '<strong>{n}</strong> {n, plural, one {taxon} other {taxons}} au total{excluded, plural, =0 {} one {, et # autre exclu} other {, et # autres exclus}} {union, select, true {(union de tous les fichiers, reliés par la clé de taxon)} other {}}.',
  'data.taxa.idStyle': 'Noms des taxons dans le fichier BEAST',
  'data.taxa.idStyle.label': 'Étiquette complète',
  'data.taxa.idStyle.key': 'Clé de taxon seule',
  'data.taxa.columns.info':
    'Le bouton Colonnes choisit ce qui est affiché pour chaque taxon : les champs de son étiquette et les colonnes des tables de métadonnées. Saisir un texte dans la zone de sélection sélectionne les taxons dont l’étiquette ou une colonne affichée contient ce texte.',
  'data.taxa.group.taxon': 'Taxon',
  'data.taxa.group.fields': 'Champs de l’étiquette',
  'data.taxa.column.key': 'Clé de taxon',
  'data.taxa.column.date': 'Date',
  'data.taxa.column.field': 'Champ {n}',
  'data.taxa.column.field.example': 'Champ {n} (p. ex. {example})',

  // ---- Taxa and dates
  'dates.scale.title': 'Échelle de temps',
  'dates.scale.label': 'Expression des temps',
  'dates.scale.about': 'l’échelle de temps',
  'dates.scale.info':
    '{help} C’est sous cette forme que sont données les transitions des timelines et que les dates d’échantillonnage des taxons sont écrites dans le fichier BEAST.',

  'dates.origin.label': 'Origine',
  'dates.origin.about': 'l’origine',
  'dates.origin.info':
    'Date facultative qui tient lieu de présent, à la place de la date de l’échantillon le plus récent. Les âges sont comptés à rebours à partir d’elle, de même que les époques des timelines. Elle est écrite en tête du fichier BEAST sous forme de date. C’est une date calendaire (yyyy-MM-dd) ou une année décimale, et elle ne peut pas être antérieure à l’échantillon le plus récent.',
  'dates.origin.placeholder': 'échantillon le plus récent : {date}',
  'dates.origin.early': 'L’origine ne peut pas être antérieure à l’échantillon le plus récent',

  'dates.noData': 'Chargez d’abord des données de séquences.',

  'dates.mode.none': 'Non datées',
  'dates.mode.labelField': 'Lues dans l’étiquette de taxon',
  'dates.mode.column': 'Lues dans une colonne de métadonnées',
  'dates.detect': 'Détecter',
  'dates.delimiter.label': 'Délimiteur d’étiquette',
  'dates.field.label': 'Champ de date',
  'dates.field.about': 'le champ de date',
  'dates.field.info': 'Les dates peuvent être de la forme yyyy-MM-dd, yyyy-MM, yyyy ou une année décimale.',
  'dates.field.last': 'Dernier champ',
  'dates.field.option': 'Champ {n} (p. ex. {example})',
  'dates.dateColumn.label': 'Colonne de dates',
  'dates.dateColumn.about': 'la colonne de dates',
  'dates.dateColumn.info':
    'Seules sont proposées les colonnes de métadonnées dont les valeurs ressemblent à des dates : yyyy-MM-dd, yyyy-MM, yyyy ou une année décimale.',
  'dates.dateColumn.none': 'Aucune colonne de dates',
  'dates.dateColumn.inTable': '{column} ({table})',
  'dates.summary': '{dated, plural, one {# taxon daté} other {# taxons datés}} sur {taxa}, de {min} à {max} (étendue de {span} ans).',

  'taxa.select.label': 'Sélectionner :',
  'taxa.select.containing': 'Sélectionner les taxons contenant',
  'taxa.select.placeholder': 'partie d’une étiquette',
  'taxa.select.count': '{n, plural, =0 {aucun sélectionné} one {# sélectionné} other {# sélectionnés}}',
  'taxa.exclude': 'Exclure{n, plural, =0 {} one { #} other { #}}',
  'taxa.exclude.title': 'Écarter de l’analyse les taxons sélectionnés',
  'taxa.include': 'Inclure{n, plural, =0 {} one { #} other { #}}',
  'taxa.include.title': 'Réintégrer dans l’analyse les taxons sélectionnés',
  'taxa.excluding.about': 'l’exclusion de taxons',
  'taxa.excluding.info':
    'Les taxons exclus sont écartés de l’analyse : ils ne figurent pas dans les listes de taxons des autres étapes, et ni eux, ni leurs séquences, ni leurs autres données ne sont écrits dans le fichier BEAST. Cliquez pour sélectionner un taxon, faites glisser ou cliquez avec la touche Maj pour une série, et cliquez avec la touche Ctrl ou Cmd pour en sélectionner plusieurs. Cliquez sur un en-tête de colonne pour trier selon cette colonne.',
  'dates.excluding.info':
    'L’en-tête mis en évidence indique la forme sous laquelle les dates sont écrites dans le fichier BEAST, telle que la fixe l’échelle de temps ci-dessus.',

  'taxa.column.taxon': 'Taxon',
  'dates.column.date': 'Date',
  'dates.column.year': 'Année',
  'dates.column.age': 'Âge',
  'dates.column.precision': 'Précision',
  'taxa.column.use': 'État',
  'dates.column.written': 'C’est sous cette forme que les dates sont écrites dans le fichier BEAST',
  'taxa.sort.taxon': 'Trier par taxon',
  'dates.sort.date': 'Trier par date',
  'dates.sort.year': 'Trier par année',
  'dates.sort.age': 'Trier par âge',
  'dates.sort.precision': 'Trier par précision',
  'taxa.sort.use': 'Trier par état',
  'taxa.sort': 'Trier par {column}',
  'taxa.columns': 'Colonnes',
  'taxa.columns.show': 'Colonnes à afficher',
  'taxa.columns.all': 'Tout afficher',
  'taxa.columns.none': 'Ne rien afficher',
  'dates.precision.day': 'jour',
  'dates.precision.month': 'mois',
  'dates.precision.year': 'année',
  'dates.precision.decimal': 'décimale',
  'taxa.excluded': 'exclu',
  'taxa.total': '{n, plural, one {# taxon} other {# taxons}} dans l’analyse{excluded, plural, =0 {} one {, # exclu} other {, # exclus}}.',
};
