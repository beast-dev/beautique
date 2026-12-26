<script lang="ts">
  import NumberInput from '../lib/NumberInput.svelte';
  import {
    formatCalendarDate,
    nameProblem,
    newTimeline,
    problemSentence,
    resolveTimeline,
    subject,
    TIME_UNITS,
    unitLabel,
    type TimelineKind,
    type TimeUnit,
  } from '@beautique/core';
  import { app } from '../lib/state.svelte';
  import { t } from '../lib/i18n.svelte';
  import Info from '../lib/Info.svelte';
  import T from '../lib/T.svelte';
  import TimelineChart from '../lib/TimelineChart.svelte';

  let selectedId = $state<string | null>(null);

  const timelines = $derived(app.timelines);
  const selected = $derived(timelines.find((t) => t.id === selectedId) ?? timelines[0]);
  /**
   * The date at which the height of the tree is zero: that of the most recent sample, or the origin where it is
   * the date of tips that have none. Without either there is no date for the present.
   */
  const mostRecent = $derived(app.mostRecent ?? app.tipDate);
  /** The date that times are counted back from, where it is not the most recent sample. */
  const origin = $derived(app.origin ?? app.tipDate);
  /** How times are given: in years before present where there is no date for the present. */
  const scale = $derived(mostRecent === undefined ? 'age' : app.timeScale);
  /** Whether there are tips, and none of them has a date. */
  const undated = $derived(app.preview.taxa.length > 0 && app.preview.taxa.every((taxon) => taxon.date === undefined));
  /** The way to give transitions that goes with the time scale. */
  const transitionKind = $derived<TimelineKind>(scale === 'age' ? 'heights' : 'dates');
  /** Equal epochs, transitions in the time scale, and the timeline's own kind if it is neither. */
  const kinds = $derived(
    (['regular', 'dates', 'heights'] as TimelineKind[])
      .filter((kind) => kind === 'regular' || kind === transitionKind || kind === selected?.kind)
      .map((kind) => ({
        value: kind,
        label:
          kind === 'dates' && kind === transitionKind
            ? scale === 'calendar'
              ? t('timelines.kind.dates.calendar')
              : t('timelines.kind.dates.decimal')
            : kind === 'heights' && undated
              ? t('timelines.kind.heights.undated')
              : t(`timelines.kind.${kind}`),
      })),
  );
  const resolution = $derived(selected ? resolveTimeline($state.snapshot(selected), mostRecent, origin) : null);
  const problem = $derived(
    selected ? nameProblem(selected.name, timelines.filter((t) => t !== selected).map((t) => t.name), subject('timeline')) : null,
  );

  /**
   * How many tips fall in each epoch of the timeline being edited, most recent epoch first. A tip is in
   * the epoch that starts at or before it: one sampled exactly at a transition is in the more recent of
   * the two epochs. Tips without dates are all at the present, in the first epoch.
   */
  const tipCounts = $derived.by(() => {
    const heights = resolution?.timeline?.heights ?? [];
    const counts = new Array<number>(heights.length + 1).fill(0);
    for (const taxon of app.preview.taxa) {
      const height = mostRecent === undefined || taxon.date === undefined ? 0 : mostRecent - taxon.date;
      // the first transition that is older than the tip marks the end of its epoch
      const epoch = heights.findIndex((transition) => height < transition);
      counts[epoch < 0 ? heights.length : epoch]++;
    }
    return counts;
  });

  /**
   * How the start and the end of each epoch are given in the table: as calendar dates and decimal years, as
   * decimal years alone, or as years before the present where that is the time scale or the tips have no dates.
   */
  const bounds = $derived<('calendar' | 'decimal' | 'ago')[]>(
    mostRecent === undefined || scale === 'age' ? ['ago'] : scale === 'calendar' ? ['calendar', 'decimal'] : ['decimal'],
  );
  /** A time, given as years before the most recent sample, in one of those forms; nothing for a time there is none of. */
  function bound(height: number | undefined, form: 'calendar' | 'decimal' | 'ago'): string {
    if (height === undefined) return '';
    if (form === 'ago' || mostRecent === undefined) return String(Number(height.toFixed(4)));
    const date = mostRecent - height;
    return form === 'calendar' ? formatCalendarDate(date, true) : String(Number(date.toFixed(4)));
  }
  /** The start and end of an epoch, as years before the most recent sample: the oldest has no start, and the most recent ends at the present. */
  function span(heights: number[], i: number): { older: number | undefined; younger: number } {
    const present = mostRecent === undefined ? 0 : mostRecent - (app.present ?? mostRecent);
    return { older: heights[i], younger: i === 0 ? present : heights[i - 1] };
  }

  /** The sampling dates of the tips, for the picture. */
  const sampleDates = $derived(mostRecent === undefined ? [] : app.preview.taxa.map((t) => t.date ?? mostRecent));

  function add(): void {
    const timeline = newTimeline(timelines, app.mostRecent === undefined && app.timeScale === 'age' ? 'heights' : 'regular');
    timelines.push(timeline);
    selectedId = timeline.id;
  }

  function remove(id: string): void {
    const index = timelines.findIndex((t) => t.id === id);
    if (index >= 0) timelines.splice(index, 1);
    selectedId = null;
  }

  function describe(id: string): string {
    const timeline = timelines.find((t) => t.id === id);
    const resolved = timeline && resolveTimeline($state.snapshot(timeline), mostRecent, origin).timeline;
    if (!resolved) return t('timelines.notComplete');
    return t('timelines.describe', { n: resolved.epochs.length, unused: resolved.after.length });
  }
