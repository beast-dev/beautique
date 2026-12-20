import { describe, expect, it } from 'vitest';
import { addPredictors, isPredictorList, parsePredictors, rateOrder, resolvePredictors, usedValues, type Predictor } from '../src/predictors';

/** From the state of the row to the state of the column. */
const MATRIX = `\tA\tB\tC
A\t0\t12\t13
B\t21\t0\t23
C\t31\t32\t0
`;

const columnsOf = (predictors: Predictor[], states: string[]) =>
  Object.fromEntries(resolvePredictors(predictors, states).columns.map((column) => [column.name, column.values]));
const problemsOf = (predictors: Predictor[], states: string[]): string[] =>
  resolvePredictors(predictors, states).problems.map((problem) => String(problem.text));
/** As it was read, with no transformation. */
const raw = (predictor: Predictor): Predictor => ({ ...predictor, log: false, standardize: false });

describe('files of predictors', () => {
  it('reads a matrix with the states along the top and down the side, as BEAUti does', () => {
    const [matrix, ...rest] = parsePredictors(MATRIX, 'folder/air travel.tsv');
    expect(rest).toEqual([]);
    expect(matrix).toMatchObject({ name: 'air_travel', kind: 'matrix', states: ['A', 'B', 'C'], included: true, source: 'folder/air travel.tsv' });
    expect(matrix.values).toEqual([null, 12, 13, 21, null, 23, 31, 32, null]);
    // every value is above zero, and it is not a yes or no
    expect(matrix).toMatchObject({ log: true, standardize: true });
    expect(usedValues(matrix)).toEqual([12, 13, 21, 23, 31, 32]);
  });

  it('puts the columns of a matrix in the order of its rows, and takes anything on the diagonal', () => {
    const [matrix] = parsePredictors('from,C,A,B\nA,13,-,12\nB,23,21,NA\nC,,31,32\n', 'm.csv');
    expect(matrix.states).toEqual(['A', 'B', 'C']);
    expect(matrix.values).toEqual([null, 12, 13, 21, null, 23, 31, 32, null]);
  });

  it('reads a matrix with spaces between its values, with the states down the side only or along the top too', () => {
    const phylip = parsePredictors('3\nSierra_Leone 0 12 13\nGuinea 21 0 23\nLiberia 31 32 0\n', 'distances.phy');
    expect(phylip).toHaveLength(1);
    expect(phylip[0]).toMatchObject({ name: 'distances', kind: 'matrix', states: ['Sierra_Leone', 'Guinea', 'Liberia'] });
    expect(phylip[0].values).toEqual([null, 12, 13, 21, null, 23, 31, 32, null]);
    const aligned = parsePredictors('# a comment\n   A  B  C\nA  0 12 13\nB 21  0 23\nC 31 32  0\n', 'aligned.txt');
    expect(aligned[0].values).toEqual(phylip[0].values);
    expect(aligned[0].states).toEqual(['A', 'B', 'C']);
  });

  it('reads a value for each state from each column of a table, as BEAUti does', () => {
    const predictors = parsePredictors('country,population,coastal,"gdp, per head"\nSierra Leone,7.5,1,480\nGuinea,12,1,770\nMali,18,0,830\n', 'countries.csv');
    expect(predictors.map((p) => p.name)).toEqual(['population', 'coastal', 'gdp,_per_head']);
    expect(predictors[0]).toMatchObject({ kind: 'vector', states: ['Sierra_Leone', 'Guinea', 'Mali'], values: [7.5, 12, 18], origin: true, destination: true });
    expect(predictors[0]).toMatchObject({ log: true, standardize: true });
    // a yes or no has no logarithm, and is not standardized
    expect(predictors[1]).toMatchObject({ values: [1, 1, 0], log: false, standardize: false });
  });

  it('reads a list of pairs of states, with a predictor in each column after them', () => {
    const predictors = parsePredictors('from;to;flights;border\nA;B;120;1\nB;A;80;1\nA;C;5;0\nC;A;7;0\nB;C;40;1\nA;A;999;1\n', 'pairs.csv');
    expect(predictors.map((p) => p.name)).toEqual(['flights', 'border']);
    expect(predictors[0]).toMatchObject({ kind: 'matrix', states: ['A', 'B', 'C'], log: true });
    // row by row, from the state of the row; C to B was not given, and A to A is not used
    expect(predictors[0].values).toEqual([null, 120, 5, 80, null, 40, 7, null, null]);
    expect(predictors[1]).toMatchObject({ log: false, standardize: false });
    expect(() => parsePredictors('from,to,x\nA,B,1\nA,B,2\nB,A,3\n', 'twice.csv')).toThrow('"twice.csv" gives a value from "A" to "B" more than once');
  });

  it('says what is wrong with a file', () => {
    expect(() => parsePredictors('just one line\n', 'one.txt')).toThrow('"one.txt" is not a table of predictors: it needs a row for each state');
    expect(() => parsePredictors('state\nA\nB\n', 'thin.txt')).toThrow('its rows have only one column');
    expect(() => parsePredictors('state\tx\nA\t1\t2\nB\t3\n', 'ragged.tsv')).toThrow('"ragged.tsv", row 2: 3 values but only 2 columns');
    expect(() => parsePredictors('state\tx\nA\t1\nB\tmany\n', 'words.tsv')).toThrow('"words.tsv", row 3: "many", for "B" in the column "x", is not a number');
    expect(() => parsePredictors('\tA\tB\nA\t0\t?\nB\t3\t0\n', 'gap.tsv')).toThrow('"gap.tsv", row 2: "?", from "A" to "B", is not a number');
    expect(() => parsePredictors('state\tx\nA\t1\nA\t2\n', 'twice.tsv')).toThrow('more than one row for the state "A"');
    expect(() => parsePredictors('\tA\tB\tD\nA\t0\t1\t2\nB\t3\t0\t4\nC\t5\t6\t0\n', 'askew.tsv')).toThrow(
      '"askew.tsv" looks like a matrix, but its columns and its rows are not for the same states ("D")',
    );
    expect(() => parsePredictors('state\tx\tx\nA\t1\t2\nB\t3\t4\n', 'same.tsv')).toThrow('two columns with the same name');
  });

  it('gives each predictor that is added a name of its own', () => {
    const [matrix] = parsePredictors(MATRIX, 'distance.tsv');
    const once = addPredictors([], [matrix]);
    const thrice = addPredictors(addPredictors(once, [matrix]), [{ ...matrix, name: 'distance 2' }]);
    expect(thrice.map((p) => p.name)).toEqual(['distance', 'distance_2', 'distance_2_2']);
    expect(once).not.toBe(thrice);
  });

  it('knows a list of predictors from anything else', () => {
    expect(isPredictorList(parsePredictors(MATRIX, 'm.tsv'))).toBe(true);
    expect(isPredictorList([])).toBe(true);
    expect(isPredictorList('distance.tsv')).toBe(false);
    expect(isPredictorList([{ name: 'x', kind: 'matrix', states: ['A', 'B'], values: [1, 2] }])).toBe(false);
    expect(isPredictorList([{ name: 'x', kind: 'vector', states: ['A', 'B'], values: [1, 'two'] }])).toBe(false);
  });
});

