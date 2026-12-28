// Rewrites the two constants in a corner's services/<corner>/audioGate.ts. Pure string functions; the apply script does the I/O.
export function gateSourceFor(reviewedName: string, baseName: string) {
  const REVIEWED_RE = new RegExp(`export const ${reviewedName}: ReadonlySet<string> = new Set<string>\\([\\s\\S]*?\\);`);
  const BASE_RE = new RegExp(`export const ${baseName}: string = '[^']*';`);
  const BASE_CAPTURE = new RegExp(`export const ${baseName}: string = '([^']*)';`);

  return {
    withReviewed(source: string, approved: readonly { slug: string; text: string }[]): string {
      if (!REVIEWED_RE.test(source)) throw new Error(`${reviewedName} declaration not found`);
      const body = approved.length === 0
        ? 'new Set<string>();'
        : `new Set<string>([\n${approved.map(a => `  '${a.slug}', // ${a.text}`).join('\n')}\n]);`;
      return source.replace(REVIEWED_RE, () => `export const ${reviewedName}: ReadonlySet<string> = ${body}`);
    },
    withBaseUrl(source: string, url: string): string {
      if (!BASE_RE.test(source)) throw new Error(`${baseName} declaration not found`);
      if (url.includes("'")) throw new Error('base URL must not contain a quote');
      return source.replace(BASE_RE, () => `export const ${baseName}: string = '${url}';`);
    },
    /** The slugs now in the gate's reviewed set, in file order. */
    reviewedSlugs(source: string): string[] {
      const m = REVIEWED_RE.exec(source);
      if (!m) throw new Error(`${reviewedName} declaration not found`);
      return [...m[0].matchAll(/^\s*'([^']+)',/gm)].map(x => x[1]);
    },
    baseUrlOf(source: string): string {
      const m = BASE_CAPTURE.exec(source);
      if (!m) throw new Error(`${baseName} declaration not found`);
      return m[1];
    },
  };
}

const arabic = gateSourceFor('ARABIC_AUDIO_REVIEWED', 'ARABIC_AUDIO_BASE_URL');
export const { withReviewed, withBaseUrl, reviewedSlugs, baseUrlOf } = arabic;
