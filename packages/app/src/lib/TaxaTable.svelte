<script lang="ts" module>
  import { dateSpan, type Taxon } from '@beautique/core';

  /** A column of the table of taxa, between the taxon's label (or its key) and its status. */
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
    /** How it is listed among the columns to select by, where that says more than the heading, and under what. */
    menuLabel?: string;
    group?: string;
  }

  /** The ways a taxon's value in a column is compared with what is typed, to select taxa. */
  const OPERATORS = ['contains', 'notContains', 'is', 'isNot', 'startsWith', 'endsWith', 'lessThan', 'greaterThan', 'empty', 'notEmpty'] as const;
  type Operator = (typeof OPERATORS)[number];
  /** Those that need nothing typed. */
  const UNARY: Operator[] = ['empty', 'notEmpty'];

  /** Less than zero when a value comes before another: as numbers when both are, otherwise as text. */
  function order(a: string, b: string): number {
    const [x, y] = [Number(a), Number(b)];
    if (Number.isFinite(x) && Number.isFinite(y)) return x - y;
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  }

  /** Whether any of a taxon's values meets the comparison; the negative ones, whether none meets its opposite. */
  function meets(values: string[], operator: Operator, text: string): boolean {
    const some = (test: (value: string) => boolean): boolean => values.some((value) => test(value.trim().toLowerCase()));
    switch (operator) {
      case 'contains':
        return some((value) => value.includes(text));
      case 'notContains':
        return !some((value) => value.includes(text));
      case 'is':
        return some((value) => value === text);
      case 'isNot':
        return !some((value) => value === text);
      case 'startsWith':
        return some((value) => value.startsWith(text));
      case 'endsWith':
        return some((value) => value.endsWith(text));
      case 'lessThan':
        return some((value) => value !== '' && order(value, text) < 0);
      case 'greaterThan':
        return some((value) => value !== '' && order(value, text) > 0);
      case 'empty':
        return !some((value) => value !== '');
      case 'notEmpty':
        return some((value) => value !== '');
    }
  }

  /** The ways taxa are selected by their dates: against a date or two that are typed, by how precisely they are dated, or for having none. */
  const DATE_OPERATORS = ['in', 'notIn', 'before', 'after', 'between', 'year', 'month', 'day', 'decimal', 'missing'] as const;
  type DateOperator = (typeof DATE_OPERATORS)[number];
  /** How many dates each needs typed. */
  const datesNeeded = (operator: DateOperator): number =>
    operator === 'between' ? 2 : operator === 'in' || operator === 'notIn' || operator === 'before' || operator === 'after' ? 1 : 0;
  /** A few seconds, in years: dates this close are the same. */
  const INSTANT = 1e-7;

  /**
   * Whether a taxon's date meets a comparison with the stretches of time of the dates typed. A year or a
   * month typed stands for the whole of it: "in 2009" is any date of that year, "after 2009" any date from 2010.
   */
  function dateMeets(taxon: Taxon, operator: DateOperator, from: { start: number; end: number } | null, to: { start: number; end: number } | null): boolean {
    const date = taxon.date;
    if (operator === 'missing') return date === undefined;
    if (date === undefined) return false;
    if (datesNeeded(operator) === 0) return taxon.datePrecision === operator;
    if (!from) return false;
    // an instant, a decimal year, is met by the dates that are as good as equal to it
    const starts = (span: { start: number }): boolean => date >= span.start - INSTANT;
    const ends = (span: { start: number; end: number }): boolean => (span.end === span.start ? date <= span.end + INSTANT : date < span.end - INSTANT);
    switch (operator) {
      case 'in':
        return starts(from) && ends(from);
      case 'notIn':
        return !(starts(from) && ends(from));
      case 'before':
        return !starts(from);
      case 'after':
        return !ends(from);
      case 'between':
        return to !== null && starts(from) && ends(to);
      default:
        return false;
    }
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { app } from './state.svelte';
  import { t } from './i18n.svelte';
  import Info from './Info.svelte';
  import { keepsRows } from './min-rows';

  interface Props {
    /** The columns between the taxon's name and its status. */
    columns: TaxaColumn[];
    /** The explanation behind the (i) button of the bar. */
    info: string;
    /** The columns taxa can be selected by, whether shown or not: those of the table, unless given. */
    fields?: TaxaColumn[];
    /** More controls, at the left of the line of the buttons that exclude and include. */
    tools?: Snippet;
    /** Whether the number of taxa is given under the table. */
    total?: boolean;
    /** Whether taxa are selected by their dates, rather than by what the columns hold. */
    byDate?: boolean;
  }
  let { columns, info, fields, tools, total = true, byDate = false }: Props = $props();

  /** The room the name of a taxon is given, in rem, before the table scrolls sideways. */
  const NAME_WIDTH = 12;
  const STATUS_WIDTH = 5;
  /**
   * The fewest rows that show, however little room the panel has for the table: all of them, when there are
   * no more than this. The card of the table is kept that tall, and the panel scrolls when it has to.
   */
  const MIN_ROWS = 20;

  let sort = $state<{ column: string; descending: boolean } | null>(null);
  let filter = $state('');
  /** What taxa are selected by: the id of a column, `label` for the first column, or nothing for any column. */
  let chosenField = $state('');
  let operator = $state<Operator>('contains');
  const selectable = $derived(fields ?? columns);
  const groups = $derived([...new Set(selectable.map((column) => column.group ?? ''))]);
  /** The column selected by, while it is still there. */
  const field = $derived(chosenField === 'label' ? 'label' : (selectable.find((column) => column.id === chosenField) ?? null));
  const unary = $derived(UNARY.includes(operator));
  /** Selecting by date: the comparison, and the dates typed for it. */
  let dateOperator = $state<DateOperator>('in');
  let dateFrom = $state('');
  let dateTo = $state('');
  const dateCount = $derived(datesNeeded(dateOperator));
  /** Whether what is typed for a date cannot be read as one. */
  const unread = (text: string): boolean => text.trim() !== '' && dateSpan(text) === null;
  /** The keys of the selected rows. */
  const picked = new SvelteSet<string>();
  /** Where a run selected with shift or by dragging starts. */
  let anchor: string | null = null;
  /** A drag over the rows: where it started and what was selected besides. */
  let drag: { from: number; base: string[] } | null = null;
  let pressed = false;

  /** Whether the taxa go by their keys alone in the BEAST file, and so here; otherwise by their labels. */
  const byKey = $derived(app.doc.data.taxonIdStyle === 'key');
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

  /**
   * Select the taxa whose value in the chosen column meets the comparison with the text. With no column
   * chosen, their labels and their values in the columns that are searched are all looked at.
   */
  function pickMatching(): void {
    const text = filter.trim().toLowerCase();
    picked.clear();
    anchor = null;
    // nothing typed selects nothing, unless the comparison needs nothing; nor is everything "empty" in any column
    if (unary ? field === null : text === '') return;
    const searched = columns.filter((column) => column.search);
    const values = (taxon: Taxon): string[] =>
      field === null
        ? [taxon.label, taxon.id, ...searched.map((column) => column.text(taxon))]
        : [field === 'label' ? taxon.id : field.text(taxon)];
    for (const taxon of rows) if (meets(values(taxon), operator, text)) picked.add(taxon.key);
  }

  /** Select the taxa whose dates meet the comparison with the dates typed; none while a date is missing or cannot be read. */
  function pickByDate(): void {
    picked.clear();
    anchor = null;
    const from = dateSpan(dateFrom);
    const to = dateSpan(dateTo);
    if ((dateCount >= 1 && !from) || (dateCount === 2 && !to)) return;
    for (const taxon of rows) if (dateMeets(taxon, dateOperator, from, to)) picked.add(taxon.key);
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

  /**
   * Pressing on a row selects it and starts a drag, which selects the rows it passes over. The row's mousedown is
   * cancelled so that neither the drag, once it leaves the table, nor a shift-click selects the text of the page.
   */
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

  /** Leave out the selected taxa and no others, or all the taxa but the selected ones. */
  function setOnly(exclude: boolean): void {
    const out = rows.filter((taxon) => picked.has(taxon.key) === exclude).map((taxon) => taxon.key);
    app.doc.data.excluded = out.length > 0 ? out : undefined;
  }
</script>

<svelte:window onpointerup={() => (drag = null)} onpointercancel={() => (drag = null)} />

<div class="control toolbar">
  {#if byDate}
    <span class="select-by dates">
      <label for="taxa-date-operator">{t('taxa.select.label')}</label>
      <select id="taxa-date-operator" bind:value={dateOperator} onchange={pickByDate}>
        {#each DATE_OPERATORS as value (value)}
          <option {value}>{t(`taxa.dates.op.${value}`)}</option>
        {/each}
      </select>
      {#if dateCount >= 1}
        <input
          type="search"
          aria-label={t(dateCount === 2 ? 'taxa.dates.first' : 'taxa.dates.date')}
          aria-invalid={unread(dateFrom)}
          title={t('taxa.dates.forms')}
          bind:value={dateFrom}
          oninput={pickByDate}
          placeholder={t(dateCount === 2 ? 'taxa.dates.placeholder.short' : 'taxa.dates.placeholder')}
        />
      {/if}
      {#if dateCount === 2}
        <span>{t('taxa.dates.and')}</span>
        <input
          type="search"
          aria-label={t('taxa.dates.last')}
          aria-invalid={unread(dateTo)}
          title={t('taxa.dates.forms')}
          bind:value={dateTo}
          oninput={pickByDate}
          placeholder={t('taxa.dates.placeholder.short')}
        />
      {/if}
      <span class="help" aria-live="polite">{t('taxa.select.count', { n: picked.size })}</span>
    </span>
  {:else}
  <span class="select-by">
    <label for="taxa-filter">{t('taxa.select.label')}</label>
    <select aria-label={t('taxa.select.column')} bind:value={chosenField} onchange={pickMatching}>
      <option value="">{t('taxa.select.any')}</option>
      <option value="label">{t(byKey ? 'taxa.column.key' : 'taxa.column.label')}</option>
      {#each groups as group (group)}
        {#if group === ''}
          {#each selectable.filter((column) => !column.group) as column (column.id)}
            <option value={column.id}>{column.menuLabel ?? column.label}</option>
          {/each}
        {:else}
          <optgroup label={group}>
            {#each selectable.filter((column) => column.group === group) as column (column.id)}
              <option value={column.id}>{column.menuLabel ?? column.label}</option>
            {/each}
          </optgroup>
        {/if}
      {/each}
    </select>
    <select aria-label={t('taxa.select.operator')} bind:value={operator} onchange={pickMatching}>
      {#each OPERATORS as value (value)}
        <option {value} disabled={field === null && UNARY.includes(value)}>{t(`taxa.select.op.${value}`)}</option>
      {/each}
    </select>
    <input
      id="taxa-filter"
      type="search"
      aria-label={t('taxa.select.containing')}
      bind:value={filter}
      oninput={pickMatching}
      disabled={unary}
      placeholder={field === null ? t('taxa.select.placeholder') : t('taxa.select.value')}
    />
    <span class="help" aria-live="polite">{t('taxa.select.count', { n: picked.size })}</span>
  </span>
  {/if}
  <Info about={t('taxa.excluding.about')} text={info} />
</div>
<div class="control toolbar actions">
  {@render tools?.()}
  <span class="spacer"></span>
  <button onclick={() => setExcluded(toExclude, true)} disabled={toExclude.length === 0} title={t('taxa.exclude.title')}>
    {t('taxa.exclude', { n: toExclude.length })}
  </button>
  <button onclick={() => setOnly(true)} disabled={pickedRows.length === 0} title={t('taxa.excludeOnly.title')}>
    {t('taxa.excludeOnly')}
  </button>
  <button onclick={() => setExcluded(toInclude, false)} disabled={toInclude.length === 0} title={t('taxa.include.title')}>
    {t('taxa.include', { n: toInclude.length })}
  </button>
  <button onclick={() => setOnly(false)} disabled={pickedRows.length === 0} title={t('taxa.includeOnly.title')}>
    {t('taxa.includeOnly')}
  </button>
</div>
<div class="scroller" use:keepsRows={MIN_ROWS}>
  <table class="selectable rows" style:min-width="{minWidth}rem">
    <thead>
      <tr>
        <th aria-sort={sorted('taxon')}>
          <button class="sort" onclick={() => sortBy('taxon')} title={t(byKey ? 'taxa.sort.key' : 'taxa.sort.label')}>
            {t(byKey ? 'taxa.column.key' : 'taxa.column.label')}<span class="arrow" aria-hidden="true">{arrow('taxon')}</span>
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
          onmousedown={(e) => e.button === 0 && e.preventDefault()}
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
