<script lang="ts">
  import { t } from './i18n.svelte';
  import type { FileError } from './state.svelte';

  interface Props {
    /** What went wrong; nothing is shown when there is nothing. */
    message: FileError | null;
    /** Called to clear the message. */
    ondismiss: () => void;
  }
  let { message, ondismiss }: Props = $props();

  // an error with no text of its own is a module file given where data files are taken
  const text = $derived(
    message === null
      ? ''
      : message.text === ''
        ? t('error.moduleDropped', { file: message.file })
        : message.file === undefined
          ? t.text(message.text)
          : t('error.inFile', { file: message.file, error: message.text }),
  );
</script>

{#if message}
  <p class="message dismissable" role="alert">
    <span>{text}</span>
    <button type="button" class="dismiss" aria-label={t('error.dismiss')} title={t('error.dismiss.short')} onclick={ondismiss}>×</button>
  </p>
{/if}
