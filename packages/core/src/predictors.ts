/**
 * Predictors of the rates of change between the states of a discrete trait, for a generalized linear
 * model (GLM) of those rates: the distance between two places, say, or the size of the population of
 * each. A model takes them as an option of type `predictors`, and is given them through its context as
 * the columns of a design matrix (see `ModuleContext.predictors`).
 *
 * A predictor is kept as it was read, with the names of the states its values are for. What is made of
 * it (its logarithm, standardized, as the origin or the destination) is worked out when the BEAST file
 * is written, for the states the trait then has.
 */

import { LocalisedError, msg, type Msg } from './i18n';
import { splitLine } from './table';

/** A value for each ordered pair of states (`matrix`), or a value for each state (`vector`). */
export type PredictorKind = 'matrix' | 'vector';

export interface Predictor {
  /** Names its column of the design matrix, and so its coefficient in the log. */
  name: string;
  kind: PredictorKind;
  /** The states the values are for, written as the states of a trait are (white space as an underscore). */
  states: string[];
  /**
   * For a matrix: a value for each pair of states, row by row, from the state of the row to the state
   * of the column; those on the diagonal are not used and are null, as is a pair the file had no value
   * for. For a vector: a value for each state.
   */
  values: (number | null)[];
  /** Whether it is in the model. */
  included: boolean;
  /** Whether the logarithm of the values is used. */
  log: boolean;
  /** Whether the values are standardized: the mean subtracted, and divided by the standard deviation. */
  standardize: boolean;
  /** For a vector: whether the value of the state a change is from is a predictor of its rate. */
  origin?: boolean;
  /** For a vector: whether the value of the state a change is to is a predictor of its rate. */
  destination?: boolean;
  /** The name of the file it was read from. */
  source?: string;
}

/** One column of the design matrix of a GLM. */
export interface PredictorColumn {
  /**
   * The name of the column, fit for an XML id: the name of its predictor, followed for a vector by
   * `_origin` or `_destination`.
   */
  name: string;
  /** Which of the predictors it is made from, counting from 0. */
  predictor: number;
  /**
   * A value for each rate in the order BEAST takes them: for states 0…k-1, the rates from i to j with
   * i < j row by row, then those from j to i in the same order of pairs.
   */
  values: number[];
}

export interface PredictorProblem {
  /** Which of the predictors is at fault, counting from 0. */
  predictor: number;
  text: Msg;
}

export interface ResolvedPredictors {
  /** The columns of the predictors that are in the model and have nothing wrong with them. */
  columns: PredictorColumn[];
  problems: PredictorProblem[];
}

/** The name of a state as a trait has it. */
const stateName = (label: string): string => label.trim().replace(/\s+/g, '_');

/** The name of a predictor as it is written in the BEAST file. */
export const predictorId = (name: string): string => name.trim().replace(/\s+/g, '_');

/** Whether a value is a list of predictors, as an option of type `predictors` holds. */
export function isPredictorList(value: unknown): value is Predictor[] {
  return (
    Array.isArray(value) &&
    value.every((item: unknown) => {
      const p = item as Partial<Predictor> | null;
      if (!p || typeof p !== 'object' || typeof p.name !== 'string') return false;
      if (p.kind !== 'matrix' && p.kind !== 'vector') return false;
      if (!Array.isArray(p.states) || p.states.some((s) => typeof s !== 'string')) return false;
      if (!Array.isArray(p.values) || p.values.some((v) => v !== null && typeof v !== 'number')) return false;
      return p.values.length === (p.kind === 'matrix' ? p.states.length ** 2 : p.states.length);
    })
  );
}

/** The pairs of states in the order BEAST takes the rates between them. */
export function rateOrder(k: number): [from: number, to: number][] {
  const pairs: [number, number][] = [];
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) pairs.push([i, j]);
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) pairs.push([j, i]);
  return pairs;
}

/** The values of a predictor that are used: all those of a vector, and those off the diagonal of a matrix. */
export function usedValues(predictor: Predictor): number[] {
  const n = predictor.states.length;
  return predictor.values.filter((v, i): v is number => v !== null && (predictor.kind === 'vector' || Math.floor(i / n) !== i % n));
}

