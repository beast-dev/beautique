<script lang="ts">
  import { assignSetting, openSettings, type SettingInfo } from '@beautique/core';
  import Field from '../lib/Field.svelte';
  import { t } from '../lib/i18n.svelte';
  import { app, registry } from '../lib/state.svelte';
  import T from '../lib/T.svelte';

  /** The settings the template asks for, under the headings they belong to. */
  const groups = $derived.by(() => {
    const byGroup = new Map<string, SettingInfo[]>();
    for (const setting of openSettings(app.doc, registry, t.translator)) {
      byGroup.set(setting.group, [...(byGroup.get(setting.group) ?? []), setting]);
    }
    return [...byGroup];
  });
</script>

{#each groups as [group, settings] (group)}
  <section class="card">
    <h2>{group}</h2>
    {#each settings as setting (setting.path)}
      <Field
        name={`ask-${setting.path}`}
        field={setting.field}
        value={setting.explicit ? setting.value : undefined}
        onchange={(value) => assignSetting(app.doc, setting.path, value)}
        owner={/^models\.([^.]+)\./.exec(setting.path)?.[1]}
      />
    {/each}
  </section>
{:else}
  <section class="card"><p>{t('settings.nothing')}</p></section>
{/each}

<p class="help">
  <T key="settings.rest">
    {#snippet all(text)}<button class="link" onclick={() => app.showAllSteps()}>{text}</button>{/snippet}
    {#snippet generate(text)}<button class="link" onclick={() => (app.step = 'generate')}>{text}</button>{/snippet}
  </T>
</p>
