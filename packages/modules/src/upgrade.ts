import type { AnalysisDocument } from '@beautique/core';

/**
 * A project or template saved by an earlier version, brought up to date where the built-in models have changed
 * how their settings are kept, so that it opens with the same analysis. It is changed in place, and given back.
 *
 * - The clock rate is now estimated or fixed. "Estimate if the tips are dated" was the default, and is what
 *   having no setting now does, so it is taken away.
 * - A continuous trait's model was told by a box whether its two values were a latitude and a longitude; it
 *   now says what its values are: a latitude and a longitude, two coordinates on a plane, or any number of
 *   values (multivariate).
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
  }
  return doc;
}
