<script lang="ts">
  import { groupThousands, type ImportReport, type Msg } from '@beautique/core';
  import { t } from './i18n.svelte';

  interface Props {
    /** What was made of the BEAST file the analysis was loaded from. */
    report: ImportReport;
    /** Called to put the report away. */
    ondismiss: () => void;
  }
  let { report, ondismiss }: Props = $props();

  /** How many of the ids of the elements of one name are shown. */
  const IDS_SHOWN = 6;

  /** A note as text. The length of a chain is written with its thousands separated, as it is in the rest of the app. */
  function text(note: Msg): string {
    const states = note.params.chainLength;
    return t.text(typeof states === 'number' ? note.with({ chainLength: groupThousands(states, t.translator.locale) }) : note);
  }
</script>

<section class="card import-report" aria-labelledby="import-report-title">
  <h2 id="import-report-title">{t('start.import.title', { file: report.file })}</h2>
  <button type="button" class="dismiss corner" aria-label={t('start.import.dismiss')} title={t('error.dismiss.short')} onclick={ondismiss}>×</button>
  {#if report.generator || report.version}
    <p class="help">
      {#if report.generator}{t('start.import.generator', { generator: report.generator })}{/if}
      {#if report.version}{t('start.import.version', { version: report.version })}{/if}
    </p>
  {/if}
  <p>{t('start.import.intro')}</p>
  {#if report.loaded.length > 0}
    <h3>{t('start.import.loaded')}</h3>
    <ul>
      {#each report.loaded as note, i (i)}
        <li>{text(note)}</li>
      {/each}
    </ul>
  {/if}
  {#if report.notLoaded.length > 0}
    <h3>{t('start.import.notLoaded')}</h3>
    <ul class="not-loaded">
      {#each report.notLoaded as note, i (i)}
        <li>{text(note)}</li>
      {/each}
    </ul>
  {/if}
  {#if report.unread.length > 0}
    <h3>{t('start.import.unread')}</h3>
    <p class="help">{t('start.import.unread.help')}</p>
    <ul class="unread">
      {#each report.unread as item (item.element)}
        <li>
          <span class="mono">&lt;{item.element}&gt;{item.count > 1 ? ` ×${item.count}` : ''}</span>
          {#if item.ids.length > 0}
            <span class="mono ids">{item.ids.slice(0, IDS_SHOWN).join(', ')}{item.ids.length > IDS_SHOWN ? ', …' : ''}</span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>
