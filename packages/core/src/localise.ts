/**
 * Text that is written in English where it is defined (the labels of a
 * module, of its options and of core's own settings) and translated by key.
 */

import { Msg, type Translator } from './i18n';
import { moduleKey, type ModuleDefinition, type Reference } from './module-api';
import { resolveOptions, type ChoiceField, type FieldSchema, type OptionsSchema, type OptionValues } from './schema';

/** The label of an option as a message. `prefix` is what the keys of the schema start with. */
export function optionLabel(prefix: string, name: string, field: FieldSchema): Msg {
  return new Msg(`${prefix}options.${name}.label`, {}, field.label);
}

const schemas = new WeakMap<OptionsSchema, Map<string, WeakMap<Translator, OptionsSchema>>>();

/**
 * A schema with its text in the translator's language. The keys are
 * `<prefix>options.<name>.label`, `.help`, `.guide`, `.units`, `.choices.<value>`
 * and `.choices.<value>.help`; text with no translation stays as the schema has it.
 *
 * A `guide` is markdown and not a pattern, so it is taken as it is written; in the
 * pseudo-language it is the English, for whoever draws it to accent.
 */
export function localiseSchema(schema: OptionsSchema, prefix: string, t: Translator): OptionsSchema {
  let byPrefix = schemas.get(schema);
  if (!byPrefix) schemas.set(schema, (byPrefix = new Map()));
  let byTranslator = byPrefix.get(prefix);
  if (!byTranslator) byPrefix.set(prefix, (byTranslator = new WeakMap()));
  let localised = byTranslator.get(t);
  if (!localised) {
    const text = (key: string, english: string): string => t(new Msg(prefix + key, {}, english));
    localised = Object.fromEntries(
      Object.entries(schema).map(([name, field]) => {
        const copy = { ...field, label: text(`options.${name}.label`, field.label) } as FieldSchema;
        if (field.help !== undefined) copy.help = text(`options.${name}.help`, field.help);
        if (typeof field.guide === 'string') copy.guide = t.raw(`${prefix}options.${name}.guide`, field.guide);
        if ('units' in field && field.units !== undefined) (copy as { units?: string }).units = text(`options.${name}.units`, field.units);
        if (copy.type === 'choice') {
          copy.choices = copy.choices.map((choice) => ({
            ...choice,
            label: text(`options.${name}.choices.${choice.value}`, choice.label),
            ...(choice.help === undefined ? {} : { help: text(`options.${name}.choices.${choice.value}.help`, choice.help) }),
          }));
        }
        return [name, copy];
      }),
    );
    byTranslator.set(t, localised);
  }
  return localised;
}

/** What a module shows of itself, in the translator's language. */
export interface LocalisedModule {
  label: string;
  description?: string;
  /** The module's guide: markdown, as it is written (see `localiseSchema`). */
  guide?: string;
  options?: OptionsSchema;
}

const modules = new WeakMap<ModuleDefinition, WeakMap<Translator, LocalisedModule>>();

/** The label, description, guide and options of a module in the translator's language. */
export function localiseModule(module: ModuleDefinition, t: Translator): LocalisedModule {
  let byTranslator = modules.get(module);
  if (!byTranslator) modules.set(module, (byTranslator = new WeakMap()));
  let localised = byTranslator.get(t);
  if (!localised) {
    const prefix = moduleKey(module.id, '');
    localised = {
      label: t(new Msg(`${prefix}label`, {}, module.label)),
      description: module.description === undefined ? undefined : t(new Msg(`${prefix}description`, {}, module.description)),
      guide: t.raw(`${prefix}guide`, typeof module.guide === 'string' ? module.guide : undefined),
      options: module.options && localiseSchema(module.options, prefix, t),
    };
    byTranslator.set(t, localised);
  }
  return localised;
}

/**
 * A model that can be chosen for a slot: a module, or, of a module that names one of its options as its
 * `variants`, one choice of that option. A module of three variants is three models to choose from.
 */
export interface ModelChoice {
  /** What tells it from the other models of the slot. */
  key: string;
  /** The id of the module. */
  module: string;
  /** The option, and the value of it, that make the variant, when it is one. */
  option?: { name: string; value: string };
  label: string;
}

/** The option that a module names as its variants, in the translator's language. */
function variantsOf(module: ModuleDefinition, t: Translator): { name: string; field: ChoiceField } | undefined {
  const name = module.variants;
  const field = name === undefined ? undefined : localiseModule(module, t).options?.[name];
  return name !== undefined && field?.type === 'choice' ? { name, field } : undefined;
}

/** The models that modules offer, in the translator's language: each module, or each of its variants. */
export function modelChoices(modules: ModuleDefinition[], t: Translator): ModelChoice[] {
  return modules.flatMap((module): ModelChoice[] => {
    const variants = variantsOf(module, t);
    if (!variants) return [{ key: module.id, module: module.id, label: localiseModule(module, t).label }];
    return variants.field.choices.map((choice) => ({
      key: JSON.stringify([module.id, choice.value]),
      module: module.id,
      option: { name: variants.name, value: choice.value },
      label: choice.label,
    }));
  });
}

/** Which of its models a module is with these options: the module itself, or the variant that the options make it. */
export function modelChoice(module: ModuleDefinition, options: OptionValues, t: Translator): ModelChoice {
  const choices = modelChoices([module], t);
  const name = variantsOf(module, t)?.name;
  const value = name === undefined ? undefined : resolveOptions(module.options ?? {}, options)[name];
  return choices.find((choice) => choice.option?.value === value) ?? choices[0];
}

/**
 * The names of the values a trait is to have for its model with these options, in the translator's
 * language, when the model is of a set number of values; undefined when it takes as many as it is given.
 */
export function traitValueLabels(module: ModuleDefinition, options: OptionValues, t: Translator): string[] | undefined {
  return traitValueNames(module, options, t)?.map((value) => value.label);
}

/**
 * The values a trait is to have for its model with these options, each with its key and its name in the
 * translator's language, when the model is of a set number of values; undefined when it takes as many as it
 * is given. Values with the keys `latitude` and `longitude`, in that order, are a place on the Earth.
 */
export function traitValueNames(module: ModuleDefinition, options: OptionValues, t: Translator): { key: string; label: string }[] | undefined {
  const values = module.traitValues?.(resolveOptions(module.options ?? {}, options));
  return values?.map((value) => ({ key: value.key, label: t(new Msg(moduleKey(module.id, `values.${value.key}`), {}, value.label)) }));
}

/** The form of a DOI: `10.`, the number of who registered it, a slash, and a name with no spaces. */
export const DOI = /^10\.\d{4,9}\/\S+$/;

/**
 * What a module says to cite: its `references`, or its `citation` as one reference with no link. They are
 * the same in every language.
 */
export function moduleReferences(module: ModuleDefinition): Reference[] {
  // a module from a file is taken as it comes: what is not a reference is left out
  const references = Array.isArray(module.references) ? module.references.filter((r) => typeof r?.text === 'string') : [];
  if (references.length > 0) return references;
  return module.citation ? [{ text: module.citation }] : [];
}

/** Where a reference is a link to: its DOI at doi.org, or its address; undefined when it has neither that can be followed. */
export function referenceLink(reference: Reference): string | undefined {
  const doi = reference.doi?.trim().replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '');
  if (doi && DOI.test(doi)) return `https://doi.org/${doi.split('/').map(encodeURIComponent).join('/')}`;
  return reference.url !== undefined && /^https?:\/\//i.test(reference.url) ? reference.url : undefined;
}
