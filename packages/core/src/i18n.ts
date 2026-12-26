/**
 * Messages and their translation.
 *
 * The rule for the whole of BEAUtique: core and modules never hand the
 * interface finished prose. They hand it a message (`Msg`): a key and the
 * values that go in it. The app or the command line turns it into words in the
 * language in use, with a `Translator`. A message turned into a string with no
 * language gives English, which is what goes in XML comments and logs.
 *
 * The text of a message is a pattern in a small subset of ICU MessageFormat:
 *
 *   {name}                                          a value
 *   {n, plural, one {# taxon} other {# taxa}}       chosen by the plural rules of the language; # is the number
 *   {kind, select, trait {…} other {…}}             chosen by the value; `other` is the fallback
 *   <step>Taxon sets</step>                         a named span, for the interface to draw as a link or button
 *   '{' '}' '<' ''                                  a literal brace, angle bracket or apostrophe
 */

import { en } from './locales/en';

type Scalar = string | number | boolean | Msg | null | undefined;
/** A value that goes in a message. A list is written as the language writes lists ("a, b and c"). */
export type ParamValue = Scalar | Scalar[];
export type Params = Record<string, ParamValue>;

/** The text of each message of one language, by key. */
export type Catalog = Record<string, string>;
/** Catalogs by language code (`fr`, `pt-BR`). */
export type Catalogs = Record<string, Catalog>;
/** Where a translator looks for text: catalogs, or a function that finds the text of a key in a language. */
export type Source = Catalogs | ((locale: string, key: string) => string | undefined);

/** The language whose text is the English text with its letters accented and in brackets: untranslated text stands out. */
export const PSEUDO_LOCALE = 'en-XA';

/** A message: a key, the values that go in it and, for text that has no entry in a catalog, its English. */
export class Msg {
  constructor(
    readonly key: string,
    readonly params: Params = {},
    /** The English pattern, for messages whose English is written where they are made (those of modules). */
    readonly english?: string,
  ) {}

  /** The same message with more values, or other ones. */
  with(params: Params): Msg {
    return new Msg(this.key, { ...this.params, ...params }, this.english);
  }

  /** The message in English. */
  toString(): string {
    return english(this);
  }

  toJSON(): string {
    return this.toString();
  }
}

/** A message of core's own catalog. */
export function msg(key: keyof typeof en, params?: Params): Msg {
  return new Msg(key, params);
}

/** An error whose message can be shown in another language. `message` is the English. */
export class LocalisedError extends Error {
  constructor(readonly text: Msg) {
    super(text.toString());
    this.name = 'LocalisedError';
  }
}

/** The message of a caught error, translatable when it is a `LocalisedError`. */
export function errorText(error: unknown): Msg | string {
  if (error instanceof LocalisedError) return error.text;
  return error instanceof Error ? error.message : String(error);
}

// ---------------------------------------------------------------------------
// Patterns

type Node =
  | string
  | { type: 'arg'; name: string }
  | { type: 'choice'; name: string; plural: boolean; cases: Record<string, Node[]> }
  | { type: 'tag'; name: string; children: Node[] }
  /** `#` inside a plural: the number. */
  | { type: 'number' };

/** A formatted message in pieces: text, and named spans for the interface to draw. */
export type Part = string | { tag: string; parts: Part[] };

class Parser {
  private at = 0;
  constructor(private readonly text: string) {}

  parse(): Node[] {
    const nodes = this.nodes(false, undefined);
    if (this.at < this.text.length) throw new Error(`unexpected "${this.text[this.at]}" at ${this.at}`);
    return nodes;
  }

  /** Nodes up to an unmatched `}` or the closing tag named. */
  private nodes(inPlural: boolean, closing: string | undefined): Node[] {
    const out: Node[] = [];
    let text = '';
    const flush = (): void => {
      if (text !== '') out.push(text);
      text = '';
    };
    while (this.at < this.text.length) {
      const c = this.text[this.at];
      if (c === "'") {
        const next = this.text[this.at + 1];
        if (next === "'") {
          text += "'";
          this.at += 2;
        } else if ((next === '{' || next === '}' || next === '<' || next === '#') && this.text[this.at + 2] === "'") {
          text += next;
          this.at += 3;
        } else {
          text += c;
          this.at++;
        }
      } else if (c === '{') {
        flush();
        out.push(this.argument(inPlural));
      } else if (c === '}') {
        break;
      } else if (c === '#' && inPlural) {
        flush();
        out.push({ type: 'number' });
        this.at++;
      } else if (c === '<') {
        const close = /^<\/([A-Za-z][\w-]*)>/.exec(this.text.slice(this.at));
        if (close) {
          if (close[1] !== closing) throw new Error(`unexpected </${close[1]}>`);
          break;
        }
        const open = /^<([A-Za-z][\w-]*)>/.exec(this.text.slice(this.at));
        if (!open) {
          text += c;
          this.at++;
          continue;
        }
        flush();
        this.at += open[0].length;
        const children = this.nodes(inPlural, open[1]);
        const end = `</${open[1]}>`;
        if (!this.text.startsWith(end, this.at)) throw new Error(`<${open[1]}> is not closed`);
        this.at += end.length;
        out.push({ type: 'tag', name: open[1], children });
      } else {
        text += c;
        this.at++;
      }
    }
    flush();
    return out;
  }

