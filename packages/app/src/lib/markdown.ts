/**
 * Markdown for the Guide, read into tokens by `marked` and drawn by `Markdown.svelte`.
 *
 * Besides what `marked` reads (GitHub's markdown), there is mathematics, written as TeX between dollar
 * signs, and a DOI written bare (`doi:10.1093/molbev/mss265`) is a link to the paper.
 */

import { Marked, type Token, type TokenizerExtension } from 'marked';

/** Mathematics: `$…$` in a line, or `$$…$$` on lines of its own. */
export interface MathToken {
  type: 'math';
  raw: string;
  /** The TeX. */
  text: string;
  /** Set out on a line of its own, and at full size. */
  display: boolean;
}

/**
 * `$…$` within a line. The TeX neither begins nor ends with a space and the closing dollar is not followed
 * by a digit, so that "$5 and $6" is left alone; a dollar sign that is one is written `\$`.
 */
const inlineMath: TokenizerExtension = {
  name: 'math',
  level: 'inline',
  start: (src) => {
    const at = src.indexOf('$');
    return at < 0 ? undefined : at;
  },
  tokenizer(src) {
    const match = /^(\$\$?)(?![\s$])((?:\\[^\n]|[^\\$\n])*?(?:\\[^\n]|[^\\$\s]))\1(?![\d$])/.exec(src);
    if (!match) return undefined;
    return { type: 'math', raw: match[0], text: match[2], display: false } satisfies MathToken;
  },
};

/** `$$…$$` that begins a line and ends one: the mathematics is set out on its own. */
const blockMath: TokenizerExtension = {
  name: 'mathBlock',
  level: 'block',
  start: (src) => /(?:^|\n)\$\$/.exec(src)?.index,
  tokenizer(src) {
    const match = /^\$\$[ \t]*\n?([\s\S]+?)\n?[ \t]*\$\$[ \t]*(?:\n+|$)/.exec(src);
    if (!match || match[1].trim() === '') return undefined;
    return { type: 'math', raw: match[0], text: match[1].trim(), display: true } satisfies MathToken;
  },
};

/** What a DOI is, where one is written in text: up to the next space, without the punctuation of the sentence after it. */
const DOI_IN_TEXT = /^doi:\s?(10\.\d{4,9}\/[^\s<>"]*[^\s<>".,;:!?)\]}'*_])/i;

/** `doi:10.…` written bare in the text is a link to the paper at doi.org. */
const doi: TokenizerExtension = {
  name: 'doi',
  level: 'inline',
  start: (src) => /\bdoi:\s?10\./i.exec(src)?.index,
  tokenizer(src) {
    if (this.lexer.state.inLink) return undefined;
    const match = DOI_IN_TEXT.exec(src);
    if (!match) return undefined;
    const raw = match[0];
    return { type: 'link', raw, href: `https://doi.org/${match[1]}`, title: null, text: raw, autolink: true, tokens: [{ type: 'text', raw, text: raw, escaped: false }] };
  },
};

const marked = new Marked({ gfm: true, extensions: [blockMath, inlineMath, doi] });

/** The tokens of a piece of markdown. */
export function lex(text: string): Token[] {
  return marked.lexer(text);
}

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ndash: '–', mdash: '—', hellip: '…', times: '×', minus: '−',
  le: '≤', ge: '≥', ne: '≠', plusmn: '±', rarr: '→', larr: '←', middot: '·', deg: '°', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
}; // prettier-ignore

/** Text with its character references (`&amp;`, `&#8211;`) as the characters. One that is not known stays as it is written. */
export function decode(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(/&(#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/g, (whole, name: string) => {
    if (name[0] !== '#') return NAMED[name] ?? whole;
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    try {
      return code > 0 ? String.fromCodePoint(code) : whole;
    } catch {
      return whole;
    }
  });
}

/** What a link of a guide goes to. */
export type LinkTarget =
  | { kind: 'web'; href: string }
  /** A panel of the app, written `step:<id>`. */
  | { kind: 'step'; step: string }
  /** Nowhere that the app will follow: the words of the link are shown as text. */
  | { kind: 'none' };

/** Where a link goes: to a page (`http:`, `https:`, `mailto:`, or `doi:`), or to a panel of the app (`step:dates`). */
export function linkTarget(href: string, steps: readonly string[]): LinkTarget {
  const to = href.trim();
  if (/^https?:\/\//i.test(to) || /^mailto:/i.test(to)) return { kind: 'web', href: to };
  const paper = /^doi:\s?(10\.\d{4,9}\/\S+)$/i.exec(to);
  if (paper) return { kind: 'web', href: `https://doi.org/${paper[1]}` };
  const step = /^step:([A-Za-z]+)$/.exec(to)?.[1];
  if (step !== undefined && steps.includes(step)) return { kind: 'step', step };
  return { kind: 'none' };
}
