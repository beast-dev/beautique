<script lang="ts" module>
  /** A number to four significant figures, always with a decimal point. */
  export function formatNumber(x: number): string {
    if (!Number.isFinite(x)) return Number.isNaN(x) ? '' : x > 0 ? '∞' : '−∞';
    return String(Number(x.toPrecision(4))).replace('-', '−');
  }
</script>

<script lang="ts">
  import { numericTicks, type PriorSummary } from '@beautique/core';
  import { t } from './i18n.svelte';

  interface Props {
    summary: PriorSummary;
    /** What the picture is of, for those who cannot see it: the prior, described. */
    label: string;
  }
  let { summary, label }: Props = $props();

  /**
   * A median or quantile. Of a distribution that starts at zero, one that is smaller than 1e-100, or too
   * small to be a number at all (which comes as zero), is said to be only that: it is not zero, and its
   * figures would say nothing more.
   */
  const SMALL = 1e-100;
  function formatQuantile(x: number): string {
    return summary.distribution.lower === 0 && x >= 0 && x < SMALL ? '< 1e−100' : formatNumber(x);
  }

  // The height is fixed and the width is that of the room beside the list. Everything is drawn in
  // pixels and nothing is scaled, so the text is always the same size.
  const HEIGHT = 190;
  const LEFT = 14;
  const RIGHT = 14;
  /** Room at the top for the names of the lines. */
  const TOP = 20;
  const AXIS = HEIGHT - 26;
  const SAMPLES = 240;

  let measured = $state(0);
  const width = $derived(Math.max(260, measured || 520));
  const plot = $derived(width - LEFT - RIGHT);

  const d = $derived(summary.distribution);
  const x0 = $derived(summary.range[0]);
  const x1 = $derived(summary.range[1]);
  const x = (value: number): number => LEFT + ((value - x0) / (x1 - x0)) * plot;

  /** Where the curve is drawn: the part of the axis that the distribution covers. */
  const from = $derived(Math.max(x0, d.lower));
  const to = $derived(Math.min(x1, d.upper));
  const samples = $derived(
    Array.from({ length: SAMPLES + 1 }, (_, i) => {
      const value = from + ((to - from) * i) / SAMPLES;
      return { value, density: d.pdf(value) };
    }),
  );

  /**
   * The top of the picture. A density that climbs without limit at a bound (a gamma with a shape
   * below one) is cut off at three times its height in the middle half of the distribution.
   */
  const top = $derived.by(() => {
    const [low, high] = [d.quantile(0.25), d.quantile(0.75)];
    let all = 0;
    let middle = 0;
    for (const s of samples) {
      if (!Number.isFinite(s.density)) continue;
      all = Math.max(all, s.density);
      if (s.value >= low && s.value <= high) middle = Math.max(middle, s.density);
    }
    middle = Math.max(middle, d.pdf(low), d.pdf(high));
    return (Math.min(all, 3 * middle) || all || 1) * 1.06;
  });
  const y = (density: number): number => AXIS - (Math.min(density, top * 1.5) / top) * (AXIS - TOP);

  /** The area under the curve between two values, as a path closed along the axis. */
  function area(a: number, b: number): string {
    const points = [{ value: a, density: d.pdf(a) }, ...samples.filter((s) => s.value > a && s.value < b), { value: b, density: d.pdf(b) }];
    const curve = points.map((p) => `L${x(p.value).toFixed(1)} ${y(p.density).toFixed(1)}`).join('');
    return `M${x(a).toFixed(1)} ${AXIS}${curve}L${x(b).toFixed(1)} ${AXIS}Z`;
  }
  /** The curve: up from the axis at a bound where the density starts above zero, and back down at the other. */
  const curve = $derived.by(() => {
    const line = samples.map((s) => `L${x(s.value).toFixed(1)} ${y(s.density).toFixed(1)}`).join('');
    return `M${x0 > d.lower ? `${x(from).toFixed(1)} ${y(samples[0].density).toFixed(1)}` : `${x(from).toFixed(1)} ${AXIS}`}${line}${x1 < d.upper ? '' : `L${x(to).toFixed(1)} ${AXIS}`}`;
  });

  const low = $derived(summary.quantiles[0].value);
  const high = $derived(summary.quantiles[summary.quantiles.length - 1].value);
  const visible = (value: number): boolean => value >= x0 && value <= x1;

  /** The names of the two lines go either side of them, so that they do not meet when the lines are close. */
  const meanLeft = $derived(summary.mean < summary.median);

  const ticks = $derived(numericTicks(x0, x1, Math.max(2, Math.floor(plot / 64))));

  /** The value under the pointer, when it is over the picture. */
  let pointed = $state<number | undefined>(undefined);
  function point(event: PointerEvent): void {
    const box = (event.currentTarget as SVGElement).getBoundingClientRect();
    const value = x0 + ((event.clientX - box.left - LEFT) / plot) * (x1 - x0);
    pointed = Math.min(x1, Math.max(x0, value));
  }
  const percent = (p: number): string => String(Number((p * 100).toFixed(1)));
