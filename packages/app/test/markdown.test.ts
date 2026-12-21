import type { Token } from 'marked';
import { describe, expect, it } from 'vitest';
import { literal } from '../src/lib/guide-entries.svelte';
import { decode, lex, linkTarget } from '../src/lib/markdown';

/** The tokens of some markdown in short: the kind of each, with its text, its TeX or where it links to. */
function shape(tokens: Token[]): unknown[] {
  return tokens.map((token) => {
    const t = token as Token & { tokens?: Token[]; text?: string; display?: boolean; href?: string };
    if (t.type === 'math') return `${t.display ? 'MATH' : 'math'}:${t.text}`;
    if (t.type === 'link') return `link:${t.href}`;
    return t.tokens ? { [t.type]: shape(t.tokens) } : `${t.type}:${t.text ?? ''}`;
  });
}

describe('markdown for the Guide', () => {
  it('reads mathematics between dollar signs, and leaves sums of money alone', () => {
    expect(shape(lex('The size is $N(t) = N_0 e^{-rt}$, so it costs $5 and $6 or \\$7.'))).toEqual([
      { paragraph: ['text:The size is ', 'math:N(t) = N_0 e^{-rt}', 'text:, so it costs $5 and $6 or ', 'escape:$', 'text:7.'] },
    ]);
    expect(shape(lex('a $x$-axis, $\\alpha$ and $a\\$b$'))).toEqual([{ paragraph: ['text:a ', 'math:x', 'text:-axis, ', 'math:\\alpha', 'text: and ', 'math:a\\$b'] }]);
    // emphasis and the like are not looked for inside it
    expect(shape(lex('$a_1 * b_2 * c$'))).toEqual([{ paragraph: ['math:a_1 * b_2 * c'] }]);
  });

  it('sets mathematics out on its own when it is between double dollar signs on its own lines', () => {
    expect(shape(lex('Before\n$$\nt_d = \\frac{\\ln 2}{r}\n$$\nafter'))).toEqual([{ paragraph: ['text:Before'] }, 'MATH:t_d = \\frac{\\ln 2}{r}', { paragraph: ['text:after'] }]);
    expect(shape(lex('$$x^2$$'))).toEqual(['MATH:x^2']);
    // within a line it stays in the line
    expect(shape(lex('so $$x^2$$ here'))).toEqual([{ paragraph: ['text:so ', 'math:x^2', 'text: here'] }]);
  });

  it('makes a DOI written bare a link to the paper, without the punctuation after it', () => {
    expect(shape(lex('See doi:10.1093/molbev/mss265. And (doi:10.1016/0304-4149(82)90011-4), or https://doi.org/10.1/x.'))).toEqual([
      {
        paragraph: [
          'text:See ',
          'link:https://doi.org/10.1093/molbev/mss265',
          'text:. And (',
          'link:https://doi.org/10.1016/0304-4149(82)90011-4',
          'text:), or ',
          'link:https://doi.org/10.1/x',
          'text:.',
        ],
      },
    ]);
    // what is shown is the DOI as it was written
    const link = (lex('doi:10.1093/ve/vey016')[0] as { tokens: { text: string; tokens: { text: string }[] }[] }).tokens[0];
    expect(link.tokens.map((t) => t.text)).toEqual(['doi:10.1093/ve/vey016']);
    // inside a link that is written out, it is the words of that link and goes where the link does
    expect(shape(lex('[doi:10.1/x](https://example.org)'))).toEqual([{ paragraph: ['link:https://example.org'] }]);
  });

  it('keeps HTML as tokens of its own, which are drawn as text', () => {
    expect(shape(lex('<b>bold</b> and <script>x</script>'))).toEqual([{ paragraph: ['html:<b>', 'text:bold', 'html:</b>', 'text: and ', 'html:<script>', 'text:x', 'html:</script>'] }]);
    expect(lex('<div onclick="x()">block</div>')[0].type).toBe('html');
  });

  it('follows links to the web and to panels of the app, and no others', () => {
    const steps = ['dates', 'timelines'];
    expect(linkTarget('https://beast.community', steps)).toEqual({ kind: 'web', href: 'https://beast.community' });
    expect(linkTarget('doi:10.1093/ve/vey016', steps)).toEqual({ kind: 'web', href: 'https://doi.org/10.1093/ve/vey016' });
    expect(linkTarget('step:dates', steps)).toEqual({ kind: 'step', step: 'dates' });
    expect(linkTarget('step:nowhere', steps)).toEqual({ kind: 'none' });
    expect(linkTarget('javascript:alert(1)', steps)).toEqual({ kind: 'none' });
    expect(linkTarget('data:text/html,<script>x</script>', steps)).toEqual({ kind: 'none' });
    expect(linkTarget('other.html', steps)).toEqual({ kind: 'none' });
  });

  it('shows character references as their characters', () => {
    expect(decode('a &amp; b &lt; c &#8211; d &#x2014; e &nosuch; f')).toBe('a & b < c – d — e &nosuch; f');
    expect(decode('plain')).toBe('plain');
  });

  it('can be given a value in which nothing is markup', () => {
    const name = 'my_*gene*_[1].log $x$ <b>';
    const [paragraph] = lex(`The file ${literal(name)} is written.`) as { tokens: Token[] }[];
    expect(paragraph.tokens.map((t) => (t as { text?: string }).text ?? '').join('')).toBe(`The file ${name} is written.`);
    expect(paragraph.tokens.every((t) => t.type === 'text' || t.type === 'escape')).toBe(true);
  });
});
