/**
 * Flags of `scripts/generate-question-bank.ts`, parsed and checked without touching the
 * process (pure, so the rules are unit-tested). Every flag is `--name=value` except `--go`.
 *
 * A dry run is the default; `--go` is refused without `--cap`, so no run can be started that
 * has no spending ceiling of its own.
 */
import fs from "node:fs";
import path from "node:path";

export interface BatchArgs {
  go: boolean;
  capUsd: number | null;
  lessons: string[];
  subject: "math" | "chem" | null;
  count: number;
  samplePath: string | null;
  sampleSize: number;
  /** Let a `--go` run proceed with no reachable verifier: every maths draft is then `ai_unchecked`. */
  allowUnverified: boolean;
}

export type ParsedArgs = { ok: true; args: BatchArgs } | { ok: false; error: string };

const fail = (error: string): ParsedArgs => ({ ok: false, error });

function wholeNumber(raw: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return n >= min && n <= max ? n : null;
}

export function parseBatchArgs(argv: readonly string[]): ParsedArgs {
  const args: BatchArgs = {
    go: false, capUsd: null, lessons: [], subject: null, count: 10, samplePath: null, sampleSize: 30, allowUnverified: false,
  };
  for (const token of argv) {
    if (token === "--") continue; // `pnpm run … -- flags` may hand the separator on
    if (token === "--go") { args.go = true; continue; }
    if (token === "--allow-unverified") { args.allowUnverified = true; continue; }
    const eq = token.indexOf("=");
    const name = eq < 0 ? token : token.slice(0, eq);
    const value = eq < 0 ? "" : token.slice(eq + 1);
    switch (name) {
      case "--cap": {
        const n = value.trim() === "" ? NaN : Number(value);
        if (!Number.isFinite(n) || n <= 0) return fail(`--cap must be a number above 0 (got "${value}")`);
        args.capUsd = n;
        break;
      }
      case "--count": {
        const n = wholeNumber(value, 1, 20);
        if (n === null) return fail(`--count must be a whole number from 1 to 20 (got "${value}")`);
        args.count = n;
        break;
      }
      case "--sample-size": {
        const n = wholeNumber(value, 1, 200);
        if (n === null) return fail(`--sample-size must be a whole number from 1 to 200 (got "${value}")`);
        args.sampleSize = n;
        break;
      }
      case "--subject":
        if (value !== "math" && value !== "chem") return fail(`--subject must be math or chem (got "${value}")`);
        args.subject = value;
        break;
      case "--lesson":
        if (!value.startsWith("kbl-")) return fail(`--lesson must be a lesson id starting with kbl- (got "${value}")`);
        if (!args.lessons.includes(value)) args.lessons.push(value);
        break;
      case "--sample":
        if (!value) return fail("--sample needs a file path");
        args.samplePath = value;
        break;
      default:
        return fail(`unknown flag ${token}`);
    }
  }
  if (args.go && args.capUsd === null) return fail("--go needs --cap=<usd>: a run with no spending ceiling of its own is refused");
  return { ok: true, args };
}

/**
 * Is `file` the repository root or something under it? Purely lexical: it is NOT symlink-safe. The
 * caller must `fs.realpathSync` the sample's parent directory (and the root) before asking.
 * A sample must never land in the checkout.
 */
export function insideRepo(file: string, repoRoot: string): boolean {
  const rel = path.relative(path.resolve(repoRoot), path.resolve(file));
  if (rel === "") return true;
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** The nearest ancestor of `p` that exists, resolved through symlinks, with the missing tail put back. */
function realish(p: string): string {
  const missing: string[] = [];
  let cur = path.resolve(p);
  for (;;) {
    try {
      return path.join(fs.realpathSync(cur), ...missing.reverse());
    } catch {
      const parent = path.dirname(cur);
      if (parent === cur) return path.resolve(p);
      missing.push(path.basename(cur));
      cur = parent;
    }
  }
}

/** `insideRepo` after both paths are resolved through symlinks (the parent directory need not exist yet). */
export function insideRepoReal(file: string, repoRoot: string): boolean {
  return insideRepo(realish(file), realish(repoRoot));
}
