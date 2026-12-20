/**
 * For what scrolls the rows of a table inside its card (a `.scroller` that is given the height the
 * other parts of the card leave): keeps the card tall enough for a number of the rows to show.
 *
 * Such a card gives way when its panel is short of room, and its rows scroll under their headings.
 * Left to itself it would give way until no row showed at all, because what it holds besides the rows
 * is of no fixed height. So its least height is set here: the height of its other parts, and that of
 * the headings and of that many rows, or of all the rows when there are fewer. Below that the card
 * gives way no more, and the panel scrolls instead.
 *
 * It is worked out again whenever the card, what scrolls the rows, or the table changes size: when rows
 * come and go, when the window is resized, and when another part of the card takes more room or less.
 */
export function keepsRows(scroller: HTMLElement, count: number): { update(count: number): void; destroy(): void } {
  const card = scroller.parentElement as HTMLElement;
  const table = scroller.querySelector('table') as HTMLTableElement;

  const fit = (): void => {
    const rows = table.tBodies[0]?.rows;
    const last = rows?.[Math.min(count, rows.length) - 1] ?? table.tHead;
    const shown = last ? last.getBoundingClientRect().bottom - table.getBoundingClientRect().top : 0;
    // the other parts of the card, with its padding, and a bar to scroll sideways with where one takes room
    const around = card.getBoundingClientRect().height - scroller.clientHeight;
    const least = `${Math.ceil(around + shown)}px`;
    if (card.style.minHeight !== least) card.style.minHeight = least;
  };

  // a change made while sizes are being reported could not be laid out in the same frame: wait for the next
  let waiting = 0;
  const later = (): void => {
    cancelAnimationFrame(waiting);
    waiting = requestAnimationFrame(fit);
  };
  const resized = new ResizeObserver(later);
  for (const element of [card, scroller, table]) resized.observe(element);
  fit();

  return {
    update(now: number): void {
      count = now;
      fit();
    },
    destroy(): void {
      cancelAnimationFrame(waiting);
      resized.disconnect();
      card.style.minHeight = '';
    },
  };
}
