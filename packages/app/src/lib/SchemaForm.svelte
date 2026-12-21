<script lang="ts">
  import { isVisible, resolveOptions, type OptionsSchema, type OptionValues } from '@beautique/core';
  import Field from './Field.svelte';

  interface Props {
    schema: OptionsSchema;
    /** Explicitly set values; edited in place. Unset keys take the schema default. */
    values: OptionValues;
    prefix?: string;
    /** The id of the model instance the options are of. */
    owner?: string;
    /** An option that is not asked for here, because it is chosen elsewhere. */
    omit?: string;
    /** The options are those of a model that has an entry of its own in the Guide: theirs come under it. */
    sub?: boolean;
  }
  let { schema, values, prefix = '', owner, omit, sub = false }: Props = $props();

  const resolved = $derived(resolveOptions(schema, values));

  function set(key: string, value: unknown): void {
    if (value === undefined) delete values[key];
    else values[key] = value;
  }
</script>

{#each Object.entries(schema) as [key, field] (key)}
  {#if key !== omit && isVisible(field, resolved)}
    <Field name={prefix + key} {field} value={values[key]} onchange={(v) => set(key, v)} {owner} {sub} />
  {/if}
{/each}
