import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AppLanguage } from '../src/lib/i18n.svelte';
import { en } from '../src/locales/en/index';
import { checkCatalogs } from '../../core/test/locales.test';

const languages = import.meta.glob<AppLanguage>('../src/locales/*.ts', { eager: true, import: 'default' });

/** Every source file of the app, as text. */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'locales' ? [] : sources(path);
    return /\.(svelte|ts)$/.test(entry.name) ? [readFileSync(path, 'utf8')] : [];
  });
}

describe('the app’s catalogs', () => {
  it('have patterns that can be read, and translations that match their English', () => {
    const others = Object.fromEntries(Object.entries(languages).map(([path, language]) => [path, language.messages]));
    expect(checkCatalogs(en, others)).toEqual([]);
    for (const [path, language] of Object.entries(languages)) expect(language.name, path).toBeTruthy();
  });

  it('name every step, so that the list of steps is in the language chosen', () => {
    const steps = Object.keys(en).filter((key) => key.startsWith('step.')) as (keyof typeof en)[];
    expect(steps.length).toBeGreaterThan(0);
    for (const [path, language] of Object.entries(languages)) {
      expect(steps.filter((key) => !language.messages[key]), path).toEqual([]);
    }
  });

  it('have no text that nothing uses', () => {
    const code = sources(join(__dirname, '../src')).join('\n');
    // a key is used by name, or made from its start: t(`step.${id}`)
    const used = (key: string): boolean => {
      if (code.includes(`'${key}'`) || code.includes(`"${key}"`)) return true;
      const parts = key.split('.');
      for (let n = parts.length - 1; n > 0; n--) {
        if (code.includes(`\`${parts.slice(0, n).join('.')}.\${`)) return true;
      }
      return false;
    };
    expect(Object.keys(en).filter((key) => !used(key))).toEqual([]);
  });
});
