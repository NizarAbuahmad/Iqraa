/**
 * Where things are drawn on the staff, and what a note sounds like. Pure. The view box is 240 x 219: the position step
 * (half a line gap) is 14, big enough to tap, and the treble clef is scaled 1.75 from its drawing grid (line gap 16).
 */
import { staffHz, STAFF_POSITIONS } from '@workspace/curriculum/music';
import type { Phrase } from './phrases.ts';

export const STAFF_VIEW = { W: 240, H: 219, CLEF_W: 130, LEFT: 8, RIGHT: 232, BOTTOM_Y: 162, STEP: 14, NOTE_X: 170 } as const;
export const CLEF_SCALE = 1.75;

export function staffGeometry(pos: number): { y: number; onLine: boolean } {
  return { y: STAFF_VIEW.BOTTOM_Y - pos * STAFF_VIEW.STEP, onLine: pos % 2 === 0 };
}

/** The five lines, bottom to top. */
export const staffLineYs = (): number[] => [0, 2, 4, 6, 8].map(p => staffGeometry(p).y);

export const NOTE_MS = 700;
export const notePhrase = (pos: number): Phrase => ({
  events: [{ at: 0, dur: NOTE_MS, kind: 'note', hz: staffHz(pos), gain: 0.8 }],
  onsetsMs: [0],
  totalMs: NOTE_MS,
});

export { STAFF_POSITIONS };
