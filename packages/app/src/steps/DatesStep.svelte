<script lang="ts">
  import {
    dateColumns,
    formatCalendarDate,
    parseOrigin,
    scaleHelp,
    scaleLabel,
    TIME_SCALES,
    type DatePrecision,
    type Taxon,
    type TimeScale,
  } from '@beautique/core';
  import TaxaTable, { type TaxaColumn } from '../lib/TaxaTable.svelte';
  import { app } from '../lib/state.svelte';
  import { t } from '../lib/i18n.svelte';
  import Info from '../lib/Info.svelte';

  const dates = $derived(app.doc.data.dates);
  const sample = $derived(app.labels[0] ?? '');
  const fields = $derived(dates.delimiter === '' ? [sample] : sample.split(dates.delimiter));
  const taxa = $derived(app.preview.taxa);
  const dated = $derived(taxa.filter((taxon) => taxon.date !== undefined));
  const scale = $derived(app.timeScale);
  /** The columns that give a taxon's date: as a calendar date, a decimal year, and years before the most recent sample. */
  type DateColumn = 'date' | 'year' | 'age';
  /** The column for the time scale in use. */
  const scaleColumn = $derived<DateColumn>(scale === 'calendar' ? 'date' : scale === 'decimal' ? 'year' : 'age');
  /**
   * The metadata columns that can be chosen for the dates: those whose values look like dates, and the
   * one chosen already whatever it holds. They go by the name of the column alone; where two tables
   * have a column of the same name, the name of the table is added to tell them apart.
   */
  const dateOptions = $derived.by(() => {
    const options = app.tables.flatMap((table) => {
      const plausible = new Set(dateColumns(table));
      return table.columns
        .filter((column) => plausible.has(column) || (dates.table === table.id && dates.column === column))
        .map((column) => ({ table, column, value: JSON.stringify([table.id, column]) }));
    });
    return options.map((option) => ({
      value: option.value,
      label: options.some((other) => other !== option && other.column === option.column)
        ? t('dates.dateColumn.inTable', { column: option.column, table: option.table.name })
        : option.column,
    }));
  });
  /** The precision of the date of the most recent sample. */
  const mostRecentPrecision = $derived(dated.find((taxon) => taxon.date === range?.max)?.datePrecision);
  /** Why the origin as typed cannot be used, if it cannot. */
  const originProblem = $derived.by(() => {
    const { origin, problem } = parseOrigin(app.doc.timeOrigin);
    if (problem) return t(problem);
    if (origin && range && origin.value < range.max) return t('dates.origin.early');
    return null;
  });
  /** A date as a calendar date, to the precision it was given: a day, a month or a year. */
  function calendar(date: number, precision: DatePrecision | undefined): string {
    const day = formatCalendarDate(date);
    return precision === 'month' ? day.slice(0, 7) : precision === 'year' ? day.slice(0, 4) : day;
  }
  const range = $derived(
    dated.length > 0
      ? { min: Math.min(...dated.map((taxon) => taxon.date as number)), max: Math.max(...dated.map((taxon) => taxon.date as number)) }
      : null,
  );
  // ---- the table of taxa: the date of each, in the three forms it can be written in ----
  const PRECISION_ORDER = ['day', 'month', 'year', 'decimal'];
  const byDate = (a: Taxon, b: Taxon): number => (a.date ?? -Infinity) - (b.date ?? -Infinity);
  const columns = $derived.by((): TaxaColumn[] => {
    const written = t('dates.column.written');
    const present = app.present ?? range?.max;
    return [
      {
        id: 'date',
        label: t('dates.column.date'),
        sortTitle: t('dates.sort.date'),
        text: (taxon) => (taxon.date === undefined ? '' : calendar(taxon.date, taxon.datePrecision)),
        compare: byDate,
        numeric: true,
        width: 6.4, // 2020-03-23
        highlight: scaleColumn === 'date' ? written : undefined,
      },
      {
        id: 'year',
        label: t('dates.column.year'),
        sortTitle: t('dates.sort.year'),
        text: (taxon) => (taxon.date === undefined ? '' : taxon.date.toFixed(4)),
        compare: byDate,
        numeric: true,
        width: 5.8, // 2020.2240
        highlight: scaleColumn === 'year' ? written : undefined,
      },
      {
        id: 'age',
        label: t('dates.column.age'),
        sortTitle: t('dates.sort.age'),
        text: (taxon) => (taxon.date === undefined || present === undefined ? '' : String(Number((present - taxon.date).toFixed(4)))),
        // age runs the other way: the most recent first
        compare: (a, b) => byDate(b, a),
        numeric: true,
        width: 4.6,
        highlight: scaleColumn === 'age' ? written : undefined,
      },
      {
        id: 'precision',
        label: t('dates.column.precision'),
        sortTitle: t('dates.sort.precision'),
        text: (taxon) => (taxon.datePrecision ? t(`dates.precision.${taxon.datePrecision}`) : ''),
        compare: (a, b) => PRECISION_ORDER.indexOf(a.datePrecision ?? '') - PRECISION_ORDER.indexOf(b.datePrecision ?? ''),
        width: 5.6,
      },
    ];
  });
