/**
 * Moves profile photos stored before 2026-12-27 out of the public bucket
 * (`avatars/…` in `iqraa-public`) into the private one (`user-avatars/…` in
 * `iqraa-media`), where new photos go (`lib/avatarStorage.ts`). Run by
 * `scripts/move-legacy-avatars.ts`; this file holds the logic so it can be
 * tested without either bucket.
 *
 * Per photo the order is the safety:
 *   1. copy the public object into the private bucket under a new key;
 *   2. point the account at the copy, only if it still holds the old key
 *      (someone who changed their photo meanwhile keeps theirs, and the
 *      unused copy is deleted);
 *   3. delete the public object.
 * If the swap throws, the account is read back before either copy is
 * touched: the UPDATE may have committed with its reply lost. If it cannot be
 * read back, both copies are kept and the sweep skips that key.
 * No step leaves an account pointing at an object that is gone. Then the
 * sweep deletes every `avatars/` object that no account refers to: a public
 * delete that failed in step 3, a photo replaced before 2026-12-27 whose
 * delete failed, and every photo of a deleted account (account deletion did
 * not remove the photo until 2026-12-27).
 *
 * The sweep deletes nothing when it finds more unreferenced photos than
 * `maxOrphans`: the likeliest cause is a database that is not the live one
 * (a branch, a restore) paired with the live bucket, where every newer photo
 * reads as unreferenced.
 *
 * Run it only once the API that writes `user-avatars/` is deployed: an older
 * API still writes new photos under `avatars/`, and one uploaded between the
 * sweep's listing and its delete would be the account's current photo.
 * The sweep checks each key again just before deleting it, which narrows that
 * window but does not close it.
 */
import type pg from "pg";

import { deleteObject, deletePublicObject, getPublicObject, listPublicObjects, newAvatarKey, putObject } from "./r2.ts";

export const LEGACY_AVATAR_PREFIX = "avatars/";

