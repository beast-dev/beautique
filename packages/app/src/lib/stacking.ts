/**
 * For a table with a column of words (the cells `.prose`) that is given again, a row at a time, under
 * the row it belongs to (the rows `tr.caption`): says which of the two is to be shown.
 *
 * The words are a column while there is room for one: while the table, with its names and values
 * unbroken and that column no narrower than its styles let it be, fits in what scrolls it. When there
 * is not, the table is "stacked": the column is left out, and each row's words are under it instead,
 * so that nothing is cut short and the table need not be scrolled sideways.
 *
 * The room that the columns need is measured by laying the table out, for a moment that is never
 * painted, as its columns and as narrow as they go (`.measuring`). It is measured when what is in the
 * table changes, and kept: when the width that the table has to fit in changes, as it does again and
 * again while the window or the panel beside it is resized, the two widths are only compared. That is
 * done at once, so that the table is never drawn at a width that it has not been fitted to.
 */
export function stacks(table: HTMLTableElement, report: (stacked: boolean) => void): { destroy(): void } {
  const scroller = (table.closest('.scroller') ?? table.parentElement) as HTMLElement;
  let needed = 0;
  let stacked: boolean | undefined;

  const compare = (room: number): void => {
    const now = needed > room;
    if (now !== stacked) report((stacked = now));
  };
  const fit = (): void => {
    // the table is shorter and narrower while it is measured, and what scrolls it would be left wherever
    // that put it: it is put back where it was
    const { scrollTop, scrollLeft } = scroller;
    table.classList.add('measuring');
    needed = table.offsetWidth;
    table.classList.remove('measuring');
    scroller.scrollTop = scrollTop;
    scroller.scrollLeft = scrollLeft;
    compare(scroller.clientWidth);
  };

  const resized = new ResizeObserver(() => compare(scroller.clientWidth));
  resized.observe(scroller);
  const changed = new MutationObserver(fit);
  changed.observe(table, { childList: true, subtree: true, characterData: true });
  fit();

  return {
    destroy(): void {
      resized.disconnect();
      changed.disconnect();
    },
  };
}
