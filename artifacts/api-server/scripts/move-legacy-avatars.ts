/**
 * Moves profile photos stored before 2026-12-27 out of the public bucket into
 * the private one, then deletes every public `avatars/` photo no account refers
 * to. The logic, and why it is safe in this order, is `src/lib/avatarMove.ts`.
 * Runbook: docs/deploying.md, «Moving the old profile photos».
 *
 * Reads DATABASE_URL and the R2 variables from the shell, never from a `.env`
 * file. Without --apply it changes nothing and prints what it would do.
 *
 *   node --experimental-strip-types scripts/move-legacy-avatars.ts            # dry run, counts
 *   node --experimental-strip-types scripts/move-legacy-avatars.ts --apply    # move and sweep
 *
 * --list also prints each account id and key (keep that output on your machine:
 * before --apply every key is a live public URL). --max-orphans=N (default 200)
 * is how many unreferenced public photos the sweep may delete; above it, none.
 */
import pg from "pg";

import { avatarMoveDeps, DEFAULT_MAX_ORPHANS, moveLegacyAvatars } from "../src/lib/avatarMove.ts";
import { isR2Configured } from "../src/lib/r2.ts";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const list = args.includes("--list");
const capArg = args.find(a => a.startsWith("--max-orphans="));
const maxOrphans = capArg ? Number(capArg.slice("--max-orphans=".length)) : DEFAULT_MAX_ORPHANS;
const unknown = args.filter(a => a !== "--apply" && a !== "--list" && a !== capArg);
if (unknown.length > 0 || !Number.isInteger(maxOrphans) || maxOrphans < 0) {
  console.error(`usage: move-legacy-avatars.ts [--apply] [--list] [--max-orphans=N]  (got: ${args.join(" ") || "nothing"})`);
  process.exit(2);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set in this shell");
  process.exit(2);
}
if (!isR2Configured()) {
  console.error("R2_ENDPOINT, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY must be set in this shell");
  process.exit(2);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
try {
  // Under row-level security every query here sees fewer rows, and the sweep would read every photo
  // as unreferenced. Only a role that owns `users`, bypasses RLS or is a superuser may run this.
  const role = (
    await pool.query<{ role: string; ok: boolean }>(
      `SELECT current_user AS role,
              (r.rolsuper OR r.rolbypassrls OR t.tableowner = current_user) AS ok
         FROM pg_roles r, pg_tables t
        WHERE r.rolname = current_user AND t.schemaname = 'public' AND t.tablename = 'users'`,
    )
  ).rows[0];
  if (!role?.ok) {
    console.error(`role ${role?.role ?? "(unknown)"} does not own users or bypass row-level security: use the API's owner connection`);
    process.exit(2);
  }
  // Which database this is, so the owner can check it against the live one before --apply. Never the URL.
  const facts = (
    await pool.query<{ users: string; newest: Date | null; legacy: string }>(
      "SELECT count(*) AS users, max(created_at) AS newest, count(*) FILTER (WHERE avatar_key LIKE 'avatars/%') AS legacy FROM users",
    )
  ).rows[0];
  const host = new URL(process.env.DATABASE_URL).hostname;
  console.log(`database ${host} as ${role.role}: ${facts.users} accounts, newest created ${facts.newest?.toISOString() ?? "never"}, ${facts.legacy} with a public photo`);
  console.log(`buckets: public "${process.env.R2_PUBLIC_BUCKET || "iqraa-public"}" -> private "${process.env.R2_BUCKET || "iqraa-media"}"`);

  const r = await moveLegacyAvatars(avatarMoveDeps(pool), { apply, maxOrphans });
  // Counts by default. Until --apply has run, every listed key is a working public URL of a child's
  // photo next to an account id: --list only where the output stays on this machine.
  const show = (label: string, lines: string[]) => {
    console.log(`${label}: ${lines.length}`);
    if (list) for (const l of lines) console.log(`  ${l}`);
  };
  if (!r.applied) {
    console.log("DRY RUN: nothing was changed. Run again with --apply.");
    show("photos to move", r.toMove.map(m => `user ${m.userId}  ${m.key}`));
    show("public photos no account refers to, to delete", r.orphans);
  } else {
    console.log("APPLIED");
    show("moved", r.moved.map(m => `user ${m.userId}  ${m.from} -> ${m.to}`));
    show("public photo not found (gone, or replaced meanwhile), account left as it was", r.missing.map(m => `user ${m.userId}  ${m.key}`));
    show("changed their photo while this ran, left as it was", r.changedMeanwhile.map(m => `user ${m.userId}  ${m.key}`));
    show("copies nothing referred to by the end, deleted", r.copiesDropped);
    show("public photos no account refers to, deleted", r.orphansDeleted);
    // Failures are always listed: they are few, and a second run is no way to find out which.
    console.log(`failed: ${r.failed.length}`);
    for (const f of r.failed) console.log(`  ${f.step}  ${f.userId ? `user ${f.userId}  ` : ""}${f.key}  ${f.error}`);
  }
  if (r.sweepRefused) {
    console.log(
      `the sweep found ${r.orphans.length} unreferenced public photos, more than --max-orphans=${maxOrphans}, and deleted none.` +
        " Check this is the live database before raising the cap.",
    );
  }
  if (r.orphansTruncated) {
    console.log("the public listing was cut short at 10,000 objects: the sweep saw only those. Once --apply has cleared them, run again for the rest.");
  }
  process.exitCode = r.failed.length > 0 || r.sweepRefused ? 1 : 0;
} finally {
  await pool.end();
}
