/**
 * The app in French. The text is in `fr/`, in one file for each file of
 * `en/`, with the same keys. See `docs/translating.md`.
 */
import type { AppLanguage } from '../lib/i18n.svelte';
import { dataSteps } from './fr/data';
import { partitionSteps } from './fr/partitions';
import { shell } from './fr/shell';
import { smallSteps } from './fr/small-steps';
import { timelineSteps } from './fr/timelines';

const fr: AppLanguage = {
  name: 'Français',
  // not yet checked by a native speaker, so it is not in the language menu: it is shown with ?lang=fr
  checked: false,
  messages: { ...shell, ...smallSteps, ...dataSteps, ...partitionSteps, ...timelineSteps },
};

export default fr;
