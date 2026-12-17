<script lang="ts">
  import type { Msg, Params, Part } from '@beautique/core';
  import type { Snippet } from 'svelte';
  import { t, type Key } from './i18n.svelte';

  /**
   * A sentence with something inside it that is not text: a link, a button,
   * emphasis. The message marks the span with a tag, and the snippet of that
   * name draws it, so where it falls in the sentence is up to the translation:
   *
   *   'field.noTaxonSets': 'There are no taxon sets yet. Make them in the <step>Taxon sets</step> step.'
   *
   *   <T key="field.noTaxonSets">
   *     {#snippet step(text)}<button class="link" onclick={…}>{text}</button>{/snippet}
   *   </T>
   *
   * `<strong>`, `<em>` and `<code>` need no snippet.
   */
  interface Props {
    key: Key | Msg;
    params?: Params;
    [tag: string]: Snippet<[string]> | Key | Msg | Params | undefined;
  }
  let { key, params, ...tags }: Props = $props();

  const parts = $derived(t.parts(key, params));
  const flat = (list: Part[]): string => list.map((p) => (typeof p === 'string' ? p : flat(p.parts))).join('');
</script>

{#each parts as part, i (i)}{#if typeof part === 'string'}{part}{:else if typeof tags[part.tag] === 'function'}{@render (tags[part.tag] as Snippet<[string]>)(flat(part.parts))}{:else if part.tag === 'strong'}<strong>{flat(part.parts)}</strong>{:else if part.tag === 'em'}<em>{flat(part.parts)}</em>{:else if part.tag === 'code'}<code>{flat(part.parts)}</code>{:else}{flat(part.parts)}{/if}{/each}
