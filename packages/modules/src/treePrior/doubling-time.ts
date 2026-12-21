import type { ModuleContext, OptionsSchema, XmlNode } from '@beautique/core';

/**
 * How many of each unit of time there are in a day. BEAST's statistic gives the doubling time in days, taking
 * a year to be 365 days, so that is the year here: the doubling time in years is then exactly ln 2 over the
 * growth rate. A month is a twelfth of that year.
 */
export const DOUBLING_TIME_UNITS: Record<string, number> = { days: 1, weeks: 1 / 7, months: 12 / 365, years: 1 / 365 };

/**
 * The options, shared by the coalescent models that have a growth rate, to log the doubling time that the
 * growth rate comes to, and the units of time it is logged in.
 */
export const doublingTimeOptions: OptionsSchema = {
  logDoublingTime: {
    type: 'boolean',
    label: 'Log the doubling time calculated from the growth rate',
    help: 'The time the population takes to double at the growth rate, written to the log file with the parameters. The growth rate is taken to be per year. The doubling time is logged as 0 where the growth rate is below 0.',
    default: false,
  },
  doublingTimeUnits: {
    type: 'choice',
    label: 'Units of the doubling time',
    help: 'A year is taken to be 365 days, a month a twelfth of a year, and a week 7 days.',
    default: 'days',
    choices: [
      { value: 'days', label: 'Days' },
      { value: 'weeks', label: 'Weeks' },
      { value: 'months', label: 'Months' },
      { value: 'years', label: 'Years' },
    ],
    visibleWhen: { field: 'logDoublingTime', equals: true },
  },
};

/**
 * The statistic that logs the doubling time of a model's growth rate, when it is asked for: BEAST's
 * `doublingTime` (of its epidemiology statistics), given the growth rate, which is per year. `model` is the
 * name the model's parameters begin with: its growth rate is `<model>.growthRate`, and the statistic logged
 * `<model>.doublingTime`.
 *
 * BEAST's statistic gives days and nothing else (it does not read the `timeUnits` of the `doublingTime`
 * element, which BEAUti writes as "days"). For other units the statistic is `<model>.doublingTime.days` and
 * what is logged is a `productStatistic` of it and the number of the units in a day.
 */
export function doublingTime(ctx: ModuleContext, model: string): { statistic: XmlNode[]; logged: XmlNode[] } {
  if (ctx.options.logDoublingTime !== true) return { statistic: [], logged: [] };
  const { el, ref, comment } = ctx.xml;
  const units = ctx.options.doublingTimeUnits as string;
  const id = ctx.id(`${model}.doublingTime`);
  const inDays = (statisticId: string): XmlNode =>
    el('doublingTime', { id: statisticId, timeUnits: 'days' }, [el('growthRate', { timeUnits: 'years' }, [ctx.paramRef(`${model}.growthRate`)])]);
  if (units === 'days') {
    return {
      statistic: [comment('A statistic for logging the doubling time, in days, of the growth rate'), inDays(id)],
      logged: [ref('doublingTime', id)],
    };
  }
  const daysId = `${id}.days`;
  return {
    statistic: [
      comment(`Statistics for logging the doubling time, in ${units}, of the growth rate: BEAST gives it in days`),
      inDays(daysId),
      el('productStatistic', { id }, [ref('doublingTime', daysId), el('parameter', { value: DOUBLING_TIME_UNITS[units] })]),
    ],
    logged: [ref('productStatistic', id)],
  };
}