</script>


{#if app.alignments.length === 0}
  <section class="card"><p>{t('dates.noData')}</p></section>
{:else}
  <section class="card">
    <div class="field">
      <label for="date-mode">{t('dates.mode.label')}</label>
      <Info about={t('dates.mode.about')} text={t('dates.mode.info')} />
      <div class="control">
        <select id="date-mode" bind:value={dates.mode}>
          <option value="none">{t('dates.mode.none')}</option>
          <option value="labelField">{t('dates.mode.labelField')}</option>
          {#if app.tables.length > 0}<option value="column">{t('dates.mode.column')}</option>{/if}
        </select>
        <button onclick={() => app.detectDates()}>{t('dates.detect')}</button>
      </div>
    </div>
    {#if dates.mode === 'labelField'}
      <div class="field">
        <label for="date-delimiter">{t('dates.delimiter.label')}</label>
        <Info about={t('dates.delimiter.about')} text={t('dates.delimiter.info')} />
        <div class="control">
          <input id="date-delimiter" class="short" type="text" maxlength="1" bind:value={dates.delimiter} />
        </div>
      </div>
      <div class="field">
        <label for="date-field">{t('dates.field.label')}</label>
        <Info about={t('dates.field.about')} text={t('dates.field.info')} />
        <div class="control">
          <select id="date-field" value={dates.field} onchange={(e) => (dates.field = Number(e.currentTarget.value))}>
            <option value={-1}>{t('dates.field.last')}</option>
            {#each fields as text, i (i)}
              <option value={i}>{t('dates.field.option', { n: i + 1, example: text })}</option>
            {/each}
          </select>
        </div>
      </div>
    {/if}
    {#if dates.mode === 'column'}
      <div class="field">
        <label for="date-column">{t('dates.dateColumn.label')}</label>
        <Info about={t('dates.dateColumn.about')} text={t('dates.dateColumn.info')} />
        <div class="control">
          <select
            id="date-column"
            value={dates.table && dates.column ? JSON.stringify([dates.table, dates.column]) : ''}
            onchange={(e) => {
              const [table, column] = JSON.parse(e.currentTarget.value || '["",""]') as [string, string];
              dates.table = table;
              dates.column = column;
            }}
          >
            <option value="">{dateOptions.length === 0 ? t('dates.dateColumn.none') : t('common.choose')}</option>
            {#each dateOptions as option (option.value)}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
        </div>
      </div>
    {/if}
    {#if dates.mode !== 'none' && range}
      <p>
        {t('dates.summary', {
          dated: dated.length,
          taxa: taxa.length,
          min: range.min.toFixed(3),
          max: range.max.toFixed(3),
          span: (range.max - range.min).toFixed(2),
        })}
      </p>
    {/if}
    <!-- for tips without dates too: an origin is then the date they are taken to have, and timelines can be given by dates -->
    {#if dates.mode !== 'none' || taxa.length > 0}
      <div class="field">
        <label for="time-scale">{t('dates.scale.label')}</label>
        <Info about={t('dates.scale.about')} text={t('dates.scale.info', { help: scaleHelp(scale) })} />
        <div class="control">
          <select id="time-scale" value={scale} onchange={(e) => app.setTimeScale(e.currentTarget.value as TimeScale)}>
            {#each Object.keys(TIME_SCALES) as TimeScale[] as value (value)}<option {value}>{t(scaleLabel(value))}</option>{/each}
          </select>
        </div>
      </div>
      {#if scale !== 'age'}
      <div class="field" class:invalid={originProblem !== null}>
        <label for="time-origin">{t('dates.origin.label')}</label>
        <Info about={t('dates.origin.about')} text={t(dated.length === 0 ? 'dates.origin.info.undated' : 'dates.origin.info')} />
        <div class="control">
          <input
            id="time-origin"
            type="text"
            value={app.doc.timeOrigin ?? ''}
            oninput={(e) => (app.doc.timeOrigin = e.currentTarget.value.trim() === '' ? undefined : e.currentTarget.value)}
            placeholder="yyyy-MM-dd"
            aria-invalid={originProblem !== null}
          />
          {#if range && app.doc.timeOrigin === undefined}
            <span class="help">{t('dates.origin.mostRecent', { date: calendar(range.max, mostRecentPrecision) })}</span>
          {:else if dated.length === 0 && app.doc.timeOrigin === undefined}
            <span class="help">{t('dates.origin.none')}</span>
          {/if}
        </div>
        {#if originProblem}<p class="message">{originProblem}</p>{/if}
      </div>
      {/if}
    {/if}
  </section>

  <section class="card fill long taxa">
    <TaxaTable {columns} byDate info={[t('taxa.dates.info'), t('taxa.excluding.info'), t('dates.excluding.info')].join('\n\n')} />
  </section>
{/if}
