<script lang="ts" module>
  let made = 0;
</script>

<script lang="ts">
  import type { Reference } from '@beautique/core';
  import { onDestroy } from 'svelte';
  import { entries } from './guide-entries.svelte';
  import GuideBody from './GuideBody.svelte';
  import { t } from './i18n.svelte';
  import { side } from './side.svelte';

  /**
   * An (i) button beside something that has an explanation. The explanation is an entry of the Guide for as
   * long as the button is on the page; clicking the button brings the Guide to the front with the entry
   * marked and in view, and clicking it again takes the mark away.
   *
   * In a window too narrow for the panel that holds the Guide, the explanation opens beside the button instead.
   */
  interface Props {
    /**
     * What the explanation is about, for the button's tooltip and accessible description. (Not in its name, so
     * that the name of the field it explains still identifies the field alone.)
     */
    about?: string;
    /** The heading of the entry in the Guide. Without one it is `about`, with a capital. */
    title?: string;
    /** What kind of thing the title names, written small over it in the Guide: the slot of a model. */
    kicker?: string;
    /** The explanation in short, in the language in use. Read as markdown. */
    text?: string;
    /** More, as markdown that has not been through a translator: the guide of a module or of one of its options. */
    guide?: string;
    /** What each of the choices of an option means. */
    choices?: { label: string; help: string }[];
    /** What to cite. */
    references?: Reference[];
    /** The entry is of a part of the one before it: an option of a model. */
    sub?: boolean;
    /** Placed at the top right of its card, for an explanation of the whole card. */
    corner?: boolean;
  }
  let { about = '', title, kicker, text, guide, choices, references, sub = false, corner = false }: Props = $props();

  const id = `info-${++made}`;
  const heading = $derived(title ?? about.replace(/\p{L}/u, (letter) => letter.toLocaleUpperCase()));

  const WIDTH = 352;
  let open = $state(false);
  let style = $state('');
  let root: HTMLElement;
  let button: HTMLButtonElement;

  // the entry of the Guide follows what the button is given
  $effect(() => {
    entries.set(id, { title: heading, kicker, text, guide, choices, references, sub, button });
  });
  onDestroy(() => {
    entries.delete(id);
    if (side.highlighted === id) side.highlighted = null;
  });

  /** Whether the explanation is being pointed at: marked in the Guide, or open beside the button. */
  const shown = $derived(side.narrow ? open : side.guideInFront && side.highlighted === id);

  function click(): void {
    if (side.narrow) toggle();
    else if (shown) side.highlighted = null;
    else {
      side.show('guide');
      side.highlighted = id;
    }
  }

  /** Show the explanation beside the button: below it, or above when it is low on the page. */
  function toggle(): void {
    if (open) {
      open = false;
      return;
    }
    const at = button.getBoundingClientRect();
    const width = Math.min(WIDTH, window.innerWidth - 16);
    const left = Math.max(8, Math.min(at.left, window.innerWidth - width - 8));
    const vertical =
      at.bottom > window.innerHeight * 0.65 ? `bottom: ${window.innerHeight - at.top + 4}px` : `top: ${at.bottom + 4}px`;
    style = `left: ${left}px; width: ${width}px; ${vertical}`;
    open = true;
  }

  const close = (): void => {
    open = false;
  };
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} onresize={close} onscrollcapture={(e) => open && !root.contains(e.target as Node) && close()} />
<svelte:document onpointerdown={(e) => open && !root.contains(e.target as Node) && close()} />

<span class="info" class:corner bind:this={root}>
  <button
    type="button"
    class="info-button"
    aria-label={t('info.more')}
    title={about ? t('info.about', { about }) : undefined}
    aria-expanded={shown}
    onclick={click}
    bind:this={button}>i</button
  >
  {#if open && side.narrow}
    <span class="info-text" role="note" {style}>
      <GuideBody {text} {guide} {choices} {references} level={5} />
    </span>
  {/if}
</span>
