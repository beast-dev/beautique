<script lang="ts">
  import { numericTicks } from '@beautique/core';
  import { t } from './i18n.svelte';

  interface Props {
    /** The values of each taxon that has them. */
    points: { taxon: string; values: number[] }[];
    /**
     * What the values are: a place on the Earth (a latitude then a longitude), drawn on a map; a point on a
     * plane, drawn as it is; or values that change together, of which two at a time are drawn against each other.
     */
    kind: 'map' | 'plane' | 'values';
    /** The name of each value. */
    names: string[];
  }
  let { points, kind, names }: Props = $props();

  // The height is fixed and the width is that of the card. Everything is drawn in pixels, so the text and the
  // points are always the same size; only the outline of the land is scaled, to the degrees shown.
  const HEIGHT = 300;
  const LEFT = 52;
  const RIGHT = 12;
  const TOP = 10;
  const BOTTOM = 40;
  /** The fewest degrees a map shows across and up: a single place is shown with the land around it. */
  const LEAST_DEGREES = 12;
  /** The most names of taxa given for a point. */
  const NAMED = 5;

  let measured = $state(0);
  const width = $derived(Math.max(280, measured || 560));
  const plotWidth = $derived(width - LEFT - RIGHT);
  const plotHeight = HEIGHT - TOP - BOTTOM;

  const dimension = $derived(points.reduce((most, point) => Math.max(most, point.values.length), 0));
  /** The values drawn across and up, by their place among the values: for a map, the longitude and the latitude. */
  let across = $state(0);
  let up = $state(1);
  const ax = $derived(kind === 'map' ? 1 : Math.min(across, dimension - 1));
  const ay = $derived(kind === 'map' ? 0 : dimension > 1 ? Math.min(up, dimension - 1) : -1);

  /** The points, with the taxa that are at each: many taxa often share a place. */
  const groups = $derived.by(() => {
    const at = new Map<string, { x: number; y: number; taxa: string[] }>();
    for (const point of points) {
      const x = point.values[ax];
      const y = ay < 0 ? 0 : point.values[ay];
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const key = `${x} ${y}`;
      let group = at.get(key);
      if (!group) at.set(key, (group = { x, y, taxa: [] }));
      group.taxa.push(point.taxon);
    }
    return [...at.values()];
  });

  /** The values from lowest to highest with a little room either side, and at least so wide. */
  function extent(values: number[], least: number): [number, number] {
    if (values.length === 0) return [-least / 2, least / 2];
    let low = Math.min(...values);
    let high = Math.max(...values);
    const room = (high - low) * 0.08;
    low -= room;
    high += room;
    if (high - low < least) {
      const middle = (low + high) / 2;
      [low, high] = [middle - least / 2, middle + least / 2];
    }
    return [low, high];
  }
  /** A window of a given size around a middle, moved to lie within the bounds if it fits in them. */
  function within(middle: number, size: number, bound: number): [number, number] {
    if (size >= 2 * bound) return [-size / 2, size / 2];
    const low = Math.min(Math.max(middle - size / 2, -bound), bound - size);
    return [low, low + size];
  }

  /** What is shown: the lowest and highest value across and up. A map has as many degrees to a pixel either way. */
  const box = $derived.by(() => {
    const xs = groups.map((g) => g.x);
    const ys = groups.map((g) => g.y);
    if (kind === 'map') {
      const [x0, x1] = extent(xs, LEAST_DEGREES);
      const [y0, y1] = extent(ys, LEAST_DEGREES);
      const perPixel = Math.max((x1 - x0) / plotWidth, (y1 - y0) / plotHeight);
      return { x: within((x0 + x1) / 2, perPixel * plotWidth, 180), y: within((y0 + y1) / 2, perPixel * plotHeight, 90) };
    }
    // values that are all the same are shown with a little room around them
    const least = (values: number[]): number => (values.every((v) => v === values[0]) ? Math.abs(values[0] ?? 0) * 0.1 || 1 : 0);
    return {
      x: extent(xs, least(xs)),
      y: ay < 0 ? ([-1, 1] as [number, number]) : extent(ys, least(ys)),
    };
  });
  const x = (value: number): number => LEFT + ((value - box.x[0]) / (box.x[1] - box.x[0])) * plotWidth;
  const y = (value: number): number => TOP + ((box.y[1] - value) / (box.y[1] - box.y[0])) * plotHeight;

  const xTicks = $derived(numericTicks(box.x[0], box.x[1], Math.max(2, Math.floor(plotWidth / 70))).filter((tick) => tick.value >= box.x[0] && tick.value <= box.x[1]));
  const yTicks = $derived(
    ay < 0 ? [] : numericTicks(box.y[0], box.y[1], Math.max(2, Math.floor(plotHeight / 45))).filter((tick) => tick.value >= box.y[0] && tick.value <= box.y[1]),
  );
  const minus = (text: string): string => text.replace('-', '−');

  /** The outline of the world, loaded when a map is first drawn: it is large, and only maps need it. */
  let world = $state<{ LAND: string; BORDERS: string } | null>(null);
  $effect(() => {
    if (kind === 'map' && !world) void import('./world').then((module) => (world = module));
  });
  /** The outline is in degrees, x the longitude and y the latitude upside down; this puts it in pixels. */
  const degrees = $derived.by(() => {
    const perPixel = (box.x[1] - box.x[0]) / plotWidth;
    return `translate(${LEFT - box.x[0] / perPixel} ${TOP + box.y[1] / perPixel}) scale(${1 / perPixel})`;
  });

  const radius = (taxa: number): number => Math.min(3.5 + 1.5 * Math.sqrt(taxa - 1), 12);
  const described = (taxa: string[]): string =>
    t('traits.plot.point', { n: taxa.length, taxa: taxa.slice(0, NAMED).join(', '), more: Math.max(0, taxa.length - NAMED) });

  const label = $derived(
    kind === 'map'
      ? t('traits.plot.map', { n: points.length })
      : ay < 0
        ? t('traits.plot.line', { n: points.length, x: names[ax] ?? '' })
        : t('traits.plot.scatter', { n: points.length, x: names[ax] ?? '', y: names[ay] ?? '' }),
  );
