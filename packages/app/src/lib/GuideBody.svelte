<script lang="ts">
  import { referenceLink, type Reference } from '@beautique/core';
  import { t } from './i18n.svelte';
  import Markdown from './Markdown.svelte';

  /**
   * What an entry of the Guide says, under its heading: the explanation in short, the longer guide, what the
   * choices mean and what to cite. The same in the Guide and in the explanation that opens beside an (i)
   * button when the window is too narrow for the Guide.
   */
  interface Props {
    text?: string;
    guide?: string;
    choices?: { label: string; help: string }[];
    references?: Reference[];
    /** The level of heading that `#` in the text is. */
    level?: number;
  }
  let { text, guide, choices, references, level = 4 }: Props = $props();

  /** What the link of a reference shows: its DOI, or its address without the `https://`. */
  const shown = (reference: Reference, href: string): string =>
    href.startsWith('https://doi.org/') && reference.doi ? `doi:${decodeURIComponent(href.slice('https://doi.org/'.length))}` : href.replace(/^https?:\/\//i, '');
</script>

{#if text}<Markdown {text} {level} />{/if}
{#if guide}<Markdown text={guide} raw {level} />{/if}
{#if choices?.length}
  <dl class="choices">
    {#each choices as choice (choice.label)}
      <dt>{choice.label}</dt>
      <dd><Markdown text={choice.help} {level} /></dd>
    {/each}
  </dl>
{/if}
{#if references?.length}
  <p class="references-title">{t('guide.references', { n: references.length })}</p>
  <ul class="references">
    {#each references as reference, i (i)}
      {@const href = referenceLink(reference)}
      <li>
        {reference.text}{#if href}{' '}<a {href} target="_blank" rel="noopener noreferrer">{shown(reference, href)}</a>{/if}
      </li>
    {/each}
  </ul>
{/if}
