<script lang="ts">
  import { tick } from 'svelte';
  import NumberInput from '../lib/NumberInput.svelte';
  import PriorDensity, { formatNumber } from '../lib/PriorDensity.svelte';
  import {
    defaultPrior,
    describePrior,
    issueText,
    parameterDimension,
    PRIOR_TYPES,
    priorLabel,
    priorParam,
    suitablePriors,
    summarisePrior,
    validatePrior,
    type PriorSpec,
    type PriorType,
    type ResolvedParameter,
  } from '@beautique/core';
  import { t } from '../lib/i18n.svelte';
  import { app, LONG_TABLE } from '../lib/state.svelte';
  import { stacks } from '../lib/stacking';
  import Info from '../lib/Info.svelte';

  const parameters = $derived(app.preview.parameters.filter((p) => p.decl.prior));
  const issues = $derived(app.preview.issues.filter((i) => i.path?.startsWith('parameters.')));

  /** The parameter whose prior is being edited, in the cards under the table. */
  let selectedKey = $state<string | null>(null);
  const selected = $derived(parameters.find((p) => p.key === selectedKey));
  const prior = $derived(selected?.prior as PriorSpec | undefined);
  const dimension = $derived(selected ? parameterDimension(selected.decl) : 1);
  const summary = $derived(
    selected && prior ? summarisePrior(prior, { lower: selected.decl.lower, upper: selected.decl.upper, dimension }) : undefined,
  );
  const problem = $derived(prior ? validatePrior(prior) : null);
  const describe = (p: PriorSpec): string => describePrior(p, (label) => t(label));
  const bounds = $derived({
    parameter: selected?.id ?? '',
    lower: formatNumber(selected?.decl.lower ?? -Infinity),
    upper: formatNumber(selected?.decl.upper ?? Infinity),
  });

  /** Whether there is too little room for the descriptions as a column: each is then under its parameter. */
  let stacked = $state(false);

  let table: HTMLTableElement;
  /**
   * Keeps the chosen row in view (its description too), without moving the table sideways. The cards under the
   * table take their room from it, and they are taller for one kind of prior than for another.
   */
  async function reveal(): Promise<void> {
    await tick();
    const scroller = table?.closest('.scroller');
    const across = scroller?.scrollLeft ?? 0;
    const rows = table ? [...table.querySelectorAll('tr.selected')] : [];
    for (const row of rows.reverse()) row.scrollIntoView({ block: 'nearest' });
    if (scroller) scroller.scrollLeft = across;
  }

  function select(p: ResolvedParameter): void {
    selectedKey = p.key;
    void reveal();
  }

  function setType(p: ResolvedParameter, type: PriorType): void {
    app.overrideParameter(p.key, { prior: type === p.decl.prior?.type ? undefined : defaultPrior(type) });
    void reveal();
  }

  function setParam(p: ResolvedParameter, name: string, value: number | undefined): void {
    const next = { ...(p.prior as PriorSpec), [name]: value ?? Number.NaN } as PriorSpec;
    app.overrideParameter(p.key, { prior: next });
  }

  function reset(p: ResolvedParameter): void {
    app.overrideParameter(p.key, { prior: undefined, value: undefined });
    if (p.key === selectedKey) void reveal();
  }
</script>

