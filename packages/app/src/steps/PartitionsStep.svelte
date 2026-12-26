<script lang="ts">
  import {
    canSplitByCodon,
    countSites,
    linkPartition,
    modelChoice,
    nameProblem,
    partitionRows,
    renamePartitionRow,
    setCodonLinks,
    setInstanceModule,
    setRowCodonScheme,
    setRowSiteHeterogeneity,
    subject,
    unlinkPartition,
    type CodonLinks,
    type CodonScheme,
    type PartitionRow,
    type SiteRange,
  } from '@beautique/core';
  import InstanceCard from '../lib/InstanceCard.svelte';
  import { app, registry } from '../lib/state.svelte';
  import { literal } from '../lib/guide-entries.svelte';
  import Info from '../lib/Info.svelte';
  import { t } from '../lib/i18n.svelte';

  const UNLINK = '__unlink__';
  /** The ways of splitting by codon position; their names are `partitions.scheme.<value>`, and `….short` in the table. */
  const SCHEMES: CodonScheme[] = ['none', '12+3', '1+2+3'];
  /** What can be unlinked across codon positions, as BEAUti puts it: the text is `partitions.unlink.<key>`. */
  const UNLINKS: (keyof CodonLinks)[] = ['substitution', 'heterogeneity', 'frequencies'];

  let selectedId = $state<string | null>(null);

  /** The partitions as they are shown: one for each file or character set, split by codon position or not. */
  const rows = $derived(partitionRows(app.doc));
  const selected = $derived(rows.find((r) => r.id === selectedId) ?? rows[0]);
  /** The partition of the document that holds the models of the selected row. */
  const lead = $derived(selected?.partitions[0]);

  /** Why the name of the selected partition will not do, if it will not. Names begin the ids in the BEAST file. */
  const problem = $derived(
    selected && rows.length > 1 ? nameProblem(selected.name, rows.filter((r) => r !== selected).map((r) => r.name), subject('partition')) : null,
  );

  function describeSites(sites: SiteRange[] | undefined): string {
    if (!sites || sites.length === 0) return t('partitions.sites.all');
    return sites
      .map((r) => {
        const from = r.from ?? 1;
        return t('partitions.sites.span', {
          span: r.to === from ? 'one' : r.to === undefined || r.to === null ? 'toEnd' : 'range',
          from,
          to: r.to,
          stride: r.every && r.every > 1 ? 'yes' : 'no',
          every: r.every,
        });
      })
      .join(', ');
  }

  function siteCount(row: PartitionRow): number {
    const alignment = app.alignments.find((a) => a.id === row.alignment);
    return countSites(row.sites, alignment?.sequences[0]?.sequence.length ?? 0);
  }

  const labelOf = (instanceId: string | null): string => {
    const instance = app.doc.components.find((c) => c.id === instanceId);
    if (!instance) return '';
    const module = registry.get(instance.module);
    return module ? modelChoice(module, instance.options, t.translator).label : instance.module;
  };

  /** The substitution model of a row, with its model of rate heterogeneity: "HKY + Gamma". */
  function modelOf(row: PartitionRow): string {
    const substitution = labelOf(row.partitions[0].substitution);
    const heterogeneity = labelOf(row.partitions[0].siteHeterogeneity);
    return heterogeneity ? t('partitions.model.withHeterogeneity', { substitution, heterogeneity }) : substitution;
  }

  /** The rows that have the same substitution model as this one, by sharing it. */
  const sharing = (row: PartitionRow): PartitionRow[] =>
    rows.filter((r) => r !== row && r.partitions[0].substitution === row.partitions[0].substitution);

  /** The models a row could use: its own, and those of the other rows that are not split by codon position. */
  function substitutionChoices(row: PartitionRow): { id: string; label: string }[] {
    const candidates = rows.filter((r) => r === row || r.scheme === 'none');
    const ids = [...new Set(candidates.map((r) => r.partitions[0].substitution))];
    return ids.map((id) => {
      const users = candidates.filter((r) => r.partitions[0].substitution === id);
      const model = modelOf(users[0]);
      return {
        id,
        label: ids.length > 1 ? t('partitions.model.usedBy', { model, partitions: users.map((r) => r.name).join(', ') }) : model,
      };
    });
  }

  function relinkSubstitution(row: PartitionRow, value: string): void {
    if (value === UNLINK) unlinkPartition(app.doc, row.partitions[0].id, 'substitution');
    else linkPartition(app.doc, row.partitions[0].id, 'substitution', value);
  }

</script>

