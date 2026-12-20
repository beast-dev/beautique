/**
 * A minimal XML element tree and serializer. Modules build element trees,
 * never strings, so the pipeline can place and inspect what they return.
 */

import { LocalisedError, msg } from './i18n';

export type AttrValue = string | number | boolean | null | undefined;

export interface XmlElement {
  kind: 'element';
  name: string;
  attrs: Record<string, AttrValue>;
  children: XmlNode[];
}

export interface XmlComment {
  kind: 'comment';
  text: string;
}

export interface XmlText {
  kind: 'text';
  text: string;
}

export type XmlNode = XmlElement | XmlComment | XmlText;

/** Anything accepted as a child: nodes, strings (text), nested arrays; falsy values are dropped. */
export type XmlChild = XmlNode | string | null | undefined | false | XmlChild[];

function flatten(children: XmlChild[], out: XmlNode[]): XmlNode[] {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) flatten(child, out);
    else if (typeof child === 'string') out.push({ kind: 'text', text: child });
    else out.push(child);
  }
  return out;
}

/** Flatten children into a list of nodes: strings become text, nested arrays are spread, falsy values dropped. */
export function nodes(children: XmlChild[]): XmlNode[] {
  return flatten(children, []);
}

/** Create an element. Attributes with null/undefined values are omitted on output. */
export function el(name: string, attrs: Record<string, AttrValue> = {}, children: XmlChild[] = []): XmlElement {
  return { kind: 'element', name, attrs, children: flatten(children, []) };
}

/** Create a reference to an element defined elsewhere: `<name idref="id"/>`. */
export function ref(name: string, id: string): XmlElement {
  return el(name, { idref: id });
}

export function comment(text: string): XmlComment {
  return { kind: 'comment', text };
}

export function text(value: string): XmlText {
  return { kind: 'text', text: value };
}

export function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Format an attribute value. Arrays of numbers are written space-separated by callers via `formatNumbers`. */
export function formatAttr(value: Exclude<AttrValue, null | undefined>): string {
  return typeof value === 'string' ? value : String(value);
}

export function formatNumbers(value: number | number[]): string {
  return Array.isArray(value) ? value.join(' ') : String(value);
}

export interface SerializeOptions {
  indent?: string;
  /** Put an empty line between the children of the root element. */
  spaceTopLevel?: boolean;
}

/** The start of an element's tag, with its attributes: all but what closes it. */
function openTag(node: XmlElement): string {
  let open = `<${node.name}`;
  for (const [key, value] of Object.entries(node.attrs)) {
    if (value === null || value === undefined) continue;
    open += ` ${key}="${escapeAttr(formatAttr(value))}"`;
  }
  return open;
}

/** The comment as it is written. "--" is not allowed inside an XML comment. */
const commentTag = (node: XmlComment): string => `<!-- ${node.text.replace(/--/g, '- -')} -->`;

export function serialize(root: XmlNode, options: SerializeOptions = {}): string {
  const indent = options.indent ?? '\t';
  const out: string[] = [];

  const write = (node: XmlNode, depth: number): void => {
    const pad = indent.repeat(depth);
    if (node.kind === 'comment') {
      out.push(`${pad}${commentTag(node)}`);
      return;
    }
    if (node.kind === 'text') {
      out.push(`${pad}${escapeText(node.text)}`);
      return;
    }
    const open = `${pad}${openTag(node)}`;
    if (node.children.length === 0) {
      out.push(`${open}/>`);
      return;
    }
    out.push(`${open}>`);
    node.children.forEach((child, i) => {
      if (depth === 0 && options.spaceTopLevel && i > 0) out.push('');
      write(child, depth + 1);
    });
    out.push(`${pad}</${node.name}>`);
  };

  write(root, 0);
  return out.join('\n');
}

/**
 * As many of the same element as this, one after another in the same element, is a run that a listing
 * folds. Fewer are a short list that is as well read in full: they are listed as they are, with no mark.
 */
export const FOLD_FROM = 20;

/**
 * A place where a listing folds: a run of the same element, one after another, in the element they
 * are in. Folded, the first of the run is listed and the others are left out; unfolded, all are.
 */
export interface XmlFold {
  /**
   * Says which run this is, and goes on saying it while the file changes around it: the way down to
   * the element the run is in, the name of the element that is repeated, and which of the runs of
   * that name it is.
   */
  key: string;
  /** The name of the element that is repeated. */
  name: string;
  /** How many of it there are in the run. */
  count: number;
  /** Whether all of them are listed. When not, only the first is. */
  open: boolean;
  /** How far in the elements of the run are, in indents. */
  depth: number;
}

/** What a listing is made of: text, and between pieces of text the places where it folds. */
export type XmlListingPart = string | XmlFold;

export interface ListingOptions extends SerializeOptions {
  /** Whether the run with this key is listed in full. Without it every run is folded. */
  open?: (key: string) => boolean;
  /** How many of the same element in a row make a run. `FOLD_FROM` unless given. */
  foldFrom?: number;
}

