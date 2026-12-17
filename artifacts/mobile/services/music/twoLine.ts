/**
 * The sound of a `two-line-read` item: the top and the bottom line as two voices in ONE clip, the top an octave above
 * the bottom so a child can follow each. The synth mixes overlapping events additively, so each voice's gain is kept
 * low enough that two notes sounding together never clip. Pure.
 */
import type { Bar } from '@workspace/curriculum/music';
import { rhythmPhrase, type Phrase } from './phrases.ts';

export const TOP_HZ = 523.25; // C5
export const BOTTOM_HZ = 261.63; // C4
export const VOICE_GAIN = 0.7;

export function twoLinePhrase(top: Bar, bottom: Bar, tempo: number): Phrase {
  const a = rhythmPhrase(top, tempo, TOP_HZ);
  const b = rhythmPhrase(bottom, tempo, BOTTOM_HZ);
  const events = [...a.events, ...b.events].map(e => ({ ...e, gain: VOICE_GAIN })).sort((x, y) => x.at - y.at);
  const onsetsMs = [...new Set(events.map(e => e.at))];
  return { events, onsetsMs, totalMs: Math.max(a.totalMs, b.totalMs) };
}
