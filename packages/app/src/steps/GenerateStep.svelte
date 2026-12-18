<script lang="ts">
  import { describePrior, issueText } from '@beautique/core';
  import { t } from '../lib/i18n.svelte';
  import { app, LONG_TABLE } from '../lib/state.svelte';
  import T from '../lib/T.svelte';

  const result = $derived(app.preview);
  const errors = $derived(result.issues.filter((i) => i.severity === 'error'));
  const warnings = $derived(result.issues.filter((i) => i.severity === 'warning'));
  const priors = $derived(result.parameters.filter((p) => p.prior));
</script>

<section class="card">
  {#if errors.length > 0}
    <p>{t('generate.notYet')}</p>
    <ul class="issues">
      {#each errors as issue (issue.message)}
        <li class="error">
          <button class="link" onclick={() => (app.step = app.stepOf(issue))}>{t.text(issueText(issue))}</button>
        </li>
      {/each}
    </ul>
  {:else}
    <p>
      {t('generate.summary', {
        taxa: result.taxa.length,
        partitions: app.doc.partitions.length,
        priors: priors.length,
        operators: result.operators.filter((o) => !o.disabled).length,
      })}
    </p>
  {/if}
  {#if warnings.length > 0}
    <ul class="issues">
      {#each warnings as issue (issue.message)}<li class="warning">{t.text(issueText(issue))}</li>{/each}
    </ul>
  {/if}
  <button class="primary" disabled={errors.length > 0} onclick={() => app.downloadXml()}>
    {t('generate.download', { file: `${app.fileStem}.xml` })}
  </button>
</section>

{#if errors.length === 0}
  <section class="card fill" class:long={priors.length > LONG_TABLE}>
    <h2>{t('generate.priors')}</h2>
    <table>
      <thead><tr><th>{t('generate.priors.parameter')}</th><th>{t('generate.priors.prior')}</th><th>{t('generate.priors.description')}</th></tr></thead>
      <tbody>
        {#each priors as p (p.key)}
          <tr>
            <td class="mono">{p.id}</td>
            <td>{p.prior ? describePrior(p.prior, t) : ''}</td>
            <td>{t.text(p.description)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="help">
      <T key="generate.priors.change">
        {#snippet step(text)}<button class="link" onclick={() => (app.step = 'priors')}>{text}</button>{/snippet}
      </T>
    </p>
  </section>
{/if}
