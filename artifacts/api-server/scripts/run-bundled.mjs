// Runs a TypeScript script that imports workspace packages. `node --experimental-strip-types`
// cannot load them (lib/db is extensionless TS source), so the script is bundled with esbuild
// first, as the API itself is, and the bundle is run. Usage: node ./scripts/run-bundled.mjs <script.ts>
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const artifactDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Bundles to `dist/<outName>` (beside the API bundle, so node_modules resolves) and returns its path. */
export async function bundleTs({ entry, stdin, outName }) {
  const outfile = path.join(artifactDir, "dist", outName);
  await build({
    ...(entry ? { entryPoints: [path.resolve(artifactDir, entry)] } : { stdin: { ...stdin, resolveDir: artifactDir, loader: "ts" } }),
    outfile,
    platform: "node",
    bundle: true,
    format: "esm",
    logLevel: "warning",
    // lib/logger starts pino's worker-thread transport outside production; bundled, that worker cannot be
    // found and the script dies at import. Left external, pino loads from node_modules as it does in dev.
    external: ["pino", "pino-pretty"],
    // Same shim as build.mjs: bundled CJS packages (pg) call require.
    banner: {
      js: `import { createRequire as __bannerCrReq } from 'node:module';
globalThis.require = __bannerCrReq(import.meta.url);
`,
    },
  });
  return outfile;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const script = process.argv[2];
  if (!script) throw new Error("usage: run-bundled.mjs <script.ts>");
  const out = await bundleTs({ entry: script, outName: `${path.basename(script, ".ts")}.mjs` });
  const r = spawnSync(process.execPath, [out, ...process.argv.slice(3)], { stdio: "inherit", env: process.env });
  process.exit(r.status ?? 1);
}
