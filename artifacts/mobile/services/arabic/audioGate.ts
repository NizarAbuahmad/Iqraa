/**
 * The Arabic corner's audio gate. The corner ships silent: a clip plays only
 * when its slug is on the reviewed list AND a base URL is configured. Both are
 * empty today, so nothing is audible until a person has listened to a clip and
 * added its slug here. Pure: no React Native, loadable by `node --test`.
 */

/** Slugs of clips a person has listened to and approved. Append only after listening. */
export const ARABIC_AUDIO_REVIEWED: ReadonlySet<string> = new Set<string>();

/** Where reviewed clips are hosted; '' means no audio is served at all. */
export const ARABIC_AUDIO_BASE_URL: string = '';

export const arabicClipAudible = (slug: string, reviewed: ReadonlySet<string>, baseUrl: string): boolean =>
  baseUrl !== '' && reviewed.has(slug);

export const arabicClipUrl = (slug: string, baseUrl: string): string =>
  `${baseUrl.replace(/\/+$/, '')}/${slug}.mp3`;
