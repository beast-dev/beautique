<script lang="ts">
  /**
   * The GLM designer: the control for an option of type `predictors`. A table of the predictors of the rates
   * between the states of a discrete trait, each of which can be renamed, left out, used as its logarithm,
   * standardized and, when it is a value for each state, used for the origin or the destination. Predictors
   * are added from files.
   */
  import {
    addPredictors,
    errorText,
    isPredictorList,
    parsePredictors,
    resolvePredictors,
    resolveTrait,
    usedValues,
    type FieldSchema,
    type Predictor,
  } from '@beautique/core';
  import ErrorMessage from './ErrorMessage.svelte';
  import { t } from './i18n.svelte';
  import Info from './Info.svelte';
  import { app, type FileError } from './state.svelte';

  interface Props {
    name: string;
    field: FieldSchema;
    value: unknown;
    onchange: (value: unknown) => void;
    /** The id of the model instance whose option this is: the model of the trait the predictors are for. */
    owner?: string;
    /** The field is an option of a model: its entries in the Guide come under the model's. */
    sub?: boolean;
  }
  let { name, field, value, onchange, owner, sub = false }: Props = $props();

  const list = $derived(isPredictorList(value) ? value : []);
  const trait = $derived(app.traits.find((candidate) => candidate.model === owner));
  /** The states of the trait, once its values can be read. */
  const states = $derived.by(() => {
    if (!trait) return [];
    const resolved = resolveTrait($state.snapshot(trait), app.document.data, app.preview.taxa);
    return resolved.problems.length === 0 ? resolved.states : [];
  });
  const resolved = $derived(resolvePredictors($state.snapshot(list), states));
  const problemsOf = (index: number) => (states.length < 2 ? [] : resolved.problems.filter((problem) => problem.predictor === index));
  let error = $state<FileError | null>(null);

  function update(index: number, patch: Partial<Predictor>): void {
    onchange(list.map((predictor, i) => (i === index ? { ...predictor, ...patch } : predictor)));
  }

  function remove(index: number): void {
    const next = list.filter((_, i) => i !== index);
    onchange(next.length > 0 ? next : undefined);
  }

  /** Read the predictors in the files and add them. A file that cannot be read is reported, and does not stop the others. */
  async function add(input: HTMLInputElement): Promise<void> {
    error = null;
    // copied and read at once: the list is emptied when the input is reset
    const files = [...(input.files ?? [])];
    const contents = await Promise.all(files.map((file) => file.text().catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))))));
    input.value = '';
    let next: Predictor[] = $state.snapshot(list);
    files.forEach((file, i) => {
      try {
        const content = contents[i];
        if (content instanceof Error) throw content;
        next = addPredictors(next, parsePredictors(content, file.name));
      } catch (e) {
        error ??= { text: errorText(e) };
      }
    });
    if (next.length > list.length) onchange(next);
  }

  /** A number in a few figures, for the range of a predictor. */
  const short = (n: number): string => String(Number(n.toPrecision(4)));

  /** The lowest and the highest of the values of a predictor that are used. */
  function range(predictor: Predictor): string {
    const values = usedValues(predictor);
    if (values.length === 0) return '';
    // not Math.min(...values): a matrix for many states has more values than a call takes arguments
    const [min, max] = values.reduce(([low, high], v) => [Math.min(low, v), Math.max(high, v)], [Infinity, -Infinity]);
    return t('predictors.values.range', { min: short(min), max: short(max) });
  }
</script>

<div class="field predictors">
  <span class="label" id={`field-${name}`}>{field.label}</span>{#if field.help || field.guide}<Info about={field.label} title={field.label} text={field.help} guide={field.guide} {sub} />{/if}
  {#if list.length > 0}
    <div class="table-scroll">
      <table aria-labelledby={`field-${name}`}>
        <thead>
          <tr>
            <th title={t('predictors.include.help')}>{t('predictors.include')}</th>
            <th>{t('predictors.name')}</th>
            <th>{t('predictors.values')}</th>
            <th title={t('predictors.log.help')}>{t('predictors.log')}</th>
            <th title={t('predictors.standardize.help')}>{t('predictors.standardize')}</th>
            <th title={t('predictors.origin.help')}>{t('predictors.origin')}</th>
            <th title={t('predictors.destination.help')}>{t('predictors.destination')}</th>
            <th class="action"></th>
          </tr>
        </thead>
        <tbody>
          {#each list as predictor, i (i)}
            {@const label = predictor.name || t('predictors.unnamed', { n: i + 1 })}
            <tr class:off={!predictor.included} class:invalid={problemsOf(i).length > 0}>
              <td>
                <input
                  type="checkbox"
                  checked={predictor.included}
                  aria-label={t('predictors.include.of', { name: label })}
                  onchange={(e) => update(i, { included: e.currentTarget.checked })}
                />
              </td>
              <td>
                <input
                  type="text"
                  class="mono"
                  value={predictor.name}
                  aria-label={t('predictors.name.of', { n: i + 1 })}
                  aria-invalid={problemsOf(i).length > 0}
                  oninput={(e) => update(i, { name: e.currentTarget.value })}
                />
              </td>
              <td class="values" title={predictor.source ? t('predictors.source', { file: predictor.source }) : undefined}>
                {predictor.kind === 'matrix' ? t('predictors.values.matrix') : t('predictors.values.vector')}
                <span class="help">{range(predictor)}</span>
              </td>
              <td>
                <input
                  type="checkbox"
                  checked={predictor.log}
                  aria-label={t('predictors.log.of', { name: label })}
                  onchange={(e) => update(i, { log: e.currentTarget.checked })}
                />
              </td>
              <td>
                <input
                  type="checkbox"
                  checked={predictor.standardize}
                  aria-label={t('predictors.standardize.of', { name: label })}
                  onchange={(e) => update(i, { standardize: e.currentTarget.checked })}
                />
              </td>
              {#if predictor.kind === 'vector'}
                <td>
                  <input
                    type="checkbox"
                    checked={predictor.origin !== false}
                    aria-label={t('predictors.origin.of', { name: label })}
                    onchange={(e) => update(i, { origin: e.currentTarget.checked })}
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={predictor.destination !== false}
                    aria-label={t('predictors.destination.of', { name: label })}
                    onchange={(e) => update(i, { destination: e.currentTarget.checked })}
                  />
                </td>
              {:else}
                <td></td>
                <td></td>
              {/if}
              <td class="action">
                <button type="button" onclick={() => remove(i)} aria-label={t('predictors.remove.of', { name: label })}>{t('common.remove')}</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if states.length >= 2}
      {#if resolved.problems.length > 0}
        <ul class="issues">
          {#each resolved.problems as problem, i (i)}<li class="error">{t(problem.text)}</li>{/each}
        </ul>
      {/if}
      <p class="help">
        {t('predictors.summary', { columns: resolved.columns.length, rates: states.length * (states.length - 1), states: states.length })}
      </p>
    {/if}
  {:else}
    <p class="help">{t('predictors.none')}</p>
  {/if}
  <p>
    <label class="button">
      <input
        type="file"
        multiple
        accept=".txt,.tab,.tsv,.csv,.dat,.dist,.phy,text/plain,text/csv,text/tab-separated-values"
        onchange={(e) => void add(e.currentTarget)}
      />
      {t('predictors.add')}
    </label>
    <Info about={t('predictors.add')} title={t('predictors.formats.title')} text={t('predictors.formats')} {sub} />
  </p>
  <ErrorMessage message={error} ondismiss={() => (error = null)} />
</div>