  private space(): void {
    while (/\s/.test(this.text[this.at] ?? '')) this.at++;
  }

  private word(): string {
    const m = /^[^\s,{}]+/.exec(this.text.slice(this.at));
    if (!m) throw new Error(`a name is expected at ${this.at}`);
    this.at += m[0].length;
    return m[0];
  }

  private expect(c: string): void {
    this.space();
    if (this.text[this.at] !== c) throw new Error(`"${c}" is expected at ${this.at}`);
    this.at++;
  }

  private argument(inPlural: boolean): Node {
    this.at++; // {
    this.space();
    const name = this.word();
    this.space();
    if (this.text[this.at] === '}') {
      this.at++;
      return { type: 'arg', name };
    }
    this.expect(',');
    this.space();
    const kind = this.word();
    if (kind !== 'plural' && kind !== 'select') throw new Error(`"${kind}" is not plural or select`);
    this.expect(',');
    const cases: Record<string, Node[]> = {};
    for (;;) {
      this.space();
      if (this.text[this.at] === '}') break;
      const selector = this.word();
      this.expect('{');
      cases[selector] = this.nodes(kind === 'plural' || inPlural, undefined);
      this.expect('}');
    }
    this.at++; // }
    if (!cases.other) throw new Error(`{${name}, ${kind}, …} needs an "other" case`);
    return { type: 'choice', name, plural: kind === 'plural', cases };
  }
}

const parsed = new Map<string, Node[]>();

/** The parsed form of a pattern. A pattern that cannot be parsed is shown as it is written. */
function parse(pattern: string): Node[] {
  let nodes = parsed.get(pattern);
  if (!nodes) {
    try {
      nodes = new Parser(pattern).parse();
    } catch {
      nodes = [pattern];
    }
    parsed.set(pattern, nodes);
  }
  return nodes;
}

