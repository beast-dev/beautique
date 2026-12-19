import { describe, expect, it } from 'vitest';
import {
  alignmentFromFasta,
  bindData,
  blockCategories,
  blockConflicts,
  blockTitle,
  createTranslator,
  generate,
  parseTable,
  readModuleFile,
  toggleBlock,
  type AnalysisDocument,
  type BlockData,
  type BlockDefinition,
} from '@beautique/core';
import { builtinBlocks, builtinTranslations, createRegistry, defaultTemplate } from '../src/index';

const registry = createRegistry();

const FASTA = `>A|Guinea|2014-03-01
ACGTACGTACGT
>B|Guinea|2014-06-15
ACGTACGTAAGT
>C|Liberia|2014-09-30
ACGAACGTAAGT
>D|Liberia|2015-01-20
ACGAACGTCAGT
`;
const TABLE = `taxon,Lat,Long
A,9.5,-13.7
B,9.6,-13.6
C,6.3,-10.8
D,8.5,-13.2
`;

function project(): { doc: AnalysisDocument; data: BlockData } {
  const alignments = [alignmentFromFasta(FASTA, 'alignment-1', 'genomes')];
  const tables = [parseTable(TABLE, 'table-1', 'places')];
  const doc = bindData(defaultTemplate(), alignments);
  doc.data.tables = tables;
  return { doc, data: { alignments, tables } };
}

function xmlOf(doc: AnalysisDocument): string {
  const result = generate(doc, registry);
  expect(result.issues.filter((i) => i.severity === 'error').map((i) => i.message)).toEqual([]);
  return result.xml as string;
}

const block = (id: string): BlockDefinition => registry.blocks.find((b) => b.id === id) as BlockDefinition;
const on = (doc: AnalysisDocument): string[] => registry.blocks.filter((b) => b.isOn(doc)).map((b) => b.id);

describe('the built-in blocks', () => {
  it('have unique ids, in the categories of the app, and are those of the registry', () => {
    expect(new Set(builtinBlocks.map((b) => b.id)).size).toBe(builtinBlocks.length);
    expect(blockCategories(builtinBlocks)).toEqual(['substitution', 'clock', 'tree', 'traits']);
    expect(registry.blocks).toEqual(builtinBlocks);
    for (const b of builtinBlocks) expect(b.id.startsWith(`${b.category}.`)).toBe(true);
  });

  it('say which of them the default analysis is made of', () => {
    expect(on(defaultTemplate())).toEqual(['substitution.hky', 'clock.strict', 'tree.constant']);
    expect(on(project().doc)).toEqual(['substitution.hky', 'clock.strict', 'tree.constant']);
  });

  it('each give an analysis that can be generated, put into the default one with data', () => {
    for (const b of builtinBlocks) {
      const { doc, data } = project();
      toggleBlock(b, builtinBlocks, doc, data);
      expect(b.isOn(doc), b.id).toBe(true);
      xmlOf(doc);
    }
  });

  it('are combined: one of each kind, each leaving the rest of the design as it was', () => {
    const { doc, data } = project();
    for (const id of ['substitution.gtr', 'clock.relaxed', 'tree.skygrid', 'traits.discrete', 'substitution.codon']) {
      toggleBlock(block(id), builtinBlocks, doc, data);
    }
    // the codon positions each took the model that was there
    expect(on(doc)).toEqual(['substitution.gtr', 'substitution.codon', 'clock.relaxed', 'tree.skygrid', 'traits.discrete']);
    const xml = xmlOf(doc);
    expect(xml).toContain('<gtrModel id="CP1+2.gtr">');
    expect(xml).toContain('<discretizedBranchRates id="branchRates">');
    expect(xml).toContain('<gmrfSkyGridLikelihood id="skygrid">');
    expect(xml).toContain('id="location.');
    // discrete phylogeography reconstructs the places of ancestors, for the trees to have them
    expect(xml).toMatch(/<trait name="location.states" tag="location">\s*<ancestralTreeLikelihood idref="location.treeLikelihood"\/>/);
    // another of a kind takes the place of the one that was in
    toggleBlock(block('tree.exponential'), builtinBlocks, doc, data);
    expect(on(doc)).toContain('tree.exponential');
    expect(on(doc)).not.toContain('tree.skygrid');
    // one that is in is not put in again, and one that adds something is taken out by choosing it again
    toggleBlock(block('substitution.gtr'), builtinBlocks, doc, data);
    toggleBlock(block('substitution.codon'), builtinBlocks, doc, data);
    toggleBlock(block('traits.discrete'), builtinBlocks, doc, data);
    expect(on(doc)).toEqual(['substitution.gtr', 'clock.relaxed', 'tree.exponential']);
    expect(doc.traits).toEqual([]);
    xmlOf(doc);
  });

  it('read what they need from the data that is loaded', () => {
    const { doc, data } = project();
    toggleBlock(block('traits.continuous'), builtinBlocks, doc, data);
    expect(doc.traits?.[0].sources).toEqual([
      { kind: 'column', table: 'table-1', column: 'Lat' },
      { kind: 'column', table: 'table-1', column: 'Long' },
    ]);
    expect(xmlOf(doc)).toContain('coordinates');
    // the reproductive number through time makes a timeline of months when there is none, and uses the one there is
    toggleBlock(block('tree.birthDeathEpochs'), builtinBlocks, doc, data);
    expect(doc.timelines?.map((t) => t.name)).toEqual(['months']);
    const again = project();
    again.doc.timelines = [{ id: 'timeline-7', name: 'eras', kind: 'regular', epochCount: 3, duration: 2, units: 'months' }];
    toggleBlock(block('tree.birthDeathEpochs'), builtinBlocks, again.doc, again.data);
    expect(again.doc.timelines).toHaveLength(1);
    expect(again.doc.components.find((c) => c.slot === 'treePrior')?.options.timeline).toBe('timeline-7');
  });

  it('are translated, by ids of blocks that exist', () => {
    const t = createTranslator('fr', registry.source);
    expect(t(blockTitle(block('clock.strict')))).toBe('Strict clock');
    expect(t(blockTitle(block('tree.constant')))).toBe('Population constante');
    expect(createTranslator('en', registry.source)(blockTitle(block('tree.constant')))).toBe('Constant population');
    for (const [locale, translations] of Object.entries(builtinTranslations)) {
      for (const id of Object.keys(translations.blocks ?? {})) expect(builtinBlocks.some((b) => b.id === id), `${locale}: ${id}`).toBe(true);
    }
  });
});

