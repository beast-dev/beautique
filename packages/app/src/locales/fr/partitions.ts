import type { partitionSteps as en } from '../en/partitions';

/** The Partitions step and the Taxon sets step. */
export const partitionSteps: Partial<Record<keyof typeof en, string>> = {
  // ---- Partitions
  'partitions.noData': 'Chargez d’abord des données de séquences.',
  'partitions.about': 'les partitions',
  'partitions.info':
    'Il y a une partition pour chaque fichier de séquences et pour chaque ensemble de caractères d’un fichier NEXUS. Sélectionnez-en une pour choisir son modèle de substitution ci-dessous. Les partitions qui partagent un modèle de substitution en estiment un seul jeu de paramètres ; choisissez « Copie séparée » pour donner à une partition le sien. L’horloge se choisit à l’étape Horloge.',
  'partitions.column.partition': 'Partition',
  'partitions.column.sites': 'Sites',
  'partitions.column.codonPositions': 'Positions de codon',
  'partitions.column.substitution': 'Modèle de substitution',
  'partitions.noName': '(sans nom)',
  'partitions.sites.all': 'Tous les sites',
  // one run of sites: "5", "1–300", "1–end", and "1–300 by 3" when it takes every third
  'partitions.sites.span':
    '{span, select, one {{from}} toEnd {{from}–fin} other {{from}–{to}}}{stride, select, yes { par pas de {every}} other {}}',
  'partitions.model.withHeterogeneity': '{substitution} + {heterogeneity}',
  'partitions.model.usedBy': '{model} ({partitions})',
  'partitions.substitution.for': 'Modèle de substitution de {name}',
  'partitions.substitution.separate': 'Copie séparée',
  'partitions.models.for': 'Modèles de {name}',
  'partitions.name': 'Nom',
  'partitions.name.about': 'le nom de la partition',
  'partitions.name.info':
    'Le nom distingue les partitions entre elles. Il figure au début des noms des paramètres de la partition dans le fichier BEAST et dans le journal, par exemple {named, select, yes {{name}} other {nom}}.kappa.',
  'partitions.shared':
    'Ce modèle de substitution est partagé avec {partitions} : les modifications faites ici s’appliquent {n, plural, =1 {aux deux} one {aux deux} other {à toutes}}.',
  'partitions.codon': 'Partitionner par position de codon',
  'partitions.codon.about': 'le partitionnement par position de codon',
  'partitions.codon.info':
    'Pour les séquences codantes qui commencent à la première position de codon. Chaque groupe de positions de codon a son propre taux relatif. Ce qu’il a d’autre en propre se choisit ci-dessous : les taux du modèle de substitution, le modèle d’hétérogénéité des taux entre sites et les fréquences des bases.',
  'partitions.codon.notConsecutive':
    'Ces sites ne forment pas une suite de sites consécutifs ; ils ne peuvent donc pas être répartis par position de codon.',
  'partitions.codon.shared':
    'Donnez à cette partition une copie séparée de son modèle de substitution pour la répartir par position de codon.',
  'partitions.scheme.none': 'Désactivé',
  'partitions.scheme.12+3': '2 partitions : positions (1 + 2), 3',
  'partitions.scheme.1+2+3': '3 partitions : positions 1, 2, 3',
  'partitions.scheme.none.short': 'Désactivé',
  'partitions.scheme.12+3.short': '(1 + 2), 3',
  'partitions.scheme.1+2+3.short': '1, 2, 3',
  'partitions.unlink.substitution': 'Délier les paramètres de taux de substitution entre positions de codon',
  'partitions.unlink.heterogeneity': 'Délier le modèle d’hétérogénéité des taux entre positions de codon',
  'partitions.unlink.frequencies': 'Délier les fréquences des bases entre positions de codon',
  'partitions.unlink.substitution.info':
    'Chaque groupe de positions de codon a ses propres paramètres de taux pour le modèle de substitution, par exemple le kappa de HKY, au lieu d’un seul jeu estimé à partir de tous. Si la case est décochée, les groupes les partagent.',
  'partitions.unlink.heterogeneity.info':
    'Chaque groupe de positions de codon a ses propres paramètres pour le modèle d’hétérogénéité des taux entre sites, par exemple la forme de la distribution gamma. Si la case est décochée, les groupes les partagent.',
  'partitions.unlink.frequencies.info':
    'Chaque groupe de positions de codon a ses propres fréquences des bases. Si la case est décochée, les groupes partagent un seul jeu de fréquences.',
  'partitions.heterogeneity.none.info': 'Sans modèle d’hétérogénéité des taux, tous les sites de la partition évoluent au même taux.',

  // ---- Taxon sets
  'taxonSets.noData': 'Chargez d’abord des données de séquences.',
  'taxonSets.about': 'les taxon sets',
  'taxonSets.info':
    'Un taxon set est un groupe nommé de taxons. Pour chaque taxon set, la date de l’ancêtre commun le plus récent est enregistrée dans le journal, et un taux d’horloge propre peut lui être attribué à l’étape Horloge. Sélectionnez un taxon set dans le tableau pour modifier ci-dessous son nom et ses taxons ; la colonne Clade indique les taxon sets contraints à former un clade.',
  'taxonSets.column.name': 'Nom',
  'taxonSets.column.taxa': 'Taxons',
  'taxonSets.column.clade': 'Clade',
  'taxonSets.noName': '(sans nom)',
  'taxonSets.constrained': 'contraint',
  'taxonSets.remove': 'Supprimer {name}',
  'taxonSets.add': 'Ajouter un taxon set',
  'taxonSets.name': 'Nom',
  'taxonSets.name.about': 'le nom du taxon set',
  'taxonSets.name.info':
    'Le nom distingue les taxon sets entre eux, et c’est sous ce nom qu’un modèle les propose. Il figure dans les noms de ce qui est enregistré dans le journal pour le taxon set, par exemple tmrca({named, select, yes {{name}} other {nom}}), et ne peut pas contenir d’espaces.',
  'taxonSets.monophyletic': 'Contraindre à former un clade (monophylétique)',
  'taxonSets.monophyletic.info':
    'Maintient les taxons du taxon set ensemble dans tous les arbres : ils ont un ancêtre qui n’est l’ancêtre que d’eux seuls. Sans cela, l’ancêtre commun le plus récent du taxon set peut avoir aussi d’autres descendants. Un taxon set doit compter au moins deux taxons pour être contraint, et deux taxon sets contraints doivent être l’un dans l’autre ou n’avoir aucun taxon en commun.',
  'taxonSets.picker.about': 'le choix des taxons d’un taxon set',
  'taxonSets.picker.info':
    'La liste de gauche est celle des taxons qui ne sont pas dans le taxon set, et la liste de droite celle des taxons qui y sont. Sélectionnez des taxons dans l’une des listes et déplacez-les vers l’autre avec le bouton situé entre les listes. Cliquez pour sélectionner un taxon, faites glisser ou cliquez avec la touche Maj pour une série, et cliquez avec la touche Ctrl ou Cmd pour en sélectionner plusieurs ; un double-clic fait passer un taxon directement dans l’autre liste. Saisir un texte dans une zone de sélection sélectionne les taxons de sa liste dont l’étiquette contient ce texte. Les taxons exclus de l’analyse ne figurent dans aucune des deux listes.',
  'taxonSets.select': 'Sélectionner :',
  'taxonSets.select.placeholder': 'partie d’une étiquette',
  'taxonSets.select.outside': 'Sélectionner les taxons hors du taxon set contenant',
  'taxonSets.select.inside': 'Sélectionner les taxons du taxon set contenant',
  'taxonSets.outside': 'Taxons hors du taxon set',
  'taxonSets.inside': 'Taxons du taxon set',
  'taxonSets.count': 'Nombre : <count>{n}</count>',
  'taxonSets.picked': '{n, plural, =0 {aucun sélectionné} one {# sélectionné} other {# sélectionnés}}',
  'taxonSets.include': '{n, plural, =0 {Ajouter →} one {Ajouter # →} other {Ajouter # →}}',
  'taxonSets.include.title': 'Ajouter au taxon set les taxons sélectionnés',
  'taxonSets.exclude': '{n, plural, =0 {← Retirer} one {← Retirer #} other {← Retirer #}}',
  'taxonSets.exclude.title': 'Retirer du taxon set les taxons sélectionnés',
};
