import { DOCUMENT_FORMAT, DOCUMENT_FORMAT_VERSION, ModuleRegistry } from '@beautique/core';
import type { AnalysisDocument, Catalog, ModuleDefinition } from '@beautique/core';
import { builtinBlocks } from './blocks';

/**
 * Built-in modules are discovered at build time: any file under this folder
 * named `*.module.ts` that default-exports a module definition is included.
 */
const discovered = import.meta.glob<ModuleDefinition>('./**/*.module.ts', { eager: true, import: 'default' });

/**
 * The guide of a built-in module is a markdown file beside it: `hky.guide.md` for `hky.module.ts`, and
 * `hky.guide.fr.md` for the same in French. (A module in a file of its own gives its guide as a string.)
 */
const guides = import.meta.glob<string>('./**/*.guide*.md', { eager: true, query: '?raw', import: 'default' });

/** The guide beside a module's file, in English (no language) or in a language. */
const guideOf = (modulePath: string, language?: string): string | undefined =>
  guides[modulePath.replace(/\.module\.ts$/, language ? `.guide.${language}.md` : '.guide.md')]?.trim();

export const builtinModules: ModuleDefinition[] = Object.keys(discovered)
  .sort()
  .map((path) => {
    const guide = guideOf(path);
    return guide === undefined ? discovered[path] : { ...discovered[path], guide };
  });

/** The guides of the built-in modules in other languages: by language, then by the id of the module. */
const translatedGuides: Record<string, Record<string, Catalog>> = {};
for (const path of Object.keys(guides)) {
  const match = /^(.*)\.guide\.([A-Za-z-]+)\.md$/.exec(path);
  const module = match && discovered[`${match[1]}.module.ts`];
  if (match && module) ((translatedGuides[match[2]] ??= {})[module.id] ??= {}).guide = guides[path].trim();
}

/**
 * The built-in modules and templates in other languages: one file for each
 * language under `locales/`, named by its code (`fr.ts`). See `locales/README.md`.
 */
export interface BuiltinTranslations {
  /** The text of each module by its id; the keys are those of a module's own `translations`. */
  modules?: Record<string, Catalog>;
  /** The title and description of each built-in template by its id. */
  templates?: Record<string, { title?: string; description?: string }>;
  /** The title and description of each built-in block by its id. */
  blocks?: Record<string, { title?: string; description?: string }>;
}

const translated = import.meta.glob<BuiltinTranslations>('./locales/*.ts', { eager: true, import: 'default' });

export const builtinTranslations: Record<string, BuiltinTranslations> = Object.fromEntries(
  Object.entries(translated).map(([path, translations]) => [path.replace(/^.*\/([^/]+)\.ts$/, '$1'), translations]),
);

/**
 * A registry of the built-in modules and any others given. The built-in
 * modules' translations are added as any other translations of modules are.
 */
export function createRegistry(extra: ModuleDefinition[] = []): ModuleRegistry {
  const registry = new ModuleRegistry([...builtinModules, ...extra]);
  for (const block of builtinBlocks) registry.addBlock(block);
  addBuiltinTranslations(registry);
  return registry;
}

export function addBuiltinTranslations(registry: ModuleRegistry): void {
  for (const [locale, translations] of Object.entries(builtinTranslations)) {
    registry.addTranslations({ [locale]: translations.modules ?? {} });
    registry.addBlockTranslations({ [locale]: translations.blocks ?? {} });
  }
  registry.addTranslations(translatedGuides);
}

/**
 * The template a new analysis starts from: HKY + gamma, strict clock,
 * constant-size coalescent, with dates detected from the taxon labels.
 */
export function defaultTemplate(): AnalysisDocument {
  return {
    format: DOCUMENT_FORMAT,
    formatVersion: DOCUMENT_FORMAT_VERSION,
    kind: 'template',
    name: 'analysis',
    data: {
      alignments: [],
      dates: { mode: 'auto', delimiter: '|', field: -1 },
      taxonIdStyle: 'label',
    },
    taxonSets: [],
    timelines: [],
    traits: [],
    partitions: [
      {
        id: 'partition',
        name: '',
        alignment: null,
        substitution: 'substitution',
        siteHeterogeneity: 'siteHeterogeneity',
        clock: 'clock',
      },
    ],
    tree: { tree: 'tree', startingTree: 'startingTree', treePrior: 'treePrior' },
    components: [
      { id: 'substitution', slot: 'substitution', module: 'substitution.hky', name: 'substitution', options: {} },
      {
        id: 'siteHeterogeneity',
        slot: 'siteHeterogeneity',
        module: 'siteHeterogeneity.gamma',
        name: 'siteHeterogeneity',
        options: {},
      },
      { id: 'clock', slot: 'clock', module: 'clock.strict', name: 'clock', options: {} },
      { id: 'tree', slot: 'tree', module: 'tree.timeTree', name: 'tree', options: {} },
      { id: 'startingTree', slot: 'startingTree', module: 'startingTree.random', name: 'startingTree', options: {} },
      { id: 'treePrior', slot: 'treePrior', module: 'treePrior.constant', name: 'treePrior', options: {} },
    ],
    parameters: {},
    operators: {},
    mcmc: {},
    template: {
      description: 'HKY + gamma, strict clock, constant-size coalescent.',
      ask: ['name', 'mcmc.chainLength'],
    },
  };
}

export * from './templates';
export * from './import/beast-xml';
export * from './blocks';
export * from './upgrade';
export * from './skygrid';
