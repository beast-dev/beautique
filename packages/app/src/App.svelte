<script lang="ts">
  import beastIcon from '../../../images/beast-icon.png';
  import beautiIcon from '../../../images/beauti-icon.png';
  import { issueText, PSEUDO_LOCALE } from '@beautique/core';
  import { language, t } from './lib/i18n.svelte';
  import { app, type StepId } from './lib/state.svelte';
  import Guide from './lib/Guide.svelte';
  import { side, type SideTab } from './lib/side.svelte';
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

  /** The tabs of the panel on the right, in their order. */
  const TABS: { id: SideTab; label: 'app.xmlPreview' | 'app.guide' }[] = [
    { id: 'xml', label: 'app.xmlPreview' },
    { id: 'guide', label: 'app.guide' },
  ];

  /** The arrow keys move between the tabs, as they do in any row of tabs. */
  function tabKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const next = TABS[(TABS.findIndex((tab) => tab.id === side.tab) + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    side.show(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
    event.preventDefault();
  }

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

<div class="shell" class:with-preview={side.open}>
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
    <!-- each brings its tab of the panel on the right to the front, or hides the panel when its tab is in front -->
    {#each TABS as tab (tab.id)}
      <button onclick={() => side.toggle(tab.id)} aria-pressed={side.open && side.tab === tab.id}>{t(tab.label)}</button>
    {/each}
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

  {#if side.open}
    <aside aria-label={t('app.side')}>
      <div class="tabs" role="tablist" aria-label={t('app.side')}>
        {#each TABS as tab (tab.id)}
          <button
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={side.tab === tab.id}
            aria-controls={`pane-${tab.id}`}
            tabindex={side.tab === tab.id ? 0 : -1}
            onkeydown={tabKey}
            onclick={() => side.show(tab.id)}>{t(tab.label)}</button
          >
        {/each}
      </div>
      <!-- both panes are kept, the one behind hidden: each is where it was left when its tab comes forward again -->
      <div class="pane" role="tabpanel" id="pane-xml" aria-labelledby="tab-xml" hidden={side.tab !== 'xml'}>
        {#if app.preview.file !== undefined}
          <XmlListing file={app.preview.file} />
        {:else}
          <ul class="issues">
            {#each errors as issue (issue.message)}<li class="error">{t.text(issueText(issue))}</li>{/each}
          </ul>
        {/if}
      </div>
      <div class="pane" role="tabpanel" id="pane-guide" aria-labelledby="tab-guide" hidden={side.tab !== 'guide'}>
        <!-- drawn from the first time it is looked at, so that what it needs (KaTeX, for mathematics) is not fetched before -->
        {#if side.guideUsed}<Guide />{/if}
      </div>
    </aside>
  {/if}
</div>
