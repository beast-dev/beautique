<script lang="ts">
  import { localiseModule, slotLabel } from '@beautique/core';
  import { builtinTemplates, templateDescription, templateTitle, type BuiltinTemplate } from '@beautique/modules';
  import { t } from '../lib/i18n.svelte';
  import { app, registry } from '../lib/state.svelte';
  import ErrorMessage from '../lib/ErrorMessage.svelte';
  import Info from '../lib/Info.svelte';

  function choose(template: BuiltinTemplate): void {
    app.useTemplate(template.make(), template.id);
  }

  function openFile(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    if (input.files?.length) void app.importFiles(input.files);
    input.value = '';
  }

  function loadModules(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    if (input.files?.length) void app.loadModules(input.files);
    input.value = '';
  }

  /** The name of a loaded module, in the language in use. */
  function labelOf(id: string): string {
    const module = registry.get(id);
    return module ? localiseModule(module, t.translator).label : id;
  }
</script>

<section class="card">
  <Info corner about={t('start.about')}>{t('start.info')}</Info>
  <p>
    {t('start.choose')}
    {#if app.alignments.length > 0}{t('start.dataKept')}{/if}
  </p>
  <ul class="templates">
    {#each builtinTemplates as template (template.id)}
      <li>
        <button aria-pressed={app.guided && app.templateId === template.id} onclick={() => choose(template)}>
          <strong>{t(templateTitle(template))}</strong>
          <span>{t(templateDescription(template))}</span>
        </button>
      </li>
    {/each}
  </ul>
  <ErrorMessage message={app.importError} ondismiss={() => (app.importError = null)} />
  <div class="control">
    <label class="button">
      {t('start.openFile')}
      <input type="file" accept=".json,application/json" onchange={openFile} />
    </label>
    <button onclick={() => app.useTemplate(builtinTemplates[0].make(), null, false)}>{t('start.stepByStep')}</button>
  </div>
</section>

<section class="card">
  <h2>
    {t('start.modules')}
    <Info about={t('start.modules.about')}>{t('start.modules.info')}</Info>
  </h2>
  <div class="control">
    <label class="button">
      {t('start.modules.load')}
      <input type="file" accept=".js,.mjs,text/javascript" multiple onchange={loadModules} />
    </label>
  </div>
  <p class="help">{t('start.modules.trust')}</p>
  <ErrorMessage message={app.moduleError} ondismiss={() => (app.moduleError = null)} />
  {#if app.moduleFiles.length > 0}
    <table>
      <thead><tr><th>{t('start.modules.module')}</th><th>{t('start.modules.kind')}</th><th>{t('start.modules.file')}</th></tr></thead>
      <tbody>
        {#each app.moduleFiles as loaded (loaded.file)}
          {#each loaded.modules as module (module.id)}
            <tr><td>{labelOf(module.id)} <span class="help mono">{module.id}</span></td><td>{t(slotLabel(module.slot))}</td><td>{loaded.file}</td></tr>
          {/each}
          {#if loaded.modules.length === 0 && loaded.languages.length > 0}
            <tr><td colspan="2">{t('start.modules.translations', { languages: loaded.languages.join(', ') })}</td><td>{loaded.file}</td></tr>
          {/if}
        {/each}
      </tbody>
    </table>
  {/if}
</section>