</script>

<div class="prior-density">
  <div class="prior-chart" bind:clientWidth={measured}>
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <svg {width} height={HEIGHT} role="img" aria-label={label} onpointermove={point} onpointerleave={() => (pointed = undefined)}>
      <clipPath id="prior-plot"><rect x={LEFT} y={TOP - 4} width={plot} height={AXIS - TOP + 4} /></clipPath>
      <g clip-path="url(#prior-plot)">
        <path class="all" d={area(from, to)} />
        <path class="interval" d={area(Math.max(from, low), Math.min(to, high))} />
        <path class="curve" d={curve} />
        {#if visible(summary.median)}
          <line class="median" x1={x(summary.median)} x2={x(summary.median)} y1={AXIS} y2={y(d.pdf(summary.median))} />
        {/if}
        {#if visible(summary.mean)}
          <line class="mean" x1={x(summary.mean)} x2={x(summary.mean)} y1={AXIS} y2={y(d.pdf(summary.mean))} />
        {/if}
        {#if pointed !== undefined}
          <line class="pointer" x1={x(pointed)} x2={x(pointed)} y1={TOP - 4} y2={AXIS} />
          <circle class="pointer" cx={x(pointed)} cy={y(d.pdf(pointed))} r="4" />
        {/if}
      </g>
      {#if visible(summary.median)}
        <text class="name" x={x(summary.median) + (meanLeft ? 4 : -4)} y={TOP - 8} text-anchor={meanLeft ? 'start' : 'end'}>{t('priors.stat.median')}</text>
        <line class="median" x1={x(summary.median)} x2={x(summary.median)} y1={TOP - 4} y2={TOP - 18} />
      {/if}
      {#if visible(summary.mean)}
        <text class="name" x={x(summary.mean) + (meanLeft ? -4 : 4)} y={TOP - 8} text-anchor={meanLeft ? 'end' : 'start'}>{t('priors.stat.mean')}</text>
        <line class="mean" x1={x(summary.mean)} x2={x(summary.mean)} y1={TOP - 4} y2={TOP - 18} />
      {/if}
      <line class="axis" x1={LEFT} x2={LEFT + plot} y1={AXIS} y2={AXIS} />
      {#each ticks as tick (tick.value)}
        <line class="axis" x1={x(tick.value)} x2={x(tick.value)} y1={AXIS} y2={AXIS + 4} />
        <text class="tick" x={x(tick.value)} y={AXIS + 16} text-anchor="middle">{tick.label.replace('-', '−')}</text>
      {/each}
    </svg>
    <p class="help readout" aria-hidden="true">
      {#if pointed !== undefined}
        {t('priors.chart.readout', { value: formatNumber(pointed), density: formatNumber(d.pdf(pointed)), percent: percent(d.cdf(pointed)) })}
      {:else}
        <span class="key interval"></span>{t('priors.chart.interval')}
      {/if}
    </p>
  </div>
  <dl class="prior-stats">
    <dt><span class="key mean"></span>{t('priors.stat.mean')}</dt>
    <dd>{formatNumber(summary.mean)}</dd>
    <dt><span class="key median"></span>{t('priors.stat.median')}</dt>
    <dd>{formatQuantile(summary.median)}</dd>
    {#each summary.quantiles as quantile (quantile.p)}
      {#if quantile.p !== 0.5}
        <dt>{t('priors.stat.quantile', { percent: percent(quantile.p) })}</dt>
        <dd>{formatQuantile(quantile.value)}</dd>
      {/if}
    {/each}
  </dl>
</div>
