// Fails when any file in the web build is too big for Cloudflare Pages.
//
// Pages refuses a single file over 25 MiB («Pages only supports files up to 25
// MiB in size»). Expo puts the whole app in one entry bundle, so a data module
// imported eagerly can push it over: Deploy runs 1068 and 1069 failed that way
// after the ready-made sheets (3.2 MiB of JSON) rode along in the entry, and
// app.iqrra.com stayed on an old commit while the API moved on.
//
// The limit here is lower than Pages' on purpose, so the PR that crosses it
// fails with an explanation instead of the deploy failing five times after merge.
//
//   node scripts/check-web-bundle-size.mjs [distDir] [maxMiB]
//
// Over the limit? Load the data lazily (`import()`, as lib/curriculum/src/premade.ts
// does), not by raising the number.
//
// It also fails a build whose JavaScript writes Arabic as `\u06xx` escapes. The
// web export keeps text as UTF-8 (metro.config.js); escaped, every Arabic letter
// takes six bytes instead of two, which was 7 MiB of the entry bundle. A build
// that lost that setting would sit 7 MiB closer to the limit with no other sign.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const MIB = 1024 * 1024;
const dist = resolve(process.argv[2] ?? 'dist');
const limitMiB = Number(process.argv[3] ?? 23);
const PAGES_LIMIT_MIB = 25;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

let files;
try {
  files = walk(dist).map(f => ({ path: relative(dist, f), size: statSync(f).size }));
} catch (e) {
  console.error(`check-web-bundle-size: cannot read ${dist}: ${e.message}`);
  process.exit(2);
}
files.sort((a, b) => b.size - a.size);

console.log(`Largest files in ${dist} (limit ${limitMiB} MiB, Cloudflare Pages ${PAGES_LIMIT_MIB} MiB):`);
for (const f of files.slice(0, 5)) {
  console.log(`  ${(f.size / MIB).toFixed(2).padStart(6)} MiB  ${f.path.slice(0, 100)}`);
}

const over = files.filter(f => f.size > limitMiB * MIB);
if (over.length > 0) {
  for (const f of over) {
    console.error(
      `::error::${f.path} is ${(f.size / MIB).toFixed(2)} MiB, over the ${limitMiB} MiB limit ` +
        `(Cloudflare Pages rejects a file over ${PAGES_LIMIT_MIB} MiB). Load big data lazily with import().`,
    );
  }
  process.exit(1);
}

// A few escapes survive on purpose (inside regular expressions); 1.8 million
// was the count with the minifier's `ascii_only` on.
const MAX_ARABIC_ESCAPES = 10_000;
const escaped = files
  .filter(f => f.path.endsWith('.js'))
  .map(f => ({ ...f, n: readFileSync(join(dist, f.path), 'latin1').match(/\\u06[0-9a-fA-F]{2}/g)?.length ?? 0 }))
  .filter(f => f.n > MAX_ARABIC_ESCAPES);
if (escaped.length > 0) {
  for (const f of escaped) {
    console.error(
      `::error::${f.path} writes Arabic as ${f.n} \\u06xx escapes (six bytes a letter instead of two). ` +
        'The web export should keep UTF-8: see the ascii_only setting in artifacts/mobile/metro.config.js.',
    );
  }
  process.exit(1);
}
console.log('check-web-bundle-size: ok');
