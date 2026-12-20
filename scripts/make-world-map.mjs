#!/usr/bin/env node
/**
 * Makes packages/app/src/lib/world.ts, the outline of the land and the borders between countries that the
 * Traits step draws a map of places with, from a TopoJSON file of Natural Earth's 1:110m countries (the
 * countries-110m.json of world-atlas, which has a "countries" and a "land" object). Natural Earth is in the
 * public domain.
 *
 *     node scripts/make-world-map.mjs path/to/countries-110m.json
 *
 * The paths are in degrees, x the longitude and y the latitude upside down (an equirectangular projection,
 * with north up), to a tenth of a degree, which is finer than the outline itself.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [input] = process.argv.slice(2);
if (!input) {
  console.error('usage: node scripts/make-world-map.mjs countries-110m.json');
  process.exit(1);
}
const topology = JSON.parse(readFileSync(input, 'utf8'));
const { scale, translate } = topology.transform;

/** Each arc as points in degrees: they are stored as whole-number steps from the point before. */
const arcs = topology.arcs.map((arc) => {
  let x = 0;
  let y = 0;
  return arc.map(([dx, dy]) => {
    x += dx;
    y += dy;
    return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
  });
});
/** An arc by its index, backwards for a negative one (~i is the arc i reversed). */
const arc = (i) => (i < 0 ? [...arcs[~i]].reverse() : arcs[i]);

const round = (v) => String(Math.round(v * 10) / 10);
const point = ([lon, lat]) => `${round(lon)} ${round(-lat)}`;
/**
 * A line through points, leaving out any that round to the one before. A line that crosses the 180th meridian
 * goes on past it (to 190°, say) rather than jumping back across the world, so the land beyond it is drawn as
 * it lies, and no line is drawn from one side of the map to the other.
 */
function line(points, close) {
  const out = [];
  let shift = 0;
  let last;
  for (const [lon, lat] of points) {
    if (last !== undefined && Math.abs(lon + shift - last) > 180) shift += lon + shift > last ? -360 : 360;
    last = lon + shift;
    const text = point([last, lat]);
    if (text !== out[out.length - 1]) out.push(text);
  }
  return out.length < 2 ? '' : `M${out.join('L')}${close ? 'Z' : ''}`;
}

const polygons = (geometry) => (geometry.type === 'Polygon' ? [geometry.arcs] : geometry.type === 'MultiPolygon' ? geometry.arcs : []);

// the land: every ring of every polygon, joined from its arcs
let land = '';
for (const geometry of topology.objects.land.geometries) {
  for (const polygon of polygons(geometry)) {
    for (const ring of polygon) land += line(ring.flatMap((i, n) => (n === 0 ? arc(i) : arc(i).slice(1))), true);
  }
}

// the borders: the arcs that two countries share
const uses = new Map();
for (const geometry of topology.objects.countries.geometries) {
  const seen = new Set();
  for (const polygon of polygons(geometry)) for (const ring of polygon) for (const i of ring) seen.add(i < 0 ? ~i : i);
  for (const i of seen) uses.set(i, (uses.get(i) ?? 0) + 1);
}
let borders = '';
for (const [i, count] of uses) if (count > 1) borders += line(arcs[i], false);

writeFileSync(
  new URL('../packages/app/src/lib/world.ts', import.meta.url),
  `/**
 * The land of the world and the borders between countries, as SVG paths in degrees: x is the longitude and y
 * the latitude upside down, so north is up. From Natural Earth's 1:110m countries, which are in the public
 * domain; made by scripts/make-world-map.mjs.
 */
export const LAND =
  '${land}';

export const BORDERS =
  '${borders}';
`,
);
console.log(`land ${land.length} characters, borders ${borders.length}`);
