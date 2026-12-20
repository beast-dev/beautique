<script lang="ts">
  import { groupThousands, ungroupThousands } from '@beautique/core';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { t } from './i18n.svelte';

  /**
   * A box for a number. It is a plain text box, so that any number can be
   * typed (1.5e-4), unless `spinner` is set: a spinner steps by whole numbers,
   * so it suits only integers that are expected to be small. A whole number
   * that may be large is `grouped`: it is shown with its thousands separated
   * (10,000,000) once it has been typed, and may be typed with or without the
   * separators.
   */
  interface Props extends Omit<HTMLInputAttributes, 'value' | 'onchange' | 'type'> {
    /** The number shown. Nothing is shown for undefined, null or NaN. */
    value: number | null | undefined;
    /** Called as the user types: undefined when the box is empty, NaN when it does not hold a number. */
    onchange: (value: number | undefined) => void;
    spinner?: boolean;
    grouped?: boolean;
  }
  let { value, onchange, spinner = false, grouped = false, onblur, ...rest }: Props = $props();

  let text = $state('');

  const parse = (raw: string): number | undefined => {
    const typed = grouped ? ungroupThousands(raw) : raw;
    return typed.trim() === '' ? undefined : Number(typed);
  };
  const show = (n: number): string => (grouped ? groupThousands(n, t.translator.locale) : String(n));

  // Follow a value changed from outside, but leave alone text that already says it ("1." or "1e3" while typing).
  $effect.pre(() => {
    const given = value ?? undefined;
    if (given !== undefined && Number.isNaN(given)) return;
    if (parse(text) !== given) text = given === undefined ? '' : show(given);
  });

  function input(event: Event): void {
    text = (event.currentTarget as HTMLInputElement).value;
    onchange(parse(text));
  }

  /** Once a number has been typed it is shown as it is written: 1e6 and 1000000 as 1,000,000 where numbers are grouped. */
  function blur(event: FocusEvent & { currentTarget: EventTarget & HTMLInputElement }): void {
    const typed = parse(text);
    if (grouped && typed !== undefined && !Number.isNaN(typed)) text = show(typed);
    onblur?.(event);
  }
</script>

{#if spinner}
  <input {...rest} type="number" step="1" inputmode="numeric" value={text} oninput={input} {onblur} />
{:else}
  <input {...rest} type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value={text} oninput={input} onblur={blur} />
{/if}
