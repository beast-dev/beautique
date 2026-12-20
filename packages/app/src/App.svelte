<script lang="ts">
  import beastIcon from '../../../images/beast-icon.png';
  import beautiIcon from '../../../images/beauti-icon.png';
  import { FOLD_FROM, issueText, PSEUDO_LOCALE } from '@beautique/core';
  import { folds } from './lib/folds.svelte';
  import { language, t } from './lib/i18n.svelte';
  import { app, type StepId } from './lib/state.svelte';
  import T from './lib/T.svelte';
  import XmlListing from './lib/XmlListing.svelte';
  import ErrorMessage from './lib/ErrorMessage.svelte';
  import DataStep from './steps/DataStep.svelte';
  import DatesStep from './steps/DatesStep.svelte';
  import GenerateStep from './steps/GenerateStep.svelte';
  import McmcStep from './steps/McmcStep.svelte';
  import ModelSteps from './steps/ModelSteps.svelte';
  import OperatorsStep from './steps/OperatorsStep.svelte';
  import PartitionsStep from './steps/PartitionsStep.svelte';
  import PriorsStep from './steps/PriorsStep.svelte';
  import SaveTemplateStep from './steps/SaveTemplateStep.svelte';
  import SettingsStep from './steps/SettingsStep.svelte';
  import StartStep from './steps/StartStep.svelte';
  import TaxonSetsStep from './steps/TaxonSetsStep.svelte';
  import TimelinesStep from './steps/TimelinesStep.svelte';
  import TraitsStep from './steps/TraitsStep.svelte';

  let showPreview = $state(true);

  function openProject(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    if (input.files?.length) void app.importFiles(input.files);
    input.value = '';
  }

  /** Start afresh, asking first if there is work that was not saved. */
  function startAgain(): void {
    if (!app.unsaved || confirm(t('app.new.confirm'))) app.reset();
  }

  /**
   * Reloading or closing the page loses the analysis, so the browser asks first when there is work that
   * was not saved. What it says is the browser's own.
   */
  function leaving(event: BeforeUnloadEvent): void {
    if (app.unsaved) event.preventDefault();
  }

  const errors = $derived(app.preview.issues.filter((i) => i.severity === 'error'));
  const badges = $derived.by(() => {
    const counts = new Map<StepId, number>();
    for (const issue of errors) {
      const step = app.stepOf(issue);
      counts.set(step, (counts.get(step) ?? 0) + 1);
    }
    return counts;
  });
  const title = $derived(t(`step.${app.step}`));

  // the page says what language it is in, for screen readers and hyphenation
  $effect(() => {
    document.documentElement.lang = language.locale === PSEUDO_LOCALE ? 'en' : language.locale;
  });
</script>

<svelte:window onbeforeunload={leaving} />

<div class="shell" class:with-preview={showPreview}>
  <header>
    <img class="app-icon" src={beautiIcon} alt="" width="32" height="32" />
    <span class="wordmark">BEAUtique</span>
    <span class="tagline">{t('app.tagline')}</span>
    {#if app.doc.name !== 'analysis'}<span class="doc-name">{app.doc.name}</span>{/if}
    <span class="spacer"></span>
    {#if language.available.length > 1}
      <select class="language" aria-label={t('app.language')} bind:value={language.locale}>
        {#each language.available as { code, name } (code)}<option value={code} lang={code}>{name}</option>{/each}
      </select>
    {/if}
    <button onclick={startAgain}>{t('app.new')}</button>
    <label class="button">
      {t('app.open')}
      <input type="file" accept=".json,.xml,application/json,application/xml,text/xml" onchange={openProject} />
    </label>
    <button onclick={() => app.saveProject()}>{t('app.saveProject')}</button>
    <button onclick={() => (showPreview = !showPreview)} aria-pressed={showPreview}>{t('app.xmlPreview')}</button>
  </header>

  <nav aria-label={t('app.steps')}>
    <div class="steps">
    <ol>
      {#each app.steps as step (step.id)}
        <li>
          <button class:current={app.step === step.id} aria-current={app.step === step.id ? 'step' : undefined} onclick={() => (app.step = step.id)}>
            <span>{t(`step.${step.id}`)}</span>
            {#if step.id === 'generate'}
              {#if errors.length === 0}<span class="badge ok" title={t('app.ready')}>✓</span>{/if}
            {:else if badges.get(step.id)}
              <span class="badge" title={t('app.problems')}>{badges.get(step.id)}</span>
            {/if}
          </button>
        </li>
      {/each}
    </ol>
    {#if app.guided}
      <p class="help">
        <T key="app.guided">
          {#snippet all(text)}<button class="link" onclick={() => app.showAllSteps()}>{text}</button>{/snippet}
        </T>
      </p>
    {/if}
    </div>
    <a class="beast" href="http://beast.community" target="_blank" rel="noopener" title="beast.community">
      <img src={beastIcon} alt="BEAST" width="48" height="48" />
      <span>BEAST X<br /><small>beast.community</small></span>
    </a>
  </nav>

  <main>
    <!-- the step is named by its tab; the heading is kept for screen readers -->
    <h1 class="visually-hidden">{title}</h1>
    {#if app.step !== 'data' && app.step !== 'start'}
      <ErrorMessage message={app.importError} ondismiss={() => (app.importError = null)} />
    {/if}
    {#if app.step === 'start'}
      <StartStep />
    {:else if app.step === 'settings'}
      <SettingsStep />
    {:else if app.step === 'saveTemplate'}
      <SaveTemplateStep />
    {:else if app.step === 'data'}
      <DataStep />
    {:else if app.step === 'dates'}
      <DatesStep />
    {:else if app.step === 'taxonSets'}
      <TaxonSetsStep />
    {:else if app.step === 'timelines'}
      <TimelinesStep />
    {:else if app.step === 'traits'}
      <TraitsStep />
    {:else if app.step === 'partitions'}
      <PartitionsStep />
    {:else if app.step === 'clock' || app.step === 'tree'}
      <ModelSteps step={app.step} />
    {:else if app.step === 'priors'}
      <PriorsStep />
    {:else if app.step === 'operators'}
      <OperatorsStep />
    {:else if app.step === 'mcmc'}
      <McmcStep />
    {:else}
      <GenerateStep />
    {/if}
  </main>

  {#if showPreview}
    <aside aria-label={t('app.xmlPreview')}>
      <div class="heading">
        <h2>{t('app.xmlPreview')} <span class="help">{t('app.xmlPreview.noSequences')}</span></h2>
        <label class="check" title={t('app.xmlPreview.fold.help', { count: FOLD_FROM })}><input type="checkbox" bind:checked={folds.all} />{t('app.xmlPreview.fold')}</label>
      </div>
      {#if app.preview.file !== undefined}
        <XmlListing file={app.preview.file} />
      {:else}
        <ul class="issues">
          {#each errors as issue (issue.message)}<li class="error">{t.text(issueText(issue))}</li>{/each}
        </ul>
      {/if}
    </aside>
  {/if}
</div>
