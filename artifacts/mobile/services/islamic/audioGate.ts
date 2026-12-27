/**
 * The Islamic education corner's audio gate. The corner ships silent: a clip plays only when its slug is on the
 * reviewed list AND a base URL is configured. Both are empty today, so nothing is audible until the owner has
 * listened to a clip and added its slug here (`pnpm --filter @workspace/curriculum run islamic-audio-apply`).
 * Pure: no React Native, loadable by `node --test`.
 */

/** Slugs of clips a person has listened to and approved. Append only after listening. */
export const ISLAMIC_AUDIO_REVIEWED: ReadonlySet<string> = new Set<string>([
]);

/** Where reviewed clips are hosted; '' means no audio is served at all. */
export const ISLAMIC_AUDIO_BASE_URL: string = '';

export const islamicClipAudible = (slug: string, reviewed: ReadonlySet<string>, baseUrl: string): boolean =>
  baseUrl !== '' && reviewed.has(slug);

export const islamicClipUrl = (slug: string, baseUrl: string): string =>
  `${baseUrl.replace(/\/+$/, '')}/${slug}.mp3`;
