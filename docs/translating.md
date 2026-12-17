# Languages

BEAUtique can be shown in languages other than English. This page says how that works, how to add a language, and what stays English whatever the language.

## What is translated, and what is not

Translated: everything the app shows of its own (headings, labels, help, messages), the names and help of models and their settings, problems reported about the data and the design, and, on the command line, the messages that `--lang` covers.

Always English:

- the BEAST file: its elements, ids and comments;
- the names of parameters and operators (`kappa`, `scale(kappa)`), and of the parameters of priors (`mu`, `sigma`), because they are the names in the BEAST file and its logs;
- setting paths (`models.clock.rateMode`), the values of choices, and command-line options, so that scripts and templates work in any language;
- citations;
- numbers and dates. A decimal is always written with a point and a date as `yyyy-MM-dd`, the same as they are typed and as they appear in the BEAST file.

A string with no translation is shown in English. A language can therefore be added a part at a time, and a module with no translations still works inside a translated app.

## What a translator may leave in English

Some words are better left as they are, and which ones is the translator's choice; nothing checks it.

- **Terms of the literature and of BEAST.** BEAST itself, its log files and most of what is written about it are in English. A user who meets "prior", "tree prior", "tip dates", "strict clock", "relaxed clock", "skygrid" or "Markov jumps" in a paper or in BEAST's output should find the same words here. The names of models (the labels of modules) and of kinds of prior are the plainest case.
- **The parts of BEAUtique.** The names of the steps and of the things the app is built around ("Template", "Taxon sets", "Timelines") are how people will refer to the app when they ask each other for help, so they may be kept as names.

To leave a string in English, leave its key out: text with no translation is shown in English. To keep a term inside a translated sentence, write it as it is in English. The French translation does both: the steps, "template", "taxon set", "timeline", "prior", "tree prior" and "tip", and the names of models, are English, in French sentences.

## How it works

One rule holds everywhere: **core and modules never hand the interface finished prose.** They hand it a *message*, a key with the values that go in it, and the app or the command line turns it into words in the language in use. A message turned into a string with no language gives English, which is what goes in the comments of the BEAST file.

The text of a message is a pattern:

| Pattern | Meaning |
|---|---|
| `{name}` | a value |
| `{n, plural, one {# taxon} other {# taxa}}` | chosen by the plural rules of the language; `#` is the number. `=0 {…}` matches an exact number |
| `{kind, select, trait {…} other {…}}` | chosen by the value; `other` is required |
| `<step>Taxon sets</step>` | a span the app draws as a link or button. Keep the tag; move it wherever the sentence needs it |
| `'{'` `'}'` `'<'` `''` | a literal brace, angle bracket or apostrophe |

A translation must use the same values and spans as its English, and may put them in any order. The cases of a plural are those of the language: French needs `one` and `other`, Polish `one`, `few`, `many` and `other`.

Where the English says `{subject} needs a name`, the subject is itself a message ("The taxon set", "Trait "x""), so a whole sentence is always one pattern and the word order is yours.

## Where the text is

| Text | English (the source) | Another language |
|---|---|---|
| The app | `packages/app/src/locales/en/*.ts` | `packages/app/src/locales/<code>.ts` |
| Core: problems, settings, the names of kinds of model | `packages/core/src/locales/en.ts` | `packages/core/src/locales/<code>.ts`, listed in `locales/index.ts` |
| Built-in modules and templates | written in each module, and in `packages/modules/src/templates.ts` | `packages/modules/src/locales/<code>.ts` |
| A module of your own | written in the module | its `translations`, or a separate translation file (see [writing-modules.md](writing-modules.md#translations)) |

`<code>` is the language's code: `fr`, or with a region `pt-BR`. Text is looked for under the code as given, then under the language alone (`pt`), then in English.

## Adding a language

1. **The app.** Create `packages/app/src/locales/fr.ts`:

   ```ts
   import type { AppLanguage } from '../lib/i18n.svelte';

   const fr: AppLanguage = {
     name: 'Français',          // the language's name in the language itself
     messages: {
       'app.new': 'Nouveau',
       'common.taxa': '{n, plural, one {# taxon} other {# taxons}}',
       // … any of the keys of locales/en
     },
   };
   export default fr;
   ```

   The file is found when the app is built, and the language appears in the menu at the top of the page. French keeps its text in `locales/fr/`, one file for each file of `locales/en/`, and joins them in `locales/fr.ts`; that is a convenience for a full translation, not a requirement.

2. **Core.** Create `packages/core/src/locales/fr.ts` exporting a `CoreCatalog`, and add it to `coreCatalogs` in `packages/core/src/locales/index.ts`.

3. **Built-in modules and templates.** Create `packages/modules/src/locales/fr.ts`:

   ```ts
   import type { BuiltinTranslations } from '../index';

   const fr: BuiltinTranslations = {
     modules: {
       'substitution.hky': {
         label: 'HKY',
         description: '…',
         'options.frequencies.label': 'Fréquences des bases',
         'options.frequencies.choices.estimated': 'Estimées',
         'parameters.kappa': '…',
       },
     },
     templates: {
       'outbreak-growth': { title: '…', description: '…' },
     },
   };
   export default fr;
   ```

   The keys of a module are listed in [writing-modules.md](writing-modules.md#translations).

4. Run `npm test`. The tests check every language against its English: that each key exists, that each pattern can be read, and that it uses the same values and spans.

## The pseudo-language

`en-XA` is not a language but a test of the others: it is the English with its letters accented and in brackets, `⟦Ţáẋöñ šéţš⟧`. Any text on the page that is not in brackets has been written into a component instead of a catalog. It is in the language menu while developing (`npm run dev`), and can be asked for anywhere with `?lang=en-XA` in the address. `e2e/i18n.spec.ts` walks every step in it and fails on text that is not marked.

## Gen-Z

`en-x-genz` is a comedy language: the English in the vernacular of the internet. It is offered in the menu like any other, and is there to be enjoyed and to show that a language can be partial (about a third of it falls back to plain English) and can belong to a module as well as to the app. Technical terms, the names of steps and everything in the BEAST file are untouched.

## Writing text for the app

When adding to the app:

- Every string a user can see goes in `locales/en` and is shown with `t('key', { values })` from `lib/i18n.svelte`. Keys start with the name of the part of the app.
- One sentence is one message. Do not join translated pieces, and do not change the case of translated text; give each form its own key.
- Use `plural` for anything counted, even where English would get away without it.
- A sentence with a link or button inside is drawn with `lib/T.svelte`, with the span tagged in the message.
- Text from core or a module arrives as a message: show it with `t(message)`, or `t.text(value)` when it may be plain text. An issue is shown with `t.text(issueText(issue))`.
- Nothing may depend on the words of a message. To tell which step a problem belongs to, give the issue a `path`.

## The command line

`--lang <code>` sets the language of problems with the data and the design, of the names of settings and models in `describe`, and of `modules` and `templates`. The usage text, the options and the tool's own remarks stay English. The language of the environment (`LANG`) is not used, so output is the same on every machine unless `--lang` is given.
