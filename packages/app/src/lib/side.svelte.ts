/**
 * The panel on the right: the XML preview and the Guide, as two tabs of which one is in front.
 */

import { MediaQuery } from 'svelte/reactivity';

export type SideTab = 'xml' | 'guide';

/** Below this width the panel is not shown at all (see `aside` in app.css), and an explanation opens beside its button instead. */
const narrow = new MediaQuery('max-width: 60rem');

class Side {
  /** Whether the panel is shown. */
  open = $state(true);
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

  /** What a button for a tab in the header does: bring the tab to the front, or hide the panel if it is in front already. */
  toggle(tab: SideTab): void {
    if (this.open && this.tab === tab) this.open = false;
    else this.show(tab);
  }
}

export const side = new Side();
