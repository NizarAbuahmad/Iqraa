/**
 * Turns the room's notation into the sound engine's events, and into the onset
 * times the scorer expects. Pure. `tempo` is quarter notes per minute, and the
 * time signatures of slice 1 are all over 4.
 */
import { UNITS, sounded, type Bar } from '@workspace/curriculum/music';
import type { SynthEvent } from './synth.ts';

export type Phrase = {
  events: SynthEvent[];
  /** When each sounding symbol starts, in ms from the start of the phrase. */
  onsetsMs: number[];
  /** Where the phrase ends: the end of its last bar, not of its last sound. */
  totalMs: number;
};

/** One sixteenth, in milliseconds. */
export const msPerUnit = (tempo: number): number => 60000 / (tempo * 4);
export const beatMs = (tempo: number): number => 60000 / tempo;

export function rhythmPhrase(bar: Bar, tempo: number, hz = 440): Phrase {
  const unit = msPerUnit(tempo);
  const notes = sounded(bar);
  const length = bar.reduce((n, e) => n + UNITS[e.value], 0);
  return {
    events: notes.map(n => ({ at: n.start * unit, dur: n.length * unit, kind: 'note', hz, gain: 0.9 })),
    onsetsMs: notes.map(n => n.start * unit),
    totalMs: length * unit,
  };
}

/** `count` clicks one beat apart; the first is higher and louder. */
export function clickPhrase(count: number, tempo: number): Phrase {
  const beat = beatMs(tempo);
  const events: SynthEvent[] = [];
  for (let i = 0; i < count; i++) events.push({ at: i * beat, dur: 100, kind: 'hit', hz: i === 0 ? 320 : 220, gain: i === 0 ? 1 : 0.7 });
  return { events, onsetsMs: events.map(e => e.at), totalMs: count * beat };
}

/** `bars` bars of `beatsPerBar` beats; the first beat of each bar is accented. */
export function meterPhrase(beatsPerBar: number, bars: number, tempo: number): Phrase {
  const beat = beatMs(tempo);
  const events: SynthEvent[] = [];
  for (let i = 0; i < beatsPerBar * bars; i++) {
    const strong = i % beatsPerBar === 0;
    events.push({ at: i * beat, dur: 100, kind: 'hit', hz: strong ? 320 : 220, gain: strong ? 1 : 0.55 });
  }
  return { events, onsetsMs: events.map(e => e.at), totalMs: beatsPerBar * bars * beat };
}

/** A phrase that plays `first` and then `second`, the second starting after the first's last bar. */
export function sequence(first: Phrase, second: Phrase): Phrase {
  return {
    events: [...first.events, ...second.events.map(e => ({ ...e, at: e.at + first.totalMs }))],
    onsetsMs: [...first.onsetsMs, ...second.onsetsMs.map(t => t + first.totalMs)],
    totalMs: first.totalMs + second.totalMs,
  };
}
