/**
 * Applies a review (`reviewed.json` exported by the review page) to the app's
 * audio gate. The new reviewed set is the gate's current slugs, plus the
 * approved ones, minus the redo ones: an earlier approval is never dropped by a
 * later, smaller review. `--base-url` also sets where the clips are served from.
 *
 * Refuses (exit 2, nothing written) if an approved slug has no clip file or no
 * manifest entry, if the review has no hash for it (a page built before hashes:
 * rebuild it), if the hash differs from the manifest's or from the file on disk
 * (the clip was re-processed after it was heard), or if the resulting gate would
 * name clips while the base URL is empty.
 *
 *   node --experimental-strip-types scripts/apply-arabic-review.ts <reviewed.json> [--base-url <url>] [--clips <dir>] [--gate <file>] [--dry-run]
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { voicingOrder, parseReview, type Manifest } from '../src/arabic/audioWork.ts';
import { baseUrlOf, reviewedSlugs, withBaseUrl, withReviewed } from '../src/arabic/gateSource.ts';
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
const problems = review.approved.flatMap(s => {
  const file = path.join(clipsDir, `${s}.mp3`);
  if (!existsSync(file)) return [`${s}: no clip file`];
  if (!manifest[s]) return [`${s}: no manifest entry`];
  const actual = createHash('sha256').update(readFileSync(file)).digest('hex');
  const heard = review.hashes?.[s];
  if (!heard) return [`${s}: the review has no hash for it \u2014 rebuild the review page and listen again`];
  const out: string[] = [];
  if (manifest[s].sha256 !== actual) out.push(`${s}: the file differs from the manifest (re-processed or edited since)`);
  if (heard !== actual) out.push(`${s}: the file is not the take that was heard \u2014 listen again`);
  return out;
});
if (problems.length) {
  console.error('refusing to approve:\n  ' + problems.join('\n  '));
  process.exit(2);
}

let source = readFileSync(gateFile, 'utf8');
const before = reviewedSlugs(source);
const next = new Set(before);
for (const s of review.approved) next.add(s);
for (const s of review.redo) next.delete(s);
const planned = new Set(plan.map(c => c.slug));
const ordered = [...plan.map(c => c.slug).filter(s => next.has(s)), ...[...next].filter(s => !planned.has(s))];
const effectiveBase = baseUrl ?? baseUrlOf(source);
if (ordered.length > 0 && effectiveBase === '') {
  console.error('refusing to approve: the gate would name clips but its base URL is empty \u2014 pass --base-url <url>');
  process.exit(2);
}
source = withReviewed(source, ordered.map(slug => ({ slug, text: textOf.get(slug) ?? '' })));
if (baseUrl !== undefined) source = withBaseUrl(source, baseUrl);
if (!dry) writeFileSync(gateFile, source, 'utf8');

const added = ordered.filter(s => !before.includes(s)).length;
const removed = before.filter(s => !next.has(s)).length;
console.log(`${dry ? '[dry run] would set' : 'set'} ${ordered.length} reviewed clips (added ${added}, removed ${removed})${baseUrl !== undefined ? `; base URL ${baseUrl}` : ''}`);
if (review.redo.length) {
  console.log('REDO (re-voice these):\n  ' + review.redo.map(s => `${s} ${textOf.get(s)}`).join('\n  '));
}
const decided = new Set(ordered.concat(review.redo));
const unreviewed = plan.filter(c => !decided.has(c.slug));
console.log(`plan clips still unreviewed: ${unreviewed.length}`);
