/**
 * Mathematics for the Guide, set by KaTeX. KaTeX and its fonts are fetched when the first piece of
 * mathematics is drawn and not before, so that the app starts no slower for having them.
 */

type Engine = (typeof import('katex'))['default'];

let engine = $state.raw<Engine | null>(null);
let asked = false;
const done = new Map<string, string | null>();

function load(): void {
  asked = true;
  void Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(
    ([katex]) => (engine = katex.default),
    // without KaTeX the mathematics stays as it was written
    () => undefined,
  );
}

/**
 * A piece of TeX as HTML, or null when it cannot be drawn: KaTeX is not here yet (what is drawn with this
 * is drawn again when it is), or the TeX is not something KaTeX can read. It is then shown as written.
 *
 * The HTML is made by KaTeX from the TeX: nothing of the text is copied into it as markup, and the
 * commands of TeX that could reach outside it (`\href`, `\includegraphics`) are off.
 */
export function typeset(tex: string, display: boolean): string | null {
  if (!engine) {
    if (!asked) load();
    return null;
  }
  const key = (display ? 'D' : 'I') + tex;
  let html = done.get(key);
  if (html === undefined) {
    try {
      html = engine.renderToString(tex, { displayMode: display, throwOnError: true, strict: 'ignore', trust: false, output: 'htmlAndMathml' });
    } catch {
      html = null;
    }
    done.set(key, html);
  }
  return html;
}
