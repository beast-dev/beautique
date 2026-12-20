import { describe, expect, it } from 'vitest';
import {
  createTranslator,
  errorText,
  LocalisedError,
  Msg,
  patternNames,
  patternProblem,
  PSEUDO_LOCALE,
  type Catalogs,
} from '../src/index';

const catalogs: Catalogs = {
  en: {
    hello: 'Hello {name}',
    taxa: '{n, plural, =0 {No taxa} one {# taxon} other {# taxa}}',
    named: '{kind, select, trait {The trait} taxonSet {The taxon set} other {It}} needs a name',
    step: 'Make them in the <step>Taxon sets</step> step, {name}.',
    nested: 'Rate in epoch {n} ({epoch})',
    epoch: '{years} years ago',
    literal: "Use '{'name'}' and it''s a < b",
    onlyEnglish: 'Only in English',
    counted: '{n, plural, one {One transition is} other {# transitions are}} {where, select, after {after the tips} other {unused}}',
  },
  fr: {
    hello: 'Bonjour {name}',
    taxa: '{n, plural, =0 {Aucun taxon} one {# taxon} other {# taxons}}',
    nested: 'Taux à l’époque {n} ({epoch})',
    epoch: 'il y a {years} ans',
    step: '{name}, créez-les à l’étape <step>Ensembles de taxons</step>.',
  },
  pt: { hello: 'Olá {name}' },
  'pt-BR': { taxa: '{n, plural, one {# táxon} other {# táxons}}' },
  pl: { taxa: '{n, plural, one {# takson} few {# taksony} many {# taksonów} other {# taksonu}}' },
};

describe('translating messages', () => {
  const en = createTranslator('en', catalogs);
  const fr = createTranslator('fr', catalogs);

  it('puts values into text', () => {
    expect(en('hello', { name: 'Ana' })).toBe('Hello Ana');
    expect(fr('hello', { name: 'Ana' })).toBe('Bonjour Ana');
    expect(en('hello')).toBe('Hello ');
    expect(en('literal')).toBe("Use {name} and it's a < b");
  });

  it('chooses plurals by the rules of the language', () => {
    expect([0, 1, 2].map((n) => en('taxa', { n }))).toEqual(['No taxa', '1 taxon', '2 taxa']);
    // in French, 0 and 1 are both singular; the exact case for 0 comes first
    expect([0, 1, 2].map((n) => fr('taxa', { n }))).toEqual(['Aucun taxon', '1 taxon', '2 taxons']);
    const pl = createTranslator('pl', catalogs);
    expect([1, 2, 5, 22, 1.5].map((n) => pl('taxa', { n }))).toEqual(['1 takson', '2 taksony', '5 taksonów', '22 taksony', '1.5 taksonu']);
    expect(en('counted', { n: 1, where: 'after' })).toBe('One transition is after the tips');
    expect(en('counted', { n: 3, where: 'x' })).toBe('3 transitions are unused');
  });

  it('chooses by value', () => {
    expect(en('named', { kind: 'trait' })).toBe('The trait needs a name');
    expect(en('named', { kind: 'timeline' })).toBe('It needs a name');
  });

  it('falls back from region to language to English to the key', () => {
    const br = createTranslator('pt-BR', catalogs);
    expect(br('taxa', { n: 2 })).toBe('2 táxons');
    expect(br('hello', { name: 'Ana' })).toBe('Olá Ana');
    expect(br('onlyEnglish')).toBe('Only in English');
    expect(br('missing.key')).toBe('missing.key');
    expect(br.has('onlyEnglish')).toBe(true);
    expect(br.has('missing.key')).toBe(false);
    expect(br.locale).toBe('pt-BR');
  });

  it('tries each source in turn, and a source can be a function', () => {
    const t = createTranslator('fr', (locale, key) => (locale === 'fr' && key === 'hello' ? 'Salut {name}' : undefined), catalogs);
    expect(t('hello', { name: 'Ana' })).toBe('Salut Ana');
    expect(t('taxa', { n: 2 })).toBe('2 taxons');
  });

  it('translates messages inside messages', () => {
    const message = new Msg('nested', { n: 2, epoch: new Msg('epoch', { years: 1.5 }) });
    expect(en(message)).toBe('Rate in epoch 2 (1.5 years ago)');
    expect(fr(message)).toBe('Taux à l’époque 2 (il y a 1.5 ans)');
  });

  it('gives named spans as pieces, in the order of the language', () => {
    expect(en.parts('step', { name: 'Ana' })).toEqual(['Make them in the ', { tag: 'step', parts: ['Taxon sets'] }, ' step, Ana.']);
    expect(fr.parts('step', { name: 'Ana' })).toEqual(['Ana, créez-les à l’étape ', { tag: 'step', parts: ['Ensembles de taxons'] }, '.']);
    expect(en('step', { name: 'Ana' })).toBe('Make them in the Taxon sets step, Ana.');
  });

  it('uses the English a message carries when no catalog has its key', () => {
    const message = new Msg('module:clock.x:messages.rate', { n: 3 }, 'Rate {n}');
    expect(String(message)).toBe('Rate 3');
    expect(fr(message)).toBe('Rate 3');
    const translated = createTranslator('fr', { fr: { 'module:clock.x:messages.rate': 'Taux {n}' } });
    expect(translated(message)).toBe('Taux 3');
    expect(JSON.stringify({ message })).toBe('{"message":"Rate 3"}');
  });

  it('passes text that is not a message through', () => {
    expect(fr.text('As written')).toBe('As written');
    expect(fr.text(new Msg('hello', { name: 'Ana' }))).toBe('Bonjour Ana');
  });

  it('shows a pattern that cannot be read as it is written', () => {
    const t = createTranslator('en', { en: { bad: 'Unclosed {name', tag: 'An <a>open tag' } });
    expect(t('bad')).toBe('Unclosed {name');
    expect(t('tag')).toBe('An <a>open tag');
    expect(patternProblem('Unclosed {name')).not.toBeNull();
    expect(patternProblem('{n, plural, one {x}}')).toContain('other');
    expect(patternProblem('Fine {name}')).toBeNull();
  });

  it('lists what a pattern uses', () => {
    expect(patternNames(catalogs.en.step)).toEqual(['<step>', 'name']);
    expect(patternNames(catalogs.en.counted)).toEqual(['n', 'where']);
    expect(patternNames(catalogs.fr.step)).toEqual(patternNames(catalogs.en.step));
  });
});

