<script lang="ts">
  import { localisedMcmcSchema, localisedNameField, localiseModule, usedInstanceIds, type OptionValues } from '@beautique/core';
  import Field from '../lib/Field.svelte';
  import { t } from '../lib/i18n.svelte';
  import SchemaForm from '../lib/SchemaForm.svelte';
  import { app, registry } from '../lib/state.svelte';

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
</script>

<section class="card">
  <h2>{t('mcmc.analysis')}</h2>
  <Field
    name="name"
    field={{ ...localisedNameField(t.translator), help: t('mcmc.name.help', { stem: app.fileStem }) }}
    value={app.doc.name}
    onchange={(v) => (app.doc.name = String(v ?? ''))}
  />
</section>

<section class="card">
  <SchemaForm schema={localisedMcmcSchema(t.translator)} values={app.doc.mcmc as OptionValues} prefix="mcmc-" />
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
