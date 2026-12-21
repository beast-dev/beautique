<script lang="ts">
  import NumberInput from './NumberInput.svelte';
  import { groupThousands, validateField, type FieldSchema } from '@beautique/core';
  import { t } from './i18n.svelte';
  import { app } from './state.svelte';
  import T from './T.svelte';
  import Info from './Info.svelte';
  import PredictorsField from './PredictorsField.svelte';

  interface Props {
    name: string;
    field: FieldSchema;
    /** The explicitly set value, or undefined when the default applies. */
    value: unknown;
    onchange: (value: unknown) => void;
    /** The id of the model instance whose option the field is, for a field that needs to know (the predictors of a trait). */
    owner?: string;
    /** The field is an option of a model: its entry in the Guide comes under the model's. */
    sub?: boolean;
  }
  let { name, field, value, onchange, owner, sub = false }: Props = $props();

  /** What the choices of the field mean, those of them that say. */
  const choices = $derived(field.type === 'choice' ? field.choices.flatMap((c) => (c.help ? [{ label: c.label, help: c.help }] : [])) : []);

  const isRef = $derived(field.type === 'taxonSetRef' || field.type === 'timelineRef');
  // References are checked even when unset, so that a missing required one is reported.
  const message = $derived(
    value === undefined && !isRef
      ? null
      : validateField(field, value ?? (field.type === 'taxonSetRef' && field.multiple ? [] : null), app.refs),
  );
  const id = $derived(`field-${name}`);

  // A spinner steps by whole numbers, so it is used only for integers that are expected to be small:
  // those whose default (or, with no default, whose maximum) is at most 100.
  const spinner = $derived(field.type === 'integer' && (field.default ?? field.max ?? Infinity) <= 100);

  // A whole number that may be large is shown, and may be typed, with its thousands separated.
  const grouped = $derived(field.type === 'integer' && field.grouped === true && !spinner);
  const written = (n: number): string => (grouped ? groupThousands(n, t.translator.locale) : String(n));

  /** Tick or untick one taxon set of a field that takes several. */
  function toggleSet(setId: string, on: boolean): void {
    const current = Array.isArray(value) ? (value as string[]) : [];
    onchange(on ? [...current.filter((s) => s !== setId), setId] : current.filter((s) => s !== setId));
  }
</script>

{#snippet info()}
  {#if field.help || field.guide || choices.length > 0}<Info about={field.label} title={field.label} text={field.help} guide={field.guide} {choices} {sub} />{/if}
{/snippet}

{#if field.type === 'predictors'}
  <PredictorsField {name} {field} {value} {onchange} {owner} {sub} />
{:else}
<div class="field" class:invalid={message !== null}>
  {#if field.type === 'boolean'}
    <label class="check">
      <input
        type="checkbox"
        checked={(value ?? field.default ?? false) === true}
        onchange={(e) => onchange(e.currentTarget.checked)}
      />
      {field.label}
    </label>
    {@render info()}
  {:else if field.type === 'taxonSetRef' && field.multiple}
    <fieldset class="checks">
      <legend>{field.label}{@render info()}</legend>
      {#each app.taxonSets as set (set.id)}
        <label class="check">
          <input
            type="checkbox"
            checked={Array.isArray(value) && value.includes(set.id)}
            onchange={(e) => toggleSet(set.id, e.currentTarget.checked)}
          />
          {set.name} <span class="help">{t('common.taxa', { n: app.sizeOf(set) })}</span>
        </label>
      {:else}
        <p class="help">
          <T key="field.noTaxonSets">
            {#snippet step(text)}<button class="link" onclick={() => (app.step = 'taxonSets')}>{text}</button>{/snippet}
          </T>
        </p>
      {/each}
    </fieldset>
  {:else if field.type === 'taxonSetRef' || field.type === 'timelineRef'}
    {@const items = field.type === 'taxonSetRef' ? app.taxonSets : app.timelines}
    {@const target = field.type === 'taxonSetRef' ? 'taxonSets' : 'timelines'}
    <label for={id}>{field.label}</label>{@render info()}
    <div class="control">
      <select {id} value={typeof value === 'string' ? value : ''} onchange={(e) => onchange(e.currentTarget.value || null)}>
        <option value="">{field.required ? t('common.choose') : t('common.none')}</option>
        {#each items as item (item.id)}
          <option value={item.id}>{item.name}</option>
        {/each}
      </select>
      <button class="link" onclick={() => (app.step = target)}>
        {field.type === 'taxonSetRef' ? t('field.editTaxonSets') : t('field.editTimelines')}
      </button>
    </div>
  {:else}
    <label for={id}>{field.label}</label>{@render info()}
    <div class="control">
      {#if field.type === 'choice'}
        <select {id} value={value ?? field.default ?? field.choices[0]?.value} onchange={(e) => onchange(e.currentTarget.value)}>
          {#each field.choices as choice (choice.value)}
            <option value={choice.value}>{choice.label}</option>
          {/each}
        </select>
      {:else if field.type === 'text'}
        <input
          {id}
          type="text"
          value={value ?? field.default ?? ''}
          oninput={(e) => onchange(e.currentTarget.value)}
          aria-invalid={message !== null}
        />
      {:else if field.type === 'integer' || field.type === 'real'}
        <NumberInput
          {id}
          {spinner}
          {grouped}
          value={typeof value === 'number' ? value : undefined}
          placeholder={field.default === undefined ? '' : written(field.default)}
          min={spinner ? field.min : undefined}
          max={spinner ? field.max : undefined}
          {onchange}
          aria-invalid={message !== null}
        />
        {#if field.units}<span class="units">{field.units}</span>{/if}
      {/if}
    </div>
  {/if}
  {#if message}
    <p class="message">{t(message)}</p>
  {/if}
</div>
{/if}
