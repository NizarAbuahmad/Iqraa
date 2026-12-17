// Rewrites the two constants in services/arabic/audioGate.ts. Pure string functions; the apply script does the I/O.
const REVIEWED_RE = /export const ARABIC_AUDIO_REVIEWED: ReadonlySet<string> = new Set<string>\([\s\S]*?\);/;
const BASE_RE = /export const ARABIC_AUDIO_BASE_URL: string = '[^']*';/;

export function withReviewed(source: string, approved: readonly { slug: string; text: string }[]): string {
  if (!REVIEWED_RE.test(source)) throw new Error('ARABIC_AUDIO_REVIEWED declaration not found');
  const body = approved.length === 0
    ? 'new Set<string>();'
    : `new Set<string>([\n${approved.map(a => `  '${a.slug}', // ${a.text}`).join('\n')}\n]);`;
  return source.replace(REVIEWED_RE, () => `export const ARABIC_AUDIO_REVIEWED: ReadonlySet<string> = ${body}`);
}

export function withBaseUrl(source: string, url: string): string {
  if (!BASE_RE.test(source)) throw new Error('ARABIC_AUDIO_BASE_URL declaration not found');
  if (url.includes("'")) throw new Error('base URL must not contain a quote');
  return source.replace(BASE_RE, () => `export const ARABIC_AUDIO_BASE_URL: string = '${url}';`);
}

/** The slugs now in the gate's reviewed set, in file order. */
export function reviewedSlugs(source: string): string[] {
  const m = REVIEWED_RE.exec(source);
  if (!m) throw new Error('ARABIC_AUDIO_REVIEWED declaration not found');
  return [...m[0].matchAll(/^\s*'([^']+)',/gm)].map(x => x[1]);
}

export function baseUrlOf(source: string): string {
  const m = /export const ARABIC_AUDIO_BASE_URL: string = '([^']*)';/.exec(source);
  if (!m) throw new Error('ARABIC_AUDIO_BASE_URL declaration not found');
  return m[1];
}
