<script lang="ts">
  import {
    calendarTicks,
    formatCalendarDate,
    monthNames,
    numericTicks,
    PSEUDO_LOCALE,
    type AxisTick,
    type ResolvedTimeline,
    type TimeScale,
  } from '@beautique/core';
  import { language, t } from './i18n.svelte';

  interface Props {
    /** The timeline, with its transition times worked out; undefined when it is not complete. */
    timeline?: ResolvedTimeline;
    /** Whether the transitions were given as dates, and so are labelled with them. */
    dated?: boolean;
    /** The sampling dates of the tips, as decimal years; none when the tips are not dated. */
    tipDates: number[];
    /** The date of the most recent tip. */
    mostRecent?: number;
    /** The origin of the time scale, when one is set. */
    origin?: number;
    scale: TimeScale;
  }
  let { timeline, dated = false, tipDates, mostRecent, origin, scale }: Props = $props();

  // The height is fixed. The width is that of the card: a wider card gives a longer axis with more
  // ticks. Everything is drawn in pixels and nothing is scaled, so the text is always the same size.
  const HEIGHT = 220;
  const LEFT = 16;
  const RIGHT = 28;
  /** Two rows at the top for the dates of the transitions. */
  const LABEL_ROW = 14;
  const TOP = 2 * LABEL_ROW + 6;
  /** The axis, with room under it for tick labels and a line naming years or months. */
  const AXIS = HEIGHT - 42;
  const CHARACTER = 6.4;

  let measured = $state(0);
  const width = $derived(Math.max(320, measured || 640));
  const plot = $derived(width - LEFT - RIGHT);

  const hasDates = $derived(mostRecent !== undefined);
  /** The date at which the height of the tree is zero; with no dates, an arbitrary zero. */
  const tip = $derived(mostRecent ?? 0);
  /** The right-hand end of the axis: the origin if there is one, or the most recent tip. */
  const end = $derived(origin ?? tip);
  /** The dates of the transitions in the tree, most recent first, and of those after the most recent tip. */
  const transitions = $derived((timeline?.heights ?? []).map((h) => tip - h));
  const after = $derived((timeline?.after ?? []).map((h) => tip - h));
  /**
   * The left-hand end. The axis spans all the tips and all the transitions: it runs back a little past
   * the oldest tip, or past the oldest transition by about the length of an epoch (so that the oldest
   * epoch, which has no end, has room to be seen), whichever is the older.
   */
  const start = $derived.by(() => {
    const oldestTip = Math.min(tip, ...tipDates);
    const pastTips = oldestTip - Math.max(end - oldestTip, 1e-6) * 0.04;
    if (transitions.length === 0) return pastTips;
    const oldest = Math.min(...transitions);
    const span = Math.max(end - oldest, 1e-6);
    return Math.min(pastTips, oldest - Math.max(span / transitions.length, span * 0.12));
  });
  const x = (date: number): number => LEFT + ((date - start) / (end - start)) * plot;

  /** The names of the months in the language in use, for the axis. */
  const months = $derived(monthNames(language.locale === PSEUDO_LOCALE ? 'en' : language.locale));

  /** Ticks at sensible times for the scale: years, months or days; or round numbers. */
  function ticksFor(count: number): (AxisTick & { date: number })[] {
    if (scale === 'calendar' && hasDates) return calendarTicks(start, end, count, months).ticks.map((t) => ({ ...t, date: t.value }));
    if (scale === 'decimal' && hasDates) return numericTicks(start, end, count).map((t) => ({ ...t, date: t.value }));
    // time before present, counted back from the right-hand end
    return numericTicks(0, end - start, count).map((t) => ({ ...t, date: end - t.value }));
  }
  /** A labelled tick about every 64 pixels, and finer ticks without labels between them. */
  const ticks = $derived(ticksFor(Math.max(2, Math.floor(plot / 64))));
  const minorTicks = $derived.by(() => {
    const labelled = new Set(ticks.map((t) => t.date.toFixed(6)));
    return ticksFor(Math.max(2, Math.floor(plot / 13)))
      .map((t) => t.date)
      .filter((date) => !labelled.has(date.toFixed(6)));
  });

  /** How many tips were sampled in each interval, from the start of the axis to the most recent tip. */
  const histogram = $derived.by(() => {
    const span = x(tip) - LEFT;
    const bins = Math.max(8, Math.round(span / 9));
    const counts = new Array<number>(bins).fill(0);
    for (const date of tipDates) {
      if (date < start || date > tip) continue;
      counts[Math.min(bins - 1, Math.floor(((date - start) / (tip - start)) * bins))]++;
    }
    return { counts, bar: span / bins, tallest: Math.max(...counts, 1) };
  });

  /** A date as it is given in the time scale. */
  function show(date: number): string {
    if (scale === 'calendar') return formatCalendarDate(date, true);
    if (scale === 'decimal') return String(Number(date.toFixed(4)));
    return String(Number((end - date).toFixed(4)));
  }

  /**
   * The date of the present, the right-hand end of the axis, to go above it: the origin, or the most recent
   * tip. It is a calendar date unless the time scale is decimal years.
   */
  const present = $derived.by(() => {
    if (!hasDates) return null;
    const text = scale === 'decimal' ? String(Number(end.toFixed(4))) : formatCalendarDate(end, true);
    const half = (text.length * CHARACTER) / 2 + 3;
    return { text, half, centre: Math.min(width - 4 - half, x(end)) };
  });

  /**
   * The date of each transition, to go at the top of its line: in the first row, or in the second where
   * it would run into its neighbour, and left out only if there is no room in either.
   */
  const labels = $derived.by(() => {
    // the date of the present is at the right of the first row
    const rows = [present ? present.centre - present.half : Infinity, Infinity];
    // from the most recent, at the right
    return transitions.map((date) => {
      const at = x(date);
      const text = show(date);
      const half = (text.length * CHARACTER) / 2 + 3;
      const centre = Math.max(LEFT + half, Math.min(width - 4 - half, at));
      const row = dated && hasDates ? rows.findIndex((left) => centre + half <= left) : -1;
      if (row >= 0) rows[row] = centre - half;
      return { at, text, centre, row };
    });
  });

  /**
   * Where the line of a transition starts: just under its date when that is in the first row, unless a
   * date in the second row is in the way, when it starts under both rows.
   */
  function lineTop(label: { at: number; row: number }): number {
    const blocked = labels.some((other) => other.row === 1 && Math.abs(other.centre - label.at) < (other.text.length * CHARACTER) / 2 + 4);
    return label.row === 0 && !blocked ? LABEL_ROW + 2 : TOP;
  }
