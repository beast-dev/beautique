import { blockKey, isBlock, type BlockDefinition } from './blocks';
import { LocalisedError, msg } from './i18n';
import { MODULE_API_VERSION, moduleKey, SLOTS, type ModuleDefinition, type ModuleTranslations, type Slot } from './module-api';
import type { Catalog, Source } from './i18n';

/**
 * Translations of modules that come apart from them, so that a module can be
 * translated by someone other than its author: for each language, the text of
 * each module by its id (see `ModuleTranslations` for the keys).
 */
export type TranslationPack = Record<string, Record<string, Catalog>>;

/** Holds the modules available to an app or CLI session. */
export class ModuleRegistry {
  private modules = new Map<string, ModuleDefinition>();
  /** Text by language and then by the full key of the string (see `moduleKey`). */
  private text = new Map<string, Map<string, string>>();
  private blockList: BlockDefinition[] = [];

  constructor(modules: ModuleDefinition[] = []) {
    for (const module of modules) this.register(module);
  }

  register(module: ModuleDefinition): void {
    if (!module || typeof module !== 'object' || typeof module.generate !== 'function') {
      throw new LocalisedError(msg('registry.notModule'));
    }
    if (module.apiVersion !== MODULE_API_VERSION) {
      throw new LocalisedError(msg('registry.apiVersion', { id: module.id, version: module.apiVersion, supported: MODULE_API_VERSION }));
    }
    if (!SLOTS.includes(module.slot)) {
      throw new LocalisedError(msg('registry.slot', { id: module.id, slot: module.slot }));
    }
    if (this.modules.has(module.id)) {
      throw new LocalisedError(msg('registry.duplicate', { id: module.id }));
    }
    this.modules.set(module.id, module);
    this.addModuleTranslations(module.id, module.translations ?? {});
  }

  /** Add a block: a ready-made part of an analysis, offered with those of its category. */
  addBlock(block: BlockDefinition): void {
    if (!isBlock(block)) throw new LocalisedError(msg('registry.notBlock'));
    if (this.blockList.some((other) => other.id === block.id)) throw new LocalisedError(msg('registry.duplicateBlock', { id: block.id }));
    this.blockList.push(block);
    this.addBlockTranslations(Object.fromEntries(Object.entries(block.translations ?? {}).map(([locale, text]) => [locale, { [block.id]: text }])));
  }

  /** Add translations of the titles and descriptions of blocks, by language and then by the id of the block. */
  addBlockTranslations(translations: Record<string, Record<string, { title?: string; description?: string }>>): void {
    for (const [locale, byBlock] of Object.entries(translations)) {
      let text = this.text.get(locale);
      if (!text) this.text.set(locale, (text = new Map()));
      for (const [id, parts] of Object.entries(byBlock)) {
        if (parts.title !== undefined) text.set(blockKey(id, 'title'), parts.title);
        if (parts.description !== undefined) text.set(blockKey(id, 'description'), parts.description);
      }
    }
  }

  /** The blocks, in the order they were added. */
  get blocks(): BlockDefinition[] {
    return [...this.blockList];
  }

  private addModuleTranslations(moduleId: string, translations: ModuleTranslations): void {
    for (const [locale, catalog] of Object.entries(translations)) {
      let text = this.text.get(locale);
      if (!text) this.text.set(locale, (text = new Map()));
      for (const [key, value] of Object.entries(catalog ?? {})) text.set(moduleKey(moduleId, key), value);
    }
  }

  /** Add translations of modules, replacing any they or an earlier file gave for the same strings. */
  addTranslations(pack: TranslationPack): void {
    for (const [locale, byModule] of Object.entries(pack)) {
      for (const [moduleId, catalog] of Object.entries(byModule ?? {})) this.addModuleTranslations(moduleId, { [locale]: catalog });
    }
  }

  /** The translation of a string of a module, by its full key. */
  translation(locale: string, key: string): string | undefined {
    return this.text.get(locale)?.get(key);
  }

  /** The modules' translations, as a place for a translator to look (see `createTranslator`). */
  get source(): Source {
    return (locale, key) => this.translation(locale, key);
  }

  /** The languages that any module has text in. */
  locales(): string[] {
    return [...this.text.keys()];
  }

  get(id: string): ModuleDefinition | undefined {
    return this.modules.get(id);
  }

  /** The modules of a slot, in their `order`, and those without in the order they were loaded. */
  bySlot(slot: Slot): ModuleDefinition[] {
    return this.all()
      .filter((m) => m.slot === slot)
      .map((module, loaded) => ({ module, loaded }))
      .sort((a, b) => (a.module.order ?? Infinity) - (b.module.order ?? Infinity) || a.loaded - b.loaded)
      .map(({ module }) => module);
  }

  all(): ModuleDefinition[] {
    return [...this.modules.values()];
  }
}

/** What a loaded file holds: modules, translations of modules, or both. */
export interface ModuleFile {
  modules: ModuleDefinition[];
  translations: TranslationPack[];
  blocks: BlockDefinition[];
}

/**
 * The contents of a loaded ES module. Its default export is a module
 * definition, a block, a translation file (`{ translations: { fr: { '<module id>': {…} } } }`),
 * or an array of any of these. Throws if it is none of these.
 */
export function readModuleFile(exports: unknown): ModuleFile {
  const value = (exports as { default?: unknown } | null)?.default;
  const items = (Array.isArray(value) ? value : [value]) as unknown[];
  const file: ModuleFile = { modules: [], translations: [], blocks: [] };
  for (const item of items) {
    const candidate = item as (Partial<ModuleDefinition> & { translations?: unknown }) | null;
    if (isBlock(item)) {
      file.blocks.push(item);
    } else if (candidate && typeof candidate === 'object' && typeof candidate.id === 'string') {
      file.modules.push(candidate as ModuleDefinition);
    } else if (candidate && typeof candidate === 'object' && candidate.translations !== undefined) {
      const pack = candidate.translations as unknown as TranslationPack;
      const isCatalogs = (v: unknown): boolean => !!v && typeof v === 'object' && Object.values(v).every((c) => !!c && typeof c === 'object');
      if (!isCatalogs(pack) || !Object.values(pack).every(isCatalogs)) throw new LocalisedError(msg('registry.notTranslations'));
      file.translations.push(pack);
    } else {
      throw new LocalisedError(msg('registry.notFile'));
    }
  }
  if (items.length === 0) throw new LocalisedError(msg('registry.notFile'));
  return file;
}

/**
 * The module definitions in a loaded ES module: its default export, which is
 * one module or an array of them. Throws if there is none.
 */
export function modulesFromExports(exports: unknown): ModuleDefinition[] {
  const { modules, translations, blocks } = readModuleFile(exports);
  if (modules.length === 0 || translations.length > 0 || blocks.length > 0) throw new LocalisedError(msg('registry.notFile'));
  return modules;
}
