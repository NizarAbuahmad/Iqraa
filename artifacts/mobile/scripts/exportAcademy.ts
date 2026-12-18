/**
 * Writes the Academy copy for the website.
 *   pnpm --filter @workspace/mobile run export:academy -- ../../e2e/academy/out/academy.base.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { academyExport } from '../services/academyExport.ts';

// pnpm may forward a literal `--` before the path, so take the first real argument.
const out = process.argv.slice(2).find(a => a !== '--');
if (!out) {
  console.error('usage: exportAcademy.ts <out.json>');
  process.exit(1);
}
const file = resolve(out);
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(academyExport('ar'), null, 2) + '\n', 'utf8');
console.log(`wrote ${file}`);
