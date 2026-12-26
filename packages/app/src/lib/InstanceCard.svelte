<script lang="ts">
  import { localiseModule, modelChoice, modelChoices, moduleReferences, schemaForTips, slotLabel, type Slot } from '@beautique/core';
  import type { Snippet } from 'svelte';
  import { app, registry } from './state.svelte';
  import { t } from './i18n.svelte';
  import Info from './Info.svelte';
  import SchemaForm from './SchemaForm.svelte';

  interface Props {
    /** The slot the model fills. (Not called `slot`: Svelte reserves that attribute.) */
    kind: Slot;
    /** The model instance shown, or null for an empty optional slot. */
    instanceId: string | null;
    /** Shown after the slot label, to tell several models of a kind apart. */
    qualifier?: string;
    /** Optional slots offer "None". */
    optional?: boolean;
    /** What having no model means, for an optional slot: the explanation while "None" is chosen. */
    none?: string;
    onmodule: (moduleId: string | null) => void;
    /** Offer only the modules for this type of trait. */
    traitType?: 'discrete' | 'continuous';
    /** Whether the card has a title; not needed when it is the only one and its step's tab names it. */
    titled?: boolean;
    /** Rendered as a plain section inside another card. */
    nested?: boolean;
    /** Fields of the card's own that come before the model: the name of what the model is of, say. */
    lead?: Snippet;
    /** Fields that come between the model and its options: what the model is given, which can depend on the model. */
    inputs?: Snippet;
    /** Called when a model has been chosen and is in place. */
    onchosen?: () => void;
    children?: Snippet;
  }
  let {
    kind,
    instanceId,
    qualifier = '',
    optional = false,
    none,
    onmodule,
    traitType,
    titled = true,
    nested = false,
    lead,
    inputs,
    onchosen,
    children,
  }: Props = $props();

  const modules = $derived(registry.bySlot(kind).filter((m) => traitType === undefined || m.traitType === undefined || m.traitType === traitType));
  const instance = $derived(app.doc.components.find((c) => c.id === instanceId));
  const module = $derived(instance ? registry.get(instance.module) : undefined);
  // the module's own text, in the language in use
  const local = $derived(module && localiseModule(module, t.translator));
  /** Whether there are taxa and not all of them dated: some defaults are different then. */
  const undated = $derived(app.preview.taxa.length > 0 && app.mostRecent === undefined);
  const selectId = $derived(`module-${kind}-${instanceId ?? 'none'}${qualifier}`);
  /** The models to choose from: the modules, and of a module that has variants, each of them. */
  const choices = $derived(modelChoices(modules, t.translator));
  const chosen = $derived(instance && module ? modelChoice(module, instance.options, t.translator).key : (instance?.module ?? ''));
  /** The name of the model that is chosen: of the module, or of the variant of it. */
  const chosenLabel = $derived(choices.find((c) => c.key === chosen)?.label ?? local?.label ?? '');
  const references = $derived(module ? moduleReferences(module) : []);

  /** Takes the model chosen: its module, and for a variant of a module the option that makes it that one. */
  function choose(key: string): void {
    const choice = choices.find((c) => c.key === key);
    onmodule(choice?.module ?? (key || null));
    // the model is looked for again: it may have been made just now
    const now = app.doc.components.find((c) => c.id === instanceId);
    if (choice?.option && now?.module === choice.module) now.options[choice.option.name] = choice.option.value;
    onchosen?.();
  }
</script>

<section class={nested ? 'nested' : 'card'}>
  {#if nested}
    <h3>{t(slotLabel(kind))}</h3>
  {:else if titled}
    <h2>{t(slotLabel(kind))}{#if qualifier}<span class="qualifier">{qualifier}</span>{/if}</h2>
  {/if}
  {@render lead?.()}
  <div class="field">
    <label for={selectId}>{nested ? t(`slot.${kind}.model`) : t('model.model')}</label>
    <!-- the model's entry in the Guide: what it is, its guide and what to cite; its options have theirs under it -->
    {#if module && local && (local.description || local.guide || references.length > 0)}
      <Info
        about={chosenLabel}
        title={chosenLabel}
        kicker={t(slotLabel(kind))}
        text={local.description}
        guide={local.guide}
        {references}
      />
    {:else if !instance && none}
      <Info about={t(slotLabel(kind))} title={t(slotLabel(kind))} text={none} />
    {/if}
    <div class="control">
      <select id={selectId} value={chosen} onchange={(e) => choose(e.currentTarget.value)}>
        {#if optional}<option value="">{t('common.none')}</option>{/if}
        {#if instance && !module}<option value={instance.module}>{t('model.unavailable', { module: instance.module })}</option>{/if}
        {#each choices as choice (choice.key)}
          <option value={choice.key}>{choice.label}</option>
        {/each}
      </select>
    </div>
  </div>
  {@render inputs?.()}
  {#if instance && local?.options}
    <SchemaForm schema={schemaForTips(local.options, !undated)} values={instance.options} prefix={`${instance.id}-`} owner={instance.id} omit={module?.variants} sub />
  {/if}
  {@render children?.()}
</section>
