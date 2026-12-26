<script lang="ts">
  import {
    addTrait,
    describeValueSource,
    modelChoice,
    nameProblem,
    removeTrait,
    resolveTrait,
    setInstanceModule,
    subject,
    traitValueNames,
    type TraitType,
    type ValueSource,
  } from '@beautique/core';
  import InstanceCard from '../lib/InstanceCard.svelte';
  import TraitPlot from '../lib/TraitPlot.svelte';
  import { app, registry } from '../lib/state.svelte';
  import { t } from '../lib/i18n.svelte';
  import Info from '../lib/Info.svelte';
  import T from '../lib/T.svelte';

  const LABEL_DELIMITERS = ['|', '_', '/'];
  const STATE_LIMIT = 60;
  let selectedId = $state<string | null>(null);

  const traits = $derived(app.traits);
  const selected = $derived(traits.find((t) => t.id === selectedId) ?? traits[0]);
  const taxa = $derived(app.preview.taxa);
  const data = $derived(app.document.data);
  const resolved = $derived(selected ? resolveTrait($state.snapshot(selected), data, taxa, subject('trait')) : null);
  const problem = $derived(
    selected
      ? nameProblem(
          selected.name,
          [...traits.filter((t) => t !== selected).map((t) => t.name), ...app.taxonSets.map((s) => s.name)],
          subject('trait'),
        )
      : null,
  );

  /** Everywhere a value for each taxon can be read from, with an example. */
  const choices = $derived.by(() => {
    const list: { key: string; source: ValueSource; label: string }[] = [];
    for (const table of app.tables) {
      table.columns.forEach((column, i) => {
        if (i === table.keyColumn) return;
        const source: ValueSource = { kind: 'column', table: table.id, column };
        const example = table.rows[0]?.[i] ?? '';
        list.push({ key: JSON.stringify(source), source, label: t('traits.source.column', { column, table: table.name, example }) });
      });
    }
    const sample = app.labels[0] ?? '';
    for (const delimiter of LABEL_DELIMITERS) {
      const fields = sample.split(delimiter);
      if (fields.length < 2) continue;
      fields.forEach((text, i) => {
        // the last field is counted from the end, as labels can differ in their number of fields
        const source: ValueSource = { kind: 'labelField', delimiter, field: i === fields.length - 1 ? -1 : i };
        list.push({
          key: JSON.stringify(source),
          source,
          label: t('traits.source.labelField', { n: i + 1, delimiter, example: text }),
        });
      });
    }
    return list;
  });

  function defaultModule(type: TraitType): string {
    return registry.bySlot('trait').find((m) => m.traitType === type)?.id ?? '';
  }

  /** A new trait of one kind or the other, which it stays: with no values yet, and the model new traits of its kind have. */
  function add(type: TraitType): void {
    let n = 1;
    while (traits.some((t) => t.name === `trait${n}`)) n++;
    const trait = addTrait(app.doc, { name: `trait${n}`, type, sources: [], module: defaultModule(type) });
    selectedId = trait.id;
  }

  function setSource(index: number, key: string): void {
    if (!selected || (selected.sources[index] && key === JSON.stringify(selected.sources[index]))) return;
    const choice = choices.find((c) => c.key === key);
    if (!choice) selected.sources.splice(index, 1);
    else selected.sources[index] = choice.source;
  }

  const instance = $derived(selected && app.doc.components.find((c) => c.id === selected.model));
  const module = $derived(instance && registry.get(instance.module));
  /** The names of the values the model is of, when it is of a set number of them: a latitude and a longitude, say. */
  const valueNames = $derived(
    selected?.type === 'continuous' && instance && module ? traitValueNames(module, instance.options, t.translator) : undefined,
  );
  const named = $derived(valueNames?.map((value) => value.label));
  /** How the values are drawn: on a map for a latitude and a longitude, as they are for other coordinates, or two at a time. */
  const plotKind = $derived(
    valueNames?.map((value) => value.key).join() === 'latitude,longitude' ? 'map' : valueNames ? 'plane' : 'values',
  ) as 'map' | 'plane' | 'values';
  const points = $derived(
    resolved && selected?.type === 'continuous'
      ? [...resolved.values].map(([taxon, text]) => ({ taxon, values: text.split(' ').map(Number) }))
      : [],
  );
  /** The values there is a source to choose for: the one of a discrete trait, those the model names, or those chosen and one more. */
  const slots = $derived(
    !selected
      ? []
      : selected.type === 'discrete'
        ? [0]
        : named
          ? [...Array(Math.max(named.length, selected.sources.length)).keys()]
          : [...selected.sources.keys(), selected.sources.length],
  );
  const valueLabel = (i: number): string => named?.[i] ?? t('traits.value.nth', { n: i + 1 });

  /** A model of a set number of values keeps that many of those chosen: the first of them. */
  function fit(): void {
    if (selected && named && selected.sources.length > named.length) selected.sources.splice(named.length);
  }

  /** A summary figure, to no more places than can be told apart on the page. */
  const figure = (x: number): string => String(Number(x.toPrecision(6)));
</script>

