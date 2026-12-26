<script lang="ts">
  import { formatCalendarDate, splitLabel, valueReader, type AlignmentData, type LabelField, type MetadataTable, type Taxon } from '@beautique/core';
  import ColumnMenu, { type ColumnOption } from '../lib/ColumnMenu.svelte';
  import TaxaTable, { type TaxaColumn } from '../lib/TaxaTable.svelte';
  import { app } from '../lib/state.svelte';
  import ErrorMessage from '../lib/ErrorMessage.svelte';
  import LoadedFiles from '../lib/LoadedFiles.svelte';
  import { t } from '../lib/i18n.svelte';
  import Info from '../lib/Info.svelte';
  import T from '../lib/T.svelte';
  import TemplateNeeds from '../lib/TemplateNeeds.svelte';

  let dragging = $state(false);

  function drop(event: DragEvent): void {
    event.preventDefault();
    dragging = false;
    // a BEAST file that is put here is loaded for its data, which is added to the data there is
    if (event.dataTransfer?.files.length) void app.importFiles(event.dataTransfer.files, 'data');
  }

  function picked(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    if (input.files?.length) void app.importFiles(input.files, 'data');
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

  // ---- the table of taxa: what is known of each taxon, in the columns that are chosen ----
  /** How many columns are shown before any are chosen. */
  const SHOWN_AT_FIRST = 4;
  /** The delimiter of the labels: that of the first alignment that has one, or else that of the date field. */
  const delimiter = $derived(
    app.alignments.find((alignment) => alignment.labelRule.delimiter !== '')?.labelRule.delimiter ??
      (app.doc.data.dates.mode === 'labelField' ? app.doc.data.dates.delimiter : ''),
  );
  /** The fields of the label with the most of them. */
  const longest = $derived(
    delimiter === ''
      ? []
      : app.labels.map((label) => splitLabel(label, delimiter)).reduce((most, fields) => (fields.length > most.length ? fields : most), []),
  );
  // the files are kept beside the document, not in it
  const read = $derived(valueReader({ ...app.doc.data, alignments: app.alignments, tables: app.tables }));
  /** A date as a calendar date, to the precision it was given: a day, a month or a year. */
  function calendar(taxon: Taxon): string {
    if (taxon.date === undefined) return '';
    const day = formatCalendarDate(taxon.date);
    return taxon.datePrecision === 'month' ? day.slice(0, 7) : taxon.datePrecision === 'year' ? day.slice(0, 4) : day;
  }
  /** Every column that can be shown, with how it is listed in the menu. */
  const available = $derived.by((): (TaxaColumn & ColumnOption)[] => {
    const taxon = t('data.taxa.group.taxon');
    const all: (TaxaColumn & ColumnOption)[] = [];
    // the key is the first column when the taxa go by it
    if (app.doc.data.taxonIdStyle !== 'key') {
      all.push({ id: 'key', label: t('data.taxa.column.key'), group: taxon, text: (x) => x.key, width: 9, search: true, truncate: true });
    }
    if ([...app.preview.taxa, ...app.preview.excluded].some((x) => x.date !== undefined)) {
      all.push({
        id: 'date',
        label: t('data.taxa.column.date'),
        group: taxon,
        text: calendar,
        compare: (a, b) => (a.date ?? -Infinity) - (b.date ?? -Infinity),
        numeric: true,
        width: 6.4,
      });
    }
    longest.forEach((example, i) => {
      all.push({
        id: `field:${i}`,
        label: t('data.taxa.column.field', { n: i + 1 }),
        menuLabel: t('data.taxa.column.field.example', { n: i + 1, example }),
        group: t('data.taxa.group.fields'),
        text: (x) => splitLabel(x.label, delimiter)[i] ?? '',
        width: 8,
        search: true,
        truncate: true,
      });
    });
    for (const table of app.tables) {
      table.columns.forEach((column, i) => {
        if (i === table.keyColumn) return;
        all.push({
          id: `column:${JSON.stringify([table.id, column])}`,
          label: column,
          group: table.name,
          text: (x) => read(x, { kind: 'column', table: table.id, column }) ?? '',
          width: 8,
          search: true,
          truncate: true,
        });
      });
    }
    return all;
  });
  /** The columns shown: those chosen or, until any are, the first few of the metadata, or of the fields of the label. */
  const shown = $derived.by((): string[] => {
    const ids = available.map((column) => column.id);
    if (app.taxaColumns) return ids.filter((id) => app.taxaColumns?.includes(id));
    const metadata = ids.filter((id) => id.startsWith('column:'));
    return (metadata.length > 0 ? metadata : ids.filter((id) => id.startsWith('field:'))).slice(0, SHOWN_AT_FIRST);
  });
  const columns = $derived(available.filter((column) => shown.includes(column.id)));

  // ---- the label: as in the sequence file, or the taxon key and then metadata columns ----
  const labelFields = $derived(app.doc.data.labelFields ?? []);
  const sameField = (a: LabelField, b: LabelField): boolean => a.table === b.table && a.column === b.column;
  /** The metadata columns that can still be added to the label. */
  const fieldOptions = $derived(
    app.tables.flatMap((table) =>
      table.columns
        .filter((_, i) => i !== table.keyColumn)
        .map((column): LabelField => ({ table: table.id, column }))
        .filter((field) => !labelFields.some((other) => sameField(other, field)))
        .map((field) => ({ field, group: table.name })),
    ),
  );
  function addLabelField(field: LabelField): void {
    app.doc.data.labelFields = [...labelFields, field];
  }
  function removeLabelField(field: LabelField): void {
    const left = labelFields.filter((other) => !sameField(other, field));
    app.doc.data.labelFields = left.length > 0 ? left : undefined;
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
  <input type="file" accept=".fasta,.fas,.fa,.fna,.nex,.nexus,.nxs,.txt,.csv,.tsv,.tab,.xml" multiple onchange={picked} />
  <T key="data.drop" />
  <span class="help">{t('data.drop.help')}</span>
</label>
<ErrorMessage message={app.importError} ondismiss={() => (app.importError = null)} />
{#if app.loaded.length > 0}
  <LoadedFiles reports={app.loaded} ondismiss={() => (app.loaded = [])} />
{/if}

{#if app.alignments.length > 0}
<section class="card">
  <h2>
    {t('data.sequences.title')}
    <Info about={t('data.sequences.about')} text={t('data.sequences.info')} />
  </h2>

    <div class="table-scroll">
      <table>
        <thead>
          <tr><th>{t('data.sequences.name')}</th><th class="num">{t('data.sequences.sequences')}</th><th class="num">{t('data.sequences.sites')}</th><th>{t('data.sequences.delimiter')}<Info about={t('data.sequences.delimiter.about')} text={t('data.sequences.delimiter.info')} /></th><th>{t('data.sequences.key')}<Info about={t('data.sequences.key.about')} text={t('data.sequences.key.info')} /></th><th></th></tr>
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
      <Info about={t('data.metadata.about')} text={t('data.metadata.info')} />
    </h2>
    <div class="table-scroll">
      <table>
        <thead>
          <tr><th>{t('data.metadata.name')}</th><th class="num">{t('data.metadata.rows')}</th><th class="num">{t('data.metadata.matches')}</th><th>{t('data.metadata.key')}</th><th>{t('data.metadata.other')}<Info about={t('data.metadata.other.about')} text={t('data.metadata.other.info')} /></th><th></th></tr>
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
  <section class="card fill long taxa headed">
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
      <Info about={t('data.taxa.idStyle.about')} text={t('data.taxa.idStyle.info')} />
      <div class="control">
        <select id="taxon-id-style" bind:value={app.doc.data.taxonIdStyle}>
          <option value="label">{t('data.taxa.idStyle.label')}</option>
          <option value="key">{t('data.taxa.idStyle.key')}</option>
        </select>
      </div>
    </div>
    {#if app.doc.data.taxonIdStyle === 'label' && (app.tables.length > 0 || labelFields.length > 0)}
      <div class="field">
        <span class="label" id="label-fields">{t('data.taxa.label')}</span>
        <Info about={t('data.taxa.label.about')} text={t('data.taxa.label.info')} />
        <div class="control label-builder" role="group" aria-labelledby="label-fields">
          <span class="chip fixed">{t('data.taxa.label.key')}</span>
          {#each labelFields as field (field.table + '\n' + field.column)}
            <span class="delimiter mono" aria-hidden="true">|</span>
            <span class="chip">
              {field.column}
              <button class="remove" aria-label={t('data.taxa.label.remove', { column: field.column })} onclick={() => removeLabelField(field)}
                >×</button
              >
            </span>
          {/each}
          {#if fieldOptions.length > 0}
            <span class="delimiter mono" aria-hidden="true">|</span>
            <select
              aria-label={t('data.taxa.label.adding')}
              value=""
              onchange={(e) => {
                const option = fieldOptions[Number(e.currentTarget.value)];
                e.currentTarget.value = '';
                if (option) addLabelField(option.field);
              }}
            >
              <option value="">{t('data.taxa.label.add')}</option>
              {#each app.tables as table (table.id)}
                {#if app.tables.length > 1}
                  <optgroup label={table.name}>
                    {#each fieldOptions as option, i (i)}
                      {#if option.field.table === table.id}<option value={String(i)}>{option.field.column}</option>{/if}
                    {/each}
                  </optgroup>
                {:else}
                  {#each fieldOptions as option, i (i)}<option value={String(i)}>{option.field.column}</option>{/each}
                {/if}
              {/each}
            </select>
          {/if}
        </div>
        <p class="help">
          {#if labelFields.length === 0}
            {t('data.taxa.label.file')}
          {:else if app.preview.taxa.length > 0}
            <T key="data.taxa.label.example" params={{ example: app.preview.taxa[0].id }} />
          {/if}
        </p>
      </div>
    {/if}
    <TaxaTable {columns} fields={available} info={[t('taxa.excluding.info'), t('data.taxa.columns.info')].join('\n\n')} total={false}>
      {#snippet tools()}
        <ColumnMenu options={available} chosen={shown} onchange={(chosen) => (app.taxaColumns = chosen)} />
      {/snippet}
    </TaxaTable>
  </section>
{/if}
