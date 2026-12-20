import { SvelteMap } from 'svelte/reactivity';

/**
 * What of the XML preview is folded. An element that is repeated many times in a row (`FOLD_FROM` of core
 * or more) is a run, and a run that is folded is shown as its first element alone. Every run is folded
 * until the reader opens it, and can be folded again; what was done to a run holds while the page is open,
 * and nothing of it is remembered from one visit to the next.
 */
class Folds {
  /** The runs that have been opened or folded, by their keys: whether each is open. */
  private told = new SvelteMap<string, boolean>();

  /** Whether the run with this key is shown in full. */
  readonly open = (key: string): boolean => this.told.get(key) ?? false;

  /** Opens or folds one run. */
  set(key: string, open: boolean): void {
    this.told.set(key, open);
  }
}

export const folds = new Folds();