/**
 * The text of `serialize`, in pieces, for reading on a screen: wherever an element has `FOLD_FROM`
 * or more of the same element one after another, the place is marked, and the run is listed in
 * full or as its first alone, as `open` says.
 *
 * The mark of a run is between two lines: after the line that ends its first element, whether the
 * rest of the run follows or not. The text before a mark ends with its new line, so whatever is
 * shown for the mark can be a line of its own with nothing added to the text. The marks are not
 * text: the text of a listing is what is listed and no more, and with every run open it is what
 * `serialize` gives.
 */
export function listing(root: XmlNode, options: ListingOptions = {}): XmlListingPart[] {
  const indent = options.indent ?? '\t';
  const isOpen = options.open ?? ((): boolean => false);
  const least = options.foldFrom ?? FOLD_FROM;
  const parts: XmlListingPart[] = [];
  let text = '';
  /** Whether the next line starts a piece of text: the new line before it is then with the piece before. */
  let fresh = true;

  const line = (content: string): void => {
    text += fresh ? content : `\n${content}`;
    fresh = false;
  };
  const mark = (fold: XmlFold): void => {
    parts.push(`${text}\n`, fold);
    text = '';
    fresh = true;
  };

  const write = (node: XmlNode, depth: number, path: string): void => {
    const pad = indent.repeat(depth);
    if (node.kind === 'comment') {
      line(`${pad}${commentTag(node)}`);
      return;
    }
    if (node.kind === 'text') {
      line(`${pad}${escapeText(node.text)}`);
      return;
    }
    const children = node.children;
    if (children.length === 0) {
      line(`${pad}${openTag(node)}/>`);
      return;
    }
    line(`${pad}${openTag(node)}>`);

    // the way to a child: its name and its id, or failing an id which of that name it is
    const named = new Map<string, number>();
    const below = (child: XmlNode): string => {
      if (child.kind !== 'element') return path;
      const nth = named.get(child.name) ?? 0;
      named.set(child.name, nth + 1);
      const id = child.attrs.id;
      return `${path}/${child.name}${id === null || id === undefined ? `[${nth}]` : `#${String(id)}`}`;
    };
    const child = (i: number): void => {
      if (depth === 0 && options.spaceTopLevel && i > 0) line('');
      write(children[i], depth + 1, below(children[i]));
    };
    const runs = new Map<string, number>();

    for (let i = 0; i < children.length; ) {
      const first = children[i];
      let end = i + 1;
      if (first.kind === 'element') {
        for (let next = children[end]; next?.kind === 'element' && next.name === first.name; next = children[end]) end++;
      }
      if (first.kind !== 'element' || end - i < least) {
        for (; i < end; i++) child(i);
        continue;
      }
      const nth = runs.get(first.name) ?? 0;
      runs.set(first.name, nth + 1);
      const key = `${path}/${first.name}~${nth}`;
      const run: XmlFold = { key, name: first.name, count: end - i, open: isOpen(key), depth: depth + 1 };
      child(i);
      mark(run);
      if (run.open) {
        for (let k = i + 1; k < end; k++) child(k);
      } else {
        // those left out are counted all the same: the way to what follows is the same folded or not
        named.set(first.name, (named.get(first.name) ?? 0) + end - i - 1);
      }
      i = end;
    }
    line(`${pad}</${node.name}>`);
  };

  write(root, 0, '');
  if (text !== '') parts.push(text);
  return parts;
}

