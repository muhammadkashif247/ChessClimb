import { must } from './lookup';
import type { Manifest } from './types';

/** The habit Hook C quotes. Comes only from the capture's facts; the build fails until the capture provides it. */
export const habitFact = (m: Manifest) => must(m.facts?.habit, 'facts.habit');
