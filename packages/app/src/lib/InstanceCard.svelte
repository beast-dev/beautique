<script lang="ts">
  import { localiseModule, slotLabel, type Slot } from '@beautique/core';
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
    onmodule: (moduleId: string | null) => void;
    /** Offer only the modules for this type of trait. */
    traitType?: 'discrete' | 'continuous';
    /** Whether the card has a title; not needed when it is the only one and its step's tab names it. */
    titled?: boolean;
    /** Rendered as a plain section inside another card. */
    nested?: boolean;
    children?: Snippet;
  }
  let { kind, instanceId, qualifier = '', optional = false, onmodule, traitType, titled = true, nested = false, children }: Props = $props();

  const modules = $derived(registry.bySlot(kind).filter((m) => traitType === undefined || m.traitType === undefined || m.traitType === traitType));
  const instance = $derived(app.doc.components.find((c) => c.id === instanceId));
  const module = $derived(instance ? registry.get(instance.module) : undefined);
  // the module's own text, in the language in use
  const local = $derived(module && localiseModule(module, t.translator));
  const selectId = $derived(`module-${kind}-${instanceId ?? 'none'}${qualifier}`);
</script>

<section class={nested ? 'nested' : 'card'}>
  {#if nested}
    <h3>{t(slotLabel(kind))}</h3>
  {:else if titled}
    <h2>{t(slotLabel(kind))}{#if qualifier}<span class="qualifier">{qualifier}</span>{/if}</h2>
  {/if}
  <div class="field">
    <label for={selectId}>{nested ? t(`slot.${kind}.model`) : t('model.model')}</label>
    {#if module && local && (module.description || module.citation)}
      <Info about={local.label}>
        {local.description}
        {#if module.citation}<span class="cite block">{module.citation}</span>{/if}
      </Info>
    {/if}
    <div class="control">
      <select id={selectId} value={instance?.module ?? ''} onchange={(e) => onmodule(e.currentTarget.value || null)}>
        {#if optional}<option value="">{t('common.none')}</option>{/if}
        {#if instance && !module}<option value={instance.module}>{t('model.unavailable', { module: instance.module })}</option>{/if}
        {#each modules as m (m.id)}
          <option value={m.id}>{localiseModule(m, t.translator).label}</option>
        {/each}
      </select>
    </div>
  </div>
  {#if instance && local?.options}
    <SchemaForm schema={local.options} values={instance.options} prefix={`${instance.id}-`} owner={instance.id} />
  {/if}
  {@render children?.()}
</section>