</script>

<div class="timeline-chart" bind:clientWidth={measured}>
  <svg {width} height={HEIGHT} role="img" aria-label={timeline ? t('chart.label', { n: timeline.epochs.length }) : t('chart.label.none')}>
    <!-- when the tips were sampled -->
    {#each histogram.counts as count, i (i)}
      {#if count > 0}
        {@const tall = (count / histogram.tallest) * (AXIS - TOP - 8)}
        <rect class="tips" x={LEFT + i * histogram.bar + 0.5} y={AXIS - tall} width={Math.max(1, histogram.bar - 1)} height={tall}>
          <title>{t('chart.tips', { n: count })}</title>
        </rect>
      {/if}
    {/each}

    <!-- the most recent tip, where there is an origin after it -->
    {#if hasDates && origin !== undefined && origin > tip}
      <line class="most-recent" x1={x(tip)} y1={TOP} x2={x(tip)} y2={AXIS}><title>{t('chart.mostRecent')}</title></line>
    {/if}

    <!-- transitions after the most recent tip, where there is no tree: they are not used -->
    {#each after as date (date)}
      <line class="transition unused" x1={x(date)} y1={TOP} x2={x(date)} y2={AXIS}>
        <title>{t('chart.transition.unused', { date: show(date) })}</title>
      </line>
    {/each}

    <!-- the transitions: a line down the chart for each, with its date at the top -->
    {#each labels as label, i (i)}
      <line class="transition" x1={label.at} y1={lineTop(label)} x2={label.at} y2={AXIS}>
        <title>{t('chart.transition', { date: label.text })}</title>
      </line>
    {/each}
    <!-- the dates go on after all the lines, so that no line is drawn over a date -->
    {#each labels as label, i (i)}
      {#if label.row >= 0}
        <text class="transition-date" x={label.centre} y={(label.row === 0 ? 1 : 2) * LABEL_ROW - 2} text-anchor="middle">{label.text}</text>
      {/if}
    {/each}

    <!-- the present, at the end of the axis: the origin or the most recent tip, with its date -->
    {#if present}
      <line class="axis present" x1={x(end)} y1={LABEL_ROW + 2} x2={x(end)} y2={AXIS} />
      <text class="present-date" x={present.centre} y={LABEL_ROW - 2} text-anchor="middle">
        {present.text}
        <title>{t('chart.present', { from: origin !== undefined ? 'origin' : 'tip', date: present.text })}</title>
      </text>
    {/if}

    <!-- the time axis -->
    <line class="axis" x1={LEFT} y1={AXIS} x2={LEFT + plot} y2={AXIS} />
    {#each minorTicks as date (date)}
      <line class="axis minor" x1={x(date)} y1={AXIS} x2={x(date)} y2={AXIS + 3} />
    {/each}
    {#each ticks as tick (tick.date)}
      <line class="axis" x1={x(tick.date)} y1={AXIS} x2={x(tick.date)} y2={AXIS + 6} />
      <text class="tick" x={x(tick.date)} y={AXIS + 19} text-anchor="middle">{tick.label}</text>
      {#if tick.group}
        <text class="tick group" x={x(tick.date)} y={AXIS + 34} text-anchor="middle">{tick.group}</text>
      {/if}
    {/each}
    {#if scale === 'age' || !hasDates}
      <text class="tick group" x={LEFT + plot} y={AXIS + 34} text-anchor="end">
        {t('chart.yearsBefore', { from: origin !== undefined ? 'origin' : 'tip' })}
      </text>
    {/if}
  </svg>
</div>
