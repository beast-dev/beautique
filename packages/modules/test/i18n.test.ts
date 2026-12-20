import { describe, expect, it } from 'vitest';
import {
  alignmentFromFasta,
  bindData,
  createTranslator,
  generate,
  issueText,
  listSettings,
  localiseModule,
  ModuleRegistry,
  PSEUDO_LOCALE,
  readModuleFile,
  setSetting,
  type AnalysisDocument,
  type ModuleDefinition,
} from '@beautique/core';
import { builtinModules, createRegistry, defaultTemplate } from '../src/index';

const FASTA = `>A|2014-03-01
ACGTACGTACGT
>B|2014-06-15
ACGTACGTAAGT
>C|2014-09-30
ACGAACGTAAGT
`;

/** A module with its own French, as an author would write it. */
const jc: ModuleDefinition = {
  apiVersion: 1,
  id: 'substitution.test',
  slot: 'substitution',
  label: 'Test model',
  description: 'A model for testing.',
  options: {
    mode: {
      type: 'choice',
      label: 'Mode',
      help: 'How it works.',
      default: 'a',
      choices: [
        { value: 'a', label: 'First way' },
        { value: 'b', label: 'Second way' },
      ],
    },
    size: { type: 'integer', label: 'Size', default: 4, min: 2, units: 'sites' },
  },
  parameters: (ctx) => [
    { name: 'plain', description: 'A plain description', value: 1 },
    { name: 'made', description: ctx.msg('made', 'Rate {n} of {total}', { n: 1, total: 3 }), value: 1 },
  ],
  validate: (ctx) => [
    { severity: 'warning', message: ctx.msg('careful', 'Take care with {n, plural, one {# site} other {# sites}}', { n: 2 }) },
    { severity: 'warning', message: 'Only in English' },
  ],
  refs: (ctx) => ({ substitutionModel: ctx.xml.ref('HKYModel', ctx.id('test')) }),
  generate: (ctx) => ({
    substitutionModel: [
      ctx.xml.comment(`${ctx.msg('made', 'Rate {n} of {total}', { n: 1, total: 3 })}`),
      ctx.xml.el('HKYModel', { id: ctx.id('test') }, [
        ctx.xml.el('frequencies', {}, [
          ctx.xml.el('frequencyModel', { dataType: 'nucleotide' }, [ctx.xml.el('frequencies', {}, [ctx.param('plain')])]),
        ]),
        ctx.xml.el('kappa', {}, [ctx.param('made')]),
      ]),
    ],
  }),
  translations: {
    fr: {
      label: 'Modèle d’essai',
      'options.mode.label': 'Mode',
      'options.mode.help': 'Comment il fonctionne.',
      'options.mode.choices.b': 'Seconde manière',
      'options.size.label': 'Taille',
      'options.size.units': 'sites',
      'parameters.plain': 'Une description simple',
      'messages.made': 'Taux {n} sur {total}',
      'messages.careful': 'Attention à {n, plural, one {# site} other {# sites}}',
    },
  },
};

function setup(): { registry: ModuleRegistry; doc: AnalysisDocument } {
  const registry = createRegistry([jc]);
  const doc = bindData(defaultTemplate(), [alignmentFromFasta(FASTA, 'a1', 'genomes')]);
  setSetting(doc, registry, 'models.substitution.module', 'substitution.test');
  return { registry, doc };
}

describe('a module with translations', () => {
  const { registry, doc } = setup();
  const fr = createTranslator('fr', registry.source);
  const de = createTranslator('de', registry.source);

  it('shows its label and options in the language, and in English what it has not translated', () => {
    const local = localiseModule(jc, fr);
    expect(local.label).toBe('Modèle d’essai');
    expect(local.description).toBe('A model for testing.');
    const mode = local.options?.mode;
    expect(mode).toMatchObject({ label: 'Mode', help: 'Comment il fonctionne.' });
    expect(mode?.type === 'choice' && mode.choices.map((c) => c.label)).toEqual(['First way', 'Seconde manière']);
    expect(local.options?.size).toMatchObject({ label: 'Taille', units: 'sites', default: 4, min: 2 });
    // the same object while the language is the same, so that the interface is not redrawn
    expect(localiseModule(jc, fr)).toBe(local);
    expect(localiseModule(jc, de).label).toBe('Test model');
    // the definition itself is untouched
    expect(jc.label).toBe('Test model');
  });

  it('gives issues and descriptions that are English as text and translated on request', () => {
    const result = generate(doc, registry);
    const warnings = result.issues.filter((i) => i.severity === 'warning');
    expect(warnings.map((i) => i.message)).toEqual(['Take care with 2 sites', 'Only in English']);
    expect(warnings.map((i) => fr.text(issueText(i)))).toEqual(['Attention à 2 sites', 'Only in English']);
    const described = Object.fromEntries(result.parameters.map((p) => [p.id, p.description]));
    expect(fr.text(described.plain ?? '')).toBe('Une description simple');
    expect(fr.text(described.made ?? '')).toBe('Taux 1 sur 3');
    expect(String(described.made)).toBe('Rate 1 of 3');
    expect(result.parameters.find((p) => p.id === 'plain')?.ownerLabel).toBe('Test model');
    expect(fr.text(result.parameters.find((p) => p.id === 'plain')?.ownerText ?? '')).toBe('Modèle d’essai');
  });

  it('writes English in the BEAST file whatever the language', () => {
    expect(generate(doc, registry).xml).toContain('<!-- Rate 1 of 3 -->');
  });

  it('names the option in a problem with one of its values', () => {
    const { registry, doc } = setup();
    doc.components.find((c) => c.id === 'substitution')!.options.size = 1;
    const issue = generate(doc, registry).issues.find((i) => i.path === 'models.substitution.size');
    expect(issue?.message).toBe('Test model: Size must be at least 2');
    expect(createTranslator('fr', registry.source, { fr: { 'validation.atLeast': '{label} doit être au moins {min}', 'validation.inModel': '{model} : {problem}' } }).text(issueText(issue!))).toBe(
      'Modèle d’essai : Taille doit être au moins 2',
    );
  });

  it('lists settings under headings in the language', () => {
    const t = createTranslator('fr', registry.source, { fr: { 'slot.substitution': 'Modèle de substitution', 'setting.group.model': '{slot} : {model}' } });
    const settings = listSettings(doc, registry, t);
    const size = settings.find((s) => s.path === 'models.substitution.size');
    expect(size?.group).toBe('Modèle de substitution : Modèle d’essai');
    expect(size?.field.label).toBe('Taille');
    const module = settings.find((s) => s.path === 'models.substitution.module');
    expect(module?.field.type === 'choice' && module.field.choices.find((c) => c.value === 'substitution.test')?.label).toBe('Modèle d’essai');
    // and in English by default
    expect(listSettings(doc, registry).find((s) => s.path === 'models.substitution.size')?.group).toBe('Substitution model: Test model');
  });
});

