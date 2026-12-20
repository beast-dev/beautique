#!/usr/bin/env node
/**
 * Writes example predictors of the rates of spread between the countries of examples/data/YFV_metadata.tsv,
 * for a GLM of the discrete trait "country", in the three layouts that BEAUtique reads:
 *
 *   YFV_distances.tsv            a matrix: the distance between the centres of each two countries, in km
 *   YFV_country_predictors.tsv   a value for each country: its number of sequences, and its population
 *   YFV_same_continent.csv       a list of pairs: whether the two countries are on the same continent
 *
 * They are for trying the GLM out, not for conclusions: the populations are round figures for about
 * 2010, in millions. Run once; the output is kept in the repository.
 */
import { readFileSync, writeFileSync } from 'node:fs';

/** Population in millions, about 2010, and whether the country is in Africa. */
const COUNTRIES = {
  Angola: [23, true],
  Bolivia: [10, false],
  Brazil: [196, false],
  BurkinaFaso: [16, true],
  CentralAfricanRepublic: [4.4, true],
  Colombia: [45, false],
  Ecuador: [15, false],
  Ethiopia: [88, true],
  Kenya: [41, true],
  Nigeria: [159, true],
  Panama: [3.6, false],
  Peru: [29, false],
  RepublicofCongo: [4.3, true],
  Senegal: [12.7, true],
  Sudan: [35, true],
  Trinidad: [1.3, false],
  Uganda: [32, true],
  Venezuela: [28, false],
};

const [header, ...lines] = readFileSync('examples/data/YFV_metadata.tsv', 'utf8').trim().split('\n').map((line) => line.split('\t'));
const column = (name) => header.indexOf(name);
const centres = new Map();
const samples = new Map();
for (const row of lines) {
  const country = row[column('country')];
  centres.set(country, [Number(row[column('latitude')]), Number(row[column('longitude')])]);
  samples.set(country, (samples.get(country) ?? 0) + 1);
}
const countries = [...centres.keys()].sort();
for (const country of countries) if (!(country in COUNTRIES)) throw new Error(`No figures for ${country}`);

/** The distance along a great circle between two places, in km. */
function distance([lat1, lon1], [lat2, lon2]) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(a)));
}

writeFileSync(
  'examples/data/YFV_distances.tsv',
  [['', ...countries], ...countries.map((from) => [from, ...countries.map((to) => (from === to ? 0 : distance(centres.get(from), centres.get(to))))])]
    .map((row) => row.join('\t'))
    .join('\n') + '\n',
);
writeFileSync(
  'examples/data/YFV_country_predictors.tsv',
  [['country', 'samples', 'population'], ...countries.map((country) => [country, samples.get(country), COUNTRIES[country][0]])]
    .map((row) => row.join('\t'))
    .join('\n') + '\n',
);
writeFileSync(
  'examples/data/YFV_same_continent.csv',
  [
    ['from', 'to', 'sameContinent'],
    ...countries.flatMap((from) => countries.filter((to) => to !== from).map((to) => [from, to, COUNTRIES[from][1] === COUNTRIES[to][1] ? 1 : 0])),
  ]
    .map((row) => row.join(','))
    .join('\n') + '\n',
);
console.log(`Wrote predictors for ${countries.length} countries to examples/data`);
