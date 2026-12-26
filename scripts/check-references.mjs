#!/usr/bin/env node
/**
 * Checks the references of the Guide against Crossref: that every DOI is registered, and is of the
 * paper it is given for.
 *
 *   node scripts/check-references.mjs
 *
 * It reads the `references` of the built-in modules and of the example modules (each `text` with its
 * `doi`), and the DOIs written in the text of guides (`doi:10.…`). For a reference, what Crossref has
 * for the DOI must agree with the citation: its first author, its year (within one, since a paper may be
 * online the year before it is in print) and the words of its title. For a DOI in text, it only has to
 * be registered; what it is of is printed, to be read.
 *
 * It needs the network, so it is run by hand and is no part of `npm test`. Nothing about who runs it is
 * sent: the request names this script and no one.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const AGENT = 'beautique-check-references/1.0';

function files(dir, test, found = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, test, found);
    else if (test(path)) found.push(path);
  }
  return found;
}

/** A string of JavaScript source as the text it stands for. */
const unquote = (source) => source.slice(1, -1).replace(/\\(['"`\\])/g, '$1');

const STRING = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"|\`(?:[^\`\\\\]|\\\\.)*\``;
const REFERENCE = new RegExp(`text:\\s*(${STRING}),\\s*doi:\\s*(${STRING})`, 'g');
const IN_TEXT = /\bdoi:\s?(10\.\d{4,9}\/[^\s<>"'`]*[^\s<>"'`.,;:!?)\]}*_])/gi;

const references = []; // { file, text, doi }
const mentions = new Map(); // doi -> files

const sources = [
  ...files(join(root, 'packages/modules/src'), (p) => /\.module\.ts$/.test(p)),
  ...files(join(root, 'examples/modules'), (p) => /\.m?js$/.test(p)),
];
for (const file of sources) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(REFERENCE)) references.push({ file, text: unquote(match[1]), doi: unquote(match[2]) });
}
const prose = [
  ...files(join(root, 'packages/modules/src'), (p) => /\.md$/.test(p)),
  ...files(join(root, 'packages/app/src/locales'), (p) => /\.(md|ts)$/.test(p)),
  ...sources,
];
for (const file of prose) {
  for (const match of readFileSync(file, 'utf8').matchAll(IN_TEXT)) {
    mentions.set(match[1], [...(mentions.get(match[1]) ?? []), file]);
  }
}

/** Text for comparing: no markup, no accents, no punctuation, lower case. */
const plain = (text) =>
  text
    .replace(/<[^>]+>/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const cache = new Map();
async function lookUp(doi) {
  if (!cache.has(doi)) {
    const answer = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: { 'User-Agent': AGENT } });
    cache.set(doi, answer.ok ? (await answer.json()).message : null);
    await new Promise((done) => setTimeout(done, 150));
  }
  return cache.get(doi);
}

const yearOf = (work) => work.issued?.['date-parts']?.[0]?.[0] ?? work.published?.['date-parts']?.[0]?.[0];
const describe = (work) => `${work.author?.[0]?.family ?? '?'} (${yearOf(work) ?? '?'}) ${(work.title?.[0] ?? '').replace(/\s+/g, ' ').replace(/<[^>]+>/g, '')}`;

let problems = 0;
const problem = (where, what) => {
  problems++;
  console.log(`✗ ${where}\n    ${what}`);
};

console.log(`${references.length} references, ${mentions.size} DOIs in text\n`);

for (const { file, text, doi } of references) {
  const where = `${relative(root, file)}: ${doi}`;
  if (!/^10\.\d{4,9}\/\S+$/.test(doi)) {
    problem(where, 'not the form of a DOI');
    continue;
  }
  let work;
  try {
    work = await lookUp(doi);
  } catch (error) {
    problem(where, `could not be looked up: ${error.message}`);
    continue;
  }
  if (!work) {
    problem(where, 'not registered at Crossref');
    continue;
  }
  const cited = plain(text);
  const wrong = [];
  const author = plain(work.author?.[0]?.family ?? '');
  if (author && !cited.includes(author)) wrong.push(`first author is ${work.author[0].family}`);
  const year = yearOf(work);
  const years = [...text.matchAll(/\((\d{4})\)/g)].map((m) => Number(m[1]));
  if (year && !years.some((y) => Math.abs(y - year) <= 1)) wrong.push(`year is ${year}`);
  const words = plain(work.title?.[0] ?? '').split(' ').filter((w) => w.length > 3);
  const present = words.filter((w) => cited.includes(w)).length;
  if (words.length > 0 && present / words.length < 0.8) wrong.push('the title is another');
  if (wrong.length > 0) problem(where, `${wrong.join('; ')}. Crossref has: ${describe(work)}\n    cited as: ${text}`);
  else console.log(`✓ ${doi}  ${describe(work)}`);
}

for (const [doi, where] of mentions) {
  const places = [...new Set(where.map((file) => relative(root, file)))].join(', ');
  try {
    const work = await lookUp(doi);
    if (!work) problem(`${places}: ${doi}`, 'not registered at Crossref');
    else console.log(`✓ ${doi}  in text of ${places}\n    ${describe(work)}`);
  } catch (error) {
    problem(`${places}: ${doi}`, `could not be looked up: ${error.message}`);
  }
}

console.log(problems === 0 ? '\nEvery DOI is of the paper it is given for.' : `\n${problems} to look at.`);
process.exit(problems === 0 ? 0 : 1);
