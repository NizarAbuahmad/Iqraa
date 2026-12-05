// Fails the web build when a file in dist/ is too big for Cloudflare Pages.
//
// Pages refuses any single file over 25 MiB, and it says so only at upload, in
// deploy.yml, after the merge. That is how every web deploy from 2026-12-04
// (Deploy 1068, #1597) failed: the entry bundle reached 25.1 MiB, the API
// shipped, and app.iqrra.com stayed on the commit before, with every merge
// after it red. `build:web` runs this, so the required E2E check (which builds
// the web app on every PR) fails the PR that crosses the line instead.
//
// It warns from WARN_BYTES on, so the headroom is visible before it is gone.
// The usual fix is to move something big and rarely needed out of the entry
// bundle behind `import()` — see services/premadeContent.ts.
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const MIB = 1024 * 1024;
const LIMIT_BYTES = 25 * MIB;
const WARN_BYTES = 23 * MIB;
const dist = process.argv[2] ?? 'dist';

function files(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

const sized = files(dist)
  .map(path => ({ path: relative(dist, path), bytes: statSync(path).size }))
  .sort((a, b) => b.bytes - a.bytes);
const mib = bytes => `${(bytes / MIB).toFixed(2)} MiB`;
const annotate = process.env.GITHUB_ACTIONS === 'true';

const largest = sized[0];
if (largest) console.log(`largest file in ${dist}: ${largest.path} (${mib(largest.bytes)}; Cloudflare Pages takes up to ${mib(LIMIT_BYTES)})`);

const over = sized.filter(file => file.bytes > LIMIT_BYTES);
for (const file of over) {
  const line = `${file.path} is ${mib(file.bytes)}; Cloudflare Pages refuses files over ${mib(LIMIT_BYTES)}, so this bundle cannot deploy. Move something out of it behind import().`;
  console.error(annotate ? `::error::${line}` : `error: ${line}`);
}
for (const file of sized.filter(f => f.bytes > WARN_BYTES && f.bytes <= LIMIT_BYTES)) {
  const line = `${file.path} is ${mib(file.bytes)}, within ${mib(LIMIT_BYTES - file.bytes)} of Cloudflare Pages' ${mib(LIMIT_BYTES)} file limit.`;
  console.warn(annotate ? `::warning::${line}` : `warning: ${line}`);
}
if (over.length > 0) process.exit(1);
