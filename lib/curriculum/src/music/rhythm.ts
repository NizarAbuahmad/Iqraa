/**
 * Rhythm arithmetic for the music room, in sixteenth-note units. Pure: shared
 * by the app (which plays and draws a bar) and the content tests (which check
 * that every bar adds up to its time signature).
 */
export type NoteValue = 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth';

/** One written symbol: a note, or the silence of that length when `rest` is set. */
export type RhythmEvent = { readonly value: NoteValue; readonly rest?: true };
export type Bar = readonly RhythmEvent[];
/** `beats` over `unit`: 3/4 is `{ beats: 3, unit: 4 }`, 6/8 is `{ beats: 6, unit: 8 }`. */
export type TimeSig = { readonly beats: number; readonly unit: 4 | 8 };

/** A sixteenth is one unit, so a quarter is four. */
export const UNITS: Record<NoteValue, number> = { whole: 16, half: 8, quarter: 4, eighth: 2, sixteenth: 1 };

export const durationUnits = (e: RhythmEvent): number => UNITS[e.value];

export const barUnits = (bar: Bar): number => bar.reduce((sum, e) => sum + durationUnits(e), 0);

/** What a bar in this time signature must add up to: 4/4 is 16, 3/4 is 12, 2/4 is 8, 3/8 is 6. */
export const sigUnits = (sig: TimeSig): number => sig.beats * (16 / sig.unit);

export const barFits = (bar: Bar, sig: TimeSig): boolean => barUnits(bar) === sigUnits(sig);

export type Sounded = { readonly start: number; readonly length: number };

/** Where each sounding (non-rest) symbol starts and how long it lasts, in units. */
export function sounded(bar: Bar): Sounded[] {
  const out: Sounded[] = [];
  let at = 0;
  for (const e of bar) {
    const length = durationUnits(e);
    if (!e.rest) out.push({ start: at, length });
    at += length;
  }
  return out;
}

/** Two bars sound the same when their sounding symbols start and last the same. */
export const soundKey = (bar: Bar): string => JSON.stringify(sounded(bar).map(s => [s.start, s.length]));
