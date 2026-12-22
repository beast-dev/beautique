/**
 * The panel on the right: the XML preview and the Guide, as two tabs of which one is in front.
 */

import { MediaQuery } from 'svelte/reactivity';

export type SideTab = 'xml' | 'guide';

/** Below this width the panel is not shown at all (see `aside` in app.css), and an explanation opens beside its button instead. */
const narrow = new MediaQuery('max-width: 840px');

/**
 * Widths in rem, which app.css has too (the columns of `.shell.with-preview`): the list of steps; the least the
 * main window is squeezed to before the panel gives way; and the least the panel is, below which it is hidden.
 * Together they are 60rem of the app's text, which is 14px: the 840px above.
 */
export const NAV = 13;
export const MAIN_MIN = 29;
export const SIDE_MIN = 18;

const WIDTH_KEY = 'beautique.sideWidth';

/** The size of a rem, in pixels. */
export const rem = (): number => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/** The width the panel was left at on an earlier visit, or half of what is beside the list of steps. */
function storedWidth(): number {
  try {
    const width = Number(localStorage.getItem(WIDTH_KEY));
    if (width > 0) return width;
  } catch {
    // no storage: the default
  }
  return Math.round((window.innerWidth - NAV * rem()) / 2);
}

class Side {
  /** Whether the panel is shown. */
  open = $state(true);
  /**
   * The width the panel is set to, in pixels. It keeps it as the window changes, until the main window
   * would be narrower than its least: then the panel is narrower than this, and comes back as there is room.
   */
  width = $state(storedWidth());
  /** The tab in front. */
  tab = $state<SideTab>('xml');
  /** Whether the Guide has been in front at all: until it has, it is not drawn. */
  guideUsed = $state(false);
  /** The (i) button whose entry of the Guide is marked, by the id of the button; null when none is. */
  highlighted = $state<string | null>(null);

  /** Whether the window is too narrow for the panel. */
  get narrow(): boolean {
    return narrow.current;
  }

  /** Whether the Guide can be read: the panel is shown and the Guide is in front. */
  get guideInFront(): boolean {
    return this.open && this.tab === 'guide' && !this.narrow;
  }

  /** Bring a tab to the front, showing the panel if it is hidden. */
  show(tab: SideTab): void {
    this.open = true;
    this.tab = tab;
    if (tab === 'guide') this.guideUsed = true;
  }

  /** Set the width of the panel, in pixels; and keep it for the next visit, unless it is one of many (while the panel is dragged). */
  resize(width: number, keep = true): void {
    if (!Number.isFinite(width)) return;
    this.width = Math.round(width);
    if (!keep) return;
    try {
      localStorage.setItem(WIDTH_KEY, String(this.width));
    } catch {
      // the width is then for this visit only
    }
  }
}

export const side = new Side();