{#if app.alignments.length === 0}
  <section class="card"><p>{t('partitions.noData')}</p></section>
{:else}
  <section class="card wide">
    <Info corner about={t('partitions.about')} text={t('partitions.info')} />
    <div class="table-scroll">
      <table class="selectable">
        <thead>
          <tr>
            <th>{t('partitions.column.partition')}</th><th class="num">{t('partitions.column.sites')}</th><th>{t('partitions.column.codonPositions')}</th><th>{t('partitions.column.substitution')}</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.id)}
            <!-- the whole row selects; the name is a button, for the keyboard -->
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
            <tr class:selected={row === selected} onclick={() => (selectedId = row.id)}>
              <td class="truncate" title={row.name}>
                <button class="link" onclick={() => (selectedId = row.id)}>{row.name || t('partitions.noName')}</button>
              </td>
              <td class="num" title={describeSites(row.sites)}>{siteCount(row)}</td>
              <td class="nowrap">{t(`partitions.scheme.${row.scheme}.short`)}</td>
              <td>
                {#if row.scheme === 'none' && (substitutionChoices(row).length > 1 || sharing(row).length > 0)}
                  <select
                    aria-label={t('partitions.substitution.for', { name: row.name })}
                    value={row.partitions[0].substitution}
                    onchange={(e) => relinkSubstitution(row, e.currentTarget.value)}
                  >
                    {#each substitutionChoices(row) as choice (choice.id)}<option value={choice.id}>{choice.label}</option>{/each}
                    {#if sharing(row).length > 0}<option value={UNLINK}>{t('partitions.substitution.separate')}</option>{/if}
                  </select>
                {:else}
                  {modelOf(row)}
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>

  {#if selected && lead}
    <!-- the models of the selected partition -->
    <section class="card wide partition-options" aria-label={t('partitions.models.for', { name: selected.name })}>
      {#if rows.length > 1}
        <!-- with more than one partition, each has a name to tell it by, which can be changed -->
        <div class="field" class:invalid={problem !== null}>
          <label for="partition-name">{t('partitions.name')}</label>
          <Info about={t('partitions.name.about')} text={t('partitions.name.info', { named: selected.name ? 'yes' : 'no', name: literal(selected.name) })} />
          <div class="control">
            <input
              id="partition-name"
              type="text"
              value={selected.name}
              oninput={(e) => renamePartitionRow(app.doc, selected.id, e.currentTarget.value)}
              aria-invalid={problem !== null}
            />
          </div>
          {#if problem}<p class="message">{t(problem)}</p>{/if}
        </div>
      {/if}
      {#if sharing(selected).length > 0}
        <p class="help">
          {t('partitions.shared', { partitions: sharing(selected).map((r) => r.name).join(', '), n: sharing(selected).length })}
        </p>
      {/if}
      <InstanceCard
        nested
        kind="substitution"
        instanceId={lead.substitution}
        onmodule={(moduleId) => moduleId && setInstanceModule(app.doc, lead.substitution, moduleId)}
      />
      <InstanceCard
        nested
        kind="siteHeterogeneity"
        instanceId={lead.siteHeterogeneity}
        qualifier={selected.id}
        optional
        none={t('partitions.heterogeneity.none.info')}
        onmodule={(moduleId) => setRowSiteHeterogeneity(app.doc, selected.id, moduleId)}
      />
      <div class="nested">
        <div class="field">
          <label for="codon-scheme">{t('partitions.codon')}</label>
          <Info about={t('partitions.codon.about')} text={t('partitions.codon.info')} />
          <div class="control">
            <select
              id="codon-scheme"
              value={selected.scheme}
              disabled={!canSplitByCodon(selected) || sharing(selected).length > 0}
              onchange={(e) => setRowCodonScheme(app.doc, selected.id, e.currentTarget.value as CodonScheme)}
            >
              {#each SCHEMES as scheme (scheme)}<option value={scheme}>{t(`partitions.scheme.${scheme}`)}</option>{/each}
            </select>
          </div>
          {#if !canSplitByCodon(selected)}
            <p class="help">{t('partitions.codon.notConsecutive')}</p>
          {:else if sharing(selected).length > 0}
            <p class="help">{t('partitions.codon.shared')}</p>
          {/if}
        </div>
        <!-- with no codon positions the boxes are off; their explanations can still be opened -->
        <fieldset class="checks" class:off={selected.scheme === 'none'}>
          {#each UNLINKS as unlink (unlink)}
            <div class="check-line">
              <label class="check">
                <input
                  type="checkbox"
                  disabled={selected.scheme === 'none'}
                  checked={selected.scheme !== 'none' && !selected.links[unlink]}
                  onchange={(e) => setCodonLinks(app.doc, selected.id, { [unlink]: !e.currentTarget.checked })}
                />
                {t(`partitions.unlink.${unlink}`)}
              </label>
              <Info about={t(`partitions.unlink.${unlink}`)} title={t(`partitions.unlink.${unlink}`)} text={t(`partitions.unlink.${unlink}.info`)} />
            </div>
          {/each}
        </fieldset>
      </div>
    </section>
  {/if}
{/if}
