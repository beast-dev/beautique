<script lang="ts">
  import NumberInput from '../lib/NumberInput.svelte';
  import { issueText } from '@beautique/core';
  import { t } from '../lib/i18n.svelte';
  import { app } from '../lib/state.svelte';
  import Info from '../lib/Info.svelte';

  const operators = $derived(app.preview.operators);
  const issues = $derived(app.preview.issues.filter((i) => i.path?.startsWith('operators.')));

</script>

<section class="card wide fill">
  <Info corner about={t('operators.about')}>{t('operators.info')}</Info>
  <table>
    <thead>
      <tr><th>{t('operators.use')}</th><th>{t('operators.operator')}</th><th>{t('operators.model')}</th><th>{t('operators.weight')}</th><th>{t('operators.tuning')}</th><th></th></tr>
    </thead>
    <tbody>
      {#each operators as o (o.key)}
        {@const problems = issues.filter((i) => i.path === `operators.${o.key}`)}
        <tr class:changed={app.doc.operators[o.key] !== undefined} class:off={o.disabled}>
          <td>
            <input
              type="checkbox"
              aria-label={t('operators.use.of', { operator: o.label })}
              checked={!o.disabled}
              onchange={(e) => app.overrideOperator(o.key, { disabled: !e.currentTarget.checked })}
            />
          </td>
          <td>
            <span class="mono">{o.label}</span>
            {#each problems as issue (issue.message)}<span class="message block">{t.text(issueText(issue))}</span>{/each}
          </td>
          <td>{t.text(o.ownerText)}</td>
          <td>
            <NumberInput
              class="short"
              aria-label={t('operators.weight.of', { operator: o.label })}
              value={o.weight}
              onchange={(weight) => app.overrideOperator(o.key, { weight })}
            />
          </td>
          <td>
            {#if o.decl.tuning}
              <label class="inline">
                {o.decl.tuning.name}
                <NumberInput
                  class="short"
                  aria-label={t('operators.tuning.of', { tuning: o.decl.tuning.name, operator: o.label })}
                  value={o.tuning}
                  onchange={(tuning) => app.overrideOperator(o.key, { tuning })}
                />
              </label>
            {/if}
          </td>
          <td>
            {#if app.doc.operators[o.key] !== undefined}
              <button class="link" onclick={() => delete app.doc.operators[o.key]}>{t('common.reset')}</button>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</section>
