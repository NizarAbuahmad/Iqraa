/**
 * Builds the by-ear review page: every plan clip that has a file in the clips
 * directory, inlined as a data URI, in one HTML file.
 *
 *   node --experimental-strip-types scripts/arabic-audio-review.ts [--clips <dir>] [--out <file>]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { reviewFlag, voicingOrder, type Manifest, type ReviewRow } from '../src/arabic/audioWork.ts';
import { buildReviewHtml } from '../src/arabic/audioReviewHtml.ts';
import { flagValue } from '../src/arabic/cliArgs.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const value = (n: string): string | undefined => {
  try {
    return flagValue(args, n);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(2);
  }
};
const clipsDir = path.resolve(value('--clips') ?? path.resolve(here, '../../../artifacts/mobile/public/arabic-audio'));
const outFile = path.resolve(value('--out') ?? path.resolve(here, '../../../.superpowers/arabic-audio-review.html'));

const mf = path.join(clipsDir, '_manifest.json');
const manifest: Manifest = existsSync(mf) ? (JSON.parse(readFileSync(mf, 'utf8')) as Manifest) : {};

const rows: ReviewRow[] = [];
let noFile = 0;
for (const c of voicingOrder()) {
  const file = path.join(clipsDir, `${c.slug}.mp3`);
  if (!existsSync(file)) {
    noFile++;
    continue;
  }
  const speechS = manifest[c.slug]?.speechSeconds ?? 0;
  const bytes = readFileSync(file);
  rows.push({
    slug: c.slug,
    text: c.text,
    kind: c.kind,
    flag: reviewFlag(c, speechS, manifest[c.slug]?.rawSpeechSeconds),
    speechS,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    dataUri: `data:audio/mpeg;base64,${bytes.toString('base64')}`,
  });
}
mkdirSync(path.dirname(outFile), { recursive: true });
writeFileSync(outFile, buildReviewHtml(rows), 'utf8');
console.log(`listed ${rows.length} clips in ${outFile}; ${noFile} plan clips have no file`);
