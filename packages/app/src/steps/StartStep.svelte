<script lang="ts">
  import {
    BLOCK_CATEGORIES,
    blockCategories,
    blockConflicts,
    blockDescription,
    blockTitle,
    localisedNameField,
    localiseModule,
    slotLabel,
    type BlockDefinition,
  } from '@beautique/core';
  import { builtinTemplates } from '@beautique/modules';
  import { t } from '../lib/i18n.svelte';
  import { app, registry } from '../lib/state.svelte';
  import ErrorMessage from '../lib/ErrorMessage.svelte';
  import ImportReport from '../lib/ImportReport.svelte';
  import Field from '../lib/Field.svelte';
  import Info from '../lib/Info.svelte';
  import T from '../lib/T.svelte';

  let dragging = $state(false);

  /** The blocks: those built in, and those of the module files that have been loaded since. */
  const blocks = $derived(registry.blocks);
  const categories = $derived(blockCategories(blocks));
  /** The heading of a category: one of the app's own, or the name a module gave its own. */
  const categoryTitle = (category: string): string =>
    (BLOCK_CATEGORIES as readonly string[]).includes(category) ? t(`start.blocks.category.${category as (typeof BLOCK_CATEGORIES)[number]}`) : category;
  /** The titles of the blocks in the analysis that a block cannot be used with. */
  const conflictsOf = (block: BlockDefinition): string[] => blockConflicts(block, blocks, app.doc).map((other) => t(blockTitle(other)));

  function openFile(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    if (input.files?.length) void app.importFiles(input.files);
    input.value = '';
  }

  function drop(event: DragEvent): void {
    event.preventDefault();
    dragging = false;
    if (event.dataTransfer?.files.length) void app.importFiles(event.dataTransfer.files);
  }

  /** Free text that is optional: nothing typed is nothing kept. */
  const typed = (event: Event): string | undefined => (event.currentTarget as HTMLInputElement | HTMLTextAreaElement).value || undefined;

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

<!-- where a saved project is opened, or a BEAST file loaded: above the cards -->
<label
  class="dropzone standalone"
  class:dragging
  ondragover={(e) => {
    e.preventDefault();
    dragging = true;
  }}
  ondragleave={() => (dragging = false)}
  ondrop={drop}
>
  <input type="file" accept=".json,.xml,application/json,application/xml,text/xml" onchange={openFile} />
  <T key="start.drop" />
  <span class="help">{t('start.drop.help')}</span>
</label>
<ErrorMessage message={app.importError} ondismiss={() => (app.importError = null)} />
{#if app.importReport}
  <ImportReport report={app.importReport} ondismiss={() => (app.importReport = null)} />
{/if}

<section class="card">
  <h2>{t('start.project')}</h2>
  <Field
    name="name"
    field={{ ...localisedNameField(t.translator), help: t('start.name.help', { stem: app.fileStem }) }}
    value={app.doc.name}
    onchange={(v) => (app.doc.name = String(v ?? ''))}
  />
  <div class="field">
    <label for="project-authors">{t('start.project.authors')}</label>
    <Info about={t('start.project.authors.about')} text={t('start.project.authors.info')} />
    <div class="control">
      <input id="project-authors" type="text" value={app.doc.authors ?? ''} oninput={(e) => (app.doc.authors = typed(e))} />
    </div>
  </div>
  <div class="field">
    <label for="project-description">{t('start.project.description')}</label>
    <Info about={t('start.project.description.about')} text={t('start.project.description.info')} />
    <div class="control">
      <textarea id="project-description" rows="3" value={app.doc.description ?? ''} oninput={(e) => (app.doc.description = typed(e))}></textarea>
    </div>
  </div>
  <p class="help">{t('start.project.optional')}</p>
</section>

<section class="card">
  <h2>{t('start.blocks')}</h2>
  <Info corner about={t('start.blocks.about')} text={t('start.blocks.info')} />
  <p>{t('start.blocks.intro')}</p>
  {#each categories as category (category)}
    <h3>{categoryTitle(category)}</h3>
    <ul class="templates">
      {#each blocks.filter((block) => block.category === category) as block (block.id)}
        {@const on = block.isOn(app.doc)}
        {@const conflicts = on ? [] : conflictsOf(block)}
        <li>
          <button
            aria-pressed={on}
            disabled={conflicts.length > 0}
            title={conflicts.length > 0 ? t('start.blocks.conflict', { blocks: conflicts.join(', ') }) : undefined}
            onclick={() => app.toggleBlock(block)}
          >
            <strong>{t(blockTitle(block))}</strong>
            <span>{t(blockDescription(block))}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/each}
</section>

{#if app.templated}
  <!-- a template that was opened from a file: what it is, and the way back to a design of one's own -->
  <section class="card">
    <h2>
      {t('start.template')}
      <Info about={t('start.template.about')} text={t('start.template.info')} />
    </h2>
    <p>{app.template.description ?? t('start.template.inUse')}</p>
    <div class="control">
      <button onclick={() => app.useTemplate(builtinTemplates[0].make(), null, false)}>{t('start.template.remove')}</button>
    </div>
  </section>
{/if}

<section class="card">
  <h2>
    {t('start.modules')}
    <Info about={t('start.modules.about')} text={t('start.modules.info')} />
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
          {#each loaded.blocks as id (id)}
            {@const block = blocks.find((b) => b.id === id)}
            <tr><td>{block ? t(blockTitle(block)) : id} <span class="help mono">{id}</span></td><td>{t('start.modules.block')}</td><td>{loaded.file}</td></tr>
          {/each}
          {#if loaded.modules.length === 0 && loaded.blocks.length === 0 && loaded.languages.length > 0}
            <tr><td colspan="2">{t('start.modules.translations', { languages: loaded.languages.join(', ') })}</td><td>{loaded.file}</td></tr>
          {/if}
        {/each}
      </tbody>
    </table>
  {/if}
</section>
