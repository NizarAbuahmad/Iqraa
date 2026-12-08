/**
 * The sounds of a Grade 1 sound-contrast activity (docs/superpowers/specs/2026-12-05-music-room-slice-2-design.md).
 * Both phrases of a contrast are built here from the contrast alone, so they differ in exactly one property and an
 * activity's key (`answer`) cannot disagree with what is heard. Pure: `node --test` loads it.
 *
 * Margins are meant to be unmistakable on a phone speaker: loudness 4.5 to 1 (about 13 dB), tempo 2 to 1, length
 * 4.8 to 1, pitch 3 to 1. They are first guesses until tried on a device.
 */
import { CONTRAST_POLES, type Contrast, type SoundContrastActivity } from '@workspace/curriculum/music';
import type { Phrase } from './phrases.ts';

const BASE_HZ = 262; // middle C: audible on a small speaker, and the pitch contrast's low pole
const GAIN = 0.8;

type Note = { at: number; dur: number; hz: number; gain: number };
const phrase = (notes: readonly Note[]): Phrase => {
  const events = notes.map(n => ({ at: n.at, dur: n.dur, kind: 'note' as const, hz: n.hz, gain: n.gain }));
  return { events, onsetsMs: events.map(e => e.at), totalMs: Math.max(...notes.map(n => n.at + n.dur)) };
};
/** `n` notes `gap` ms apart. */
const evenly = (n: number, gap: number, dur: number, hz: number, gain: number): Phrase =>
  phrase(Array.from({ length: n }, (_, i) => ({ at: i * gap, dur, hz, gain })));
const atTimes = (times: readonly number[], dur: number, hz: number, gain: number): Phrase =>
  phrase(times.map(at => ({ at, dur, hz, gain })));
const melody = (hzs: readonly number[], gap: number, dur: number): Phrase =>
  phrase(hzs.map((hz, i) => ({ at: i * gap, dur, hz, gain: GAIN })));

const UP = [262, 330, 392, 523] as const;

export const CONTRAST_POLE_PHRASES: Record<Contrast, readonly [Phrase, Phrase]> = {
  loudness: [evenly(4, 500, 400, BASE_HZ, 0.9), evenly(4, 500, 400, BASE_HZ, 0.2)],
  tempo: [evenly(4, 500, 400, BASE_HZ, GAIN), evenly(4, 1000, 800, BASE_HZ, GAIN)],
  length: [evenly(3, 1400, 1200, BASE_HZ, GAIN), evenly(3, 1400, 250, BASE_HZ, GAIN)],
  regularity: [atTimes([0, 500, 1000, 1500, 2000], 200, BASE_HZ, GAIN), atTimes([0, 250, 1150, 1500, 2000], 200, BASE_HZ, GAIN)],
  pitch: [evenly(3, 700, 600, BASE_HZ * 3, GAIN), evenly(3, 700, 600, BASE_HZ, GAIN)],
  direction: [melody(UP, 500, 450), melody([...UP].reverse(), 500, 450)],
};

/** The two cards of an activity, in screen order: card `a.answer` plays the pole asked. */
export function contrastCards(a: SoundContrastActivity): readonly [Phrase, Phrase] {
  const [p0, p1] = CONTRAST_POLE_PHRASES[a.contrast];
  const asked = a.ask === 0 ? p0 : p1;
  const other = a.ask === 0 ? p1 : p0;
  return a.answer === 0 ? [asked, other] : [other, asked];
}

/**
 * How long a card stays lit once it is played. The two poles of a contrast differ in length (slow against fast, long
 * against short), so lighting each card for its own sound would show a muted child which card is the slow or long one.
 * Both cards are lit for the longer of the two, which depends on the contrast alone.
 */
export function contrastLitMs(a: SoundContrastActivity): number {
  const [p0, p1] = CONTRAST_POLE_PHRASES[a.contrast];
  return Math.max(p0.totalMs, p1.totalMs);
}

export { CONTRAST_POLES };
