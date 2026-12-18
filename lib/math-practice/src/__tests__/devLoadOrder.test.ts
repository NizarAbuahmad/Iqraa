/**
 * The Expo web dev bundle reads a module's exports the moment it finishes.
 *
 * Metro's dev runtime calls `registerExportsForReactRefresh` after each module
 * runs, and that reads every export, getters included. Inside an import cycle a
 * module can finish while the module it re-exports from is still running, so a
 * re-exported `const` is read in its temporal dead zone. On 2026-12-04 that was
 * `elementary.ts → earlyDifficulty.ts → topicKit.ts → elementary.ts`:
 * `topicKit.ts` re-exported `gcd` from `elementary.ts`, and
 * `pnpm run dev:mobile:web` crashed at load with «Cannot access 'gcd' before
 * initialization». The production build does no such read, so it loaded fine.
 *
 * This loads the package the same way under native ESM: a load hook appends to
 * each source module a read of its own namespace. An export still in its TDZ
 * throws there, as it does in the browser. Every module is tried as the entry,
 * because which module is caught half-run depends on where loading starts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODULES = readdirSync(SRC).filter(f => f.endsWith('.ts')).sort();

/** Runs in the child: hook every source module, then import the entry. */
const child = (srcUrl: string, entryUrl: string) => `
import { registerHooks } from 'node:module';
const SRC = ${JSON.stringify(srcUrl)};
registerHooks({
  load(url, context, nextLoad) {
    const out = nextLoad(url, context);
    if (!url.startsWith(SRC) || url.includes('/__tests__/') || !url.endsWith('.ts')) return out;
    const read = '\\nimport * as __selfNs from ' + JSON.stringify(url) + ';\\n'
      + 'for (const __k of Object.keys(__selfNs)) void __selfNs[__k];\\n';
    return { ...out, source: String(out.source) + read };
  },
});
await import(${JSON.stringify(entryUrl)});
`;

function loadFrom(entry: string): Promise<{ code: number | null; stderr: string }> {
  const srcUrl = pathToFileURL(SRC).href + '/';
  const script = child(srcUrl, srcUrl + entry);
  return new Promise(resolve => {
    const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', script]);
    let stderr = '';
    p.stderr.on('data', d => { stderr += d; });
    p.on('close', code => resolve({ code, stderr }));
  });
}

test('every module loads with its exports read as it finishes, whichever module is the entry', async () => {
  assert.ok(MODULES.includes('index.ts') && MODULES.includes('elementary.ts'), 'found the source modules');
  const results = await Promise.all(MODULES.map(async m => ({ m, ...(await loadFrom(m)) })));
  const failed = results.filter(r => r.code !== 0).map(r => `${r.m}: ${r.stderr.split('\n').find(l => /Error/.test(l)) ?? r.stderr.slice(0, 200)}`);
  assert.deepEqual(failed, [], 'an export was read before its module finished (an import cycle — see the file comment)');
});
