/**
 * What the art room remembers per account on this device: the best stars per activity. Pure (the AsyncStorage I/O is
 * `artProgressStorage.ts`). A store that cannot be read is not «done»: the parse says `unreadable`, and the caller shows
 * no stars and writes nothing. Stars come from `starsForAttempts` in `music/taps.ts`: 3 on a first-try answer, then fewer.
 */
import type { Stars } from '../music/taps.ts';

export type ArtProgress = {
  /** Best stars per activity id. */
  stars: Record<string, Stars>;
};

export const EMPTY_ART_PROGRESS: ArtProgress = { stars: {} };

export const artProgressKey = (accountId: string): string => `@iqra_art_v1:${accountId}`;

const isStars = (v: unknown): v is Stars => v === 0 || v === 1 || v === 2 || v === 3;

export function parseArtProgress(raw: string | null): ArtProgress | 'unreadable' {
  if (raw === null) return EMPTY_ART_PROGRESS;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return 'unreadable';
    const v = value as { stars?: unknown };
    const stars: Record<string, Stars> = {};
    if (v.stars && typeof v.stars === 'object') {
      for (const [id, s] of Object.entries(v.stars)) if (isStars(s)) stars[id] = s;
    }
    return { stars };
  } catch {
    return 'unreadable';
  }
}

/** A lower score never replaces a better one. */
export function recordArtStars(p: ArtProgress, activityId: string, stars: Stars): ArtProgress {
  const best = Math.max(p.stars[activityId] ?? 0, stars) as Stars;
  return { stars: { ...p.stars, [activityId]: best } };
}

/** Stars earned out of three per activity, over the lesson's activities. */
export function artLessonStars(p: ArtProgress, activityIds: readonly string[]): { earned: number; possible: number } {
  return { earned: activityIds.reduce((n, id) => n + (p.stars[id] ?? 0), 0), possible: activityIds.length * 3 };
}