const isBinary = (values: number[]): boolean => values.every((v) => v === 0 || v === 1);
const isConstant = (values: number[]): boolean => values.every((v) => v === values[0]);

/**
 * How a predictor that has just been read is used to start with: its logarithm if every value is
 * greater than zero, and standardized unless it is a yes or no (0 or 1).
 */
export function defaultTransforms(predictor: Pick<Predictor, 'kind' | 'states' | 'values'>): { log: boolean; standardize: boolean } {
  const values = usedValues(predictor as Predictor);
  return { log: values.length > 0 && values.every((v) => v > 0), standardize: !isBinary(values) };
}

/**
 * Work out the columns of the design matrix for the states of a trait, in the order of its data type.
 * A predictor may have values for more states than the trait has, but not for fewer. Predictors that
 * are not in the model are neither checked nor given columns.
 */
export function resolvePredictors(value: unknown, states: string[]): ResolvedPredictors {
  const columns: PredictorColumn[] = [];
  const problems: PredictorProblem[] = [];
  if (!isPredictorList(value)) return { columns, problems };
  const pairs = rateOrder(states.length);
  const taken = new Map<string, number>();

  value.forEach((predictor, index) => {
    if (!predictor.included) return;
    const no = (text: Msg): void => {
      problems.push({ predictor: index, text });
    };
    const name = predictor.name.trim();
    if (name === '') return no(msg('predictor.name.missing'));

    const at = new Map(predictor.states.map((state, i) => [state, i]));
    const missing = states.filter((state) => !at.has(state));
    if (missing.length > 0) {
      const shown = missing.length > 6 ? [...missing.slice(0, 5), '…'] : missing;
      return no(msg('predictor.states.missing', { name, n: missing.length, states: shown.map((s) => (s === '…' ? s : `"${s}"`)) }));
    }
    const where = states.map((state) => at.get(state) as number);
    const n = predictor.states.length;

    const directions: ('matrix' | 'origin' | 'destination')[] =
      predictor.kind === 'matrix'
        ? ['matrix']
        : [...(predictor.origin !== false ? (['origin'] as const) : []), ...(predictor.destination !== false ? (['destination'] as const) : [])];
    if (directions.length === 0) return no(msg('predictor.direction', { name }));

    const made: PredictorColumn[] = [];
    for (const direction of directions) {
      const column = direction === 'matrix' ? predictorId(name) : `${predictorId(name)}_${direction}`;
      if (taken.has(column) && taken.get(column) !== index) return no(msg('predictor.name.duplicate', { name: column }));
      taken.set(column, index);

      const raw: number[] = [];
      for (const [from, to] of pairs) {
        const value =
          direction === 'matrix'
            ? predictor.values[where[from] * n + where[to]]
            : predictor.values[where[direction === 'origin' ? from : to]];
        if (value === null || value === undefined || !Number.isFinite(value)) {
          return no(
            direction === 'matrix'
              ? msg('predictor.value.missing', { name, from: states[from], to: states[to] })
              : msg('predictor.value.missingState', { name, state: states[direction === 'origin' ? from : to] }),
          );
        }
        raw.push(value);
      }
      if (raw.length > 1 && isConstant(raw)) return no(msg('predictor.constant', { name }));
      if (predictor.log && raw.some((v) => v <= 0)) return no(msg('predictor.log.notPositive', { name }));
      let values = predictor.log ? raw.map((v) => Math.log(v)) : raw;
      if (predictor.standardize && values.length > 1) {
        if (isBinary(raw)) return no(msg('predictor.standardize.binary', { name }));
        const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
        // the standard deviation of a sample, as BEAUti takes it
        const stdev = Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1));
        values = values.map((v) => (v - mean) / stdev);
      }
      // more figures than this are noise from the arithmetic
      made.push({ name: column, predictor: index, values: values.map((v) => Number(v.toPrecision(12))) });
    }
    columns.push(...made);
  });
  return { columns, problems };
}

// ---- reading files -------------------------------------------------------------------------------

const isNumber = (text: string): boolean => text.trim() !== '' && Number.isFinite(Number(text));

