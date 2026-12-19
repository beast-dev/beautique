/**
 * The language of the interface.
 *
 * Every piece of text a component shows comes through `t`: `t('data.title')`
 * for the app's own text (the keys of `locales/en`), `t(message)` for a
 * message from core or a module, and `t.text(value)` for something that may be
 * a message or plain text. `t` follows the language, so anything drawn with it
 * is redrawn when the language changes. Sentences that have a link or a button
 * inside them are drawn with `T.svelte`.
 */

import {
  coreCatalogs,
  createTranslator,
  PSEUDO_LOCALE,
  type Catalogs,
  type CoreKey,
  type Msg,
  type Params,
  type Part,
  type Translator,
} from '@beautique/core';
import { templateSource } from '@beautique/modules';
import { en } from '../locales/en/index';
import { registry } from './state.svelte';

/** A key of the app's own text or of core's. */
export type Key = keyof typeof en | CoreKey;

/** A language of the app: a file `locales/<code>.ts` whose default export is this. */
export interface AppLanguage {
  /** The name of the language in the language itself. */
  name: string;
  /**
   * Whether a native speaker has checked the translation. Until one has, the language is not on offer: it is
   * not in the menu, and is not chosen from the browser's languages or remembered from last time. It is shown
   * when asked for in the address (`?lang=fr`), which is how it is checked.
   */
  checked?: boolean;
  /** Any of the keys of English. What is left out is shown in English. */
  messages: Partial<Record<keyof typeof en, string>>;
}

const files = import.meta.glob<AppLanguage>('../locales/*.ts', { eager: true, import: 'default' });
const languages = Object.fromEntries(Object.entries(files).map(([path, language]) => [path.replace(/^.*\/([^/]+)\.ts$/, '$1'), language]));

const catalogs: Catalogs = { en, ...Object.fromEntries(Object.entries(languages).map(([code, language]) => [code, language.messages])) };

const STORED = 'beautique.language';

function stored(): string | null {
  try {
    return localStorage.getItem(STORED);
  } catch {
    return null;
  }
}

/** A language there is: English, the pseudo-language, or one with a file, checked or not. */
const known = (code: string): boolean => code === 'en' || code === PSEUDO_LOCALE || code in languages;

/** A language that is on offer without being asked for: English, or one a native speaker has checked. */
const offered = (code: string): boolean => code === 'en' || languages[code]?.checked === true;

/**
 * The language asked for in the address (`?lang=fr`); failing that the one remembered from last time, or the
 * first of the browser's, if it is on offer. So a language that has not been checked is shown only to those
 * who ask for it, and nobody is left in it with no menu to leave it by.
 */
function initial(): string {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked && known(asked)) return asked;
  const last = stored();
  if (last && (offered(last) || last === PSEUDO_LOCALE)) return last;
  for (const preferred of navigator.languages ?? []) {
    if (offered(preferred)) return preferred;
    const language = preferred.split('-')[0];
    if (offered(language)) return language;
  }
  return 'en';
}

const first = initial();

/**
 * The languages of the menu, each by its own name: English and those that are on offer. A language that has
 * not been checked is in it once it has been asked for, and so is the pseudo-language, which is also there
 * while developing whenever there is a menu. With English alone there is no menu.
 */
function menu(): { code: string; name: string }[] {
  const list = [{ code: 'en', name: 'English' }];
  for (const [code, language] of Object.entries(languages)) {
    if (language.checked || code === first) list.push({ code, name: language.name });
  }
  if (first === PSEUDO_LOCALE || (import.meta.env.DEV && list.length > 1)) list.push({ code: PSEUDO_LOCALE, name: '⟦Pseudo⟧' });
  return list;
}

class Language {
  private code = $state(first);

  /** The languages to choose from. The menu is shown when there is more than one. */
  readonly available: { code: string; name: string }[] = menu();

  get locale(): string {
    return this.code;
  }

  set locale(code: string) {
    this.code = code;
    try {
      localStorage.setItem(STORED, code);
    } catch {
      // the choice is not remembered, that is all
    }
  }

  /** Made again when the language changes, or the modules' translations do. */
  readonly translator: Translator<Key> = $derived.by(() => {
    void registry.revision;
    return createTranslator<Key>(this.code, catalogs, coreCatalogs, registry.source, templateSource);
  });
}

export const language = new Language();

interface T {
  (message: Key | Msg, params?: Params): string;
  parts(message: Key | Msg, params?: Params): Part[];
  /** Text that may be a message (an issue, an error, a label from core) or plain text. */
  text(value: Msg | string | null | undefined): string;
  /** The translator itself, for the functions of core that take one. */
  readonly translator: Translator;
}

export const t: T = Object.assign((message: Key | Msg, params?: Params) => language.translator(message, params), {
  parts: (message: Key | Msg, params?: Params) => language.translator.parts(message, params),
  text: (value: Msg | string | null | undefined) => (value === null || value === undefined ? '' : language.translator.text(value)),
}) as T;
Object.defineProperty(t, 'translator', { get: () => language.translator as unknown as Translator });
