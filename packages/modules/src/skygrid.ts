import { deriveTaxa, setInstanceModule, type AnalysisDocument, type DataSection, type Timeline } from '@beautique/core';

/** The number of population sizes of the timeline made for a skygrid. */
export const SKYGRID_EPOCHS = 50;

/**
 * The time from the first sample to the last, in years, when every taxon has a date and they are not all of
 * one date; otherwise 0: there is then nothing to say how long a time the tree spans.
 */
export function datedSpan(data: DataSection): number {
  if (data.alignments.length === 0) return 0;
  const dates = deriveTaxa(data).taxa.map((taxon) => taxon.date);
  if (dates.length < 2 || dates.some((date) => date === undefined)) return 0;
  const known = dates as number[];
  return Math.max(...known) - Math.min(...known);
}

/**
 * A timeline for a skygrid: so many epochs of the same length, together going back one and a half times the
 * span of the dates of the taxa. The length is rounded to two significant figures. Where the taxa have no
 * dates there is no span to fit, and the epochs are a year each: that is for a caller that knows the grid
 * (the importer, the upgrade of an earlier project) and sets it. `giveSkygridTimeline` makes none then.
 */
export function skygridTimeline(doc: AnalysisDocument, data: DataSection = doc.data): Timeline {
  const taken = new Set((doc.timelines ?? []).flatMap((t) => [t.id, t.name]));
  let name = 'skygrid';
  for (let n = 2; taken.has(name) || taken.has(`timeline-${name}`); n++) name = `skygrid${n}`;
  const span = datedSpan(data);
  const duration = span > 0 ? Number(((1.5 * span) / (SKYGRID_EPOCHS - 1)).toPrecision(2)) : 1;
  return { id: `timeline-${name}`, name, kind: 'regular', epochCount: SKYGRID_EPOCHS, duration, units: 'years' };
}

/**
 * Makes a model a Bayesian skygrid, with a timeline where one can be found or made for it (see
 * `giveSkygridTimeline`); otherwise it has none, and one is to be chosen for it.
 */
export function useSkygrid(doc: AnalysisDocument, instanceId: string): void {
  setInstanceModule(doc, instanceId, 'treePrior.skygrid');
  giveSkygridTimeline(doc, instanceId);
}

/**
 * Gives a skygrid that has no timeline one: the one called "skygrid", made for a skygrid before; or a new one
 * made to fit the dates of the taxa (see `skygridTimeline`). A skygrid that has a timeline, or another model, is
 * left as it is.
 *
 * So is a skygrid whose taxa have no dates: nothing says how long a time their tree spans, or in what units, so
 * a timeline is asked for (the model is not valid until one is chosen). And so is one of a design that has no
 * data yet: its timeline is made when they are loaded, by calling this again (the app and the command line do,
 * as does `addBeastData`). The data are those of the design unless given (the app keeps its alignments apart
 * from the design).
 */
export function giveSkygridTimeline(doc: AnalysisDocument, instanceId: string, data: DataSection = doc.data): void {
  const instance = doc.components.find((c) => c.id === instanceId);
  if (instance?.module !== 'treePrior.skygrid' || datedSpan(data) <= 0) return;
  const timelines = (doc.timelines ??= []);
  if (timelines.some((t) => t.id === instance.options.timeline)) return;
  let timeline = timelines.find((t) => t.name === 'skygrid');
  if (!timeline) timelines.push((timeline = skygridTimeline(doc, data)));
  instance.options = { ...instance.options, timeline: timeline.id };
}