describe('translations that come apart from a module', () => {
  it('add to and replace the module’s own', () => {
    const { registry } = setup();
    registry.addTranslations({
      fr: { 'substitution.test': { label: 'Modèle de test', description: 'Un modèle pour les essais.' } },
      de: { 'substitution.test': { label: 'Testmodell' }, 'substitution.hky': { description: 'Zwei Raten.' } },
    });
    expect(localiseModule(jc, createTranslator('fr', registry.source))).toMatchObject({ label: 'Modèle de test', description: 'Un modèle pour les essais.' });
    expect(localiseModule(jc, createTranslator('de', registry.source)).label).toBe('Testmodell');
    const hky = registry.get('substitution.hky')!;
    expect(localiseModule(hky, createTranslator('de', registry.source))).toMatchObject({ label: 'HKY', description: 'Zwei Raten.' });
    expect(registry.locales().sort()).toEqual(expect.arrayContaining(['de', 'fr']));
  });

  it('are read from a file of modules, of translations, or of both', () => {
    const pack = { translations: { fr: { 'substitution.test': { label: 'X' } } } };
    expect(readModuleFile({ default: jc })).toEqual({ modules: [jc], translations: [], blocks: [] });
    expect(readModuleFile({ default: pack })).toEqual({ modules: [], translations: [pack.translations], blocks: [] });
    expect(readModuleFile({ default: [jc, pack] })).toEqual({ modules: [jc], translations: [pack.translations], blocks: [] });
    expect(() => readModuleFile({ default: { translations: { fr: 'no' } } })).toThrow('Not a translation file');
    expect(() => readModuleFile({ default: { translations: { fr: { 'substitution.test': 'no' } } } })).toThrow('Not a translation file');
    expect(() => readModuleFile({})).toThrow('Not a BEAUtique module file');
  });
});

describe('the built-in modules', () => {
  it('have text that the pseudo-language marks, so nothing of theirs is shown untranslated', () => {
    const registry = createRegistry();
    const t = createTranslator(PSEUDO_LOCALE, registry.source);
    for (const module of builtinModules) {
      const local = localiseModule(module, t);
      expect(local.label, module.id).toMatch(/^⟦.*⟧$/);
      for (const field of Object.values(local.options ?? {})) {
        expect(field.label, module.id).toMatch(/^⟦.*⟧$/);
        if (field.type === 'choice') for (const choice of field.choices) expect(choice.label, module.id).toMatch(/^⟦.*⟧$/);
      }
    }
  });
});

describe('the built-in translations', () => {
  it('are of modules and templates that exist, by keys they have', async () => {
    const { builtinTranslations, builtinTemplates } = await import('../src/index');
    const { patternProblem } = await import('@beautique/core');
    const problems: string[] = [];
    for (const [locale, translations] of Object.entries(builtinTranslations)) {
      for (const [id, catalog] of Object.entries(translations.modules ?? {})) {
        const module = builtinModules.find((m) => m.id === id);
        if (!module) {
          problems.push(`${locale}: no module "${id}"`);
          continue;
        }
        const keys = new Set(['label', 'description']);
        for (const [name, field] of Object.entries(module.options ?? {})) {
          for (const part of ['label', 'help', 'units']) if (part in field) keys.add(`options.${name}.${part}`);
          if (field.type === 'choice') for (const choice of field.choices) keys.add(`options.${name}.choices.${choice.value}`);
        }
        for (const [key, text] of Object.entries(catalog)) {
          // the messages and parameters of a module, and the names of a trait's values, are made as it runs, so only their form is checked
          if (!keys.has(key) && !/^(messages|parameters|values)\.\S+$/.test(key)) problems.push(`${locale} ${id}: no text "${key}"`);
          const problem = patternProblem(text);
          if (problem) problems.push(`${locale} ${id} ${key}: ${problem}`);
        }
      }
      for (const id of Object.keys(translations.templates ?? {})) {
        if (!builtinTemplates.some((t) => t.id === id)) problems.push(`${locale}: no template "${id}"`);
      }
    }
    expect(problems).toEqual([]);
  });
});
