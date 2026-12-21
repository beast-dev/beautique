<script lang="ts">
  import { localisedMcmcSchema, outputFileNames, safeFileStem, type OptionsSchema, type OptionValues } from '@beautique/core';
  import { literal } from '../lib/guide-entries.svelte';
  import Info from '../lib/Info.svelte';
  import { t } from '../lib/i18n.svelte';
  import SchemaForm from '../lib/SchemaForm.svelte';
  import { app } from '../lib/state.svelte';

  /** The settings that are drawn with the output files, and those of the checkpoints; the rest are of the chain. */
  const FILES = ['operatorAnalysis'];
  const CHECKPOINTS = ['checkpointFinal', 'checkpointRegularly', 'checkpointEvery'];
  /** Which operators are used is chosen with the operators, in their step. */
  const ELSEWHERE = ['operatorStrategy'];

  const schema = $derived(localisedMcmcSchema(t.translator));
  const only = (keys: string[]): OptionsSchema => Object.fromEntries(keys.map((key) => [key, schema[key]]));
  const files = $derived(only(FILES));
  const checkpoints = $derived(only(CHECKPOINTS));
  const chain = $derived(only(Object.keys(schema).filter((key) => ![...FILES, ...CHECKPOINTS, ...ELSEWHERE].includes(key))));

  /** What is being typed for the stem of the output file names, while it is. */
  let typing = $state<string | null>(null);

  /**
   * The stem of the output file names is made safe as a file name as it is typed: a space becomes an
   * underscore at once. With nothing typed, the stem follows the name of the analysis.
   */
  function typeStem(value: string): void {
    typing = value.replace(/[^\p{L}\p{N}._-]+/gu, '_');
    const stem = safeFileStem(typing);
    app.doc.fileStem = stem === '' ? undefined : stem;
  }

  /** Once typed, the stem is shown as it is used; one that the name of the analysis gives anyway is not kept. */
  function stemTyped(): void {
    typing = null;
    if (app.doc.fileStem === safeFileStem(app.doc.name)) app.doc.fileStem = undefined;
  }
</script>

<section class="card">
  <h2>{t('mcmc.analysis')}</h2>
  <div class="field">
    <label for="field-file-stem">{t('mcmc.stem.label')}</label>
    <Info about={t('mcmc.stem.label')} text={t('mcmc.stem.help', { files: outputFileNames(app.doc).map(literal) })} />
    <div class="control">
      <input id="field-file-stem" type="text" value={typing ?? app.fileStem} oninput={(e) => typeStem(e.currentTarget.value)} onblur={stemTyped} />
    </div>
  </div>
  <SchemaForm schema={files} values={app.doc.mcmc as OptionValues} prefix="mcmc-" />
</section>

<section class="card">
  <SchemaForm schema={chain} values={app.doc.mcmc as OptionValues} prefix="mcmc-" />
</section>

<section class="card">
  <h2>{t('mcmc.checkpoints')}</h2>
  <SchemaForm schema={checkpoints} values={app.doc.mcmc as OptionValues} prefix="mcmc-" />
</section>
