/**
 * Text that is written in English where it is defined (the labels of a
 * module, of its options and of core's own settings) and translated by key.
 */

import { Msg, type Translator } from './i18n';
import { moduleKey, type ModuleDefinition } from './module-api';
import type { FieldSchema, OptionsSchema } from './schema';

/** The label of an option as a message. `prefix` is what the keys of the schema start with. */
export function optionLabel(prefix: string, name: string, field: FieldSchema): Msg {
  return new Msg(`${prefix}options.${name}.label`, {}, field.label);
}

const schemas = new WeakMap<OptionsSchema, Map<string, WeakMap<Translator, OptionsSchema>>>();

/**
 * A schema with its text in the translator's language. The keys are
 * `<prefix>options.<name>.label`, `.help`, `.units` and `.choices.<value>`;
 * text with no translation stays as the schema has it.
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
        if ('units' in field && field.units !== undefined) (copy as { units?: string }).units = text(`options.${name}.units`, field.units);
        if (copy.type === 'choice') {
          copy.choices = copy.choices.map((choice) => ({ ...choice, label: text(`options.${name}.choices.${choice.value}`, choice.label) }));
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
  options?: OptionsSchema;
}

const modules = new WeakMap<ModuleDefinition, WeakMap<Translator, LocalisedModule>>();

/** The label, description and options of a module in the translator's language. */
export function localiseModule(module: ModuleDefinition, t: Translator): LocalisedModule {
  let byTranslator = modules.get(module);
  if (!byTranslator) modules.set(module, (byTranslator = new WeakMap()));
  let localised = byTranslator.get(t);
  if (!localised) {
    const prefix = moduleKey(module.id, '');
    localised = {
      label: t(new Msg(`${prefix}label`, {}, module.label)),
      description: module.description === undefined ? undefined : t(new Msg(`${prefix}description`, {}, module.description)),
      options: module.options && localiseSchema(module.options, prefix, t),
    };
    byTranslator.set(t, localised);
  }
  return localised;
}
