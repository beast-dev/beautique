/**
 * The app in Gen-Z: a comedy language, and a demonstration that languages
 * work. The text is in `genz/`, one file for each file of `en/`; what it
 * leaves out is shown in plain English. Its code is a private variant of
 * English, so English plurals apply.
 */
import type { AppLanguage } from '../lib/i18n.svelte';
import { dataSteps } from './genz/data';
import { partitionSteps } from './genz/partitions';
import { shell } from './genz/shell';
import { smallSteps } from './genz/small-steps';
import { timelineSteps } from './genz/timelines';

const genz: AppLanguage = {
  name: 'Gen-Z',
  messages: { ...shell, ...smallSteps, ...dataSteps, ...partitionSteps, ...timelineSteps },
};

export default genz;