<!-- the descriptions are a column where there is room for one, and are under their parameters where there is not -->
<section class="card wide fill across" class:long={parameters.length * (stacked ? 2 : 1) > LONG_TABLE}>
  <Info corner about={t('priors.about')} text={t('priors.info')} />
  <div class="scroller">
  <table class="selectable stackable priors" class:stacked bind:this={table} use:stacks={(now) => (stacked = now)}>
    <thead>
      <tr>
        <th>{t('priors.parameter')}</th><th>{t('priors.prior')}</th><th>{t('priors.initial')}</th><th class="prose">{t('priors.description')}</th>
        <th class="action"></th>
      </tr>
    </thead>
    <tbody>
      {#each parameters as p (p.key)}
        {@const problems = issues.filter((i) => i.path === `parameters.${p.key}`)}
        {@const description = p.description ? t.text(p.description) : ''}
        <!-- the whole row selects; the name is a button, for the keyboard -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <tr
          class:changed={app.doc.parameters[p.key] !== undefined}
          class:selected={p === selected}
          class:captioned={description !== ''}
          onclick={() => select(p)}
        >
          <td class="nowrap">
            <button class="link mono" aria-pressed={p === selected} onclick={() => select(p)}>{p.id}</button>
            {#each problems as issue (issue.message)}<span class="message block">{t.text(issueText(issue))}</span>{/each}
          </td>
          <td><span class="mono">{describe(p.prior as PriorSpec)}</span></td>
          <td class="values">
            <span class="mono">{#if typeof p.value === 'number'}{p.value}{:else if Array.isArray(p.value)}{p.value.join(' ')}{/if}</span>
          </td>
          <td class="prose">{description}</td>
          <td class="action">
            {#if app.doc.parameters[p.key] !== undefined}
              <button
                class="link"
                onclick={(e) => {
                  e.stopPropagation();
                  reset(p);
                }}>{t('common.reset')}</button
              >
            {/if}
          </td>
        </tr>
        {#if description !== ''}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
          <tr class="caption" class:changed={app.doc.parameters[p.key] !== undefined} class:selected={p === selected} onclick={() => select(p)}>
            <td colspan="3"><span>{description}</span></td>
            <td class="action"></td>
          </tr>
        {/if}
      {/each}
    </tbody>
  </table>
  </div>
</section>

{#if selected && prior}
  {@const p = selected}
  <section class="card detail">
    <h2><span class="mono">{p.id}</span><span class="qualifier">{t.text(p.ownerText)}</span></h2>
    {#if p.description}<p class="help">{t.text(p.description)}</p>{/if}
    <div class="row">
      <div class="field">
        <label for="prior-type">{t('priors.prior')}</label>
        <Info about={t('priors.prior.about')} text={t('priors.prior.info')} />
        <div class="control">
          <select id="prior-type" aria-label={t('priors.prior.of', { parameter: p.id })} value={prior.type} onchange={(e) => setType(p, e.currentTarget.value as PriorType)}>
            {#each suitablePriors(p.decl, prior.type) as type (type)}
              <option value={type}>{type === p.decl.prior?.type ? t('priors.default', { prior: t(priorLabel(type)) }) : t(priorLabel(type))}</option>
            {/each}
          </select>
        </div>
      </div>
      {#if typeof p.value === 'number'}
        <div class="field">
          <label for="prior-initial">{t('priors.initial')}</label>
          <Info about={t('priors.initial.about')} text={t('priors.initial.info')} />
          <div class="control">
            <NumberInput
              id="prior-initial"
              class="short"
              aria-label={t('priors.initial.of', { parameter: p.id })}
              value={p.value}
              onchange={(value) => app.overrideParameter(p.key, { value })}
            />
          </div>
        </div>
      {/if}
      {#if app.doc.parameters[p.key] !== undefined}
        <button onclick={() => reset(p)}>{t('priors.reset')}</button>
      {/if}
    </div>
  </section>

  <section class="card detail">
    <h3>
      {t('priors.options', { prior: t(priorLabel(prior.type)) })}
      <Info about={t('priors.options.about')} title={t('priors.options', { prior: t(priorLabel(prior.type)) })} text={t(`priors.options.info.${prior.type}`)} />
    </h3>
    {#if PRIOR_TYPES[prior.type].params.length === 0}
      <p class="help">{t('priors.options.none')}</p>
    {:else}
      <div class="row">
        {#each PRIOR_TYPES[prior.type].params as param (param.name)}
          <div class="field">
            <label for="prior-{param.name}" class="mono">{param.name}</label>
            <div class="control">
              <NumberInput
                id="prior-{param.name}"
                class="short"
                aria-label={t('priors.parameter.of', { name: param.name, parameter: p.id })}
                value={priorParam(prior, param.name)}
                onchange={(value) => setParam(p, param.name, value)}
              />
            </div>
          </div>
        {/each}
      </div>
      {#if problem}<p class="message">{t(problem)}</p>{/if}
    {/if}
  </section>

  <section class="card detail">
    <h3>{t('priors.density')}</h3>
    {#if summary}
      {#key p.key}
        <PriorDensity {summary} label={t('priors.chart.label', { prior: describe(prior), parameter: p.id })} />
      {/key}
      {#if summary.dimension}
        <p class="help">{t('priors.density.together', { n: summary.dimension })}</p>
      {:else if dimension > 1}
        <p class="help">{t('priors.density.each', { n: dimension, parameter: p.id })}</p>
      {/if}
      {#if summary.truncated}<p class="help">{t('priors.density.truncated', bounds)}</p>{/if}
    {:else if prior.type === 'ctmcScale'}
      <p class="help">{t('priors.density.ctmcScale')}</p>
    {:else if prior.type === 'oneOnX'}
      <p class="help">{t('priors.density.oneOnX')}</p>
    {:else if problem}
      <p class="help">{t('priors.density.invalid')}</p>
    {:else}
      <p class="message">{t('priors.density.outside', bounds)}</p>
    {/if}
  </section>
{:else if parameters.length > 0}
  <section class="card"><p class="help">{t('priors.select')}</p></section>
{/if}
