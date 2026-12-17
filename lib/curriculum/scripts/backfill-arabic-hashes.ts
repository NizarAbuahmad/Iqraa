/**
 * One-off: fills `sha256` in `_manifest.json` for entries made before hashes were recorded, from
 * the clip files on disk. Does not touch entries that already have one, and leaves
 * `rawSpeechSeconds` absent (it is not recoverable).
 *
 *   node --experimental-strip-types scripts/backfill-arabic-hashes.ts [--clips <dir>]
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { backfillHashes, type Manifest } from '../src/arabic/audioWork.ts';
import { flagValue } from '../src/arabic/cliArgs.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
let clips: string | undefined;
try {
  clips = flagValue(process.argv.slice(2), '--clips');
} catch (e) {
  console.error((e as Error).message);
  process.exit(2);
}
const dir = path.resolve(clips ?? path.resolve(here, '../../../artifacts/mobile/public/arabic-audio'));
const mf = path.join(dir, '_manifest.json');
const old = JSON.parse(readFileSync(mf, 'utf8')) as Manifest;
const next = backfillHashes(old, slug => {
  const f = path.join(dir, `${slug}.mp3`);
  return existsSync(f) ? createHash('sha256').update(readFileSync(f)).digest('hex') : undefined;
});
const filled = Object.keys(next).filter(s => next[s].sha256 && !old[s].sha256).length;
const stillMissing = Object.keys(next).filter(s => !next[s].sha256).length;
writeFileSync(mf + '.tmp', JSON.stringify(next, null, 1) + '\n', 'utf8');
renameSync(mf + '.tmp', mf);
console.log(`filled ${filled} hashes; ${stillMissing} entries still without one`);
