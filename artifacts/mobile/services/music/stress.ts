/**
 * The sound of a `stress-id` bar (docs/superpowers/specs/2026-12-11-music-room-slice-3-design.md): two bars of `beats`
 * equal beats on one pitch. An accented beat is louder and longer, and that is the ONLY difference between two cards,
 * so the key cannot disagree with what is heard. Margins (about 2.7 to 1 in gain, 1.8 to 1 in length) are first
 * guesses until tried on a phone speaker. Pure.
 */
import { beatMs, type Phrase } from './phrases.ts';

export const STRESS_BARS = 2;
export const STRESS_HZ = 330;
export const ACCENT_GAIN = 0.95;
export const PLAIN_GAIN = 0.35;
export const ACCENT_FILL = 0.9;
export const PLAIN_FILL = 0.5;

export function stressPhrase(beats: 2 | 3 | 4, accents: readonly number[], tempo: number): Phrase {
  const beat = beatMs(tempo);
  const events: Phrase['events'] = [];
  for (let bar = 0; bar < STRESS_BARS; bar++) {
    for (let i = 0; i < beats; i++) {
      const accented = accents.includes(i);
      events.push({
        at: (bar * beats + i) * beat,
        dur: beat * (accented ? ACCENT_FILL : PLAIN_FILL),
        kind: 'note',
        hz: STRESS_HZ,
        gain: accented ? ACCENT_GAIN : PLAIN_GAIN,
      });
    }
  }
  return { events, onsetsMs: events.map(e => e.at), totalMs: STRESS_BARS * beats * beat };
}
