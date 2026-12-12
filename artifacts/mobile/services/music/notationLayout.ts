/**
 * The horizontal layout of a rhythm row, shared by the bar drawing and by the two-line items, which draw two rows one
 * above the other: both read it, so a note that starts at unit u sits at the same x in both. Pure.
 */
import { UNITS, type Bar } from '@workspace/curriculum/music';

/** Width of one sixteenth. */
export const UNIT_W = 16;
export const PAD_L = 36;
export const PAD_R = 10;
/** A symbol's centre sits this far right of its start. */
export const NOTE_OFFSET = 9;

export const xAtUnit = (unit: number): number => PAD_L + unit * UNIT_W + NOTE_OFFSET;

export function symbolXs(bar: Bar): number[] {
  let at = 0;
  return bar.map(e => {
    const x = xAtUnit(at);
    at += UNITS[e.value];
    return x;
  });
}

export const barWidth = (bar: Bar): number => PAD_L + bar.reduce((n, e) => n + UNITS[e.value], 0) * UNIT_W + PAD_R;
