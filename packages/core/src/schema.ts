/**
 * Declarative option schemas. A module describes its settings with these field
 * types; the app renders a stock control for each, and the same validation runs
 * in the app, in template resolution and in the CLI.
 *
 * There are scalar types, references to the shared objects of an analysis
 * (taxon sets and timelines), and the predictors of a generalized linear model.
 * Vector, distribution, group and list types are added with the features that
 * need them.
 */

import { msg, type Msg, type Params } from './i18n';
import type { CoreKey } from './locales/en';
import { isPredictorList } from './predictors';

/** A serialisable condition on another field of the same schema. */
export interface Condition {
  field: string;
  equals?: unknown;
  notEquals?: unknown;
  in?: unknown[];
}

interface FieldBase {
  label: string;
  /** What the option is, in a sentence or two. Shown in the Guide when the (i) beside the option is clicked. */
  help?: string;
  /**
   * More about the option, for the Guide, shown after `help`: markdown, which may have mathematics
   * (`$…$`, and `$$…$$` on lines of its own) and links. See "Guide text" in docs/writing-modules.md.
   */
  guide?: string;
  /** The field is shown (and validated) only when this holds; with several conditions, when all of them do. */
  visibleWhen?: Condition | Condition[];
}

export interface TextField extends FieldBase {
  type: 'text';
  default?: string;
  required?: boolean;
  /** Regular expression the whole value must match. */
  pattern?: string;
  minLength?: number;
  maxLength?: number;
}

export interface IntegerField extends FieldBase {
  type: 'integer';
  default?: number;
  /** When true the value may be left empty; the module decides what that means. */
  optional?: boolean;
  min?: number;
  max?: number;
  step?: number;
  units?: string;
  /**
   * A count that may be large, such as a number of states: the app shows it with its thousands separated
   * (10,000,000), and it may be typed there with the separators or without them. It is a plain number
   * everywhere else: in a document, on the command line and in the BEAST file.
   */
  grouped?: boolean;
}

export interface RealField extends FieldBase {
  type: 'real';
  default?: number;
  /** When true the value may be left empty; the module decides what that means. */
  optional?: boolean;
  min?: number;
  max?: number;
  /** When true the value must be strictly greater than `min`. */
  exclusiveMin?: boolean;
  /** When true the value must be strictly less than `max`. */
  exclusiveMax?: boolean;
  step?: number;
  units?: string;
}

export interface BooleanField extends FieldBase {
  type: 'boolean';
  default?: boolean;
}

export interface Choice {
  value: string;
  label: string;
  /** What the choice means, in a sentence. Listed in the Guide under the option. */
  help?: string;
}

export interface ChoiceField extends FieldBase {
  type: 'choice';
  default?: string;
  /**
   * The default instead, when the taxa analysed are not all dated: to estimate a rate when the tips are dated,
   * say, and to fix it when they are not. Before any data are loaded, `default` applies.
   */
  undatedDefault?: string;
  choices: Choice[];
}

/** A reference to one taxon set (the value is its id, or null), or with `multiple` to several (an array of ids). */
export interface TaxonSetRefField extends FieldBase {
  type: 'taxonSetRef';
  multiple?: boolean;
  /** At least one set must be chosen. */
  required?: boolean;
}

/** A reference to a timeline (the value is its id, or null). */
export interface TimelineRefField extends FieldBase {
  type: 'timelineRef';
  required?: boolean;
}

/**
 * The predictors of a generalized linear model of the rates between the states of a discrete trait,
 * for a model in the `trait` slot. The value is a list of `Predictor` (see `predictors.ts`), which the
 * app edits with its GLM designer; the model is given the columns of the design matrix by `ctx.predictors`.
 */
export interface PredictorsField extends FieldBase {
  type: 'predictors';
}

export type FieldSchema =
  | TextField
  | IntegerField
  | RealField
  | BooleanField
  | ChoiceField
  | TaxonSetRefField
  | TimelineRefField
  | PredictorsField;

/** The shared objects that reference fields may point to. */
export interface SchemaRefs {
  taxonSets: { id: string; name: string }[];
  timelines: { id: string; name: string }[];
}
export type OptionsSchema = Record<string, FieldSchema>;
export type OptionValues = Record<string, unknown>;