{#if app.alignments.length === 0}
  <section class="card"><p>{t('traits.noData')}</p></section>
{:else}
  <section class="card">
    <Info corner about={t('traits.about')} text={t('traits.info')} />
    {#if traits.length > 0}
      <table class="selectable">
        <thead><tr><th>{t('traits.name')}</th><th>{t('traits.type')}</th><th>{t('traits.model')}</th><th class="action"></th></tr></thead>
        <tbody>
          {#each traits as trait (trait.id)}
            {@const instance = app.doc.components.find((c) => c.id === trait.model)}
            {@const module = instance && registry.get(instance.module)}
            <!-- the whole row selects; the name is a button, for the keyboard -->
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
            <tr class:selected={trait === selected} onclick={() => (selectedId = trait.id)}>
              <td><button class="link" onclick={() => (selectedId = trait.id)}>{trait.name || t('traits.noName')}</button></td>
              <td>{t(`trait.type.${trait.type}`)}</td>
              <td>{instance && module ? modelChoice(module, instance.options, t.translator).label : ''}</td>
              <td class="action" onclick={(e) => e.stopPropagation()}>
                <button onclick={() => (removeTrait(app.doc, trait.id), (selectedId = null))} aria-label={t('traits.remove.of', { name: trait.name })}>{t('common.remove')}</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <p class="control">
      <button class="primary" onclick={() => add('discrete')}>{t('traits.add.discrete')}</button>
      <button class="primary" onclick={() => add('continuous')}>{t('traits.add.continuous')}</button>
    </p>
  </section>

  {#snippet name()}
    {#if selected}
      <div class="field" class:invalid={problem !== null}>
        <label for="trait-name">{t('traits.name')}</label>
        <Info about={t('traits.name.about')} text={t('traits.name.info')} />
        <div class="control">
          <input id="trait-name" type="text" bind:value={selected.name} aria-invalid={problem !== null} />
        </div>
        {#if problem}<p class="message">{t(problem)}</p>{/if}
      </div>
    {/if}
  {/snippet}

  <!-- where each value comes from; values are chosen in order, so one is offered once those before it are chosen, and only the last is taken away -->
  {#snippet sources()}
    {#if selected}
      {#each slots as i (i)}
        {@const current = selected.sources[i]}
        {@const last = i >= selected.sources.length - 1}
        <div class="field">
          <label for={`trait-source-${i}`}>{selected.type === 'discrete' ? t('traits.values') : valueLabel(i)}</label>
          <!-- the same for each value of a trait of several, so they are one entry of the Guide -->
          <Info about={t('traits.values.about')} text={t('traits.values.info', { type: selected.type })} />
          <div class="control">
            <select
              id={`trait-source-${i}`}
              value={current ? JSON.stringify(current) : ''}
              disabled={i > selected.sources.length}
              onchange={(e) => setSource(i, e.currentTarget.value)}
            >
              {#if !current}
                <option value="">{named || i === 0 ? t('common.choose') : t('common.none')}</option>
              {:else if selected.type === 'discrete'}
                <option value="">{t('common.choose')}</option>
              {:else if last || !named}
                <option value="">{t('common.remove')}</option>
              {/if}
              {#if current && !choices.some((c) => c.key === JSON.stringify(current))}
                <option value={JSON.stringify(current)}>{t(describeValueSource(current, data))}</option>
              {/if}
              {#each choices as choice (choice.key)}<option value={choice.key}>{choice.label}</option>{/each}
            </select>
          </div>
        </div>
      {/each}
    {/if}
  {/snippet}

  {#if selected}
    <!-- the analysis: what it is called, the model, the values the model is of, then the model's own settings -->
    <InstanceCard
      kind="trait"
      instanceId={selected.model}
      qualifier={selected.name}
      traitType={selected.type}
      titled={false}
      lead={name}
      inputs={sources}
      onchosen={fit}
      onmodule={(moduleId) => {
        if (moduleId && selected.model) setInstanceModule(app.doc, selected.model, moduleId);
      }}
    />

    <!-- what the values in use are like: the states and how many taxa have each, or the range of each value -->
    <section class="card" class:wide={selected.type === 'discrete'} class:fill={selected.type === 'discrete'} class:long={selected.type === 'discrete'}>
      <h2>{t('traits.summary')}</h2>
      {#if resolved && resolved.problems.length > 0}
        <ul class="issues">
          {#each resolved.problems as problem, i (i)}<li class="error">{t(problem)}</li>{/each}
        </ul>
      {:else if resolved && selected.type === 'discrete'}
        <p>
          <T key="traits.states.summary" params={{ states: resolved.states.length, taxa: taxa.length - resolved.missing, missing: resolved.missing }} />
        </p>
        <table>
          <thead><tr><th>{t('traits.states.state')}</th><th class="num">{t('traits.states.taxa')}</th></tr></thead>
          <tbody>
            {#each resolved.states.slice(0, STATE_LIMIT) as state (state)}
              <tr><td class="mono">{state}</td><td class="num">{resolved.counts.get(state)}</td></tr>
            {/each}
          </tbody>
        </table>
        {#if resolved.states.length > STATE_LIMIT}<p class="help">{t('traits.states.showingFirst', { n: STATE_LIMIT })}</p>{/if}
      {:else if resolved}
        <p>
          {t('traits.values.summary', { taxa: taxa.length - resolved.missing, missing: resolved.missing })}
        </p>
        <table>
          <thead>
            <tr>
              <th>{t('traits.values.value')}</th>
              <th class="num">{t('traits.values.lowest')}</th>
              <th class="num">{t('traits.values.highest')}</th>
              <th class="num">{t('traits.values.mean')}</th>
              <th class="num">{t('traits.values.stdev')}</th>
            </tr>
          </thead>
          <tbody>
            {#each resolved.ranges as range, i (i)}
              <tr>
                <td>{valueLabel(i)}</td>
                <td class="num">{range.min}</td>
                <td class="num">{range.max}</td>
                <td class="num">{figure(range.mean)}</td>
                <td class="num">{figure(range.stdev)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if points.length > 0}
          <TraitPlot {points} kind={plotKind} names={resolved.ranges.map((_, i) => valueLabel(i))} />
        {/if}
      {/if}
    </section>
  {/if}
{/if}
