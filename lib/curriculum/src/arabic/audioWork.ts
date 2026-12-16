// Pure helpers for producing and reviewing the Arabic corner's clips. No I/O.
import { ARABIC_AUDIO_PLAN, type Clip } from './audioPlan.ts';
import {
  BLANK_MAX_DB, MAX_PROCESSED_LEAD_S, MAX_PROCESSED_TRAIL_S, MAX_SPEECH_LOSS_S, MAX_SPEECH_S, PEAK_CEILING_DB,
  PEAK_TOLERANCE_DB, type ClipStats, type ClipVerdict, type ProcessedVerdict,
} from '../englishAudioProcess.ts';

export const ARABIC_VOICE = {
  voiceId: 'AaPQgKx5hTECmrEMhiZn',
  name: 'Mahmoud - Arabic Teacher',
  modelId: 'eleven_v3',
} as const;

/** An isolated vowelled syllable can be 0.1-0.2 s of speech; English's 0.15 s floor would reject it. */
export const ARABIC_MIN_SPEECH_S = 0.1;

/** The English verdict with the Arabic floor: blank, too short, too long, else ok. */
export function arabicClipVerdict(stats: ClipStats): ClipVerdict {
  if (stats.maxDb < BLANK_MAX_DB || stats.speechS === 0) return { ok: false, reason: 'blank' };
  if (stats.speechS < ARABIC_MIN_SPEECH_S) return { ok: false, reason: 'too-short' };
  if (stats.speechS > MAX_SPEECH_S) return { ok: false, reason: 'too-long' };
  return { ok: true };
}

/** The most speech a hot short clip may lose to attenuation. */
export const MAX_SHORT_CLIP_LOSS_S = 0.2;

/**
 * `processedVerdict` for Arabic: the same checks, but the result is judged by `arabicClipVerdict`
 * and the allowed speech loss is the larger of the fixed limit and half the raw speech, capped at
 * `MAX_SHORT_CLIP_LOSS_S` so a long clip cannot lose a third of itself. Attenuating
 * a hot, very short clip pushes its quiet edges under the fixed speech threshold (0.28 s -> 0.15 s).
 */
export function arabicProcessedVerdict(before: ClipStats, after: ClipStats): ProcessedVerdict {
  const fail = (detail: string): ProcessedVerdict => ({ ok: false, reason: 'processing', detail });
  const v = arabicClipVerdict(after);
  if (!v.ok) return fail(`result is ${v.reason}`);
  if (after.speechS < before.speechS - Math.max(MAX_SPEECH_LOSS_S, Math.min(0.5 * before.speechS, MAX_SHORT_CLIP_LOSS_S))) {
    return fail(`speech ${before.speechS.toFixed(2)} s \u2192 ${after.speechS.toFixed(2)} s`);
  }
  if (after.leadS > MAX_PROCESSED_LEAD_S) return fail(`${after.leadS.toFixed(2)} s of silence left before the speech`);
  if (after.trailS > MAX_PROCESSED_TRAIL_S) return fail(`${after.trailS.toFixed(2)} s of silence left after the speech`);
  if (after.maxDb > PEAK_CEILING_DB + PEAK_TOLERANCE_DB) return fail(`peak ${after.maxDb.toFixed(1)} dBFS`);
  return { ok: true };
}

const KIND_RANK: Record<Clip['kind'], number> = { letter: 0, syllable: 1, word: 2 };
const bySlug = (a: { slug: string }, b: { slug: string }) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);

/** Letter names first (the likeliest to be wrong), then syllables, then words. */
export function voicingOrder(plan: readonly Clip[] = ARABIC_AUDIO_PLAN): Clip[] {
  return [...plan].sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || bySlug(a, b));
}

export interface ManifestEntry {
  slug: string;
  text: string;
  kind: Clip['kind'];
  voiceId: string;
  modelId: string;
  processVersion: number;
  speechSeconds: number;
  bytes: number;
}
export type Manifest = Record<string, ManifestEntry>;

export function mergeManifest(old: Manifest, fresh: readonly ManifestEntry[]): Manifest {
  const out: Manifest = { ...old };
  for (const e of fresh) out[e.slug] = e;
  return out;
}

export interface ReviewFile {
  approved: string[];
  redo: string[];
}

/** Validate what the review page exported. Throws a message naming the problem. */
export function parseReview(raw: unknown, plan: readonly Clip[] = ARABIC_AUDIO_PLAN): ReviewFile {
  if (typeof raw !== 'object' || raw === null) throw new Error('review file must be an object');
  const o = raw as Record<string, unknown>;
  const list = (k: 'approved' | 'redo'): string[] => {
    const v = o[k];
    if (!Array.isArray(v) || v.some(s => typeof s !== 'string')) throw new Error(`${k} must be an array of slugs`);
    return v as string[];
  };
  const approved = list('approved');
  const redo = list('redo');
  const known = new Set(plan.map(c => c.slug));
  const seen = new Set<string>();
  for (const s of [...approved, ...redo]) {
    if (!known.has(s)) throw new Error(`${s} is not in the plan`);
  }
  for (const s of approved) {
    if (seen.has(s)) throw new Error(`duplicate slug ${s}`);
    seen.add(s);
  }
  const redoSeen = new Set<string>();
  for (const s of redo) {
    if (seen.has(s)) throw new Error(`${s} is both approved and redo`);
    if (redoSeen.has(s)) throw new Error(`duplicate slug ${s}`);
    redoSeen.add(s);
  }
  return { approved, redo };
}

export type ReviewFlag = 'syllable' | 'short' | 'long' | null;

/** Why a clip should be heard first. Every isolated syllable is flagged; so is any odd length. */
export function reviewFlag(clip: Clip, speechS: number): ReviewFlag {
  if (clip.kind === 'syllable') return 'syllable';
  if (speechS < 0.2) return 'short';
  if (speechS > (clip.kind === 'word' ? 3 : 2)) return 'long';
  return null;
}

export interface ReviewRow {
  slug: string;
  text: string;
  kind: Clip['kind'];
  flag: ReviewFlag;
  speechS: number;
  dataUri: string;
}

/** Flagged rows first, then letters, syllables, words, each by slug. */
export function reviewOrder(rows: readonly ReviewRow[]): ReviewRow[] {
  return [...rows].sort(
    (a, b) => Number(b.flag !== null) - Number(a.flag !== null) || KIND_RANK[a.kind] - KIND_RANK[b.kind] || bySlug(a, b),
  );
}
