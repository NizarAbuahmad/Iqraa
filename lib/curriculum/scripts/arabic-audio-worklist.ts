/**
 * Prints the Arabic corner's clips in voicing order (letter names first) as JSON
 * `[{slug,text,kind}]`. With `--out <file>` writes the file instead.
 *
 *   pnpm --filter @workspace/curriculum run arabic-audio-worklist [-- --out <file>]
 */
import { writeFileSync } from 'node:fs';
import { voicingOrder } from '../src/arabic/audioWork.ts';

const args = process.argv.slice(2);
const oi = args.indexOf('--out');
const out = oi >= 0 ? args[oi + 1] : undefined;
if (oi >= 0 && !out) {
  console.error('--out needs a file');
  process.exit(2);
}

const json = JSON.stringify(
  voicingOrder().map(c => ({ slug: c.slug, text: c.text, kind: c.kind })),
  null,
  1,
);
if (out) {
  writeFileSync(out, json + '\n', 'utf8');
  console.log(`wrote ${out}`);
} else {
  process.stdout.write(json + '\n');
}
