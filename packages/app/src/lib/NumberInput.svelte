<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';

  /**
   * A box for a number. It is a plain text box, so that any number can be
   * typed (1.5e-4), unless `spinner` is set: a spinner steps by whole numbers,
   * so it suits only integers that are expected to be small.
   */
  interface Props extends Omit<HTMLInputAttributes, 'value' | 'onchange' | 'type'> {
    /** The number shown. Nothing is shown for undefined, null or NaN. */
    value: number | null | undefined;
    /** Called as the user types: undefined when the box is empty, NaN when it does not hold a number. */
    onchange: (value: number | undefined) => void;
    spinner?: boolean;
  }
  let { value, onchange, spinner = false, ...rest }: Props = $props();

  let text = $state('');

  const parse = (raw: string): number | undefined => (raw.trim() === '' ? undefined : Number(raw));

  // Follow a value changed from outside, but leave alone text that already says it ("1." or "1e3" while typing).
  $effect.pre(() => {
    const given = value ?? undefined;
    if (given !== undefined && Number.isNaN(given)) return;
    if (parse(text) !== given) text = given === undefined ? '' : String(given);
  });

  function input(event: Event): void {
    text = (event.currentTarget as HTMLInputElement).value;
    onchange(parse(text));
  }
</script>

{#if spinner}
  <input {...rest} type="number" step="1" inputmode="numeric" value={text} oninput={input} />
{:else}
  <input {...rest} type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value={text} oninput={input} />
{/if}
