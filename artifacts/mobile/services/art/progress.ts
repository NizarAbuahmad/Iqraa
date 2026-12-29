/**
 * What the art room remembers per account on this device: the best stars per lesson activity, and how many «make»
 * puzzles the child has solved. Pure (the AsyncStorage I/O is `artProgressStorage.ts`). A store that cannot be read is
 * not «done»: the parse says `unreadable`, and the caller shows nothing and writes nothing. Stars come from
 * `starsForAttempts` in `music/taps.ts`: 3 on a first-try answer, then fewer. The toys are endless, so they have a
 * tally, not stars.
 */
import { MAKE_TOYS, type MakeToy } from '@workspace/curriculum/art';
import type { Stars } from '../music/taps.ts';

export type MadeTally = { solved: number; firstTry: number };
export type ArtProgress = {
  /** Best stars per activity id. */
  stars: Record<string, Stars>;
  /** Puzzles solved per toy, across grades; `firstTry` is the ones solved without a wrong Check. */
  made: Record<MakeToy, MadeTally>;
};

export const emptyMade = (): Record<MakeToy, MadeTally> =>
  Object.fromEntries(MAKE_TOYS.map((t) => [t, { solved: 0, firstTry: 0 }])) as Record<MakeToy, MadeTally>;
export const cloneMade = (m: Record<MakeToy, MadeTally>): Record<MakeToy, MadeTally> =>
  Object.fromEntries(MAKE_TOYS.map((t) => [t, { ...m[t] }])) as Record<MakeToy, MadeTally>;

export const EMPTY_ART_PROGRESS: ArtProgress = { stars: {}, made: emptyMade() };

export const artProgressKey = (accountId: string): string => `@iqra_art_v1:${accountId}`;

const isStars = (v: unknown): v is Stars => v === 0 || v === 1 || v === 2 || v === 3;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

export function parseArtProgress(raw: string | null): ArtProgress | 'unreadable' {
  if (raw === null) return EMPTY_ART_PROGRESS;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return 'unreadable';
    const v = value as { stars?: unknown; made?: unknown };
    const stars: Record<string, Stars> = {};
    if (v.stars && typeof v.stars === 'object') {
      for (const [id, s] of Object.entries(v.stars)) if (isStars(s)) stars[id] = s;
    }
    const made = emptyMade();
    if (v.made && typeof v.made === 'object') {
      for (const toy of MAKE_TOYS) {
        const m = (v.made as Record<string, unknown>)[toy];
        if (m && typeof m === 'object') {
          const { solved, firstTry } = m as { solved?: unknown; firstTry?: unknown };
          if (isCount(solved) && isCount(firstTry) && firstTry <= solved) made[toy] = { solved, firstTry };
        }
      }
    }
    return { stars, made };
  } catch {
    return 'unreadable';
  }
}

/** A lower score never replaces a better one. */
export function recordArtStars(p: ArtProgress, activityId: string, stars: Stars): ArtProgress {
  const best = Math.max(p.stars[activityId] ?? 0, stars) as Stars;
  return { ...p, stars: { ...p.stars, [activityId]: best } };
}

/** One more puzzle solved; `firstTry` when no Check was wrong on it. */
export function recordMade(p: ArtProgress, toy: MakeToy, firstTry: boolean): ArtProgress {
  const cur = p.made[toy];
  return { ...p, made: { ...p.made, [toy]: { solved: cur.solved + 1, firstTry: cur.firstTry + (firstTry ? 1 : 0) } } };
}

/** Stars earned out of three per activity, over the lesson's activities. */
export function artLessonStars(p: ArtProgress, activityIds: readonly string[]): { earned: number; possible: number } {
  return { earned: activityIds.reduce((n, id) => n + (p.stars[id] ?? 0), 0), possible: activityIds.length * 3 };
}
