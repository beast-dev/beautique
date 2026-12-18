/**
 * Blocks: ready-made parts of an analysis that are put together to build one quickly. A block sets one
 * part of the design (the substitution process, the clock, the model of the tree, the evolution of a
 * trait) in the analysis as it stands, and leaves the rest alone. Blocks are grouped into categories of
 * related ones. The built-in modules offer some; a module file can offer more.
 *
 * A block is not a template. A template is a whole design, saved without data, that says what data and
 * settings must be given to use it, mainly for the command line.
 */

import type { AlignmentData, MetadataTable } from './data';
import type { AnalysisDocument } from './document';
import { Msg } from './i18n';

/** The data that is loaded, for a block that reads something from it (the columns of a table, say). */
export interface BlockData {
  alignments: AlignmentData[];
  tables: MetadataTable[];
}

export interface BlockDefinition {
  /** Unique among blocks: `<category>.<name>` by convention. */
  id: string;
  /**
   * The group of related blocks it is listed with: `substitution`, `clock`, `tree` or `traits`, or a
   * name of the block's own, which is shown as it is written.
   */
  category: string;
  title: string;
  description: string;
  /** The ids of blocks it cannot be used with. A block cannot be put in while one of these is in. */
  conflicts?: string[];
  /** Put the block into the analysis, changing the document in place. */
  apply(doc: AnalysisDocument, data: BlockData): void;
  /** Whether the analysis is as the block leaves it: nothing is recorded, the document is asked. */
  isOn(doc: AnalysisDocument): boolean;
  /**
   * Take the block out again, for a block that adds something. A block without this is one of several
   * ways to set the same thing, and is taken out by putting another in.
   */
  remove?(doc: AnalysisDocument): void;
  /** The title and description in other languages, by language code. */
  translations?: Record<string, { title?: string; description?: string }>;
}

/** The categories that have a name in the app, in the order they are listed; others follow, in the order they are met. */
export const BLOCK_CATEGORIES = ['substitution', 'clock', 'tree', 'traits'] as const;

/** The categories of some blocks, in the order they are listed. */
export function blockCategories(blocks: BlockDefinition[]): string[] {
  const known: readonly string[] = BLOCK_CATEGORIES;
  const met = [...new Set(blocks.map((block) => block.category))];
  return [...known.filter((category) => met.includes(category)), ...met.filter((category) => !known.includes(category))];
}

/** The blocks now in the analysis that a block cannot be used with: those it names, and those that name it. */
export function blockConflicts(block: BlockDefinition, blocks: BlockDefinition[], doc: AnalysisDocument): BlockDefinition[] {
  return blocks.filter(
    (other) => other !== block && (block.conflicts?.includes(other.id) || other.conflicts?.includes(block.id)) && other.isOn(doc),
  );
}

/**
 * Put a block in, or take it out if it is in and can be taken out. Nothing is done for a block that
 * cannot be used with one that is in.
 */
export function toggleBlock(block: BlockDefinition, blocks: BlockDefinition[], doc: AnalysisDocument, data: BlockData): void {
  if (block.isOn(doc)) block.remove?.(doc);
  else if (blockConflicts(block, blocks, doc).length === 0) block.apply(doc, data);
}

/** The key of a block's title or description, for its translations. */
export function blockKey(id: string, part: 'title' | 'description'): string {
  return `block:${id}:${part}`;
}

/** The title of a block, as a message that can be translated. */
export function blockTitle(block: BlockDefinition): Msg {
  return new Msg(blockKey(block.id, 'title'), {}, block.title);
}

/** The description of a block, as a message that can be translated. */
export function blockDescription(block: BlockDefinition): Msg {
  return new Msg(blockKey(block.id, 'description'), {}, block.description);
}

/** Whether something a file exports is a block. */
export function isBlock(value: unknown): value is BlockDefinition {
  const block = value as Partial<BlockDefinition> | null;
  return !!block && typeof block === 'object' && typeof block.id === 'string' && typeof block.category === 'string' && typeof block.apply === 'function' && typeof block.isOn === 'function';
}