describe('blocks of other modules', () => {
  const mine: BlockDefinition = {
    id: 'mine.relaxedSkygrid',
    category: 'My models',
    title: 'Mine',
    description: 'A block of my own.',
    conflicts: ['clock.strict'],
    apply: (doc) => void (doc.mcmc.chainLength = 1234),
    isOn: (doc) => doc.mcmc.chainLength === 1234,
    remove: (doc) => void delete doc.mcmc.chainLength,
    translations: { fr: { title: 'Le mien' } },
  };

  it('are read from a module file, registered once, and listed in a category of their own after the others', () => {
    expect(readModuleFile({ default: [mine] })).toEqual({ modules: [], translations: [], blocks: [mine] });
    const own = createRegistry();
    own.addBlock(mine);
    expect(() => own.addBlock(mine)).toThrow('A block with id "mine.relaxedSkygrid" is already registered');
    expect(() => own.addBlock({ id: 'x' } as BlockDefinition)).toThrow('Not a BEAUtique block');
    expect(blockCategories(own.blocks)).toEqual(['substitution', 'clock', 'tree', 'traits', 'My models']);
    expect(createTranslator('fr', own.source)(blockTitle(mine))).toBe('Le mien');
  });

  it('cannot be put in while a block they conflict with is in, whichever of the two says so', () => {
    const own = createRegistry();
    own.addBlock(mine);
    const { doc, data } = project();
    expect(blockConflicts(mine, own.blocks, doc).map((b) => b.id)).toEqual(['clock.strict']);
    toggleBlock(mine, own.blocks, doc, data);
    expect(mine.isOn(doc)).toBe(false);
    toggleBlock(block('clock.relaxed'), own.blocks, doc, data);
    toggleBlock(mine, own.blocks, doc, data);
    expect(mine.isOn(doc)).toBe(true);
    // and the strict clock cannot be put back while it is in
    expect(blockConflicts(block('clock.strict'), own.blocks, doc).map((b) => b.id)).toEqual(['mine.relaxedSkygrid']);
    toggleBlock(block('clock.strict'), own.blocks, doc, data);
    expect(block('clock.strict').isOn(doc)).toBe(false);
    toggleBlock(mine, own.blocks, doc, data);
    expect(mine.isOn(doc)).toBe(false);
  });
});
