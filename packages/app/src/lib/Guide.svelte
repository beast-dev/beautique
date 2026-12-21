<script lang="ts">
  import { PSEUDO_LOCALE } from '@beautique/core';
  import { tick, untrack } from 'svelte';
  import { sectionId, sections } from './guide-entries.svelte';
  import GuideBody from './GuideBody.svelte';
  import { language, t } from './i18n.svelte';
  import Markdown from './Markdown.svelte';
  import { side } from './side.svelte';
  import { app } from './state.svelte';

  /**
   * The Guide: what the panel in the main window is for, and then an entry for each part of it that has an
   * explanation, in the order of the parts. The entries are those of the (i) buttons on the page
   * (`guide-entries.svelte.ts`), so they come and go with the controls. The entry of the button that was clicked
   * is marked and brought into view.
   *
   * The background of each panel is a markdown file, `locales/<language>/guide/<step>.md`; a panel with no
   * file in the language has the English.
   */
  const files = import.meta.glob<string>('../locales/*/guide/*.md', { eager: true, query: '?raw', import: 'default' });
  const backgrounds = new Map(Object.entries(files).map(([path, text]) => [path.replace(/^.*\/locales\/([^/]+)\/guide\/([^/]+)\.md$/, '$1/$2'), text]));

  const background = $derived.by(() => {
    const locale = language.locale === PSEUDO_LOCALE ? 'en' : language.locale;
    for (const code of [locale, locale.split('-')[0], 'en']) {
      const text = backgrounds.get(`${code}/${app.step}`);
      if (text !== undefined) return text;
    }
    return undefined;
  });

  const list = $derived(sections());
  let scroller: HTMLElement;

  // a new panel has a new guide: it is read from the top, and nothing of it is marked
  let step = app.step;
  $effect(() => {
    if (app.step === step) return;
    step = app.step;
    untrack(() => (side.highlighted = null));
    scroller.scrollTop = 0;
  });

  // the entry of the button that was clicked is brought into view, once it is on the page
  $effect(() => {
    const id = side.highlighted;
    if (id === null || !side.guideInFront) return;
    void tick().then(() => {
      const section = untrack(() => list.find((s) => s.ids.includes(id)));
      if (!section) return;
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById(sectionId(section.ids[0]))?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
    });
  });
</script>

<div class="guide" bind:this={scroller}>
  <h2>{t(`step.${app.step}`)}</h2>
  {#if background !== undefined}
    <div class="background"><Markdown text={background} raw level={3} /></div>
  {/if}
  {#each list as section (section.ids[0])}
    <section id={sectionId(section.ids[0])} class:sub={section.sub} class:highlighted={side.highlighted !== null && section.ids.includes(side.highlighted)}>
      {#if section.kicker}<p class="kicker">{section.kicker}</p>{/if}
      <svelte:element this={section.sub ? 'h4' : 'h3'}>{section.title}</svelte:element>
      <GuideBody text={section.text} guide={section.guide} choices={section.choices} references={section.references} level={section.sub ? 5 : 4} />
    </section>
  {/each}
</div>