describe('the design matrix of a GLM', () => {
  const [matrix] = parsePredictors(MATRIX, 'm.tsv');
  const [size] = parsePredictors('state\tsize\nA\t1\nB\t2\nC\t4\nD\t8\n', 'v.tsv');

  it('takes the rates in BEAST’s order: above the diagonal row by row, then below it', () => {
    expect(rateOrder(3)).toEqual([[0, 1], [0, 2], [1, 2], [1, 0], [2, 0], [2, 1]]);
    expect(columnsOf([raw(matrix)], ['A', 'B', 'C'])).toEqual({ m: [12, 13, 23, 21, 31, 32] });
  });

  it('takes the states in the order of the trait, and only those the trait has', () => {
    expect(columnsOf([raw(matrix)], ['C', 'A'])).toEqual({ m: [31, 13] });
    expect(columnsOf([raw(matrix)], ['B', 'C', 'A'])).toEqual({ m: [23, 21, 31, 32, 12, 13] });
  });

  it('uses a value for each state for the origin, the destination or both', () => {
    const states = ['A', 'B', 'C'];
    expect(columnsOf([raw(size)], states)).toEqual({ size_origin: [1, 1, 2, 2, 4, 4], size_destination: [2, 4, 4, 1, 1, 2] });
    expect(columnsOf([raw({ ...size, destination: false })], states)).toEqual({ size_origin: [1, 1, 2, 2, 4, 4] });
    expect(columnsOf([raw({ ...size, origin: false })], states)).toEqual({ size_destination: [2, 4, 4, 1, 1, 2] });
    expect(problemsOf([{ ...size, origin: false, destination: false }], states)).toEqual([
      'Predictor "size" needs to be used for the origin, for the destination or for both',
    ]);
  });

  it('takes logarithms and then standardizes, with the standard deviation of a sample as BEAUti does', () => {
    const states = ['A', 'B', 'C'];
    const logged = columnsOf([{ ...matrix, log: true, standardize: false }], states).m;
    expect(logged[0]).toBeCloseTo(Math.log(12), 10);
    const values = [12, 13, 23, 21, 31, 32];
    const mean = values.reduce((a, b) => a + b) / 6;
    const stdev = Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / 5);
    const standardized = columnsOf([{ ...matrix, log: false, standardize: true }], states).m;
    standardized.forEach((v, i) => expect(v).toBeCloseTo((values[i] - mean) / stdev, 10));
    const both = columnsOf([matrix], states).m;
    expect(both.reduce((a, b) => a + b)).toBeCloseTo(0, 9);
    expect(both.reduce((sum, v) => sum + v * v, 0) / 5).toBeCloseTo(1, 9);
    // in the order of the logarithms
    expect(both.indexOf(Math.min(...both))).toBe(0);
  });

  it('leaves out the predictors that are not included, without checking them', () => {
    const resolved = resolvePredictors([{ ...matrix, included: false, name: '' }, raw(size)], ['A', 'B']);
    expect(resolved.problems).toEqual([]);
    expect(resolved.columns.map((column) => [column.name, column.predictor])).toEqual([['size_origin', 1], ['size_destination', 1]]);
  });

  it('says what is wrong with a predictor, and gives it no column', () => {
    const states = ['A', 'B', 'C'];
    expect(problemsOf([{ ...matrix, name: ' ' }], states)).toEqual(['A predictor needs a name']);
    expect(problemsOf([matrix, { ...matrix }], states)).toEqual(['More than one predictor is called "m"']);
    expect(problemsOf([{ ...size, name: 'm' }, { ...matrix, name: 'm_origin' }], states)).toEqual(['More than one predictor is called "m_origin"']);
    expect(problemsOf([matrix], ['A', 'B', 'D'])).toEqual(['Predictor "m" has no values for the state "D"']);
    expect(problemsOf([matrix], ['A', 'D', 'E'])).toEqual(['Predictor "m" has no values for 2 states: "D" and "E"']);
    const [pairs] = parsePredictors('from,to,x\nA,B,1\nB,A,2\nA,C,3\nC,A,4\nB,C,5\n', 'pairs.csv');
    expect(problemsOf([pairs], states)).toEqual(['Predictor "x" has no value from "C" to "B"']);
    expect(problemsOf([{ ...size, values: [1, 2, 0, 8], log: true }], states)).toEqual([
      'Predictor "size" has values of zero or less, so its logarithm cannot be used',
    ]);
    expect(problemsOf([{ ...size, values: [1, 0, 1, 0], log: false, standardize: true }], states)).toEqual([
      'Predictor "size" is 0 or 1 throughout, so should not be standardized',
    ]);
    expect(problemsOf([{ ...size, values: [3, 3, 3, 8] }], states)).toEqual(['Predictor "size" has the same value for every rate, so can explain nothing']);
    // one that is wrong does not stop the others
    const mixed = resolvePredictors([{ ...size, values: [3, 3, 3, 8] }, raw(matrix)], states);
    expect(mixed.columns.map((column) => column.name)).toEqual(['m']);
    expect(mixed.problems.map((problem) => problem.predictor)).toEqual([0]);
    // what is not a list of predictors has no columns
    expect(resolvePredictors('nonsense', states)).toEqual({ columns: [], problems: [] });
  });
});
