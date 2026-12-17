<script lang="ts">
  import { templateRequirements } from '@beautique/core';
  import { findTemplate, templateDescription } from '@beautique/modules';
  import { t } from './i18n.svelte';
  import { app } from './state.svelte';
  import T from './T.svelte';

  // What the template reads from the data stays true once data is loaded, so the document is asked directly.
  const needs = $derived(templateRequirements(app.doc));
  // a built-in template is described in the language in use; another, as whoever made it wrote
  const builtin = $derived(app.templateId === null ? undefined : findTemplate(app.templateId));
  const description = $derived(builtin ? t(templateDescription(builtin)) : app.template.description);
</script>

<section class="card">
  <h2>{app.templateTitle ? t(app.templateTitle) : t('needs.template')}</h2>
  {#if description}<p>{description}</p>{/if}
  {#if needs.length > 0}
    <p>{t('needs.expects')}</p>
    <ul class="plain">
      {#each needs as need, i (i)}<li>{t(need)}</li>{/each}
    </ul>
    <p class="help">
      <T key="needs.different">
        {#snippet all(text)}<button class="link" onclick={() => app.showAllSteps()}>{text}</button>{/snippet}
      </T>
    </p>
  {/if}
</section>
