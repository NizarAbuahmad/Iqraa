/**
 * Applies a review (`reviewed.json` exported by the review page) to the app's
 * audio gate: the approved slugs become `ARABIC_AUDIO_REVIEWED`; `--base-url`
 * also sets where the clips are served from. Refuses (exit 2, nothing written)
 * if an approved slug has no clip file or no manifest entry.
 *
 *   node --experimental-strip-types scripts/apply-arabic-review.ts <reviewed.json> [--base-url <url>] [--clips <dir>] [--gate <file>] [--dry-run]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseReview, voicingOrder, withBaseUrl, withReviewed, type Manifest } from '../src/arabic/index.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const value = (n: string): string | undefined => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
const valueFlags = new Set(['--base-url', '--clips', '--gate']);
const reviewedArg = args.find((a, i) => !a.startsWith('--') && !valueFlags.has(args[i - 1] ?? ''));
if (!reviewedArg) {
  console.error('usage: apply-arabic-review.ts <reviewed.json> [--base-url <url>] [--dry-run]');
  process.exit(2);
}
const clipsDir = path.resolve(value('--clips') ?? path.resolve(here, '../../../artifacts/mobile/public/arabic-audio'));
const gateFile = path.resolve(value('--gate') ?? path.resolve(here, '../../../artifacts/mobile/services/arabic/audioGate.ts'));
const baseUrl = value('--base-url');
const dry = args.includes('--dry-run');

const plan = voicingOrder();
const textOf = new Map(plan.map(c => [c.slug, c.text]));
let review;
try {
  review = parseReview(JSON.parse(readFileSync(reviewedArg, 'utf8')));
} catch (e) {
  console.error(`bad review file: ${(e as Error).message}`);
  process.exit(2);
}
const mf = path.join(clipsDir, '_manifest.json');
const manifest: Manifest = existsSync(mf) ? (JSON.parse(readFileSync(mf, 'utf8')) as Manifest) : {};
const problems = review.approved.flatMap(s => [
  ...(existsSync(path.join(clipsDir, `${s}.mp3`)) ? [] : [`${s}: no clip file`]),
  ...(manifest[s] ? [] : [`${s}: no manifest entry`]),
]);
if (problems.length) {
  console.error('refusing to approve:\n  ' + problems.join('\n  '));
  process.exit(2);
}

let source = readFileSync(gateFile, 'utf8');
source = withReviewed(source, review.approved.map(slug => ({ slug, text: textOf.get(slug)! })));
if (baseUrl !== undefined) source = withBaseUrl(source, baseUrl);
if (!dry) writeFileSync(gateFile, source, 'utf8');

console.log(`${dry ? '[dry run] would approve' : 'approved'} ${review.approved.length} clips${baseUrl !== undefined ? `; base URL ${baseUrl}` : ''}`);
if (review.redo.length) {
  console.log('REDO (re-voice these):\n  ' + review.redo.map(s => `${s} ${textOf.get(s)}`).join('\n  '));
}
const decided = new Set([...review.approved, ...review.redo]);
const unreviewed = plan.filter(c => !decided.has(c.slug));
console.log(`plan clips still unreviewed: ${unreviewed.length}`);
