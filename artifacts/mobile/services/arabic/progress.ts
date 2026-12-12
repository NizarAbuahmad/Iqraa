/**
 * What the Arabic corner remembers per account on this device. The shape, the
 * parse and the "a lower score never replaces a higher one" rule are the music
 * room's (`music/progress.ts`); only the storage key is the corner's own, so
 * the two rooms never read or overwrite each other's stars. Pure: no React
 * Native, loadable by `node --test`.
 */
export { EMPTY_PROGRESS, lessonStars, parseProgress, recordStars } from '../music/progress.ts';
export type { MusicProgress as ArabicProgress } from '../music/progress.ts';

export const arabicProgressKey = (accountId: string): string => `@iqra_arabic_v1:${accountId}`;
