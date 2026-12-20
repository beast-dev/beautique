/**
 * A minimal XML element tree and serializer. Modules build element trees,
 * never strings, so the pipeline can place and inspect what they return.
 */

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
