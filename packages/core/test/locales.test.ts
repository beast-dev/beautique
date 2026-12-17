import { describe, expect, it } from 'vitest';
import { coreCatalogs, patternNames, patternProblem } from '../src/index';

/**
 * Checks of a set of catalogs against their English: used here for core's, and
 * by the tests of the app and of the modules for theirs.
 */
export function checkCatalogs(english: Record<string, string>, others: Record<string, Record<string, string | undefined>>): string[] {
  const problems: string[] = [];
  for (const [key, pattern] of Object.entries(english)) {
    const problem = patternProblem(pattern);
    if (problem) problems.push(`en ${key}: ${problem}`);
  }
  for (const [locale, catalog] of Object.entries(others)) {
    for (const [key, pattern] of Object.entries(catalog)) {
      if (pattern === undefined) continue;
      if (!(key in english)) {
        problems.push(`${locale} ${key}: there is no such key in English`);
        continue;
      }
      const problem = patternProblem(pattern);
      if (problem) problems.push(`${locale} ${key}: ${problem}`);
      else if (patternNames(pattern).join() !== patternNames(english[key]).join()) {
        problems.push(`${locale} ${key}: uses ${patternNames(pattern).join(', ') || 'nothing'}, where English uses ${patternNames(english[key]).join(', ') || 'nothing'}`);
      }
    }
  }
  return problems;
}

describe('core’s catalogs', () => {
  const { en, ...others } = coreCatalogs;

  it('have patterns that can be read, and translations that match their English', () => {
    expect(checkCatalogs(en, others)).toEqual([]);
  });

  it('are found out when they do not', () => {
    const english = { a: 'One {x}', b: '{n, plural, one {# thing} other {# things}}', c: 'See <step>here</step>' };
    expect(
      checkCatalogs(english, {
        xx: { a: 'Un {y}', b: '{n, plural, one {# chose}}', c: 'Voir ici', d: 'Rien' },
        yy: { a: 'Un {x}', b: '{n, plural, one {# chose} other {# choses}}', c: '<step>Ici</step>, voir' },
      }),
    ).toEqual([
      'xx a: uses y, where English uses x',
      'xx b: {n, plural, …} needs an "other" case',
      'xx c: uses nothing, where English uses <step>',
      'xx d: there is no such key in English',
    ]);
  });
});
