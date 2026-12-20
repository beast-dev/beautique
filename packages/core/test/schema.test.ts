import { describe, expect, it } from 'vitest';
import { coerceValue, groupThousands, resolveOptions, ungroupThousands, validateOptions, type OptionsSchema } from '../src/schema';

const schema: OptionsSchema = {
  mode: {
    type: 'choice',
    label: 'Mode',
    default: 'auto',
    choices: [
      { value: 'auto', label: 'Auto' },
      { value: 'fixed', label: 'Fixed' },
    ],
  },
  rate: { type: 'real', label: 'Rate', default: 1, min: 0, exclusiveMin: true, visibleWhen: { field: 'mode', equals: 'fixed' } },
  count: { type: 'integer', label: 'Count', default: 4, min: 2, max: 32 },
  name: { type: 'text', label: 'Name', required: true, pattern: '[a-z]+' },
  on: { type: 'boolean', label: 'On' },
};

describe('schema', () => {
  it('fills in defaults and drops unknown keys', () => {
    expect(resolveOptions(schema, { count: 8, bogus: 1 })).toEqual({
      mode: 'auto',
      rate: 1,
      count: 8,
      name: '',
      on: false,
    });
  });

  it('validates bounds, types, patterns and choices', () => {
    const issues = validateOptions(schema, { mode: 'nope', rate: 0, count: 2.5, name: 'ABC', on: 'yes' });
    expect(issues.map((i) => i.field)).toEqual(['mode', 'count', 'name', 'on']);
    expect(validateOptions(schema, { mode: 'auto', rate: 1, count: 33, name: '', on: true }).map((i) => i.message)).toEqual([
      'Count must be at most 32',
      'Name is required',
    ]);
  });

  it('validates a field only while it is visible', () => {
    const values = { mode: 'fixed', rate: 0, count: 4, name: 'abc', on: true };
    expect(validateOptions(schema, values).map(({ field, message }) => ({ field, message }))).toEqual([{ field: 'rate', message: 'Rate must be greater than 0' }]);
    expect(validateOptions(schema, { ...values, mode: 'auto' })).toEqual([]);
  });

  it('shows a field with several conditions only when all of them hold', () => {
    const nested: OptionsSchema = {
      ...schema,
      detail: { type: 'integer', label: 'Detail', default: 0, min: 1, visibleWhen: [{ field: 'mode', equals: 'fixed' }, { field: 'on', equals: true }] },
    };
    const values = { mode: 'fixed', rate: 1, count: 4, name: 'abc', on: true, detail: 0 };
    expect(validateOptions(nested, values).map((i) => i.message)).toEqual(['Detail must be at least 1']);
    expect(validateOptions(nested, { ...values, on: false })).toEqual([]);
    expect(validateOptions(nested, { ...values, mode: 'auto' })).toEqual([]);
  });

  it('takes a list of predictors, which is empty until some are given', () => {
    const glm: OptionsSchema = { predictors: { type: 'predictors', label: 'Predictors' } };
    expect(resolveOptions(glm, {})).toEqual({ predictors: [] });
    expect(validateOptions(glm, resolveOptions(glm, {}))).toEqual([]);
    const predictor = { name: 'x', kind: 'vector', states: ['A', 'B'], values: [1, 2], included: true, log: false, standardize: false };
    expect(validateOptions(glm, { predictors: [predictor] })).toEqual([]);
    expect(validateOptions(glm, { predictors: 'distances.tsv' }).map((i) => i.message)).toEqual(['Predictors must be a list of predictors']);
    expect(validateOptions(glm, { predictors: [{ ...predictor, values: [1] }] }).map((i) => i.message)).toEqual(['Predictors must be a list of predictors']);
  });

  it('writes a whole number with its thousands separated, and reads it again', () => {
    expect(groupThousands(10_000_000)).toBe('10,000,000');
    expect([0, 999, 1000, -1234567].map((n) => groupThousands(n))).toEqual(['0', '999', '1,000', '-1,234,567']);
    // a number that is not whole, or is too large to be written out, is written as it is
    expect([1234.5, 1e21, Number.NaN].map((n) => groupThousands(n))).toEqual(['1234.5', '1e+21', 'NaN']);
    // a comma where the language has one, as has the pseudo-language; otherwise a narrow space, and never a full stop
    expect(groupThousands(1234567, 'en-XA')).toBe('1,234,567');
    expect(groupThousands(1234567, 'fr')).toBe('1\u202f234\u202f567');
    expect(groupThousands(1234567, 'de')).toBe('1\u202f234\u202f567');
    expect(groupThousands(1234567, 'not a language')).toBe('1,234,567');
    for (const text of ['10,000,000', '10 000 000', '10\u202f000\u00a0000', ' 10000000 ']) expect(Number(ungroupThousands(text))).toBe(10_000_000);
    expect(ungroupThousands('1.5e3')).toBe('1.5e3');
  });

  it('takes a plain number only for a value given as text, as on the command line', () => {
    const states = { type: 'integer', label: 'States', grouped: true } as const;
    expect(coerceValue(states, '2500000')).toBe(2_500_000);
    expect(coerceValue(states, '2,500,000')).toBeNaN();
  });

  it('coerces strings to the field type', () => {
    expect(coerceValue(schema.count, '12')).toBe(12);
    expect(coerceValue(schema.rate, '1e-3')).toBe(0.001);
    expect(coerceValue(schema.on, 'yes')).toBe(true);
    expect(Number.isNaN(coerceValue(schema.count, ''))).toBe(true);
  });
});
