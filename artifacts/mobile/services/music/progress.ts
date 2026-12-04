/**
 * What the music room remembers per account on this device: the best stars per
 * activity and this phone's measured tap latency. Pure (the AsyncStorage I/O is
 * `musicProgressStorage.ts`). A store that cannot be read is not «done»: the
 * parse says `unreadable`, and the caller shows no stars and writes nothing.
 */
import type { Stars } from './taps.ts';

export type MusicProgress = {
  /** Best stars per activity id. */
  stars: Record<string, Stars>;
  /** How late this phone taps against audio, in ms; absent until calibrated. */
  latencyMs?: number;
};

export const EMPTY_PROGRESS: MusicProgress = { stars: {} };

export const musicProgressKey = (accountId: string): string => `@iqra_music_v1:${accountId}`;

const isStars = (v: unknown): v is Stars => v === 0 || v === 1 || v === 2 || v === 3;

export function parseProgress(raw: string | null): MusicProgress | 'unreadable' {
  if (raw === null) return EMPTY_PROGRESS;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return 'unreadable';
    const v = value as { stars?: unknown; latencyMs?: unknown };
    const stars: Record<string, Stars> = {};
    if (v.stars && typeof v.stars === 'object') {
      for (const [id, s] of Object.entries(v.stars)) if (isStars(s)) stars[id] = s;
    }
    const latencyMs = typeof v.latencyMs === 'number' && Number.isFinite(v.latencyMs) ? v.latencyMs : undefined;
    return latencyMs === undefined ? { stars } : { stars, latencyMs };
  } catch {
    return 'unreadable';
  }
}

/** A lower score never replaces a better one. */
export function recordStars(p: MusicProgress, activityId: string, stars: Stars): MusicProgress {
  const best = Math.max(p.stars[activityId] ?? 0, stars) as Stars;
  return { ...p, stars: { ...p.stars, [activityId]: best } };
}

export const withLatency = (p: MusicProgress, latencyMs: number): MusicProgress => ({ ...p, latencyMs });

/** Stars earned out of three per activity, over the lesson's activities. */
export function lessonStars(p: MusicProgress, activityIds: readonly string[]): { earned: number; possible: number } {
  return { earned: activityIds.reduce((n, id) => n + (p.stars[id] ?? 0), 0), possible: activityIds.length * 3 };
}