/** An XML file that has been read: its root element, and the comments before it (a file often says there what wrote it). */
export interface ParsedXml {
  root: XmlElement;
  before: XmlComment[];
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Text with its character references written out. A reference that is not known is left as it is. */
function unescape(value: string): string {
  if (!value.includes('&')) return value;
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (whole, name: string) => {
    if (name[0] !== '#') return ENTITIES[name] ?? whole;
    const code = name[1] === 'x' ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
    return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const isSpace = (code: number): boolean => code === 32 || code === 10 || code === 9 || code === 13;

/**
 * Read an XML file into the element tree that `serialize` writes. It reads what BEAST files are made
 * of and does not check a file against anything: elements, attributes (in either kind of quote),
 * text, comments, CDATA and character references. The XML declaration, processing instructions and
 * a DOCTYPE are passed over.
 *
 * Text is kept without the white space around it, and text that is only white space is not kept, so
 * the indentation of a file is not part of what is read. Attribute values are strings. It goes
 * through the file once, so a file of many megabytes is read without trouble.
 *
 * A file that is not well formed is an error that says where.
 */
export function parseXml(source: string): ParsedXml {
  const length = source.length;
  const lineAt = (position: number): number => {
    let line = 1;
    for (let at = source.indexOf('\n'); at !== -1 && at < position; at = source.indexOf('\n', at + 1)) line++;
    return line;
  };
  const before: XmlComment[] = [];
  let root: XmlElement | undefined;
  /** The elements that are open, outermost first, each with where its tag is. */
  const open: { element: XmlElement; at: number }[] = [];
  const closed = (): boolean => root !== undefined && open.length === 0;
  /** The end of what starts at `from` and ends with `mark`, or an error that it does not end. */
  const endOf = (mark: string, from: number): number => {
    const end = source.indexOf(mark, from);
    if (end === -1) throw new LocalisedError(msg('file.xml.tag', { line: lineAt(from) }));
    return end;
  };

  let i = 0;
  while (i < length) {
    const tag = source.indexOf('<', i);
    const textEnd = tag === -1 ? length : tag;
    if (textEnd > i) {
      const text = source.slice(i, textEnd).trim();
      if (text !== '') {
        if (open.length > 0) open[open.length - 1].element.children.push({ kind: 'text', text: unescape(text) });
        else throw new LocalisedError(msg(root ? 'file.xml.after' : 'file.xml.notXml', { line: lineAt(i) }));
      }
    }
    if (tag === -1) break;

    if (source.startsWith('<!--', tag)) {
      const end = endOf('-->', tag + 4);
      const comment: XmlComment = { kind: 'comment', text: source.slice(tag + 4, end).trim() };
      if (open.length > 0) open[open.length - 1].element.children.push(comment);
      else if (!root) before.push(comment);
      i = end + 3;
      continue;
    }
    if (source.startsWith('<![CDATA[', tag)) {
      const end = endOf(']]>', tag + 9);
      if (open.length === 0) throw new LocalisedError(msg(root ? 'file.xml.after' : 'file.xml.notXml', { line: lineAt(tag) }));
      const text = source.slice(tag + 9, end).trim();
      if (text !== '') open[open.length - 1].element.children.push({ kind: 'text', text });
      i = end + 3;
      continue;
    }
    if (source.startsWith('<?', tag)) {
      i = endOf('?>', tag + 2) + 2;
      continue;
    }
    if (source.startsWith('<!', tag)) {
      // a DOCTYPE, which may hold declarations of its own in square brackets
      const end = endOf('>', tag + 2);
      const subset = source.indexOf('[', tag + 2);
      i = subset !== -1 && subset < end ? endOf('>', endOf(']', subset + 1)) + 1 : end + 1;
      continue;
    }
    if (source.charCodeAt(tag + 1) === 47 /* / */) {
      const end = endOf('>', tag + 2);
      const name = source.slice(tag + 2, end).trim();
      const last = open.pop();
      if (!last) throw new LocalisedError(msg('file.xml.after', { line: lineAt(tag) }));
      if (last.element.name !== name) {
        throw new LocalisedError(msg('file.xml.mismatch', { line: lineAt(tag), open: last.element.name, opened: lineAt(last.at), close: name }));
      }
      i = end + 1;
      continue;
    }

    // the tag that opens an element: its name, then its attributes
    if (closed()) throw new LocalisedError(msg('file.xml.after', { line: lineAt(tag) }));
    const broken = (): never => {
      throw new LocalisedError(msg('file.xml.tag', { line: lineAt(tag) }));
    };
    let at = tag + 1;
    while (at < length && !isSpace(source.charCodeAt(at)) && source[at] !== '>' && source[at] !== '/') at++;
    const element: XmlElement = { kind: 'element', name: source.slice(tag + 1, at), attrs: {}, children: [] };
    if (element.name === '' || element.name.includes('<')) broken();
    let empty = false;
    for (;;) {
      while (at < length && isSpace(source.charCodeAt(at))) at++;
      if (at >= length) broken();
      if (source[at] === '>') break;
      if (source[at] === '/') {
        if (source[at + 1] !== '>') broken();
        empty = true;
        at++;
        break;
      }
      const start = at;
      while (at < length && source[at] !== '=' && source[at] !== '>' && source[at] !== '<' && !isSpace(source.charCodeAt(at))) at++;
      const name = source.slice(start, at);
      while (at < length && isSpace(source.charCodeAt(at))) at++;
      if (name === '' || source[at] !== '=') broken();
      at++;
      while (at < length && isSpace(source.charCodeAt(at))) at++;
      const quote = source[at];
      if (quote !== '"' && quote !== "'") broken();
      const end = source.indexOf(quote, at + 1);
      if (end === -1) broken();
      element.attrs[name] = unescape(source.slice(at + 1, end));
      at = end + 1;
    }
    if (open.length > 0) open[open.length - 1].element.children.push(element);
    else root = element;
    if (!empty) open.push({ element, at: tag });
    i = at + 1;
  }

  if (open.length > 0) {
    const last = open[open.length - 1];
    throw new LocalisedError(msg('file.xml.unclosed', { name: last.element.name, line: lineAt(last.at) }));
  }
  if (!root) throw new LocalisedError(msg('file.xml.notXml', { line: 1 }));
  return { root, before };
}