</script>

<div class="trait-plot" class:map={kind === 'map'}>
  {#if kind === 'values' && dimension > 2}
    <div class="axes">
      <span>
        <label for="trait-plot-across">{t('traits.plot.across')}</label>
        <select id="trait-plot-across" bind:value={across}>
          {#each names as name, i (i)}<option value={i}>{name}</option>{/each}
        </select>
      </span>
      <span>
        <label for="trait-plot-up">{t('traits.plot.up')}</label>
        <select id="trait-plot-up" bind:value={up}>
          {#each names as name, i (i)}<option value={i}>{name}</option>{/each}
        </select>
      </span>
    </div>
  {/if}
  <div class="chart" bind:clientWidth={measured}>
    <svg {width} height={HEIGHT} role="img" aria-label={label}>
      <clipPath id="trait-plot-area"><rect x={LEFT} y={TOP} width={plotWidth} height={plotHeight} /></clipPath>
      <rect class="area" x={LEFT} y={TOP} width={plotWidth} height={plotHeight} />
      <g clip-path="url(#trait-plot-area)">
        {#if kind === 'map' && world}
          <g transform={degrees}>
            <path class="land" d={world.LAND} />
            <path class="borders" d={world.BORDERS} vector-effect="non-scaling-stroke" />
          </g>
        {/if}
        {#each xTicks as tick (tick.value)}<line class="grid" x1={x(tick.value)} x2={x(tick.value)} y1={TOP} y2={TOP + plotHeight} />{/each}
        {#each yTicks as tick (tick.value)}<line class="grid" x1={LEFT} x2={LEFT + plotWidth} y1={y(tick.value)} y2={y(tick.value)} />{/each}
        {#each groups as group (`${group.x} ${group.y}`)}
          <circle class="point" cx={x(group.x)} cy={y(group.y)} r={radius(group.taxa.length)}><title>{described(group.taxa)}</title></circle>
        {/each}
      </g>
      <rect class="frame" x={LEFT} y={TOP} width={plotWidth} height={plotHeight} />
      {#each xTicks as tick (tick.value)}
        <text class="tick" x={x(tick.value)} y={TOP + plotHeight + 14} text-anchor="middle">{minus(tick.label)}</text>
      {/each}
      {#each yTicks as tick (tick.value)}
        <text class="tick" x={LEFT - 5} y={y(tick.value) + 4} text-anchor="end">{minus(tick.label)}</text>
      {/each}
      <text class="name" x={LEFT + plotWidth / 2} y={HEIGHT - 6} text-anchor="middle">{names[ax] ?? ''}</text>
      {#if ay >= 0}
        <text class="name" transform={`translate(13 ${TOP + plotHeight / 2}) rotate(-90)`} text-anchor="middle">{names[ay] ?? ''}</text>
      {/if}
    </svg>
  </div>
</div>
