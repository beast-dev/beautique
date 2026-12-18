<script lang="ts" module>
  import type { Taxon } from '@beautique/core';

  /** A column of the table of taxa, between the taxon's name and its status. */
  export interface TaxaColumn {
    id: string;
    /** The heading. */
    label: string;
    /** The tooltip of the heading: "Sort by date". Without one, it is made from the heading. */
    sortTitle?: string;
    /** What a taxon has in this column. */
    text: (taxon: Taxon) => string;
    /** The order of two taxa by this column, ascending. Without one, they are ordered by their text. */
    compare?: (a: Taxon, b: Taxon) => number;
    /** Numbers: set to the right, in figures of equal width. */
    numeric?: boolean;
    /** The width of the column, in rem. */
    width: number;
    /** Whether the heading is picked out, and why. */
    highlight?: string;
    /** Whether typing in the selection box also looks in this column. */
    search?: boolean;
    /** A long value is cut short, with the whole of it in its tooltip. */
    truncate?: boolean;
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { app } from './state.svelte';
  import { t } from './i18n.svelte';
  import Info from './Info.svelte';

  interface Props {
    /** The columns between the taxon's name and its status. */
    columns: TaxaColumn[];
    /** The explanation behind the (i) button of the bar. */
    info: string;
    /** More controls for the bar, before the buttons that exclude and include. */
    tools?: Snippet;
    /** Whether the number of taxa is given under the table. */
    total?: boolean;
  }
  let { columns, info, tools, total = true }: Props = $props();

  /** The room the name of a taxon is given, in rem, before the table scrolls sideways. */
  const NAME_WIDTH = 12;
  const STATUS_WIDTH = 5;

  let sort = $state<{ column: string; descending: boolean } | null>(null);
  let filter = $state('');
  /** The keys of the selected rows. */
  const picked = new SvelteSet<string>();
  /** Where a run selected with shift or by dragging starts. */
  let anchor: string | null = null;
  /** A drag over the rows: where it started and what was selected besides. */
  let drag: { from: number; base: string[] } | null = null;
  let pressed = false;

  const excludedKeys = $derived(new Set(app.preview.excluded.map((taxon) => taxon.key)));
  /** All the taxa, whether in the analysis or excluded from it, in the order of the data or as sorted. */
  const rows = $derived.by(() => {
    const all = [...app.preview.taxa, ...app.preview.excluded];
    // the order of the data: excluded taxa stay where they were
    const order = new Map(app.labels.map((label, i) => [label, i]));
    all.sort((a, b) => (order.get(a.label) ?? Infinity) - (order.get(b.label) ?? Infinity));
    if (!sort) return all;
    const { column: id, descending } = sort;
    const column = columns.find((c) => c.id === id);
    const compare = (a: Taxon, b: Taxon): number => {
      if (id === 'taxon') return a.id.localeCompare(b.id, undefined, { numeric: true });
      if (id === 'use') return Number(excludedKeys.has(a.key)) - Number(excludedKeys.has(b.key));
      if (!column) return 0;
      return column.compare ? column.compare(a, b) : column.text(a).localeCompare(column.text(b), undefined, { numeric: true });
    };
    // a stable sort, so that sorting by one column and then another orders ties by the first
    return all.sort((a, b) => (descending ? -compare(a, b) : compare(a, b)));
  });
  const pickedRows = $derived(rows.filter((taxon) => picked.has(taxon.key)));
  const toExclude = $derived(pickedRows.filter((taxon) => !excludedKeys.has(taxon.key)));
  const toInclude = $derived(pickedRows.filter((taxon) => excludedKeys.has(taxon.key)));
  const minWidth = $derived(NAME_WIDTH + STATUS_WIDTH + columns.reduce((sum, column) => sum + column.width, 0));

  /** Sort by a column; again for the other direction; a third time for the order of the data. */
  function sortBy(column: string): void {
    if (sort?.column !== column) sort = { column, descending: false };
    else sort = sort.descending ? null : { column, descending: true };
  }
  const arrow = (column: string): string => (sort?.column === column ? (sort.descending ? '▼' : '▲') : '');
  const sorted = (column: string): 'ascending' | 'descending' | 'none' =>
    sort?.column === column ? (sort.descending ? 'descending' : 'ascending') : 'none';

  /** Select the taxa whose labels, or whose values in the columns that are searched, contain the text. */
  function pickMatching(): void {
    const text = filter.trim().toLowerCase();
    picked.clear();
    anchor = null;
    if (text === '') return;
    const searched = columns.filter((column) => column.search);
    for (const taxon of rows) {
      if (taxon.label.toLowerCase().includes(text) || searched.some((column) => column.text(taxon).toLowerCase().includes(text))) {
        picked.add(taxon.key);
      }
    }
  }

  function pickRange(from: number, to: number, base: string[]): void {
    picked.clear();
    for (const key of base) picked.add(key);
    for (const taxon of rows.slice(Math.min(from, to), Math.max(from, to) + 1)) picked.add(taxon.key);
  }

  /**
   * A click selects one row; with ctrl or cmd it adds or drops one; with shift it selects the run from
   * the row last clicked.
   */
  function pick(event: MouseEvent | KeyboardEvent, key: string): void {
    const index = rows.findIndex((taxon) => taxon.key === key);
    const from = anchor === null ? -1 : rows.findIndex((taxon) => taxon.key === anchor);
    if (event.shiftKey && from >= 0) {
      pickRange(from, index, event.metaKey || event.ctrlKey ? [...picked] : []);
      return;
    }
    if (event.metaKey || event.ctrlKey) {
      if (!picked.delete(key)) picked.add(key);
    } else {
      const only = picked.size === 1 && picked.has(key);
      picked.clear();
      if (!only) picked.add(key);
    }
    anchor = key;
  }

  /** Pressing on a row selects it and starts a drag, which selects the rows it passes over. */
  function press(event: PointerEvent, key: string): void {
    pressed = event.pointerType !== 'touch' && event.button === 0;
    if (!pressed) return;
    pick(event, key);
    if (!event.shiftKey) drag = { from: rows.findIndex((taxon) => taxon.key === key), base: [...picked].filter((k) => k !== key) };
  }

  function dragOver(key: string): void {
    if (drag) pickRange(drag.from, rows.findIndex((taxon) => taxon.key === key), drag.base);
  }

  /** A click that was not already dealt with as a press: a tap on a touch screen. */
  function clicked(event: MouseEvent, key: string): void {
    if (!pressed) pick(event, key);
  }

  function setExcluded(taxa: { key: string }[], exclude: boolean): void {
    app.setExcluded(taxa.map((taxon) => taxon.key), exclude);
  }
</script>

<svelte:window onpointerup={() => (drag = null)} onpointercancel={() => (drag = null)} />

<div class="control toolbar">
  <label for="taxa-filter">{t('taxa.select.label')}</label>
  <input
    id="taxa-filter"
    type="search"
    aria-label={t('taxa.select.containing')}
    bind:value={filter}
    oninput={pickMatching}
    placeholder={t('taxa.select.placeholder')}
  />
  <span class="help" aria-live="polite">{t('taxa.select.count', { n: picked.size })}</span>
  <span class="spacer"></span>
  {@render tools?.()}
  <button onclick={() => setExcluded(toExclude, true)} disabled={toExclude.length === 0} title={t('taxa.exclude.title')}>
    {t('taxa.exclude', { n: toExclude.length })}
  </button>
  <button onclick={() => setExcluded(toInclude, false)} disabled={toInclude.length === 0} title={t('taxa.include.title')}>
    {t('taxa.include', { n: toInclude.length })}
  </button>
  <Info about={t('taxa.excluding.about')}>{info}</Info>
</div>
<div class="scroller">
  <table class="selectable rows" style:min-width="{minWidth}rem">
    <thead>
      <tr>
        <th aria-sort={sorted('taxon')}>
          <button class="sort" onclick={() => sortBy('taxon')} title={t('taxa.sort.taxon')}>
            {t('taxa.column.taxon')}<span class="arrow" aria-hidden="true">{arrow('taxon')}</span>
          </button>
        </th>
        {#each columns as column (column.id)}
          <th
            class:num={column.numeric}
            class:written={column.highlight !== undefined}
            style:width="{column.width}rem"
            title={column.highlight}
            aria-sort={sorted(column.id)}
          >
            <button class="sort" onclick={() => sortBy(column.id)} title={column.sortTitle ?? t('taxa.sort', { column: column.label })}>
              {column.label}<span class="arrow" aria-hidden="true">{arrow(column.id)}</span>
            </button>
          </th>
        {/each}
        <th style:width="{STATUS_WIDTH}rem" aria-sort={sorted('use')}>
          <button class="sort" onclick={() => sortBy('use')} title={t('taxa.sort.use')}>
            {t('taxa.column.use')}<span class="arrow" aria-hidden="true">{arrow('use')}</span>
          </button>
        </th>
      </tr>
    </thead>
    <tbody>
      {#each rows as taxon (taxon.key)}
        {@const out = excludedKeys.has(taxon.key)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <tr
          class:selected={picked.has(taxon.key)}
          class:excluded={out}
          aria-selected={picked.has(taxon.key)}
          onpointerdown={(e) => press(e, taxon.key)}
          onpointerenter={() => dragOver(taxon.key)}
          onclick={(e) => clicked(e, taxon.key)}
        >
          <td class="mono name" title={taxon.id}>{taxon.id}</td>
          {#each columns as column (column.id)}
            {@const text = column.text(taxon)}
            <td class:num={column.numeric} class:cut={column.truncate} title={column.truncate ? text : undefined}>{text}</td>
          {/each}
          <td>{out ? t('taxa.excluded') : ''}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
{#if total}
  <p class="help">
    {t('taxa.total', { n: app.preview.taxa.length, excluded: excludedKeys.size })}
  </p>
{/if}
