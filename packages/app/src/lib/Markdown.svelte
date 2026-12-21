<script lang="ts">
  import { accent, PSEUDO_LOCALE } from '@beautique/core';
  import type { Token, Tokens } from 'marked';
  import { language } from './i18n.svelte';
  import { decode, lex, linkTarget, type MathToken } from './markdown';
  import { typeset } from './math.svelte';
  import { app, STEPS, type StepId } from './state.svelte';

  /**
   * Markdown, drawn as elements: headings, paragraphs, lists, tables, emphasis, code, links, and
   * mathematics (see `markdown.ts`).
   *
   * Nothing of the text is ever put on the page as markup. HTML written in it is shown as the text it is,
   * and a link goes only to a page on the web or to a panel of the app. The one thing inserted as HTML is
   * what KaTeX makes of a piece of TeX.
   */
  interface Props {
    text: string;
    /**
     * The text has not been through a translator (a guide, which is not a pattern): in the pseudo-language
     * its words are accented here, as a translator would have done.
     */
    raw?: boolean;
    /** The level of heading that `#` is: headings in the text sit under the heading they come after. */
    level?: number;
  }
  let { text, raw = false, level = 3 }: Props = $props();

  const tokens = $derived(lex(text));
  const pseudo = $derived(raw && language.locale === PSEUDO_LOCALE);
  /** Prose of the text, as it is shown. */
  const words = (s: string): string => (pseudo ? accent(decode(s)) : decode(s));
  const steps = STEPS.map((s) => s.id as string);
  const heading = (depth: number): string => `h${Math.min(6, level + depth - 1)}`;

  // the kinds of token, for the types of their fields
  const list = (t: Token): Tokens.List => t as Tokens.List;
  const table = (t: Token): Tokens.Table => t as Tokens.Table;
  const link = (t: Token): Tokens.Link => t as Tokens.Link;
  const math = (t: Token): MathToken => t as unknown as MathToken;
  const kids = (t: Token): Token[] => (t as { tokens?: Token[] }).tokens ?? [];
  const textOf = (t: Token): string => (t as { text?: string }).text ?? t.raw;

  // Punctuation straight after a piece of mathematics is kept on the same line as it: a line is not to begin with a full stop.
  const CLOSING = /^[.,;:!?)\]’”]+/;
  const tail = (parts: Token[], i: number): string => (parts[i + 1]?.type === 'text' ? (CLOSING.exec(textOf(parts[i + 1]))?.[0] ?? '') : '');
  /** The text of a piece, without the punctuation that the mathematics before it has taken. */
  const prose = (parts: Token[], i: number): string => (parts[i - 1]?.type === 'math' ? textOf(parts[i]).replace(CLOSING, '') : textOf(parts[i]));

  /** A piece that is plain text: text as it was written, or a character that was written with a backslash before it. */
  const plainText = (t: Token | undefined): boolean => !!t && (t.type === 'text' || t.type === 'escape') && kids(t).length === 0;
  /**
   * The plain text from the i-th piece on, as one string: a character written with a backslash (the full stop
   * of the name of a file, say) does not break the text around it into pieces of its own.
   */
  const run = (parts: Token[], i: number, plain: boolean): string => {
    let text = '';
    for (let j = i; plainText(parts[j]); j++) text += parts[j].type === 'escape' ? textOf(parts[j]) : decode(prose(parts, j));
    return pseudo && !plain ? accent(text) : text;
  };
</script>

<!-- the pieces of a line: no space between them but what the text has -->
{#snippet inline(parts: Token[], plain: boolean)}{#each parts as part, i (i)}{#if part.type === 'text' || part.type === 'escape'}{#if kids(part).length > 0}{@render inline(kids(part), plain)}{:else if !plainText(parts[i - 1])}{run(parts, i, plain)}{/if}{:else if part.type === 'strong'}<strong>{@render inline(kids(part), plain)}</strong>{:else if part.type === 'em'}<em>{@render inline(kids(part), plain)}</em>{:else if part.type === 'del'}<del>{@render inline(kids(part), plain)}</del>{:else if part.type === 'codespan'}<code>{textOf(part)}</code>{:else if part.type === 'br'}<br />{:else if part.type === 'math'}{@render mathematics(math(part), tail(parts, i))}{:else if part.type === 'link'}{@render anchor(link(part), plain)}{:else if part.type === 'image'}{words(textOf(part))}{:else}{part.raw}{/if}{/each}{/snippet}

{#snippet anchor(part: Tokens.Link, plain: boolean)}{@const target = linkTarget(part.href, steps)}{#if target.kind === 'web'}<a href={target.href} target="_blank" rel="noopener noreferrer" title={part.title ? words(part.title) : undefined}>{@render inline(part.tokens, plain || part.autolink === true)}</a>{:else if target.kind === 'step'}<button type="button" class="link" onclick={() => (app.step = target.step as StepId)}>{@render inline(part.tokens, plain)}</button>{:else}{@render inline(part.tokens, plain)}{/if}{/snippet}

<!-- until KaTeX is here, and for TeX that it cannot read, the mathematics as it was written -->
{#snippet mathematics(part: MathToken, after: string)}{@const html = typeset(part.text, part.display)}{#if html !== null}<span class="math" class:display={part.display}>{@html html}{after}</span>{:else}<code class="math-source" class:display={part.display}>{part.text}</code>{after}{/if}{/snippet}

{#snippet blocks(parts: Token[])}
  {#each parts as part, i (i)}
    {#if part.type === 'paragraph'}
      <p>{@render inline(kids(part), false)}</p>
    {:else if part.type === 'heading'}
      <svelte:element this={heading((part as Tokens.Heading).depth)}>{@render inline(kids(part), false)}</svelte:element>
    {:else if part.type === 'text'}
      <!-- the text of an item of a list that has no paragraphs -->
      {@render inline(kids(part).length > 0 ? kids(part) : [part], false)}
    {:else if part.type === 'list'}
      <svelte:element this={list(part).ordered ? 'ol' : 'ul'} start={list(part).ordered && list(part).start !== 1 && list(part).start !== '' ? Number(list(part).start) : undefined}>
        {#each list(part).items as item, j (j)}<li>{@render blocks(item.tokens)}</li>{/each}
      </svelte:element>
    {:else if part.type === 'blockquote'}
      <blockquote>{@render blocks(kids(part))}</blockquote>
    {:else if part.type === 'code'}
      <pre><code>{textOf(part)}</code></pre>
    {:else if part.type === 'math'}
      <div class="math-block">{@render mathematics(math(part), '')}</div>
    {:else if part.type === 'table'}
      <div class="table-scroll">
        <table>
          <thead>
            <tr>{#each table(part).header as cell, j (j)}<th style:text-align={cell.align ?? undefined}>{@render inline(cell.tokens, false)}</th>{/each}</tr>
          </thead>
          <tbody>
            {#each table(part).rows as row, j (j)}
              <tr>{#each row as cell, k (k)}<td style:text-align={cell.align ?? undefined}>{@render inline(cell.tokens, false)}</td>{/each}</tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else if part.type === 'hr'}
      <hr />
    {:else if part.type === 'html'}
      <!-- HTML is not markdown here: it is shown as it was written -->
      <p>{part.raw.trim()}</p>
    {:else if part.type !== 'space' && part.type !== 'def'}
      <p>{part.raw}</p>
    {/if}
  {/each}
{/snippet}

{@render blocks(tokens)}
