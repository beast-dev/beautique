<script lang="ts">
  import { listFile, type XmlFile, type XmlFold } from '@beautique/core';
  import { folds } from './folds.svelte';
  import { t } from './i18n.svelte';

  /**
   * The BEAST file, for reading. An element that is repeated many times in a row (`FOLD_FROM` of core or
   * more) is shown once, with a control on the line under it that says how many more there are and shows
   * them all; shown in full, the same control, in the same place, hides them again.
   *
   * The line of a control is no text of the listing: what it says and the end of its line are drawn from
   * its styles. So the text of the listing is the XML and nothing else, and that is what is selected and
   * copied from it.
   */
  let { file }: { file: XmlFile } = $props();

  const parts = $derived(listFile(file, folds.open));
  const element = (fold: XmlFold): string => `<${fold.name}>`;
</script>

<!-- no space between the pieces: in a <pre> it would be part of the listing -->
<pre class="xml">{#each parts as part, i (i)}{#if typeof part === 'string'}{part}{:else}<span class="fold" style:--depth={part.depth}
        ><button
          type="button"
          data-label={part.open ? t('app.xmlPreview.hide', { count: part.count - 1 }) : t('app.xmlPreview.showAll')}
          aria-label={part.open
            ? t('app.xmlPreview.hide.of', { count: part.count - 1, element: element(part) })
            : t('app.xmlPreview.showAll.of', { count: part.count, element: element(part) })}
          onclick={() => folds.set(part.key, !part.open)}
        ></button
        >{#if !part.open}<span class="note" aria-hidden="true" data-label={t('app.xmlPreview.more', { count: part.count - 1 })}></span>{/if}</span
      >{/if}{/each}</pre>
