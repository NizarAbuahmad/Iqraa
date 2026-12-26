// Runs scripts/sample-figure-papers.ts. The model client (`@workspace/integrations-openai-ai-server`) ships extensionless TypeScript
// imports that only esbuild resolves, so the script is bundled first, the way the API is, and the bundle is run.
//
//   node scripts/sample-figure-papers.mjs --env-file=<path to a .env holding your REAL model key> [--only=... --langs=ar --kinds=quiz --n=10 --dry]
//
// `--env-file` is handed to Node, never read here. NODE_ENV=production keeps the API's logger from starting its pretty-print worker.
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outfile = path.join(dir, ".figure-samples", "run.mjs");
mkdirSync(path.dirname(outfile), { recursive: true });
await build({
  entryPoints: [path.join(dir, "scripts", "sample-figure-papers.ts")],
  platform: "node",
  bundle: true,
  format: "esm",
  outfile,
  logLevel: "error",
  external: ["*.node", "sharp", "pg-native", "nodemailer", "handlebars", "protobufjs"],
  banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
});

const args = process.argv.slice(2);
const envFile = args.filter(a => a.startsWith("--env-file="));
const rest = args.filter(a => !a.startsWith("--env-file="));
const run = spawnSync(process.execPath, [...envFile, outfile, ...rest], {
  cwd: dir,
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "production" },
});
process.exit(run.status ?? 1);
