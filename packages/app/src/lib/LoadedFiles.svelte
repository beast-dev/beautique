<script lang="ts">
  import { t } from './i18n.svelte';
  import type { LoadReport } from './state.svelte';

  interface Props {
    /** What was loaded from each of the files of data that were last loaded, in outline. */
    reports: LoadReport[];
    /** Called to put the card away. */
    ondismiss: () => void;
  }
  let { reports, ondismiss }: Props = $props();
</script>

<section class="card import-report" aria-labelledby="loaded-files-title">
  <h2 id="loaded-files-title">{t('data.loaded.title', { count: reports.length })}</h2>
  <button type="button" class="dismiss corner" aria-label={t('data.loaded.dismiss')} title={t('error.dismiss.short')} onclick={ondismiss}>×</button>
  {#each reports as report, i (i)}
    <!-- the name of a file is as it is, in any language -->
    <h3 class="mono">{report.file}</h3>
    <ul>
      {#each report.loaded as note, j (j)}
        <li>{t(note)}</li>
      {/each}
    </ul>
    {#if report.notLoaded.length > 0}
      <h4>{t('data.loaded.notLoaded')}</h4>
      <ul class="not-loaded">
        {#each report.notLoaded as note, j (j)}
          <li>{t(note)}</li>
        {/each}
      </ul>
    {/if}
  {/each}
</section>
