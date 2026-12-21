/**
 * The music room's sound engine: a list of timed events becomes ONE 16-bit mono
 * WAV, so every note of a phrase is a sample in the same buffer and none can
 * drift against another (a clip per note starts each play() separately).
 * Pure and deterministic — no react-native / expo import — so `node --test`
 * can load it. Playing the bytes is `playClip.ts`'s job.
 */
export const SAMPLE_RATE = 22050;

export type SynthEvent = {
  /** Start, in milliseconds from the start of the clip. */
  at: number;
  /** Length in milliseconds. A `hit` is always short whatever this says. */
  dur: number;
  kind: 'note' | 'hit';
  /** Pitch of a note; the body tone of a hit (default 160). */
  hz?: number;
  /** 0..1 */
  gain: number;
};

const ATTACK_MS = 8;
const RELEASE_MS = 20;
const HIT_MS = 110;
const TAIL_MS = 40;
/** A note sounds for 92% of its written length, so two equal notes in a row are two attacks. */
const NOTE_FILL = 0.92;

const ms = (n: number, rate: number): number => Math.round((n / 1000) * rate);

/** Deterministic noise: the same input must give the same bytes. */
function lcg(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x80000000 - 1; // -1..1
  };
}

export function renderPhrase(events: readonly SynthEvent[], rate: number = SAMPLE_RATE): Int16Array {
  let endMs = 0;
  for (const e of events) endMs = Math.max(endMs, e.at + (e.kind === 'hit' ? HIT_MS : e.dur));
  const total = ms(endMs + TAIL_MS, rate);
  const mix = new Float32Array(total);

  events.forEach((e, index) => {
    const start = ms(e.at, rate);
    if (e.kind === 'note') {
      const len = Math.max(1, Math.floor(ms(e.dur, rate) * NOTE_FILL));
      const f = e.hz ?? 440;
      const attack = Math.max(1, ms(ATTACK_MS, rate));
      const release = Math.max(1, Math.min(ms(RELEASE_MS, rate), len));
      for (let i = 0; i < len && start + i < total; i++) {
        const t = i / rate;
        const env = Math.min(1, i / attack) * Math.min(1, (len - i) / release);
        const wave = Math.sin(2 * Math.PI * f * t) * 0.75 + Math.sin(2 * Math.PI * 2 * f * t) * 0.2;
        mix[start + i] += wave * env * e.gain * 0.6;
      }
    } else {
      const len = ms(HIT_MS, rate);
      const f = e.hz ?? 160;
      const noise = lcg(index + 1);
      for (let i = 0; i < len && start + i < total; i++) {
        const t = i / rate;
        const body = Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.04);
        const snap = noise() * Math.exp(-t / 0.018);
        mix[start + i] += (body * 0.7 + snap * 0.5) * e.gain * 0.8;
      }
    }
  });

  const out = new Int16Array(total);
  for (let i = 0; i < total; i++) out[i] = Math.round(Math.max(-1, Math.min(1, mix[i]!)) * 32767);
  return out;
}

/** A canonical 44-byte-header PCM WAV: mono, 16-bit, little-endian. */
export function encodeWav(samples: Int16Array, rate: number = SAMPLE_RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits
  ascii(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i]!, true);
  return bytes;
}

export const renderWav = (events: readonly SynthEvent[], rate: number = SAMPLE_RATE): Uint8Array =>
  encodeWav(renderPhrase(events, rate), rate);

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 by hand: Hermes may lack `btoa`, and a data URI needs it. */
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!, b = bytes[i + 1], c = bytes[i + 2];
    out += B64[a >> 2]! + B64[((a & 3) << 4) | ((b ?? 0) >> 4)]!;
    out += b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)]!;
    out += c === undefined ? '=' : B64[c & 63]!;
  }
  return out;
}