export interface FieldIssue {
  field: string;
  /** What is wrong, in English. */
  message: string;
  /** The same as a message that can be translated. */
  text: Msg;
}

function fallback(field: FieldSchema): unknown {
  if ('default' in field && field.default !== undefined) return field.default;
  switch (field.type) {
    case 'text':
      return '';
    case 'boolean':
      return false;
    case 'choice':
      return field.choices[0]?.value;
    case 'taxonSetRef':
      return field.multiple ? [] : null;
    case 'timelineRef':
      return null;
    case 'predictors':
      return [];
    default:
      return undefined;
  }
}

/**
 * The schema as it is for data whose tips are dated or not: a choice with a default of its own for undated
 * tips has that as its default when they are not dated. The schema itself is given back when nothing changes.
 */
export function schemaForTips(schema: OptionsSchema, dated: boolean): OptionsSchema {
  if (dated || !Object.values(schema).some((field) => field.type === 'choice' && field.undatedDefault !== undefined)) return schema;
  return Object.fromEntries(
    Object.entries(schema).map(([key, field]) =>
      field.type === 'choice' && field.undatedDefault !== undefined ? [key, { ...field, default: field.undatedDefault }] : [key, field],
    ),
  );
}

/** Fill in defaults for every field that has no explicit value. Unknown keys are dropped. */
export function resolveOptions(schema: OptionsSchema, values: OptionValues = {}): OptionValues {
  const resolved: OptionValues = {};
  for (const [key, field] of Object.entries(schema)) {
    const value = values[key];
    resolved[key] = value === undefined || value === null ? fallback(field) : value;
  }
  return resolved;
}

export function conditionHolds(condition: Condition | Condition[] | undefined, values: OptionValues): boolean {
  if (!condition) return true;
  if (Array.isArray(condition)) return condition.every((one) => conditionHolds(one, values));
  const value = values[condition.field];
  if ('equals' in condition && value !== condition.equals) return false;
  if ('notEquals' in condition && value === condition.notEquals) return false;
  if (condition.in && !condition.in.includes(value)) return false;
  return true;
}

export function isVisible(field: FieldSchema, values: OptionValues): boolean {
  return conditionHolds(field.visibleWhen, values);
}

/**
 * Validate one value against its field. Returns a message, or null when valid.
 * References are checked against `refs` when it is given. The message names
 * the field by its label, or by `label` when that is given (a label that can
 * be translated, for instance).
 */
export function validateField(field: FieldSchema, value: unknown, refs?: SchemaRefs, label: Msg | string = field.label): Msg | null {
  const no = (key: CoreKey, params: Params = {}): Msg => msg(key, { label, ...params });
  switch (field.type) {
    case 'text': {
      if (typeof value !== 'string') return no('validation.text');
      if (field.required && value.trim() === '') return no('validation.required');
      if (field.minLength !== undefined && value.length < field.minLength) return no('validation.minLength', { min: field.minLength });
      if (field.maxLength !== undefined && value.length > field.maxLength) return no('validation.maxLength', { max: field.maxLength });
      if (field.pattern && value !== '' && !new RegExp(`^(?:${field.pattern})$`).test(value)) return no('validation.pattern');
      return null;
    }
    case 'integer':
    case 'real': {
      if (field.optional && (value === undefined || value === null)) return null;
      if (typeof value !== 'number' || !Number.isFinite(value)) return no('validation.number');
      if (field.type === 'integer' && !Number.isInteger(value)) return no('validation.integer');
      const exclusiveMin = field.type === 'real' && field.exclusiveMin;
      const exclusiveMax = field.type === 'real' && field.exclusiveMax;
      if (field.min !== undefined && (exclusiveMin ? value <= field.min : value < field.min)) {
        return no(exclusiveMin ? 'validation.greaterThan' : 'validation.atLeast', { min: field.min });
      }
      if (field.max !== undefined && (exclusiveMax ? value >= field.max : value > field.max)) {
        return no(exclusiveMax ? 'validation.lessThan' : 'validation.atMost', { max: field.max });
      }
      return null;
    }
    case 'boolean':
      return typeof value === 'boolean' ? null : no('validation.boolean');
    case 'choice':
      return field.choices.some((c) => c.value === value)
        ? null
        : no('validation.choice', { values: field.choices.map((c) => c.value).join(', ') });
    case 'taxonSetRef': {
      const ids = field.multiple ? value : value === null || value === undefined ? [] : [value];
      if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) return no('validation.taxonSets');
      if (field.required && ids.length === 0) return no(field.multiple ? 'validation.needsTaxonSets' : 'validation.needsTaxonSet');
      if (refs && ids.some((id) => !refs.taxonSets.some((s) => s.id === id))) return no('validation.taxonSetGone');
      return null;
    }
    case 'timelineRef':
      if (value === null || value === undefined) return field.required ? no('validation.needsTimeline') : null;
      if (typeof value !== 'string') return no('validation.timeline');
      if (refs && !refs.timelines.some((t) => t.id === value)) return no('validation.timelineGone');
      return null;
    case 'predictors':
      // what is wrong with a predictor for the states of the trait is found when the analysis is put together
      return isPredictorList(value) ? null : no('validation.predictors');
  }
}