export interface AvatarMoveDeps {
  /** Every account whose photo is a legacy public one. */
  legacyRows(): Promise<{ id: string; key: string }[]>;
  readPublic(key: string): Promise<{ body: Buffer; contentType: string } | null>;
  writePrivate(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Sets the account's key to `to` only if it is still `from`; true if it did. */
  swapKey(userId: string, from: string, to: string): Promise<boolean>;
  /** The account's key as it is now: how a swap that threw is told apart from one that committed. */
  currentKey(userId: string): Promise<string | null>;
  deletePrivate(key: string): Promise<void>;
  deletePublic(key: string): Promise<void>;
  listPublicAvatars(): Promise<{ keys: string[]; truncated: boolean }>;
  /** Whether any account's photo is this key, read fresh. */
  isReferenced(key: string): Promise<boolean>;
  newKey(extension: string): string;
}

/** The most unreferenced `avatars/` photos one run deletes unless told otherwise; see `maxOrphans`. */
export const DEFAULT_MAX_ORPHANS = 200;

export interface AvatarMoveReport {
  applied: boolean;
  /** Dry run: the accounts whose photo would move. */
  toMove: { userId: string; key: string }[];
  /** The public photos no account refers to: in a dry run, the ones that would be deleted. */
  orphans: string[];
  moved: { userId: string; from: string; to: string }[];
  /** The public object was not there (gone, or replaced by the account meanwhile); the account was left as it is. */
  missing: { userId: string; key: string }[];
  /** The account changed its photo while this ran; it was left as it is. */
  changedMeanwhile: { userId: string; key: string }[];
  failed: { userId?: string; key: string; step: string; error: string }[];
  orphansDeleted: string[];
  /** More orphans than `maxOrphans`: the sweep deleted none (read: the database is not the one the bucket belongs to?). */
  sweepRefused: boolean;
  /** Private copies nothing referred to by the end of the run (the API removed or replaced the photo meanwhile), deleted. */
  copiesDropped: string[];
  /** The public listing was cut short: the sweep saw only its first part. */
  orphansTruncated: boolean;
}

function extensionOf(key: string): string {
  const dot = key.lastIndexOf(".");
  const slash = key.lastIndexOf("/");
  return dot > slash ? key.slice(dot) : "";
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

export async function moveLegacyAvatars(
  deps: AvatarMoveDeps,
  opts: { apply: boolean; maxOrphans?: number },
): Promise<AvatarMoveReport> {
  const maxOrphans = opts.maxOrphans ?? DEFAULT_MAX_ORPHANS;
  const report: AvatarMoveReport = {
    applied: opts.apply,
    toMove: [],
    orphans: [],
    moved: [],
    missing: [],
    changedMeanwhile: [],
    failed: [],
    orphansDeleted: [],
    sweepRefused: false,
    copiesDropped: [],
    orphansTruncated: false,
  };
  const rows = (await deps.legacyRows()).filter(r => r.key.startsWith(LEGACY_AVATAR_PREFIX));
  /** Public keys the sweep must not delete this run, whatever `isReferenced` says: their account's state is unknown. */
  const keep = new Set<string>();
  /** Public keys whose delete after a move failed; cleared if the sweep deletes them. */
  const leftPublic = new Set<string>();

  if (opts.apply) {
    for (const row of rows) {
      let object: { body: Buffer; contentType: string } | null;
      try {
        object = await deps.readPublic(row.key);
      } catch (err) {
        report.failed.push({ userId: row.id, key: row.key, step: "read", error: message(err) });
        continue;
      }
      if (!object) {
        report.missing.push({ userId: row.id, key: row.key });
        continue;
      }
      const to = deps.newKey(extensionOf(row.key));
      try {
        await deps.writePrivate(to, object.body, object.contentType);
      } catch (err) {
        report.failed.push({ userId: row.id, key: row.key, step: "copy", error: message(err) });
        continue;
      }
      let swapped: boolean;
      try {
        swapped = await deps.swapKey(row.id, row.key, to);
      } catch (err) {
        // The UPDATE may have committed with its reply lost. Read back before touching either copy.
        let now: string | null | undefined;
        try {
          now = await deps.currentKey(row.id);
        } catch {
          now = undefined;
        }
        if (now === to) {
          swapped = true;
        } else {
          report.failed.push({ userId: row.id, key: row.key, step: "update", error: message(err) });
          if (now === undefined) {
            // Unknown: the account may point at either. Keep both; a later run sorts it out.
            keep.add(row.key);
          } else {
            await deps.deletePrivate(to).catch(() => {});
          }
          continue;
        }
      }
      if (!swapped) {
        report.changedMeanwhile.push({ userId: row.id, key: row.key });
        await deps.deletePrivate(to).catch(() => {});
        continue;
      }
      report.moved.push({ userId: row.id, from: row.key, to });
      // A failure here is retried by the sweep below: nothing refers to the key now.
      await deps.deletePublic(row.key).catch(() => leftPublic.add(row.key));
    }

    // The API reads a key, writes, then deletes the old one: a swap landing in between leaves our copy unreferenced.
    for (const m of report.moved) {
      try {
        if (!(await deps.isReferenced(m.to))) {
          await deps.deletePrivate(m.to);
          report.copiesDropped.push(m.to);
        }
      } catch (err) {
        report.failed.push({ userId: m.userId, key: m.to, step: "check copy", error: message(err) });
      }
    }
  } else {
    report.toMove = rows.map(r => ({ userId: r.id, key: r.key }));
  }

  let listed: { keys: string[]; truncated: boolean };
  try {
    listed = await deps.listPublicAvatars();
  } catch (err) {
    report.failed.push({ key: LEGACY_AVATAR_PREFIX, step: "list", error: message(err) });
    for (const key of leftPublic) report.failed.push({ key, step: "delete public", error: "still public: the sweep could not list" });
    return report;
  }
  report.orphansTruncated = listed.truncated;
  for (const key of listed.keys) {
    if (!key.startsWith(LEGACY_AVATAR_PREFIX) || keep.has(key)) continue;
    try {
      if (!(await deps.isReferenced(key))) report.orphans.push(key);
    } catch (err) {
      report.failed.push({ key, step: "sweep", error: message(err) });
    }
  }
  if (report.orphans.length > maxOrphans) report.sweepRefused = true;

  if (opts.apply && !report.sweepRefused) {
    for (const key of report.orphans) {
      try {
        // Checked again just before the delete: the listing above may be minutes old.
        if (await deps.isReferenced(key)) continue;
        await deps.deletePublic(key);
        report.orphansDeleted.push(key);
        leftPublic.delete(key);
      } catch (err) {
        report.failed.push({ key, step: "sweep", error: message(err) });
        leftPublic.delete(key);
      }
    }
  }
  for (const key of leftPublic) report.failed.push({ key, step: "delete public", error: "moved, but the public copy is still there" });
  return report;
}

const CONTENT_TYPE_BY_EXTENSION: Record<string, string> = { ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

/** The real buckets and database. `pool` must be able to read and update every account's `avatar_key`. */
export function avatarMoveDeps(pool: pg.Pool): AvatarMoveDeps {
  return {
    legacyRows: async () =>
      (await pool.query<{ id: string; key: string }>(
        "SELECT id, avatar_key AS key FROM users WHERE avatar_key LIKE 'avatars/%' ORDER BY id",
      )).rows,
    readPublic: async key => {
      const object = await getPublicObject(key);
      if (!object) return null;
      return { body: object.body, contentType: object.contentType || CONTENT_TYPE_BY_EXTENSION[extensionOf(key)] || "image/jpeg" };
    },
    writePrivate: putObject,
    swapKey: async (userId, from, to) =>
      ((await pool.query("UPDATE users SET avatar_key = $3 WHERE id = $1 AND avatar_key = $2", [userId, from, to])).rowCount ?? 0) === 1,
    currentKey: async userId =>
      (await pool.query<{ k: string | null }>("SELECT avatar_key AS k FROM users WHERE id = $1", [userId])).rows[0]?.k ?? null,
    deletePrivate: deleteObject,
    deletePublic: deletePublicObject,
    listPublicAvatars: async () => {
      const listed = await listPublicObjects(LEGACY_AVATAR_PREFIX);
      return { keys: listed.objects.map(o => o.key), truncated: listed.truncated };
    },
    isReferenced: async key => ((await pool.query("SELECT 1 FROM users WHERE avatar_key = $1 LIMIT 1", [key])).rowCount ?? 0) > 0,
    newKey: newAvatarKey,
  };
}
