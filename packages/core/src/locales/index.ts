/**
 * Core's text in every language it has. English is the source; each other
 * language is a file here named by its code, with any of the keys of `en.ts`.
 */
import type { Catalogs } from '../i18n';
import { en, type CoreKey } from './en';
import { fr } from './fr';
import { genz } from './en-x-genz';

/** The text of a language: any of the keys of English. What is left out is shown in English. */
export type CoreCatalog = Partial<Record<CoreKey, string>>;

export const coreCatalogs: Catalogs = { en, fr, 'en-x-genz': genz };
