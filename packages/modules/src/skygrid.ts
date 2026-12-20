import { deriveTaxa, setInstanceModule, type AnalysisDocument, type DataSection, type Timeline } from '@beautique/core';

/** The number of population sizes of the timeline made for a skygrid. */
export const SKYGRID_EPOCHS = 50;

/**
 * A timeline for a skygrid: so many epochs of the same length, together going back one and a half times the
 * span of the dates of the taxa, or a year each when there are no dates (in a template, before data are
 * loaded). The length is rounded to two significant figures.
 */
export function skygridTimeline(doc: AnalysisDocument, data: DataSection = doc.data): Timeline {
  const taken = new Set((doc.timelines ?? []).flatMap((t) => [t.id, t.name]));
  let name = 'skygrid';
  for (let n = 2; taken.has(name) || taken.has(`timeline-${name}`); n++) name = `skygrid${n}`;
  const dates = data.alignments.length > 0 ? deriveTaxa(data).taxa.map((taxon) => taxon.date) : [];
  const known = dates.filter((date): date is number => date !== undefined);
  const span = known.length === dates.length && known.length > 1 ? Math.max(...known) - Math.min(...known) : 0;
  const duration = span > 0 ? Number(((1.5 * span) / (SKYGRID_EPOCHS - 1)).toPrecision(2)) : 1;
  return { id: `timeline-${name}`, name, kind: 'regular', epochCount: SKYGRID_EPOCHS, duration, units: 'years' };
}

/**
 * Makes a model a Bayesian skygrid, with a timeline: the one it has; failing that the one called "skygrid",
 * made for a skygrid before; or a new one made for it (see `skygridTimeline`), once there are data.
 */
export function useSkygrid(doc: AnalysisDocument, instanceId: string): void {
  setInstanceModule(doc, instanceId, 'treePrior.skygrid');
  giveSkygridTimeline(doc, instanceId);
}

/**
 * Gives a skygrid that has no timeline one, as `useSkygrid` does; one that has a timeline, or another model, is
 * left as it is. So is one of a design that has no data yet: its timeline is made when they are loaded, to fit
 * their dates, by calling this again (the app and the command line do, as does `addBeastData`). The data are
 * those of the design unless given (the app keeps its alignments apart from the design).
 */
export function giveSkygridTimeline(doc: AnalysisDocument, instanceId: string, data: DataSection = doc.data): void {
  const instance = doc.components.find((c) => c.id === instanceId);
  if (instance?.module !== 'treePrior.skygrid' || data.alignments.length === 0) return;
  const timelines = (doc.timelines ??= []);
  if (timelines.some((t) => t.id === instance.options.timeline)) return;
  let timeline = timelines.find((t) => t.name === 'skygrid');
  if (!timeline) timelines.push((timeline = skygridTimeline(doc, data)));
  instance.options = { ...instance.options, timeline: timeline.id };
}