/** The rows of a file of predictors, split into fields: at tabs, or at commas, or at white space. */
function readRows(text: string): string[][] {
  const lines = text
    .replace(/^﻿/, '')
    .split(/\r\n|\n|\r/)
    .filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'));
  const delimiter = lines.some((line) => line.includes('\t')) ? '\t' : lines.some((line) => line.includes(',')) ? ',' : lines.some((line) => line.includes(';')) ? ';' : null;
  return lines.map((line) => (delimiter === null ? line.trim().split(/\s+/) : splitLine(line, delimiter)));
}

function squareMatrix(file: string, name: string, rowLabels: string[], columnLabels: string[], cells: string[][], firstRow: number): Predictor {
  const n = rowLabels.length;
  const column = new Map(columnLabels.map((label, j) => [label, j]));
  const values: (number | null)[] = [];
  rowLabels.forEach((from, i) => {
    rowLabels.forEach((to, j) => {
      if (i === j) return void values.push(null);
      const cell = cells[i][column.get(to) as number] ?? '';
      if (!isNumber(cell)) throw new LocalisedError(msg('predictor.file.notNumber', { file, row: firstRow + i, value: cell, from, to }));
      values.push(Number(cell));
    });
  });
  const predictor: Predictor = { name, kind: 'matrix', states: rowLabels, values, included: true, log: false, standardize: false, source: file };
  return { ...predictor, ...defaultTransforms(predictor) };
}

function distinct(file: string, labels: string[]): string[] {
  const seen = new Set<string>();
  for (const label of labels) {
    if (label === '') throw new LocalisedError(msg('predictor.file.noState', { file }));
    if (seen.has(label)) throw new LocalisedError(msg('predictor.file.duplicateState', { file, state: label }));
    seen.add(label);
  }
  return labels;
}

/**
 * Read the predictors in a file. A file is a table, with tabs, commas or spaces between its values, in
 * one of these layouts (lines that start with # are skipped):
 *
 * - a square matrix with the states along the top and down the side, the rate being from the state of
 *   the row to the state of the column: one predictor, named after the file (as BEAUti reads);
 * - a row for each state with its name first, under a header that names the columns: a predictor of a
 *   value for each state from each column (as BEAUti reads);
 * - a square matrix with the states down the side only, in the same order across, with or without a
 *   first line that gives their number (a PHYLIP distance matrix);
 * - a list of pairs: the state a change is from, the state it is to, and then a column for each
 *   predictor, under a header that names them.
 *
 * `fileName` gives the name of a predictor that the file does not name, and is how errors name the file.
 */
