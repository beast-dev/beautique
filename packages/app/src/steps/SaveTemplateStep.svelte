<script lang="ts">
  import { groupThousands, isPredictorList, listSettings, makeTemplate, templateRequirements, type AnalysisDocument, type SettingInfo } from '@beautique/core';
  import { t } from '../lib/i18n.svelte';
  import { app, registry, LONG_TABLE } from '../lib/state.svelte';
  import Info from '../lib/Info.svelte';

  const groups = $derived.by(() => {
    const byGroup = new Map<string, SettingInfo[]>();
    for (const setting of listSettings(app.doc, registry, t.translator)) {
      byGroup.set(setting.group, [...(byGroup.get(setting.group) ?? []), setting]);
    }
    return [...byGroup];
  });
  const asked = $derived(groups.flatMap(([, settings]) => settings).filter((s) => s.ask).length);
  const needs = $derived(templateRequirements(makeTemplate($state.snapshot(app.doc) as AnalysisDocument)));

  function ask(path: string, on: boolean): void {
    const template = (app.doc.template ??= { ask: [] });
    template.ask = on ? [...template.ask.filter((p) => p !== path), path] : template.ask.filter((p) => p !== path);
  }

  function describe(text: string): void {
    (app.doc.template ??= { ask: [] }).description = text;
  }

  /** A word of a command as a shell takes it: in single quotes when it has anything a shell would read. */
  const quote = (word: string): string => (/^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`);

  /** A setting's value as `--set` takes it: the names of taxon sets and timelines, not their ids. */
  function argument({ field, value }: SettingInfo): string {
    const given = value ?? ('default' in field ? field.default : undefined);
    if (field.type === 'taxonSetRef' || field.type === 'timelineRef') {
      const items = field.type === 'taxonSetRef' ? app.refs.taxonSets : app.refs.timelines;
      return (Array.isArray(given) ? given : given === undefined || given === null ? [] : [given]).map((id) => items.find((i) => i.id === id)?.name ?? String(id)).join(',');
    }
    return given === undefined || given === null ? '' : String(given);
  }

  /**
   * A command that uses the template as it would be saved now: the data it needs, and each setting it
   * asks for, with the value the setting has here to be changed for another.
   */
  const command = $derived.by(() => {
    const template = makeTemplate($state.snapshot(app.doc) as AnalysisDocument);
    const usesTable =
      template.data.dates.mode === 'column' || (template.traits ?? []).some((trait) => trait.sources.some((source) => source.kind === 'column'));
    const settings = groups.flatMap(([, list]) => list).filter((setting) => setting.ask);
    const lines = [
      'beautique generate',
      ...app.moduleFiles.filter((file) => file.modules.length > 0).map((file) => `--module ${quote(file.file)}`),
      `--template ${quote(`${app.fileStem}.template.json`)}`,
      `--data ${t('saveTemplate.command.sequences')}`,
      ...(usesTable ? [`--metadata ${t('saveTemplate.command.metadata')}`] : []),
      ...settings.map((setting) =>
        setting.path === 'name'
          ? `--name ${quote(argument(setting) || 'analysis')}`
          : setting.field.type === 'predictors'
            ? // predictors are read from a file, for the trait whose model takes them
              `--predictors ${quote(`${(template.traits ?? []).find((trait) => trait.model === setting.path.split('.')[1])?.name ?? ''}=`)}${t('saveTemplate.command.predictors')}`
            : `--set ${quote(`${setting.path}=${argument(setting)}`)}`,
      ),
      `--output ${quote(`${app.fileStem}.xml`)}`,
    ];
    return lines.join(' \\\n  ');
  });
  let copied = $state(false);
  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(command);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }

  /** A setting's value in words. */
  function show({ field, value }: SettingInfo): string {
    if (value === undefined || value === null || value === '') return '';
    if (field.type === 'choice') return field.choices.find((c) => c.value === value)?.label ?? String(value);
    if (field.type === 'boolean') return value ? t('saveTemplate.yes') : t('saveTemplate.no');
    if (field.type === 'predictors') return isPredictorList(value) ? value.map((predictor) => predictor.name).join(', ') : '';
    if (field.type === 'taxonSetRef' || field.type === 'timelineRef') {
      const items = field.type === 'taxonSetRef' ? app.refs.taxonSets : app.refs.timelines;
      return (Array.isArray(value) ? value : [value]).map((id) => items.find((i) => i.id === id)?.name ?? '?').join(', ');
    }
    if (field.type === 'integer' && field.grouped && typeof value === 'number') return groupThousands(value, t.translator.locale);
    return String(value);
  }
</script>

<section class="card">
  <Info corner about={t('saveTemplate.about')} text={t('saveTemplate.info')} />
  <div class="field">
    <label for="template-description">{t('saveTemplate.description')}</label>
    <Info about={t('saveTemplate.description.about')} text={t('saveTemplate.description.info')} />
    <textarea
      id="template-description"
      rows="3"
      value={app.template.description ?? ''}
      oninput={(e) => describe(e.currentTarget.value)}
    ></textarea>
  </div>
  {#if needs.length > 0}
    <p>{t('saveTemplate.expects')}</p>
    <ul class="plain">
      {#each needs as need, i (i)}<li>{t(need)}</li>{/each}
    </ul>
  {/if}
  <button class="primary" onclick={() => app.saveTemplate()}>{t('saveTemplate.download', { file: `${app.fileStem}.template.json` })}</button>
</section>

<section class="card">
  <h2>
    {t('saveTemplate.command')}
    <Info about={t('saveTemplate.command.about')} text={t('saveTemplate.command.info')} />
  </h2>
  <pre class="command">{command}</pre>
  <div class="control">
    <button onclick={copy}>{t(copied ? 'saveTemplate.command.copied' : 'saveTemplate.command.copy')}</button>
  </div>
</section>

<section class="card fill" class:long={groups.reduce((rows, [, settings]) => rows + 1 + settings.length, 0) > LONG_TABLE}>
  <h2>
    {t('saveTemplate.ask.title')} <span class="help">{t('saveTemplate.ask.ticked', { n: asked })}</span>
    <Info about={t('saveTemplate.ask.about')} text={t('saveTemplate.ask.info')} />
  </h2>
  <table>
    <thead><tr><th>{t('saveTemplate.ask')}</th><th>{t('saveTemplate.setting')}</th><th>{t('saveTemplate.value')}</th></tr></thead>
    <tbody>
      {#each groups as [group, settings] (group)}
        <tr class="group"><th colspan="3">{group}</th></tr>
        {#each settings as setting (setting.path)}
          <tr>
            <td>
              <input
                type="checkbox"
                aria-label={t('saveTemplate.ask.for', { setting: setting.field.label })}
                checked={setting.ask}
                onchange={(e) => ask(setting.path, e.currentTarget.checked)}
              />
            </td>
            <td>{setting.field.label}</td>
            <td>{show(setting)} {#if !setting.explicit}<span class="help">{t('saveTemplate.default')}</span>{/if}</td>
          </tr>
        {/each}
      {/each}
    </tbody>
  </table>
</section>