</script>

<section class="card">
  <Info corner about={t('timelines.about')} text={t('timelines.info')} />
  {#if timelines.length > 0}
    <table class="selectable">
      <thead><tr><th>{t('timelines.name')}</th><th>{t('timelines.epochs')}</th><th class="action"></th></tr></thead>
      <tbody>
        {#each timelines as timeline (timeline.id)}
          <!-- the whole row selects; the name is a button, for the keyboard -->
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
          <tr class:selected={timeline === selected} onclick={() => (selectedId = timeline.id)}>
            <td><button class="link" onclick={() => (selectedId = timeline.id)}>{timeline.name || t('timelines.noName')}</button></td>
            <td>{describe(timeline.id)}</td>
            <td class="action" onclick={(e) => e.stopPropagation()}><button onclick={() => remove(timeline.id)} aria-label={t('timelines.remove.of', { name: timeline.name })}>{t('common.remove')}</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
  <p><button class="primary" onclick={add}>{t('timelines.add')}</button></p>
  <p class="help">
    <!-- tips without dates, and no origin to date them by: there is no date for the present -->
    <T key={undated && mostRecent === undefined && app.timeScale !== 'age' ? 'timelines.timesGiven.undated' : 'timelines.timesGiven'} params={{ scale: t(`timelines.scale.${scale}`) }}>
      {#snippet step(text)}<button class="link" onclick={() => (app.step = 'dates')}>{text}</button>{/snippet}
    </T>
  </p>
</section>

{#if selected}
  <!-- the settings of the timeline being edited -->
  <section class="card wide">
    <!--><h2>Edit “{selected.name}”</h2><-->
    <div class="field" class:invalid={problem !== null}>
      <label for="timeline-name">{t('timelines.name')}</label>
      <Info about={t('timelines.name.about')} text={t('timelines.name.info')} />
      <div class="control">
        <input id="timeline-name" type="text" bind:value={selected.name} aria-invalid={problem !== null} />
      </div>
      {#if problem}<p class="message">{t(problem)}</p>{/if}
    </div>
    <div class="field">
      <label for="timeline-kind">{t('timelines.kind')}</label>
      <Info about={t('timelines.kind.about')} text={t('timelines.kind.info')} />
      <div class="control">
        <select id="timeline-kind" bind:value={selected.kind}>
          {#each kinds as kind (kind.value)}<option value={kind.value}>{kind.label}</option>{/each}
        </select>
      </div>
    </div>

    {#if selected.kind === 'regular'}
      <div class="field">
        <label for="timeline-count">{t('timelines.count')}</label>
        <Info about={t('timelines.count.about')} text={t('timelines.count.info')} />
        <div class="control">
          <NumberInput id="timeline-count" spinner min="2" value={selected.epochCount} onchange={(v) => (selected.epochCount = (v ?? null) as number)} />
        </div>
      </div>
      <div class="field">
        <label for="timeline-duration">{t('timelines.duration')}</label>
        <Info about={t('timelines.duration.about')} text={t('timelines.duration.info')} />
        <div class="control">
          <NumberInput id="timeline-duration" value={selected.duration} onchange={(v) => (selected.duration = (v ?? null) as number)} />
          <select aria-label={t('timelines.duration.units')} bind:value={selected.units}>
            {#each Object.keys(TIME_UNITS) as TimeUnit[] as unit (unit)}<option value={unit}>{t(unitLabel(unit))}</option>{/each}
          </select>
        </div>
      </div>
    {:else if selected.kind === 'dates'}
      <fieldset class="checks">
        <legend>
          {t('timelines.dates')}
          <Info about={t('timelines.dates.about')} text={t('timelines.dates.info', { scale, before: undated ? 'origin' : 'sample' })} />
        </legend>
        {#each selected.dates ?? [] as _, i (i)}
          <div class="control">
            <input
              type="text"
              aria-label={t('timelines.date.of', { n: i + 1 })}
              placeholder={scale === 'decimal' ? '2020.5' : 'yyyy-MM-dd'}
              bind:value={(selected.dates as string[])[i]}
            />
            <button onclick={() => selected.dates?.splice(i, 1)} aria-label={t('timelines.date.remove', { n: i + 1 })}>{t('common.remove')}</button>
          </div>
        {/each}
        <p><button onclick={() => (selected.dates = [...(selected.dates ?? []), ''])}>{t('timelines.date.add')}</button></p>
      </fieldset>
    {:else}
      <fieldset class="checks">
        <legend>
          {t(undated ? 'timelines.heights.undated' : 'timelines.heights')}
          <Info about={t('timelines.heights.about')} text={t('timelines.heights.info', { before: undated ? 'present' : 'sample' })} />
        </legend>
        {#each selected.heights ?? [] as _, i (i)}
          <div class="control">
            <NumberInput
              aria-label={t('timelines.height.of', { n: i + 1 })}
              value={(selected.heights as number[])[i]}
              onchange={(v) => ((selected.heights as number[])[i] = (v ?? null) as number)}
            />
            <button onclick={() => selected.heights?.splice(i, 1)} aria-label={t('timelines.height.remove', { n: i + 1 })}>{t('common.remove')}</button>
          </div>
        {/each}
        <p><button onclick={() => (selected.heights = [...(selected.heights ?? []), 1])}>{t('timelines.height.add')}</button></p>
      </fieldset>
    {/if}

    {#if resolution && resolution.problems.length > 0}
      <ul class="issues">
        {#each resolution.problems as problem, i (i)}<li class="error">{t(problemSentence(problem))}</li>{/each}
      </ul>
    {/if}
  </section>

  <!-- the picture of the timeline, and under it the table of its epochs, which scrolls if it is long -->
  <section class="card wide fill long stack">
    <TimelineChart
      timeline={resolution?.timeline}
      dated={selected.kind === 'dates'}
      tipDates={sampleDates}
      {mostRecent}
      {origin}
      {scale}
    />
    {#if resolution?.timeline}
      {@const resolved = resolution.timeline}
      <div class="scroller">
        <table>
          <thead>
            <tr>
              <th class="num">{t('timelines.table.epoch')}</th>
              {#each bounds as form, n (form)}
                <th class="num">{t(form === 'ago' ? 'timelines.table.from.ago' : n === 0 ? 'timelines.table.from' : 'timelines.table.from.year')}</th>
                <th class="num">{t(form === 'ago' ? 'timelines.table.to.ago' : n === 0 ? 'timelines.table.to' : 'timelines.table.to.year')}</th>
              {/each}
              <th class="num">{t('timelines.table.tips')}</th>
            </tr>
          </thead>
          <tbody>
            {#each resolved.epochs.slice(0, 50) as _, i (i)}
              {@const { older, younger } = span(resolved.heights, i)}
              <tr>
                <td class="num">{i + 1}</td>
                {#each bounds as form (form)}
                  {#if form === 'ago'}
                    <td class="num">{bound(younger, form)}</td>
                    <td class="num">{bound(older, form) || '∞'}</td>
                  {:else}
                    <td class="num">{bound(older, form)}</td>
                    <td class="num">{bound(younger, form)}</td>
                  {/if}
                {/each}
                <td class="num">{tipCounts[i] ?? 0}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if resolved.after.length > 0}
        <p class="help">{t('timelines.after', { n: resolved.after.length })}</p>
      {/if}
      {#if resolved.epochs.length > 50}<p class="help">{t('timelines.showingFirst', { shown: 50, n: resolved.epochs.length })}</p>{/if}
    {/if}
  </section>
{/if}
