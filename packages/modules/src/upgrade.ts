import { deriveTaxa, type AnalysisDocument } from '@beautique/core';
import { skygridTimeline } from './skygrid';

/**
 * A project or template saved by an earlier version, brought up to date where the built-in models have changed
 * how their settings are kept, so that it opens with the same analysis. It is changed in place, and given back.
 *
 * - The clock rate is now estimated or fixed. "Estimate if the tips are dated" was the default, and is what
 *   having no setting now does, so it is taken away.
 * - A continuous trait's model was told by a box whether its two values were a latitude and a longitude; it
 *   now says what its values are: a latitude and a longitude, two coordinates on a plane, or any number of
 *   values (multivariate).
 * - A skygrid had a number of population sizes and a time of its last grid point (by default 1.5 times the
 *   span of the dates of the taxa); it now has a timeline, which is made to have the same grid.
 */
export function upgradeProject(doc: AnalysisDocument): AnalysisDocument {
  for (const instance of doc.components) {
    const options = instance.options as Record<string, unknown>;
    if (options.rateMode === 'auto') delete options.rateMode;
    if (instance.module === 'trait.continuous' && 'latLong' in options) {
      const trait = (doc.traits ?? []).find((t) => t.model === instance.id);
      if (options.space === undefined) {
        options.space = options.latLong === true ? 'latLong' : trait?.sources.length === 2 ? 'planar' : 'multivariate';
      }
      delete options.latLong;
    }
    if (instance.module === 'treePrior.skygrid' && options.timeline === undefined) {
      const timeline = skygridTimeline(doc);
      const sizes = typeof options.gridPoints === 'number' ? options.gridPoints : 50;
      const cutOff = typeof options.cutOff === 'number' ? options.cutOff : datedSpan(doc) * 1.5;
      if (cutOff > 0) Object.assign(timeline, { epochCount: sizes, duration: Number((cutOff / (sizes - 1)).toPrecision(12)) });
      (doc.timelines ??= []).push(timeline);
      options.timeline = timeline.id;
    }
    if (instance.module === 'treePrior.skygrid') {
      delete options.gridPoints;
      delete options.cutOff;
    }
  }
  return doc;
}

/** The time from the first sample to the last, when every taxon is dated; otherwise 0. */
function datedSpan(doc: AnalysisDocument): number {
  if (doc.data.alignments.length === 0) return 0;
  const dates = deriveTaxa(doc.data).taxa.map((taxon) => taxon.date);
  if (dates.length < 2 || dates.some((date) => date === undefined)) return 0;
  const known = dates as number[];
  return Math.max(...known) - Math.min(...known);
}
