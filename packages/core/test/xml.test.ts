import { describe, expect, it } from 'vitest';
import { comment, el, FOLD_FROM, listing, parseXml, ref, serialize, type ListingOptions, type XmlFold, type XmlListingPart } from '../src/xml';

describe('xml', () => {
  it('serializes nested elements, references, comments and text', () => {
    const tree = el('a', { id: 'x', n: 1.5, flag: false, skipped: undefined }, [
      comment('note'),
      ref('b', 'y'),
      el('c', {}, ['ACGT']),
      null,
      [el('d')],
    ]);
    expect(serialize(tree)).toBe(
      ['<a id="x" n="1.5" flag="false">', '\t<!-- note -->', '\t<b idref="y"/>', '\t<c>', '\t\tACGT', '\t</c>', '\t<d/>', '</a>'].join('\n'),
    );
  });

  it('escapes attribute values and text', () => {
    expect(serialize(el('t', { id: 'A&B|"x"<1>' }, ['a<b&c']))).toBe(
      '<t id="A&amp;B|&quot;x&quot;&lt;1&gt;">\n\ta&lt;b&amp;c\n</t>',
    );
  });

  it('keeps comments well formed', () => {
    expect(serialize(comment('a -- b'))).toBe('<!-- a - - b -->');
  });

  /** The text of a listing, with what marks a run written out where it is, as a line: how many, of what, how far in, and whether all are listed. */
  const written = (parts: XmlListingPart[]): string =>
    parts.map((part) => (typeof part === 'string' ? part : `{${part.count} ${part.name} ${part.open ? 'open' : 'folded'} at ${part.depth}}\n`)).join('');
  const textOf = (parts: XmlListingPart[]): string => parts.filter((part) => typeof part === 'string').join('');
  const folds = (parts: XmlListingPart[]): XmlFold[] => parts.filter((part): part is XmlFold => typeof part !== 'string');
  /** The listing of a small tree: three of an element in a row are a run. */
  const short = (root: Parameters<typeof listing>[0], options: ListingOptions = {}): XmlListingPart[] => listing(root, { foldFrom: 3, ...options });
  const taxa = el('taxa', { id: 'taxa' }, [
    el('taxon', { id: 'A' }, [el('date', { value: 1 })]),
    el('taxon', { id: 'B' }, [el('date', { value: 2 })]),
    el('taxon', { id: 'C' }, [el('date', { value: 3 })]),
  ]);

  it('lists an element that is repeated enough times in a row as its first, and marks the place under it', () => {
    const parts = short(taxa, { indent: '  ' });
    expect(written(parts)).toBe(
      ['<taxa id="taxa">', '  <taxon id="A">', '    <date value="1"/>', '  </taxon>', '{3 taxon folded at 1}', '</taxa>'].join('\n'),
    );
    // the mark is not text: the text is what is listed, line after line
    expect(textOf(parts)).toBe(['<taxa id="taxa">', '  <taxon id="A">', '    <date value="1"/>', '  </taxon>', '</taxa>'].join('\n'));
  });

  it('lists a run that is open in full, with its mark in the same place, and the text is then the file', () => {
    const parts = short(taxa, { indent: '  ', open: () => true });
    expect(written(parts)).toBe(
      ['<taxa id="taxa">', '  <taxon id="A">', '    <date value="1"/>', '  </taxon>', '{3 taxon open at 1}', '  <taxon id="B">', '    <date value="2"/>', '  </taxon>', '  <taxon id="C">', '    <date value="3"/>', '  </taxon>', '</taxa>'].join('\n'),
    );
    expect(textOf(parts)).toBe(serialize(taxa, { indent: '  ' }));
  });

  it('leaves alone what is repeated fewer times, and what is repeated with something else between', () => {
    const tree = el('log', {}, [ref('parameter', 'a'), ref('parameter', 'b'), comment('rates'), ref('parameter', 'c'), el('column'), ref('parameter', 'd'), 'text']);
    const parts = short(tree);
    expect(folds(parts)).toEqual([]);
    expect(parts).toEqual([serialize(tree)]);
  });

  it('folds each run of an element by itself, and tells one from another by its key', () => {
    const tree = el('operators', { id: 'operators' }, [
      el('scale', { n: 1 }),
      el('scale', { n: 2 }),
      el('scale', { n: 3 }),
      el('swap'),
      el('scale', { n: 4 }),
      el('scale', { n: 5 }),
      el('scale', { n: 6 }),
      el('scale', { n: 7 }),
    ]);
    const closed = short(tree);
    expect(folds(closed).map((fold) => [fold.key, fold.count])).toEqual([
      ['/scale~0', 3],
      ['/scale~1', 4],
    ]);
    const second = short(tree, { open: (key) => key === '/scale~1' });
    expect(written(second)).toBe(
      ['<operators id="operators">', '\t<scale n="1"/>', '{3 scale folded at 1}', '\t<swap/>', '\t<scale n="4"/>', '{4 scale open at 1}', '\t<scale n="5"/>', '\t<scale n="6"/>', '\t<scale n="7"/>', '</operators>'].join('\n'),
    );
  });

  it('folds inside what is listed, and keeps the key of a run whatever is folded before it', () => {
    const block = (id?: string) => el('block', { id }, [ref('x', 'a'), ref('x', 'b'), ref('x', 'c')]);
    const tree = el('beast', {}, [block('one'), block(), block(), el('other'), block()]);
    const keys = (open: (key: string) => boolean): string[] => folds(short(tree, { open })).map((fold) => fold.key);
    // folded, the first block of the run is listed, and the block after the run: each has a run of its own
    expect(keys(() => false)).toEqual(['/block#one/x~0', '/block~0', '/block[3]/x~0']);
    // a block with an id is told by it and one without by which block it is: the last is the fourth however the run before it is listed
    expect(keys((key) => key === '/block~0')).toEqual(['/block#one/x~0', '/block~0', '/block[1]/x~0', '/block[2]/x~0', '/block[3]/x~0']);
    // a run inside a run is further in
    expect(folds(short(tree)).map((fold) => fold.depth)).toEqual([2, 1, 2]);
  });

  it('spaces the children of the root as the file does, with the mark of a run kept under its first element', () => {
    const tree = el('beast', {}, [el('a'), el('m', { id: 1 }), el('m', { id: 2 }), el('m', { id: 3 }), el('z')]);
    expect(written(short(tree, { spaceTopLevel: true }))).toBe(['<beast>', '\t<a/>', '', '\t<m id="1"/>', '{3 m folded at 1}', '', '\t<z/>', '</beast>'].join('\n'));
    const open = short(tree, { spaceTopLevel: true, open: () => true });
    expect(written(open)).toBe(['<beast>', '\t<a/>', '', '\t<m id="1"/>', '{3 m open at 1}', '', '\t<m id="2"/>', '', '\t<m id="3"/>', '', '\t<z/>', '</beast>'].join('\n'));
    expect(textOf(open)).toBe(serialize(tree, { spaceTopLevel: true }));
  });

  it('folds only a long list unless told otherwise: twenty of an element in a row, and not nineteen', () => {
    expect(FOLD_FROM).toBe(20);
    const list = (n: number) => el('taxa', {}, Array.from({ length: n }, (_, i) => ref('taxon', `t${i}`)));
    const nineteen = listing(list(19));
    expect(nineteen).toEqual([serialize(list(19))]);
    const twenty = listing(list(20));
    expect(folds(twenty)).toEqual([{ key: '/taxon~0', name: 'taxon', count: 20, open: false, depth: 1 }]);
    expect(textOf(twenty)).toBe('<taxa>\n\t<taxon idref="t0"/>\n</taxa>');
    // a short list among long ones is left as it is, and counted with the rest of what the element holds
    const mixed = el('log', {}, [...list(3).children, el('other'), ...list(25).children]);
    expect(folds(listing(mixed)).map((fold) => [fold.key, fold.count])).toEqual([['/taxon~0', 25]]);
  });
});