/** What is wrong with a pattern, or null. For checking catalogs. */
export function patternProblem(pattern: string): string | null {
  try {
    new Parser(pattern).parse();
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** The names of the values and spans a pattern uses, sorted. For checking that a translation uses the same ones. */
export function patternNames(pattern: string): string[] {
  const names = new Set<string>();
  const walk = (nodes: Node[]): void => {
    for (const node of nodes) {
      if (typeof node === 'string' || node.type === 'number') continue;
      if (node.type === 'arg') names.add(node.name);
      else if (node.type === 'tag') {
        names.add(`<${node.name}>`);
        walk(node.children);
      } else {
        names.add(node.name);
        for (const nodes of Object.values(node.cases)) walk(nodes);
      }
    }
  };
  walk(parse(pattern));
  return [...names].sort();
}

const ACCENTED: Record<string, string> = {
  a: 'á', b: 'ƀ', c: 'ç', d: 'đ', e: 'é', f: 'ƒ', g: 'ĝ', h: 'ĥ', i: 'î', j: 'ĵ', k: 'ķ', l: 'ļ', m: 'ɱ',
  n: 'ñ', o: 'ö', p: 'þ', q: 'ǫ', r: 'ŕ', s: 'š', t: 'ţ', u: 'û', v: 'ṽ', w: 'ŵ', x: 'ẋ', y: 'ý', z: 'ž',
  A: 'Á', B: 'Ɓ', C: 'Ç', D: 'Đ', E: 'É', F: 'Ƒ', G: 'Ĝ', H: 'Ĥ', I: 'Î', J: 'Ĵ', K: 'Ķ', L: 'Ļ', M: 'Ṁ',
  N: 'Ñ', O: 'Ö', P: 'Þ', Q: 'Ǫ', R: 'Ŕ', S: 'Š', T: 'Ţ', U: 'Û', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž',
}; // prettier-ignore

/** Text as the pseudo-language shows it: each letter accented. For text that is shown without passing through a translator. */
export const accent = (text: string): string => text.replace(/[A-Za-z]/g, (c) => ACCENTED[c] ?? c);

// ---------------------------------------------------------------------------
// Translators

export interface Translator<K extends string = string> {
  /** The language in use. */
  readonly locale: string;
  /** The text of a message: a key of the catalogs with its values, or a `Msg`. A plain string that is not a key is returned as it is. */
  (message: K | Msg, params?: Params): string;
  /** The same in pieces, for messages with named spans. */
  parts(message: K | Msg, params?: Params): Part[];
  /** Text that may or may not be a message (an error caught, a label a module gave). */
  text(value: Msg | string): string;
  /** Whether there is text for a key, in this language or in English. */
  has(key: string): boolean;
  /**
   * The text of a key exactly as it is written, in this language or in English, or `fallback` when there is
   * none. For text that is not a pattern: the markdown of a guide, whose braces and angle brackets are its
   * own. The pseudo-language gives the English, for whoever draws it to accent what is prose in it.
   */
  raw(key: string, fallback?: string): string | undefined;
}

const pluralRules = new Map<string, Intl.PluralRules>();

function pluralCategory(locale: string, n: number): string {
  const code = locale === PSEUDO_LOCALE ? 'en' : locale;
  let rules = pluralRules.get(code);
  if (!rules) {
    try {
      rules = new Intl.PluralRules(code);
    } catch {
      rules = new Intl.PluralRules('en');
    }
    pluralRules.set(code, rules);
  }
  return rules.select(n);
}

/** Items as a list in words: "a, b and c". */
function listOf(locale: string, items: string[]): string {
  // plain English is given British lists, with no comma before "and"
  const code = locale === PSEUDO_LOCALE || locale === 'en' ? 'en-GB' : locale;
  try {
    const format = new Intl.ListFormat(code, { style: 'long', type: 'conjunction' });
    // the words that join the list are text too, and so are accented in the pseudo-language
    if (locale === PSEUDO_LOCALE) return format.formatToParts(items).map((part) => (part.type === 'literal' ? accent(part.value) : part.value)).join('');
    return format.format(items);
  } catch {
    return items.join(', ');
  }
}

function find(sources: Source[], locale: string, key: string): string | undefined {
  for (const source of sources) {
    const text = typeof source === 'function' ? source(locale, key) : source[locale]?.[key];
    if (text !== undefined) return text;
  }
  return undefined;
}

/**
 * A translator for a language. Text is looked for in the language as given
 * (`pt-BR`), then in the language without its region (`pt`), then in English,
 * and each source is tried in turn. Core's own English is always the last resort.
 */
export function createTranslator<K extends string = string>(locale: string, ...sources: Source[]): Translator<K> {
  const all: Source[] = [...sources, { en }];
  const pseudo = locale === PSEUDO_LOCALE;
  const chain = pseudo ? ['en'] : [...new Set([locale, locale.split('-')[0], 'en'])];

  const list = (items: string[]): string => listOf(locale, items);

  const pattern = (key: string, fallback: string | undefined): string | undefined => {
    for (const code of chain) {
      const text = find(all, code, key);
      if (text !== undefined) return text;
    }
    return fallback;
  };

  const value = (v: ParamValue): string => {
    if (Array.isArray(v)) return list(v.map(value));
    return v instanceof Msg ? flat(render(v.key, v.params, v.english)) : v === null || v === undefined ? '' : String(v);
  };

  const walk = (nodes: Node[], params: Params, count: number | undefined): Part[] =>
    nodes.flatMap((node): Part[] => {
      if (typeof node === 'string') return [pseudo ? accent(node) : node];
      switch (node.type) {
        case 'number':
          return [String(count ?? '')];
        case 'arg':
          return [value(params[node.name])];
        case 'tag':
          return [{ tag: node.name, parts: walk(node.children, params, count) }];
        case 'choice': {
          const given = params[node.name];
          let chosen: Node[] | undefined;
          if (node.plural) {
            const n = Number(given);
            chosen = node.cases[`=${n}`] ?? node.cases[pluralCategory(locale, n)];
            return walk(chosen ?? node.cases.other, params, n);
          }
          chosen = node.cases[String(given)];
          return walk(chosen ?? node.cases.other, params, count);
        }
      }
    });

  const render = (key: string, params: Params, fallback: string | undefined): Part[] => {
    const text = pattern(key, fallback);
    if (text === undefined) return [key];
    const parts = walk(parse(text), params, undefined);
    return pseudo ? ['⟦', ...parts, '⟧'] : parts;
  };

  const flat = (parts: Part[]): string => parts.map((p) => (typeof p === 'string' ? p : flat(p.parts))).join('');

  const partsOf = (message: K | Msg, params: Params = {}): Part[] => {
    const parts = message instanceof Msg ? render(message.key, message.params, message.english) : render(message, params, undefined);
    // neighbouring pieces of text are joined, so that the interface gets whole runs
    const joined: Part[] = [];
    for (const part of parts) {
      const last = joined[joined.length - 1];
      if (typeof part === 'string' && typeof last === 'string') joined[joined.length - 1] = last + part;
      else joined.push(part);
    }
    return joined;
  };

  const t = ((message: K | Msg, params?: Params) => flat(partsOf(message, params))) as Translator<K>;
  Object.defineProperty(t, 'locale', { value: locale });
  t.parts = partsOf;
  t.text = (v) => (v instanceof Msg ? t(v) : v);
  t.has = (key) => pattern(key, undefined) !== undefined;
  t.raw = (key, fallback) => pattern(key, fallback);
  return t;
}

/** The translator that gives English: the default wherever a translator is optional. */
export const inEnglish: Translator = createTranslator('en');

/** A message in English. */
export function english(message: Msg | string): string {
  return inEnglish.text(message);
}
