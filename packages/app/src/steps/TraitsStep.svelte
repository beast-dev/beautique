<script lang="ts">
  import {
    addTrait,
    describeValueSource,
    guessTraitType,
    localiseModule,
    nameProblem,
    removeTrait,
    resolveTrait,
    setInstanceModule,
    setTraitType,
    subject,
    type TraitType,
    type ValueSource,
  } from '@beautique/core';
  import InstanceCard from '../lib/InstanceCard.svelte';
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

  function add(): void {
    let n = 1;
    while (traits.some((t) => t.name === `trait${n}`)) n++;
    const trait = addTrait(app.doc, { name: `trait${n}`, type: 'discrete', sources: [], module: defaultModule('discrete') });
    selectedId = trait.id;
  }

  function setType(type: TraitType): void {
    if (selected) setTraitType(app.doc, selected.id, type, defaultModule(type));
  }

  function setSource(index: number, key: string): void {
    if (!selected || (selected.sources[index] && key === JSON.stringify(selected.sources[index]))) return;
    const choice = choices.find((c) => c.key === key);
    if (!choice) selected.sources.splice(index, 1);
    else selected.sources[index] = choice.source;
    // the first choice of values settles what kind of trait it is
    if (choice && index === 0 && selected.sources.length === 1) {
      setType(guessTraitType(choice.source, data, taxa));
    }
  }

  const dimensionLabel = (i: number, count: number): string =>
    count <= 2 && i === 0
      ? t('traits.value.first')
      : count <= 2 && i === 1
        ? t('traits.value.second')
        : t('traits.value.nth', { n: i + 1 });
</script>

{#if app.alignments.length === 0}
  <section class="card"><p>{t('traits.noData')}</p></section>
{:else}
  <section class="card">
    <Info corner about={t('traits.about')}>{t('traits.info')}</Info>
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
              <td>{module ? localiseModule(module, t.translator).label : ''}</td>
              <td class="action" onclick={(e) => e.stopPropagation()}>
                <button onclick={() => (removeTrait(app.doc, trait.id), (selectedId = null))} aria-label={t('traits.remove.of', { name: trait.name })}>{t('common.remove')}</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <p><button class="primary" onclick={add}>{t('traits.add')}</button></p>
  </section>

  {#if selected}
    <section class="card wide fill long">
      <!--><h2>Edit “{selected.name}”</h2><-->
      <div class="field" class:invalid={problem !== null}>
        <label for="trait-name">{t('traits.name')}</label>
        <div class="control">
          <input id="trait-name" type="text" bind:value={selected.name} aria-invalid={problem !== null} />
        </div>
        {#if problem}<p class="message">{t(problem)}</p>{/if}
      </div>
      <div class="field">
        <label for="trait-type">{t('traits.type')}</label>
        <div class="control">
          <select id="trait-type" value={selected.type} onchange={(e) => setType(e.currentTarget.value as TraitType)}>
            <option value="discrete">{t('traits.type.discrete')}</option>
            <option value="continuous">{t('traits.type.continuous')}</option>
          </select>
        </div>
      </div>
      {#each selected.type === 'discrete' ? [0] : [...selected.sources.keys(), selected.sources.length] as i (i)}
        {@const current = selected.sources[i]}
        {#if i < 6}
          <div class="field">
            <label for={`trait-source-${i}`}>
              {selected.type === 'discrete' ? t('traits.values') : dimensionLabel(i, Math.max(2, selected.sources.length))}
            </label>
            <div class="control">
              <select
                id={`trait-source-${i}`}
                value={current ? JSON.stringify(current) : ''}
                onchange={(e) => setSource(i, e.currentTarget.value)}
              >
                <option value="">{i === 0 ? t('common.choose') : i < selected.sources.length ? t('common.remove') : t('common.none')}</option>
                {#if current && !choices.some((c) => c.key === JSON.stringify(current))}
                  <option value={JSON.stringify(current)}>{t(describeValueSource(current, data))}</option>
                {/if}
                {#each choices as choice (choice.key)}<option value={choice.key}>{choice.label}</option>{/each}
              </select>
            </div>
          </div>
        {/if}
      {/each}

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
          <thead><tr><th>{t('traits.values.value')}</th><th class="num">{t('traits.values.lowest')}</th><th class="num">{t('traits.values.highest')}</th></tr></thead>
          <tbody>
            {#each resolved.ranges as range, i (i)}
              <tr><td>{i + 1}</td><td class="num">{range.min}</td><td class="num">{range.max}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </section>

    <InstanceCard
      kind="trait"
      instanceId={selected.model}
      qualifier={selected.name}
      traitType={selected.type}
      onmodule={(moduleId) => {
        if (moduleId && selected.model) setInstanceModule(app.doc, selected.model, moduleId);
      }}
    />
  {/if}
{/if}