describe('the pseudo-language', () => {
  const t = createTranslator(PSEUDO_LOCALE, catalogs);

  it('accents and brackets the English, leaving values alone', () => {
    expect(t('hello', { name: 'Ana' })).toBe('⟦Ĥéļļö Ana⟧');
    expect(t('taxa', { n: 2 })).toBe('⟦2 ţáẋá⟧');
    expect(t.parts('step', { name: 'Ana' })).toEqual(['⟦Ṁáķé ţĥéɱ îñ ţĥé ', { tag: 'step', parts: ['Ţáẋöñ šéţš'] }, ' šţéþ, Ana.⟧']);
  });

  it('marks messages that carry their own English too', () => {
    expect(t(new Msg('module:x:label', {}, 'Strict clock'))).toBe('⟦Šţŕîçţ çļöçķ⟧');
  });

  it('accents the words that join a list, and leaves what is listed alone', () => {
    expect(t('hello', { name: ['Ana', 'Bo', 'Cy'] })).toBe('⟦Ĥéļļö Ana, Bo áñđ Cy⟧');
    expect(createTranslator('en', catalogs)('hello', { name: ['Ana', 'Bo', 'Cy'] })).toBe('Hello Ana, Bo and Cy');
    expect(createTranslator('fr', catalogs)('hello', { name: ['Ana', 'Bo', 'Cy'] })).toBe('Bonjour Ana, Bo et Cy');
  });
});

describe('errors', () => {
  it('carry a message and read as English', () => {
    const error = new LocalisedError(new Msg('hello', { name: 'Ana' }, 'Hello {name}'));
    expect(error.message).toBe('Hello Ana');
    expect(error).toBeInstanceOf(Error);
    expect(errorText(error)).toBe(error.text);
    expect(errorText(new Error('plain'))).toBe('plain');
    expect(errorText('text')).toBe('text');
  });
});
