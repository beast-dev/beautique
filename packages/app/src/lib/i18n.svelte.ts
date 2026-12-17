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

/** The language asked for in the address (`?lang=fr`), remembered from last time, or the first of the browser's that there is. */
function initial(): string {
  const known = (code: string | null | undefined): boolean => !!code && (code === 'en' || code === PSEUDO_LOCALE || code in languages);
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked && known(asked)) return asked;
  const last = stored();
  if (last && known(last)) return last;
  for (const preferred of navigator.languages ?? []) {
    if (known(preferred)) return preferred;
    const language = preferred.split('-')[0];
    if (known(language)) return language;
  }
  return 'en';
}

class Language {
  private code = $state(initial());

  /** The languages on offer, each by its own name. The pseudo-language is offered while developing, or once it has been asked for. */
  readonly available: { code: string; name: string }[] = [
    { code: 'en', name: 'English' },
    ...Object.entries(languages).map(([code, language]) => ({ code, name: language.name })),
    ...(import.meta.env.DEV || initial() === PSEUDO_LOCALE ? [{ code: PSEUDO_LOCALE, name: '⟦Pseudo⟧' }] : []),
  ];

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
