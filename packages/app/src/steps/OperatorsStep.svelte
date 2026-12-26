<script lang="ts">
  import { tick } from 'svelte';
  import NumberInput from '../lib/NumberInput.svelte';
  import Field from '../lib/Field.svelte';
  import {
    issueText,
    localisedMcmcSchema,
    localiseModule,
    localiseSchema,
    usedInstanceIds,
    type OperatorOverride,
    type OptionValues,
    type ResolvedOperator,
  } from '@beautique/core';
  import { t } from '../lib/i18n.svelte';
  import { app, LONG_TABLE, registry } from '../lib/state.svelte';
  import { stacks } from '../lib/stacking';
  import SchemaForm from '../lib/SchemaForm.svelte';

  /** Which operators are used: the standard ones, or gradient-based ones for the models that have them. */
  const strategySchema = $derived({ operatorStrategy: localisedMcmcSchema(t.translator).operatorStrategy });
  /** The models in use that have gradient-based operators, and the operators of that kind now in the analysis. */
  const hmcModels = $derived.by(() => {
    const used = usedInstanceIds(app.doc);
    const labels = app.doc.components
      .filter((c) => used.has(c.id))
      .flatMap((c) => {
        const module = registry.get(c.module);
        return module?.supportsHmc ? [localiseModule(module, t.translator).label] : [];
      });
    return [...new Set(labels)];
  });
  const hmcOperators = $derived(
    app.preview.operators.filter((o) => o.decl.element === 'hamiltonianMonteCarloOperator' && !o.disabled),
  );

  import Info from '../lib/Info.svelte';

  const operators = $derived(app.preview.operators);
  const issues = $derived(app.preview.issues.filter((i) => i.path?.startsWith('operators.')));
  const problemsOf = (o: ResolvedOperator) => issues.filter((i) => i.path === `operators.${o.key}`);

  /** The operator being edited, in the cards under the table. */
  let selectedKey = $state<string | null>(null);
  const selected = $derived(operators.find((o) => o.key === selectedKey));
  const override = $derived<OperatorOverride>(selected ? (app.doc.operators[selected.key] ?? {}) : {});
  /** The operator's other options, with their text in the language in use. */
  const options = $derived(
    selected?.decl.options && Object.keys(selected.decl.options).length > 0
      ? localiseSchema(selected.decl.options, selected.optionsPrefix ?? '', t.translator)
      : undefined,
  );
  /** The weights of the operators in use, added up: an operator is used in proportion to its share of this. */
  const totalWeight = $derived(operators.reduce((sum, o) => sum + (o.disabled || !(o.weight > 0) ? 0 : o.weight), 0));
  const share = (o: ResolvedOperator): string => String(Number(((100 * o.weight) / totalWeight).toPrecision(2)));

  /** What the operator moves among: "71 tips", or its number of values when the module does not say what they are. */
  const dimensionText = (o: ResolvedOperator): string =>
    o.dimension?.of === undefined
      ? t('operators.dimension.values', { n: o.dimension?.size ?? 1 })
      : t('operators.dimension.of', { n: o.dimension.size, of: t.text(o.dimension.of) });

  /**
   * The name of an operator in the pieces it may be broken into where the table is narrow: after an
   * opening bracket and after a comma, and never inside the name of a parameter.
   */
  const pieces = (label: string): string[] => label.split(/(?<=[(,])(?=\S)/);

  /** Whether there is too little room for the models as a column: each is then under its operator. */
  let stacked = $state(false);

  let table: HTMLTableElement;
  async function select(o: ResolvedOperator): Promise<void> {
    selectedKey = o.key;
    // the cards that open take room from the table: keep the row in view (its model too), without moving the table sideways
    await tick();
    const scroller = table?.closest('.scroller');
    const across = scroller?.scrollLeft ?? 0;
    const rows = table ? [...table.querySelectorAll('tr.selected')] : [];
    for (const row of rows.reverse()) row.scrollIntoView({ block: 'nearest' });
    if (scroller) scroller.scrollLeft = across;
  }

  const use = (o: ResolvedOperator, on: boolean): void => app.overrideOperator(o.key, { disabled: on ? undefined : true });

  /** A weight is stored with whether it is a multiple, so that it keeps its meaning whatever the default is. */
  function setWeight(o: ResolvedOperator, weight: number | undefined): void {
    app.overrideOperator(o.key, { weight, perDimension: weight === undefined || !o.dimension ? undefined : o.perDimension });
  }
  function setPerDimension(o: ResolvedOperator, on: boolean): void {
    const isDefault = app.doc.operators[o.key]?.weight === undefined && on === (o.decl.weightPerDimension ?? false);
    app.overrideOperator(o.key, { perDimension: isDefault ? undefined : on });
  }
  function setAdapt(o: ResolvedOperator, on: boolean): void {
    app.overrideOperator(o.key, { adapt: on === (o.decl.tuning?.adapt ?? true) ? undefined : on });
  }
  function setOption(o: ResolvedOperator, name: string, value: unknown): void {
    const next = { ...app.doc.operators[o.key]?.options };
    if (value === undefined) delete next[name];
    else next[name] = value;
    app.overrideOperator(o.key, { options: Object.keys(next).length === 0 ? undefined : next });
  }
  /** Whether any of these settings of the operator being edited is not at its default. */
  const changed = (...settings: (keyof OperatorOverride)[]): boolean => settings.some((name) => override[name] !== undefined);
  /** Put some of an operator's settings back to their defaults: those of one card. */
  function reset(o: ResolvedOperator, ...settings: (keyof OperatorOverride)[]): void {
    app.overrideOperator(o.key, Object.fromEntries(settings.map((name) => [name, undefined])));
  }
</script>

<section class="card wide">
  <SchemaForm schema={strategySchema} values={app.doc.mcmc as OptionValues} prefix="mcmc-" />
  {#if hmcOperators.length > 0}
    <p>{t('mcmc.hmc.inUse')}</p>
    <ul class="plain">
      {#each hmcOperators as operator (operator.key)}<li>{operator.label} <span class="help">{t.text(operator.ownerText)}</span></li>{/each}
    </ul>
  {:else if hmcModels.length > 0}
    <p class="help">{t('mcmc.hmc.available', { models: hmcModels })}</p>
  {:else}
    <p class="help">{t('mcmc.hmc.none')}</p>
  {/if}
</section>

<!-- the models are a column where there is room for one, and are under their operators where there is not -->
<section class="card wide fill across" class:long={operators.length * (stacked ? 2 : 1) > LONG_TABLE}>
  <Info corner about={t('operators.about')} text={t('operators.info')} />
  <div class="scroller">
  <table class="selectable stackable operators" class:stacked bind:this={table} use:stacks={(now) => (stacked = now)}>
    <thead>
      <tr>
        <th>{t('operators.use')}</th><th>{t('operators.operator')}</th><th class="prose">{t('operators.model')}</th><th>{t('operators.weight')}</th>
        <th>{t('operators.adaptation')}</th>
      </tr>
    </thead>
    <tbody>
      {#each operators as o (o.key)}
        <!-- the whole row selects; the name is a button, for the keyboard -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <tr
          class="captioned"
          class:changed={app.doc.operators[o.key] !== undefined}
          class:off={o.disabled}
          class:selected={o === selected}
          onclick={() => select(o)}
        >
          <td>
            <input
              type="checkbox"
              aria-label={t('operators.use.of', { operator: o.label })}
              checked={!o.disabled}
              onclick={(e) => e.stopPropagation()}
              onchange={(e) => use(o, e.currentTarget.checked)}
            />
          </td>
          <td>
            <button class="link mono breaks" aria-pressed={o === selected} onclick={() => select(o)}
              >{#each pieces(o.label) as piece, i (i)}{#if i > 0}<wbr />{/if}{piece}{/each}</button
            >
            {#each problemsOf(o) as issue (issue.message)}<span class="message block">{t.text(issueText(issue))}</span>{/each}
          </td>
          <td class="prose">{t.text(o.ownerText)}</td>
          <td class="nowrap">
            <span class="mono">{Number.isFinite(o.weight) ? o.weight : ''}</span>
          </td>
          <td class="nowrap">
            {#if o.decl.tuning}
              <span class="mono">{o.decl.tuning.name}={o.tuning}</span>
              {#if !o.adapt}<span class="help">{t('operators.tuning.fixed')}</span>{/if}
            {/if}
          </td>
        </tr>
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <tr class="caption" class:changed={app.doc.operators[o.key] !== undefined} class:off={o.disabled} class:selected={o === selected} onclick={() => select(o)}>
          <td></td>
          <td colspan="3"><span>{t.text(o.ownerText)}</span></td>
        </tr>
      {/each}
    </tbody>
  </table>
  </div>
</section>

{#if selected}
  {@const o = selected}
  <section class="card detail">
    <h2><span class="mono">{o.label}</span><span class="qualifier">{t.text(o.ownerText)}</span></h2>
    <div class="row">
      <span class="check-info">
        <label class="check">
          <input type="checkbox" checked={!o.disabled} onchange={(e) => use(o, e.currentTarget.checked)} />
          {t('operators.use.this')}
        </label>
        <Info about={t('operators.use.this')} title={t('operators.use.this')} text={t('operators.use.info')} />
      </span>
    </div>
    {#each problemsOf(o) as issue (issue.message)}<p class="message">{t.text(issueText(issue))}</p>{/each}
  </section>

  <section class="card detail">
    <h3>{t('operators.weight')}</h3>
    <div class="row">
      <div class="field">
        <label for="operator-weight">{t('operators.weight')}</label>
        <Info about={t('operators.weight.about')} text={t('operators.weight.info')} />
        <div class="control">
          <NumberInput
            id="operator-weight"
            class="short"
            aria-label={t('operators.weight.of', { operator: o.label })}
            value={o.weightGiven}
            onchange={(weight) => setWeight(o, weight)}
          />
        </div>
      </div>
      {#if o.dimension}
        <span class="check-info">
          <label class="check">
            <input type="checkbox" checked={o.perDimension} onchange={(e) => setPerDimension(o, e.currentTarget.checked)} />
            {t('operators.weight.perDimension', { dimension: dimensionText(o) })}
          </label>
          <Info
            about={t('operators.weight.perDimension', { dimension: dimensionText(o) })}
            title={t('operators.weight.perDimension', { dimension: dimensionText(o) })}
            text={t('operators.weight.perDimension.info')}
          />
        </span>
      {/if}
    </div>
    {#if o.weight > 0 && !o.disabled}
      <p class="help">{t('operators.weight.share', { weight: o.weight, percent: share(o) })}</p>
    {/if}
    <p class="reset">
      <button disabled={!changed('weight', 'perDimension')} onclick={() => reset(o, 'weight', 'perDimension')}>{t('operators.reset')}</button>
    </p>
  </section>

  <section class="card detail">
    <h3>{t('operators.adaptation')}</h3>
    {#if o.decl.tuning}
      {@const tuning = o.decl.tuning}
      <div class="row">
        <div class="field">
          <label for="operator-tuning">{t('operators.tuning.start', { tuning: tuning.name })}</label>
          <Info about={t('operators.tuning.about')} text={t('operators.tuning.info', { tuning: tuning.name })} />
          <div class="control">
            <NumberInput
              id="operator-tuning"
              class="short"
              aria-label={t('operators.tuning.of', { tuning: tuning.name, operator: o.label })}
              value={o.tuning}
              onchange={(value) => app.overrideOperator(o.key, { tuning: value })}
            />
          </div>
        </div>
        <span class="check-info">
          <label class="check">
            <input type="checkbox" checked={o.adapt} onchange={(e) => setAdapt(o, e.currentTarget.checked)} />
            {t('operators.adapt', { tuning: tuning.name })}
          </label>
          <Info about={t('operators.adapt', { tuning: tuning.name })} title={t('operators.adapt', { tuning: tuning.name })} text={t('operators.adapt.info', { tuning: tuning.name })} />
        </span>
        {#if o.adapt}
          <div class="field">
            <label for="operator-target">{t('operators.target')}</label>
            <Info about={t('operators.target.about')} text={t('operators.target.info', { fixed: tuning.target ? 'no' : 'yes' })} />
            <div class="control">
              {#if tuning.target}
                <NumberInput
                  id="operator-target"
                  class="short"
                  aria-label={t('operators.target.of', { operator: o.label })}
                  value={o.target}
                  placeholder={String(tuning.target.value)}
                  onchange={(target) => app.overrideOperator(o.key, { target })}
                />
              {:else}
                <!-- BEAST's own rate for this operator: its XML has no attribute to change it -->
                <input id="operator-target" class="short" type="text" value={o.target} disabled />
                <span class="help">{t('operators.target.fixed')}</span>
              {/if}
            </div>
          </div>
        {/if}
      </div>
      <p class="reset">
        <button disabled={!changed('tuning', 'adapt', 'target')} onclick={() => reset(o, 'tuning', 'adapt', 'target')}>{t('operators.reset')}</button>
      </p>
    {:else}
      <p class="help">{t('operators.adaptation.none')}</p>
    {/if}
  </section>

  {#if options}
    <section class="card detail">
      <h3>{t('operators.options')}</h3>
      {#each Object.entries(options) as [name, field] (name)}
        <Field name="operator-{name}" {field} value={override.options?.[name]} onchange={(value) => setOption(o, name, value)} />
      {/each}
      <p class="reset">
        <button disabled={!changed('options')} onclick={() => reset(o, 'options')}>{t('operators.reset')}</button>
      </p>
    </section>
  {/if}
{:else if operators.length > 0}
  <section class="card"><p class="help">{t('operators.select')}</p></section>
{/if}
