/**
 * The app's own text, in English: the source that other languages are
 * translated from. It is in one file for each part of the app, and every key
 * starts with the name of its part. See `docs/translating.md`.
 */
import { dataSteps } from './data';
import { partitionSteps } from './partitions';
import { shell } from './shell';
import { smallSteps } from './small-steps';
import { timelineSteps } from './timelines';

export const en = {
  ...shell,
  ...smallSteps,
  ...dataSteps,
  ...partitionSteps,
  ...timelineSteps,
} satisfies Record<string, string>;
