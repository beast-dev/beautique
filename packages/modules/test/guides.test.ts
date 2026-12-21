import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DOI, moduleReferences, referenceLink } from '@beautique/core';
import { builtinModules, createRegistry } from '../src/index';

const src = fileURLToPath(new URL('../src', import.meta.url));

/** Every file under a folder whose name passes the test. */
function files(dir: string, test: (name: string) => boolean): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path, test) : test(name) ? [path] : [];
  });
}

describe('the guides of the built-in modules', () => {
  it('are there for every module: a file beside the module, which the module is given as its guide', () => {
    expect(builtinModules.filter((module) => !module.guide?.trim()).map((module) => module.id)).toEqual([]);
  });

  it('are each beside a module: none is left over from a module that was renamed', () => {
    const orphans = files(src, (name) => /\.guide(\.[A-Za-z-]+)?\.md$/.test(name)).filter((path) => !existsSync(path.replace(/\.guide(\.[A-Za-z-]+)?\.md$/, '.module.ts')));
    expect(orphans).toEqual([]);
  });

  it('have mathematics whose dollar signs pair up, so that none is left showing', () => {
    for (const module of builtinModules) {
      const text = (module.guide ?? '').replace(/\\\$/g, '');
      expect((text.match(/\$/g) ?? []).length % 2, module.id).toBe(0);
    }
  });

  it('are found by the registry as any text of a module is', () => {
    const registry = createRegistry();
    expect(registry.get('substitution.hky')?.guide).toContain('\\kappa');
  });
});

describe('the references of the built-in modules', () => {
  it('are citations in full, each with a DOI of the right form where it has one', () => {
    let count = 0;
    for (const module of builtinModules) {
      // the references are given as such, with their links: not in one line as `citation`
      expect(module.citation, module.id).toBeUndefined();
      for (const reference of moduleReferences(module)) {
        count++;
        // authors, the year in brackets, a title and where it was published
        expect(reference.text, module.id).toMatch(/^\p{Lu}.+ \(\d{4}\) .+\. .+\.$/u);
        if (reference.doi !== undefined) {
          expect(reference.doi, module.id).toMatch(DOI);
          expect(referenceLink(reference), module.id).toBe(`https://doi.org/${reference.doi}`);
        }
      }
    }
    expect(count).toBeGreaterThan(15);
  });
});