/**
 * Validate resolved values against a schema. Hidden fields are not validated.
 * `labelOf` gives the label to name a field by, when it is not the field's own.
 */
export function validateOptions(
  schema: OptionsSchema,
  values: OptionValues,
  refs?: SchemaRefs,
  labelOf?: (key: string, field: FieldSchema) => Msg | string,
): FieldIssue[] {
  const issues: FieldIssue[] = [];
  for (const [key, field] of Object.entries(schema)) {
    if (!isVisible(field, values)) continue;
    const text = validateField(field, values[key], refs, labelOf?.(key, field));
    if (text) issues.push({ field: key, message: text.toString(), text });
  }
  return issues;
}

/**
 * Convert a string (from the command line or a text input) into a value of the
 * field's type. References may be given by name or id when `refs` is given;
 * several taxon sets are separated by commas.
 */
const separators = new Map<string, string>();

/** What separates the thousands of a number in a language: a comma where the language has one, and otherwise a narrow space. */
function thousandsSeparator(locale: string): string {
  let separator = separators.get(locale);
  if (separator === undefined) {
    let group: string | undefined;
    try {
      group = new Intl.NumberFormat(locale).formatToParts(1234567).find((part) => part.type === 'group')?.value;
    } catch {
      // a language that is not known is given the comma of English
      group = ',';
    }
    // a full stop would be taken for a decimal point when the number is read again
    separator = group === ',' ? ',' : '\u202f';
    separators.set(locale, separator);
  }
  return separator;
}

/** A whole number with its thousands separated, as 10,000,000 in English. Any other number is written as it is. */
export function groupThousands(n: number, locale = 'en'): string {
  if (!Number.isSafeInteger(n)) return String(n);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSeparator(locale));
}

/** A number as it may be typed with its thousands separated, by commas or by spaces of any kind, without the separators. */
export function ungroupThousands(text: string): string {
  return text.replace(/[,\s]/g, '');
}

export function coerceValue(field: FieldSchema, raw: string, refs?: SchemaRefs): unknown {
  const idOf = (list: { id: string; name: string }[] | undefined, text: string): string =>
    list?.find((item) => item.id === text || item.name === text)?.id ?? text;
  switch (field.type) {
    case 'integer':
    case 'real': {
      const n = Number(raw);
      return raw.trim() === '' ? Number.NaN : n;
    }
    case 'boolean':
      if (/^(true|yes|1|on)$/i.test(raw)) return true;
      if (/^(false|no|0|off)$/i.test(raw)) return false;
      return raw;
    case 'taxonSetRef': {
      const names = raw.split(',').map((n) => n.trim()).filter((n) => n !== '');
      const ids = names.map((n) => idOf(refs?.taxonSets, n));
      return field.multiple ? ids : (ids[0] ?? null);
    }
    case 'timelineRef':
      return raw.trim() === '' ? null : idOf(refs?.timelines, raw.trim());
    default:
      return raw;
  }
}
