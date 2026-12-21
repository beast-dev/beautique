/**
 * What the Guide says about the parts of the panel in the main window.
 *
 * Each (i) button (`Info.svelte`) has an entry here for as long as it is on the page. So the Guide has an
 * entry for each control that has an explanation, in the order of the controls, and an entry comes, goes or
 * changes with its control: nothing has to say when.
 */

import type { Reference } from '@beautique/core';
import { SvelteMap } from 'svelte/reactivity';

export interface GuideEntry {
  /** The heading of the entry. */
  title: string;
  /** What kind of thing the heading names, written small over it: the slot of a model. */
  kicker?: string;
  /** The explanation in short, already in the language in use. Read as markdown. */
  text?: string;
  /**
   * More, as markdown that has not been through a translator (a module's guide): in the pseudo-language its
   * words are accented where it is drawn.
   */
  guide?: string;
  /** What each of the choices of an option means. */
  choices?: { label: string; help: string }[];
  /** What to cite. */
  references?: Reference[];
  /** The entry is of a part of the one before it that is not: an option of a model. */
  sub: boolean;
  /** The button, which says where the entry comes among the others. */
  button: HTMLElement;
}

/** The entries by the id of their button. */
export const entries = new SvelteMap<string, GuideEntry>();

/** One entry of the Guide as it is drawn: of one button, or of several that say the same. */
export interface GuideSection extends Omit<GuideEntry, 'button'> {
  /** The ids of its buttons, in the order of the page; the first also names the section's element. */
  ids: string[];
}

const same = (a: GuideEntry, b: GuideEntry): boolean =>
  a.title === b.title &&
  a.kicker === b.kicker &&
  a.text === b.text &&
  a.guide === b.guide &&
  a.sub === b.sub &&
  JSON.stringify(a.choices) === JSON.stringify(b.choices) &&
  JSON.stringify(a.references) === JSON.stringify(b.references);

/**
 * The entries in the order of their buttons on the page. Two that say the same (the same model chosen for
 * two partitions) are one section.
 */
export function sections(): GuideSection[] {
  const list = [...entries].filter(([, entry]) => entry.button.isConnected);
  list.sort(([, a], [, b]) => (a.button.compareDocumentPosition(b.button) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  const found: { entry: GuideEntry; section: GuideSection }[] = [];
  for (const [id, entry] of list) {
    const twin = found.find((other) => same(other.entry, entry));
    if (twin) {
      twin.section.ids.push(id);
    } else {
      const { button: _, ...rest } = entry;
      found.push({ entry, section: { ...rest, ids: [id] } });
    }
  }
  return found.map((f) => f.section);
}

/** The id of the element of a section, which its buttons say they control. */
export const sectionId = (id: string): string => `guide-${id}`;

/** A value that goes into an explanation, written so that markdown takes nothing in it for markup. */
export const literal = (text: string): string => text.replace(/[\\`*_{}[\]<>()#+\-.!|~$&]/g, '\\$&');
