<script lang="ts">
  import { flushSync } from 'svelte';
  import beastIcon from '../../../images/beast-icon.png';
  import beautiIcon from '../../../images/beauti-icon.png';
  import { issueText, PSEUDO_LOCALE } from '@beautique/core';
  import { language, t } from './lib/i18n.svelte';
  import { app, type StepId } from './lib/state.svelte';
  import Guide from './lib/Guide.svelte';
  import { MAIN_MIN, rem, side, SIDE_MIN, type SideTab } from './lib/side.svelte';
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

  let aside = $state<HTMLElement>();
  let dragging = $state(false);

  type Room = { right: number; total: number; min: number; max: number; now: number };
  /** While the bar is dragged: the room there was when it was taken hold of, which dragging does not change. */
  let held: Room | null = null;
  /** Where the pointer was last, when the panel has not yet been drawn at that width; else null. */
  let pointer: number | null = null;
  let frame = 0;

  /** The bar between the main window and the panel is dragged: the panel takes what is to the right of the pointer. */
  function dragStart(event: PointerEvent): void {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    held = room();
    dragging = true;
    event.preventDefault();
  }
  /** The room the main window and the panel have between them, and the least and most of it the panel can have. */
  function room(): Room | null {
    const main = aside?.previousElementSibling;
    if (!aside || !main) return null;
    const box = aside.getBoundingClientRect();
    const total = box.right - main.getBoundingClientRect().left;
    const min = SIDE_MIN * rem();
    return { right: box.right, total, min, max: Math.max(min, total - MAIN_MIN * rem()), now: box.width };
  }
  /** Set the width of the panel to what there is room for. */
  function setWidth(width: number, space: Room | null = room(), keep = true): void {
    if (space) side.resize(Math.min(space.max, Math.max(space.min, width)), keep);
  }
  /** While the panel slides open or shut, the width its contents are held at so that they do not reflow; else null. */
  let sliding = $state<number | null>(null);
  let slid: ReturnType<typeof setTimeout> | undefined;
  /** Show or hide the panel. It slides (see `.shell` in app.css, whose time this follows). */
  function toggleSide(): void {
    const space = room();
    if (space) {
      sliding = side.open ? space.now : Math.min(side.width, space.max);
      clearTimeout(slid);
      slid = setTimeout(() => (sliding = null), 260);
    }
    side.open = !side.open;
  }
  /**
   * The pointer may move several times between one drawing of the page and the next: the panel is given
   * its width once for each drawing, from where the pointer was last, and nothing is measured meanwhile.
   */
  function dragMove(event: PointerEvent): void {
    if (!dragging || !held) return;
    const waiting = pointer !== null;
    pointer = event.clientX;
    if (!waiting) frame = requestAnimationFrame(dragTo);
  }
  function dragTo(): void {
    if (held && pointer !== null) setWidth(held.right - pointer, held, false);
    pointer = null;
  }
  function dragEnd(): void {
    if (!dragging) return;
    cancelAnimationFrame(frame);
    dragTo();
    // the last of the dragging is drawn as the rest was, at once: were it left to be drawn with the bar let go, it would slide there
    flushSync();
    if (aside?.parentElement) void getComputedStyle(aside.parentElement).gridTemplateColumns;
    dragging = false;
    held = null;
    side.resize(side.width);
  }

  /** While the panel opens or shuts, by whatever opened or shut it (see `.shell.moving` in app.css). */
  let moving = $state(false);
  let wasOpen = side.open;
  let moved: ReturnType<typeof setTimeout> | undefined;
  $effect.pre(() => {
    if (side.open === wasOpen) return;
    wasOpen = side.open;
    moving = true;
    clearTimeout(moved);
    moved = setTimeout(() => (moving = false), 300);
  });
  /** The arrow keys move the bar, for those who do not use a pointer. */
  function resizeKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    setWidth((room()?.now ?? side.width) + (event.key === 'ArrowLeft' ? 16 : -16));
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

<div class="shell" class:with-preview={side.open} class:resizing={dragging} class:sliding={sliding !== null} class:moving style:--side-sliding={sliding === null ? undefined : `${sliding}px`} style:--side-width={`${side.width}px`}>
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
    <!-- shows or hides the panel on the right, which comes back on the tab it was left on -->
    <button class="icon" onclick={toggleSide} aria-pressed={side.open} aria-label={t('app.sidePanel')} title={t('app.sidePanel')}>
      <svg viewBox="0 0 20 16" width="20" height="16" aria-hidden="true">
        <rect x="1" y="1" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5" />
        <path d="M12 1.5h5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5h-5z" fill="currentColor" />
      </svg>
    </button>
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

  <!-- kept when it is hidden, so that it comes back as it was left: the same tab, at the same place -->
  <aside aria-label={t('app.side')} class:closed={!side.open} inert={!side.open} bind:this={aside}>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={t('app.sidePanel.resize')}
      aria-valuenow={side.width}
      title={t('app.sidePanel.resize')}
      tabindex="0"
      onpointerdown={dragStart}
      onpointermove={dragMove}
      onpointerup={dragEnd}
      onpointercancel={dragEnd}
      ondblclick={() => setWidth((room()?.total ?? 0) / 2)}
      onkeydown={resizeKey}
    ></div>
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
</div>
