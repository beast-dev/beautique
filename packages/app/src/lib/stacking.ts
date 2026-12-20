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
 * painted, as its columns and as narrow as they go (`.measuring`). It is measured again whenever what
 * is in the table changes, and whenever the width that the table has to fit in does.
 */
export function stacks(table: HTMLTableElement, report: (stacked: boolean) => void): { destroy(): void } {
  const scroller = (table.closest('.scroller') ?? table.parentElement) as HTMLElement;

  const fit = (): void => {
    // the table is shorter and narrower while it is measured, and what scrolls it would be left wherever
    // that put it: it is put back where it was
    const { scrollTop, scrollLeft } = scroller;
    table.classList.add('measuring');
    const needed = table.offsetWidth;
    table.classList.remove('measuring');
    scroller.scrollTop = scrollTop;
    scroller.scrollLeft = scrollLeft;
    report(needed > scroller.clientWidth);
  };

  // a change made while sizes are being reported could not be laid out in the same frame: wait for the next
  let waiting = 0;
  const later = (): void => {
    cancelAnimationFrame(waiting);
    waiting = requestAnimationFrame(fit);
  };
  const resized = new ResizeObserver(later);
  resized.observe(scroller);
  const changed = new MutationObserver(fit);
  changed.observe(table, { childList: true, subtree: true, characterData: true });
  fit();

  return {
    destroy(): void {
      cancelAnimationFrame(waiting);
      resized.disconnect();
      changed.disconnect();
    },
  };
}
