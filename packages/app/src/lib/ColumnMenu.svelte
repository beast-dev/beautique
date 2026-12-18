<script lang="ts" module>
  /** Something that can be shown as a column: its heading, and the heading of the group it is listed under. */
  export interface ColumnOption {
    id: string;
    label: string;
    /** How it is listed, where that says more than the heading. */
    menuLabel?: string;
    group: string;
  }
</script>

<script lang="ts">
  import { t } from './i18n.svelte';

  interface Props {
    /** The columns that can be shown, in the order they are listed and shown. */
    options: ColumnOption[];
    /** The ids of those that are shown. */
    chosen: string[];
    onchange: (chosen: string[]) => void;
  }
  let { options, chosen, onchange }: Props = $props();

  const WIDTH = 256;
  let open = $state(false);
  let style = $state('');
  let root: HTMLElement;
  let button: HTMLButtonElement;

  const groups = $derived([...new Set(options.map((option) => option.group))]);

  /** Show the list under the button, no taller than the room below it. */
  function toggle(): void {
    if (open) {
      open = false;
      return;
    }
    const at = button.getBoundingClientRect();
    const width = Math.min(WIDTH, window.innerWidth - 16);
    const left = Math.max(8, Math.min(at.right - width, window.innerWidth - width - 8));
    const below = window.innerHeight - at.bottom - 12;
    const vertical =
      below >= 160 ? `top: ${at.bottom + 4}px; max-height: ${below}px` : `bottom: ${window.innerHeight - at.top + 4}px; max-height: ${at.top - 12}px`;
    style = `left: ${left}px; width: ${width}px; ${vertical}`;
    open = true;
  }

  const close = (): void => {
    open = false;
  };

  /** The columns stay in the order of the list, whatever order they are ticked in. */
  function set(id: string, on: boolean): void {
    onchange(options.map((option) => option.id).filter((other) => (other === id ? on : chosen.includes(other))));
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} onresize={close} />
<svelte:document onpointerdown={(e) => open && !root.contains(e.target as Node) && close()} />

<span class="column-menu" bind:this={root}>
  <button type="button" aria-expanded={open} aria-haspopup="true" onclick={toggle} disabled={options.length === 0} bind:this={button}>
    {t('taxa.columns')}
  </button>
  {#if open}
    <div class="column-list" role="group" aria-label={t('taxa.columns.show')} {style}>
      {#each groups as group (group)}
        <p class="group">{group}</p>
        {#each options.filter((option) => option.group === group) as option (option.id)}
          <label class="check" title={option.menuLabel ?? option.label}>
            <input type="checkbox" checked={chosen.includes(option.id)} onchange={(e) => set(option.id, e.currentTarget.checked)} />
            <span>{option.menuLabel ?? option.label}</span>
          </label>
        {/each}
      {/each}
      <p class="actions">
        <button class="link" onclick={() => onchange(options.map((option) => option.id))}>{t('taxa.columns.all')}</button>
        <button class="link" onclick={() => onchange([])}>{t('taxa.columns.none')}</button>
      </p>
    </div>
  {/if}
</span>
