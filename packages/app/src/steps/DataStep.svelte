<script lang="ts">
  import type { AlignmentData, MetadataTable } from '@beautique/core';
  import { app } from '../lib/state.svelte';
  import ErrorMessage from '../lib/ErrorMessage.svelte';
  import { t } from '../lib/i18n.svelte';
  import Info from '../lib/Info.svelte';
  import T from '../lib/T.svelte';
  import TemplateNeeds from '../lib/TemplateNeeds.svelte';

  let dragging = $state(false);

  function drop(event: DragEvent): void {
    event.preventDefault();
    dragging = false;
    if (event.dataTransfer?.files.length) void app.importFiles(event.dataTransfer.files);
  }

  function picked(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    if (input.files?.length) void app.importFiles(input.files);
    input.value = '';
  }

  function fieldsOf(alignment: AlignmentData): string[] {
    const delimiter = alignment.labelRule.delimiter;
    const first = alignment.sequences[0]?.label ?? '';
    return delimiter === '' ? [] : first.split(delimiter);
  }

  function setKey(alignment: AlignmentData, value: string): void {
    app.updateAlignment(alignment.id, {
      labelRule: { ...alignment.labelRule, keyField: value === 'label' ? 'label' : Number(value) },
    });
  }

  /** How many of a table's rows are for taxa that have a sequence. */
  function matched(table: MetadataTable): number {
    return app.preview.taxa.filter((taxon) => taxon.sources.includes(table.id) && taxon.sources.length > 1).length;
  }

  function setDelimiter(alignment: AlignmentData, delimiter: string): void {
    app.updateAlignment(alignment.id, {
      labelRule: { delimiter, keyField: delimiter === '' ? 'label' : alignment.labelRule.keyField },
    });
  }
</script>

{#if app.guided}<TemplateNeeds />{/if}

<!-- where files are chosen or dropped: above the cards that list what has been loaded -->
<label
  class="dropzone standalone"
  class:dragging
  ondragover={(e) => {
    e.preventDefault();
    dragging = true;
  }}
  ondragleave={() => (dragging = false)}
  ondrop={drop}
>
  <input type="file" accept=".fasta,.fas,.fa,.fna,.nex,.nexus,.nxs,.txt,.csv,.tsv,.tab" multiple onchange={picked} />
  <T key="data.drop" />
  <span class="help">{t('data.drop.help')}</span>
</label>
<ErrorMessage message={app.importError} ondismiss={() => (app.importError = null)} />

{#if app.alignments.length > 0}
<section class="card">
  <h2>
    {t('data.sequences.title')}
    <Info about={t('data.sequences.about')}>{t('data.sequences.info')}</Info>
  </h2>

    <div class="table-scroll">
      <table>
        <thead>
          <tr><th>{t('data.sequences.name')}</th><th class="num">{t('data.sequences.sequences')}</th><th class="num">{t('data.sequences.sites')}</th><th>{t('data.sequences.delimiter')}</th><th>{t('data.sequences.key')}</th><th></th></tr>
        </thead>
        <tbody>
          {#each app.alignments as alignment (alignment.id)}
            <tr>
              <td class="truncate" title={alignment.name}>{alignment.name}</td>
              <td class="num">{alignment.sequences.length}</td>
              <td class="num">{alignment.sequences[0]?.sequence.length ?? 0}</td>
              <td>
                <input
                  class="short"
                  type="text"
                  maxlength="1"
                  aria-label={t('data.sequences.delimiter.for', { name: alignment.name })}
                  placeholder={t('data.sequences.delimiter.none')}
                  value={alignment.labelRule.delimiter}
                  oninput={(e) => setDelimiter(alignment, e.currentTarget.value)}
                />
              </td>
              <td>
                <select
                  aria-label={t('data.sequences.key.for', { name: alignment.name })}
                  value={String(alignment.labelRule.keyField)}
                  onchange={(e) => setKey(alignment, e.currentTarget.value)}
                >
                  <option value="label">{t('data.sequences.key.label')}</option>
                  {#each fieldsOf(alignment) as text, i (i)}
                    <option value={String(i)}>{t('data.sequences.key.field', { n: i + 1, example: text })}</option>
                  {/each}
                </select>
              </td>
              <td><button class="link" onclick={() => app.removeAlignment(alignment.id)}>{t('common.remove')}</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
</section>
{/if}

{#if app.tables.length > 0}
  <section class="card">
    <h2>
      {t('data.metadata.title')}
      <Info about={t('data.metadata.about')}>{t('data.metadata.info')}</Info>
    </h2>
    <div class="table-scroll">
      <table>
        <thead>
          <tr><th>{t('data.metadata.name')}</th><th class="num">{t('data.metadata.rows')}</th><th class="num">{t('data.metadata.matches')}</th><th>{t('data.metadata.key')}</th><th>{t('data.metadata.other')}</th><th></th></tr>
        </thead>
        <tbody>
          {#each app.tables as table (table.id)}
            <tr>
              <td class="truncate" title={table.name}>{table.name}</td>
              <td class="num">{table.rows.length}</td>
              <td class="num">{app.alignments.length > 0 ? matched(table) : ''}</td>
              <td>
                <select
                  aria-label={t('data.metadata.key.of', { name: table.name })}
                  value={String(table.keyColumn)}
                  onchange={(e) => app.updateTable(table.id, { keyColumn: Number(e.currentTarget.value) })}
                >
                  {#each table.columns as column, i (column)}<option value={String(i)}>{column}</option>{/each}
                </select>
              </td>
              <td>
                <select
                  aria-label={t('data.metadata.other.of', { name: table.name })}
                  value={table.addsTaxa === false ? 'ignore' : 'add'}
                  onchange={(e) => app.updateTable(table.id, { addsTaxa: e.currentTarget.value === 'add' })}
                >
                  <option value="add">{t('data.metadata.other.add')}</option>
                  <option value="ignore">{t('data.metadata.other.ignore')}</option>
                </select>
              </td>
              <td><button class="link" onclick={() => app.removeTable(table.id)}>{t('common.remove')}</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
{/if}

{#if app.alignments.length > 0}
  <section class="card">
    <h2>{t('data.taxa.title')}</h2>
    <p>
      <T
        key="data.taxa.total"
        params={{
          n: app.preview.taxa.length,
          excluded: app.preview.excluded.length,
          union: app.alignments.length + app.tables.length > 1,
        }}
      />
    </p>
    <div class="field">
      <label for="taxon-id-style">{t('data.taxa.idStyle')}</label>
      <div class="control">
        <select id="taxon-id-style" bind:value={app.doc.data.taxonIdStyle}>
          <option value="label">{t('data.taxa.idStyle.label')}</option>
          <option value="key">{t('data.taxa.idStyle.key')}</option>
        </select>
      </div>
    </div>
  </section>
{/if}
