import { SvelteMap } from 'svelte/reactivity';

const STORED = 'beautique.preview.repeats';

function stored(): string | null {
  try {
    return localStorage.getItem(STORED);
  } catch {
    return null;
  }
}

/**
 * What of the XML preview is folded. An element that is repeated many times in a row (`FOLD_FROM` of core
 * or more) is a run, and a run that is folded is shown as its first element alone. The option of the preview says whether runs
 * are folded, all of them; the reader can then open or fold one run at a time, which holds for that run
 * until the option is next set. The option is remembered from one visit to the next, and what was done
 * to one run or another is not.
 */
class Folds {
  private folded = $state(stored() !== 'shown');
  /** The runs that have been opened or folded one at a time, by their keys: whether each is open. */
  private told = new SvelteMap<string, boolean>();

  /** Whether runs are folded. Setting it folds or opens every run. */
  get all(): boolean {
    return this.folded;
  }

  set all(folded: boolean) {
    this.folded = folded;
    this.told.clear();
    try {
      localStorage.setItem(STORED, folded ? 'folded' : 'shown');
    } catch {
      // the choice is not remembered, that is all
    }
  }

  /** Whether the run with this key is shown in full. */
  readonly open = (key: string): boolean => this.told.get(key) ?? !this.folded;

  /** Opens or folds one run. */
  set(key: string, open: boolean): void {
    this.told.set(key, open);
  }
}

export const folds = new Folds();
