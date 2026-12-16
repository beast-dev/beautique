<script lang="ts">
  import NumberInput from '../lib/NumberInput.svelte';
  import {
    defaultPrior,
    PRIOR_TYPES,
    priorParam,
    type PriorSpec,
    type PriorType,
    type ResolvedParameter,
  } from '@beautique/core';
  import { app } from '../lib/state.svelte';
  import Info from '../lib/Info.svelte';

  const parameters = $derived(app.preview.parameters.filter((p) => p.decl.prior));
  const issues = $derived(app.preview.issues.filter((i) => i.path?.startsWith('parameters.')));

  function setType(p: ResolvedParameter, type: PriorType): void {
    app.overrideParameter(p.key, { prior: type === p.decl.prior?.type ? undefined : defaultPrior(type) });
  }

  function setParam(p: ResolvedParameter, name: string, value: number | undefined): void {
    const prior = { ...(p.prior as PriorSpec), [name]: value ?? Number.NaN } as PriorSpec;
    app.overrideParameter(p.key, { prior });
  }


  function reset(p: ResolvedParameter): void {
    app.overrideParameter(p.key, { prior: undefined, value: undefined });
  }
</script>

<section class="card wide fill">
  <Info corner about="priors">Each model sets a default prior for its parameters. Changes made here are kept if the model is repartitioned.</Info>
  <table>
    <thead>
      <tr><th>Parameter</th><th>Prior</th><th>Prior parameters</th><th>Initial value</th><th></th></tr>
    </thead>
    <tbody>
      {#each parameters as p (p.key)}
        {@const prior = p.prior as PriorSpec}
        {@const problems = issues.filter((i) => i.path === `parameters.${p.key}`)}
        <tr class:changed={app.doc.parameters[p.key] !== undefined}>
          <td class="nowrap">
            <span class="mono">{p.id}</span>
            {#if p.decl.description}<Info about={p.id}>{p.decl.description}</Info>{/if}
            {#each problems as issue (issue.message)}<span class="message block">{issue.message}</span>{/each}
          </td>
          <td>
            <select aria-label={`Prior for ${p.id}`} value={prior.type} onchange={(e) => setType(p, e.currentTarget.value as PriorType)}>
              {#each Object.entries(PRIOR_TYPES) as [type, info] (type)}
                <option value={type}>{info.label}</option>
              {/each}
            </select>
          </td>
          <td>
            <div class="control">
              {#each PRIOR_TYPES[prior.type].params as param (param.name)}
                <label class="inline">
                  {param.name}
                  <NumberInput
                    class="short"
                    aria-label={`${param.name} of the prior for ${p.id}`}
                    value={priorParam(prior, param.name)}
                    onchange={(value) => setParam(p, param.name, value)}
                  />
                </label>
              {/each}
            </div>
          </td>
          <td>
            {#if typeof p.value === 'number'}
              <NumberInput
                class="short"
                aria-label={`Initial value of ${p.id}`}
                value={p.value}
                onchange={(value) => app.overrideParameter(p.key, { value })}
              />
            {:else if Array.isArray(p.value)}
              <span class="mono">{p.value.join(' ')}</span>
            {/if}
          </td>
          <td>
            {#if app.doc.parameters[p.key] !== undefined}
              <button class="link" onclick={() => reset(p)}>Reset</button>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</section>