export function parsePredictors(text: string, fileName: string): Predictor[] {
  const file = fileName;
  const stem = predictorId(fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')) || 'predictor';
  let rows = readRows(text);
  // a PHYLIP distance matrix starts with the number of rows
  if (rows.length > 1 && rows[0].filter((f) => f !== '').length === 1 && Number(rows[0][0]) === rows.length - 1) rows = rows.slice(1);
  if (rows.length < 2) throw new LocalisedError(msg('predictor.file.short', { file }));

  // a matrix with the states down the side only: nothing in it but their names and numbers
  const offDiagonal = (row: string[], i: number): string[] => row.slice(1).filter((_, j) => j !== i);
  if (rows.every((row, i) => row.length === rows.length + 1 && !isNumber(row[0]) && offDiagonal(row, i).every(isNumber))) {
    const labels = distinct(file, rows.map((row) => stateName(row[0])));
    return [squareMatrix(file, stem, labels, labels, rows.map((row) => row.slice(1)), 1)];
  }

  let header = rows[0];
  const body = rows.slice(1);
  // with spaces between the values, the header may have nothing above the names of the states
  if (body.every((row) => row.length === header.length + 1)) header = ['', ...header];
  body.forEach((row, i) => {
    if (row.length > header.length) throw new LocalisedError(msg('predictor.file.row', { file, row: i + 2, values: row.length, columns: header.length }));
    while (row.length < header.length) row.push('');
  });
  if (header.length < 2) throw new LocalisedError(msg('predictor.file.oneColumn', { file }));

  // a list of pairs of states, with the values for each pair
  const origins = new Set(body.map((row) => stateName(row[0])));
  const destinations = new Set(body.map((row) => stateName(row[1] ?? '')));
  const inBoth = [...destinations].filter((label) => origins.has(label)).length;
  if (header.length >= 3 && body.every((row) => row[1] !== '' && !isNumber(row[1])) && inBoth > destinations.size / 2) {
    const names = header.slice(2).map((name, j) => predictorId(name) || (header.length === 3 ? stem : `${stem}_${j + 1}`));
    const states: string[] = [];
    for (const row of body) for (const label of [stateName(row[0]), stateName(row[1])]) if (!states.includes(label)) states.push(label);
    if (states.includes('')) throw new LocalisedError(msg('predictor.file.noState', { file }));
    const at = new Map(states.map((state, i) => [state, i]));
    const n = states.length;
    return names.map((name, j) => {
      const values: (number | null)[] = new Array(n * n).fill(null);
      body.forEach((row, i) => {
        const from = stateName(row[0]);
        const to = stateName(row[1]);
        // what a file says of a state and itself is not used
        if (from === to) return;
        const cell = row[j + 2];
        if (!isNumber(cell)) throw new LocalisedError(msg('predictor.file.notNumber', { file, row: i + 2, value: cell, from, to }));
        const index = (at.get(from) as number) * n + (at.get(to) as number);
        if (values[index] !== null) throw new LocalisedError(msg('predictor.file.duplicatePair', { file, from, to }));
        values[index] = Number(cell);
      });
      const predictor: Predictor = { name, kind: 'matrix', states, values, included: true, log: false, standardize: false, source: file };
      return { ...predictor, ...defaultTransforms(predictor) };
    });
  }

  const rowLabels = distinct(file, body.map((row) => stateName(row[0])));
  const columnLabels = header.slice(1).map(stateName);
  const shared = columnLabels.filter((label) => rowLabels.includes(label));
  // the states along the top as well as down the side: a matrix (BEAUti takes it for one when most of them are)
  if (columnLabels.length === rowLabels.length && shared.length > rowLabels.length / 2) {
    const strangers = columnLabels.filter((label) => !rowLabels.includes(label));
    const twice = columnLabels.filter((label, j) => columnLabels.indexOf(label) !== j);
    if (strangers.length > 0 || twice.length > 0) {
      throw new LocalisedError(msg('predictor.file.matrixLabels', { file, labels: [...strangers, ...twice].map((s) => `"${s}"`) }));
    }
    return [squareMatrix(file, stem, rowLabels, columnLabels, body.map((row) => row.slice(1)), 2)];
  }

  // a value for each state in each column
  const names = header.slice(1).map((name) => predictorId(name));
  if (names.some((name) => name === '')) throw new LocalisedError(msg('predictor.file.unnamedColumn', { file }));
  if (new Set(names).size !== names.length) throw new LocalisedError(msg('predictor.file.duplicateColumn', { file }));
  return names.map((name, j) => {
    const values = body.map((row, i) => {
      const cell = row[j + 1];
      if (!isNumber(cell)) throw new LocalisedError(msg('predictor.file.notNumberFor', { file, row: i + 2, value: cell, state: rowLabels[i], column: name }));
      return Number(cell);
    });
    const predictor: Predictor = { name, kind: 'vector', states: rowLabels, values, included: true, log: false, standardize: false, origin: true, destination: true, source: file };
    return { ...predictor, ...defaultTransforms(predictor) };
  });
}

/**
 * Add predictors to a list, giving each a name that no other has: one whose name is taken has a number
 * put after it. Returns a new list.
 */
export function addPredictors(existing: Predictor[], added: Predictor[]): Predictor[] {
  const list = [...existing];
  for (const predictor of added) {
    const taken = new Set(list.map((p) => predictorId(p.name)));
    let name = predictorId(predictor.name) || 'predictor';
    for (let n = 2; taken.has(name); n++) name = `${predictorId(predictor.name) || 'predictor'}_${n}`;
    list.push({ ...predictor, name });
  }
  return list;
}