describe('reading XML', () => {
  it('reads back what is written: elements, attributes, references, comments and text', () => {
    const tree = el('beast', { version: '10.5.0' }, [
      comment('The list of taxa'),
      el('taxa', { id: 'taxa' }, [el('taxon', { id: 'A|x' }, [el('date', { value: '2014.5', direction: 'forwards', units: 'years' })]), el('taxon', { id: 'B' })]),
      el('alignment', { id: 'alignment', dataType: 'nucleotide' }, [el('sequence', {}, [ref('taxon', 'A|x'), 'ACGT-N'])]),
    ]);
    expect(parseXml(serialize(tree))).toEqual({ root: tree, before: [] });
    expect(parseXml(serialize(tree, { spaceTopLevel: true })).root).toEqual(tree);
  });

  it('writes out what is escaped, in attributes and in text', () => {
    const tree = el('t', { id: 'A&B|"x"<1>' }, ['a<b&c']);
    expect(parseXml(serialize(tree)).root).toEqual(tree);
    expect(parseXml('<t a="&#65;&#x42;&apos;&unknown;">&quot;</t>').root).toEqual(el('t', { a: "AB'&unknown;" }, ['"']));
  });

  it('passes over the declaration, a DOCTYPE and processing instructions, and keeps the comments before the root', () => {
    const file = [
      '<?xml version="1.0" standalone="yes"?>',
      '<!-- Generated by BEAUTi v10.5.0 -->',
      '<!DOCTYPE beast [ <!ENTITY x "y"> ]>',
      '<!--       http://beast.community/       -->',
      "<beast version='10.5.0'>",
      '\t<?note this is passed over?>',
      '\t<a x = "1"   y="two words"/>',
      '\t<b><![CDATA[ 1 < 2 & 3 ]]></b>',
      '</beast>',
      '<!-- after -->',
      '',
    ].join('\r\n');
    expect(parseXml(file)).toEqual({
      root: el('beast', { version: '10.5.0' }, [el('a', { x: '1', y: 'two words' }), el('b', {}, ['1 < 2 & 3'])]),
      before: [comment('Generated by BEAUTi v10.5.0'), comment('http://beast.community/')],
    });
  });

  it('keeps text with elements beside it, without the white space around it', () => {
    const { root } = parseXml('<sequence>\n\t<taxon idref="A"/>\n\tACGT\n\tTTTT\n</sequence>');
    expect(root.children).toEqual([ref('taxon', 'A'), { kind: 'text', text: 'ACGT\n\tTTTT' }]);
  });

  it('says where a file that is not well formed goes wrong', () => {
    const message = (file: string): string => {
      try {
        parseXml(file);
      } catch (e) {
        return (e as Error).message;
      }
      return 'read';
    };
    expect(message('>A\nACGT\n')).toBe('Not an XML file: line 1 is not part of an element');
    expect(message('')).toBe('Not an XML file: line 1 is not part of an element');
    expect(message('<a>\n<b>\n</a>')).toBe('The XML cannot be read: line 3 closes "a", but the element that is open is "b" (line 2)');
    expect(message('<a>\n<b/>\n')).toBe('The XML cannot be read: the element "a" that starts on line 1 is never closed');
    expect(message('<a>\n<b x=1/>\n</a>')).toBe('The XML cannot be read: line 2 has a tag, a comment or an attribute that is not complete');
    expect(message('<a>\n<!-- never ends\n</a>')).toBe('The XML cannot be read: line 2 has a tag, a comment or an attribute that is not complete');
    expect(message('<a/>\n<b/>')).toBe('The XML cannot be read: line 2 is after the end of the root element');
    expect(message('<a/>\n</a>')).toBe('The XML cannot be read: line 2 is after the end of the root element');
  });

  it('reads a long file in one go', () => {
    const taxa = el('taxa', {}, Array.from({ length: 20000 }, (_, i) => el('sequence', {}, [ref('taxon', `t${i}`), 'ACGT'.repeat(50)])));
    const text = serialize(taxa);
    const started = Date.now();
    expect(parseXml(text).root.children).toHaveLength(20000);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
