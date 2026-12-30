/**
 * `avatarMoveDeps`, the real wiring `scripts/move-legacy-avatars.ts` runs:
 * the SQL that finds and swaps keys, and the R2 calls. The S3 stub serves one
 * bucket, so the public and private bucket names both point at it here; the
 * prefixes (`avatars/` public, `user-avatars/` private) keep them apart.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { s3Env, startS3Stub, type S3Stub } from "../../test-support/s3Stub.ts";

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

describeDb("moving legacy profile photos, against a real database and a stub bucket", () => {
  let db: TestDb;
  let s3: S3Stub;
  const saved: Record<string, string | undefined> = {};

  const user = async (key: string | null) =>
    (await db.pool.query<{ id: string }>(
      "INSERT INTO users (first_name, last_name, role, avatar_key) VALUES ('T', 'U', 'student', $1) RETURNING id",
      [key],
    )).rows[0].id;
  const keyOf = async (id: string) =>
    (await db.pool.query<{ k: string | null }>("SELECT avatar_key AS k FROM users WHERE id = $1", [id])).rows[0].k;

  before(async () => {
    db = await setupTestDb();
    s3 = await startS3Stub();
    const env = { ...s3Env(s3), R2_BUCKET: "iqraa-media", R2_PUBLIC_BUCKET: "iqraa-media" };
    for (const [k, v] of Object.entries(env)) {
      saved[k] = process.env[k];
      process.env[k] = v;
    }
  });
  after(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await s3?.close();
    await db?.drop();
  });

  it("moves each account's photo, deletes the public ones, and sweeps the orphans", async () => {
    const { avatarMoveDeps, moveLegacyAvatars } = await import("../avatarMove.ts");
    const a = await user("avatars/a.jpg");
    const b = await user("avatars/b.png");
    const c = await user("user-avatars/already.jpg");
    const d = await user(null);
    await s3.putForTest("avatars/a.jpg", JPG);
    await s3.putForTest("avatars/b.png", JPG);
    await s3.putForTest("avatars/of-a-deleted-account.jpg", JPG);
    await s3.putForTest("user-avatars/already.jpg", JPG);
    await s3.putForTest("figures/g10/p1.png", JPG);

    const deps = avatarMoveDeps(db.pool);
    const dry = await moveLegacyAvatars(deps, { apply: false });
    assert.equal(dry.toMove.length, 2);
    assert.deepEqual(dry.orphans, ["avatars/of-a-deleted-account.jpg"]);
    assert.equal(await keyOf(a), "avatars/a.jpg", "a dry run changes nothing");

    const r = await moveLegacyAvatars(deps, { apply: true });
    assert.equal(r.moved.length, 2);
    assert.deepEqual(r.failed, []);
    for (const id of [a, b]) {
      const key = await keyOf(id);
      assert.match(key ?? "", /^user-avatars\//);
      assert.deepEqual(s3.body(key!), JPG);
    }
    assert.match((await keyOf(b)) ?? "", /\.png$/);
    assert.equal(await keyOf(c), "user-avatars/already.jpg");
    assert.equal(await keyOf(d), null);
    assert.deepEqual(r.orphansDeleted, ["avatars/of-a-deleted-account.jpg"]);
    assert.deepEqual(s3.keys().filter(k => k.startsWith("avatars/")), []);
    assert.ok(s3.keys().includes("figures/g10/p1.png"), "nothing outside avatars/ is touched");

    const again = await moveLegacyAvatars(deps, { apply: true });
    assert.equal(again.moved.length + again.orphansDeleted.length + again.failed.length, 0, "a second run has nothing to do");
  });

  it("does not swap an account whose photo changed meanwhile", async () => {
    const { avatarMoveDeps } = await import("../avatarMove.ts");
    const id = await user("user-avatars/chosen.jpg");
    const deps = avatarMoveDeps(db.pool);
    assert.equal(await deps.swapKey(id, "avatars/old.jpg", "user-avatars/copy.jpg"), false);
    assert.equal(await keyOf(id), "user-avatars/chosen.jpg");
  });

  it("reads a missing public object as missing, not as an error", async () => {
    const { avatarMoveDeps } = await import("../avatarMove.ts");
    assert.equal(await avatarMoveDeps(db.pool).readPublic("avatars/never-was.jpg"), null);
  });
});
