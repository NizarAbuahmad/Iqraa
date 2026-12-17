import type { Contrast } from '@workspace/curriculum/music';

/** The i18n key of the ask for each pole of each contrast (the book's own words). */
export const ASK_KEYS = {
  loudness: ['musicAskLoud', 'musicAskSoft'],
  tempo: ['musicAskFast', 'musicAskSlow'],
  length: ['musicAskLong', 'musicAskShort'],
  regularity: ['musicAskSteady', 'musicAskUnsteady'],
  pitch: ['musicAskHigh', 'musicAskLow'],
  direction: ['musicAskRising', 'musicAskFalling'],
} as const satisfies Record<Contrast, readonly [string, string]>;
