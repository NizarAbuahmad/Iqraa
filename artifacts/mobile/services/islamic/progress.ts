/**
 * What the Islamic education corner remembers per account on this device. The shape, the parse and the "a lower
 * score never replaces a higher one" rule are the music room's (`music/progress.ts`); only the storage key is the
 * corner's own, so the corners never read or overwrite each other's stars. Pure: loadable by `node --test`.
 */
export { EMPTY_PROGRESS, lessonStars, parseProgress, recordStars } from '../music/progress.ts';
export type { MusicProgress as IslamicProgress } from '../music/progress.ts';

export const islamicProgressKey = (accountId: string): string => `@iqra_islamic_v1:${accountId}`;
