/**
 * What this guards: a profile photo is stored in the PRIVATE bucket and handed
 * back as a signed, expiring URL, never as a public one.
 *
 * Every account could upload one, a student's included, and it went to the
 * anonymous-read bucket: a minor's face at a permanent public URL. Nobody else
 * is ever shown it (chat, the bell and every list draw initials), so nothing
 * needs it public. Replacing, removing or deleting the account removes the
 * object; account deletion used to leave it behind for good.
 *
 * The S3 stub serves only the private bucket, so a write to the public bucket
 * would fail the upload outright.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { s3Env, startS3Stub, type S3Stub } from "../../test-support/s3Stub.ts";
import { hashPassword } from "../../lib/passwordHash.ts";

// A 1x1 PNG.
const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082",
  "hex",
);
const DATA_URL = `data:image/png;base64,${PNG.toString("base64")}`;
const PUBLIC_BASE = "https://pub-test.r2.dev";

describeDb("profile photos, against a real database and a stub bucket", () => {
  let db: TestDb;
  let server: TestServer;
  let s3: S3Stub;
  let w: FamilyWorld;
  const avatars = () => s3.keys().filter(k => k.includes("avatar"));

  const upload = async (userId: string) => {
    const r = await call(server, "POST", "/auth/users/avatar", userId, { dataUrl: DATA_URL });
    assert.equal(r.status, 200, `${r.text}\n${server.logs().slice(-1500)}`);
    return r.json.avatarUrl as string;
  };

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    s3 = await startS3Stub();
    // The public bucket is configured too: the photo must still not go there.
    server = await startServer({ databaseUrl: db.url, env: { ...s3Env(s3), R2_PUBLIC_BASE_URL: PUBLIC_BASE } });
  });
  after(async () => {
    await server?.stop();
    await s3?.close();
    await db?.drop();
  });

  it("stores a student's photo in the private bucket and answers with a signed URL", async () => {
    const url = await upload(w.users.studentA);
    assert.ok(!url.startsWith(PUBLIC_BASE), `public URL handed back: ${url}`);
    assert.match(url, /X-Amz-Signature=/);
    assert.match(url, /X-Amz-Expires=/);
    const [key] = avatars();
    assert.ok(key, "nothing stored in the private bucket");
    assert.ok(s3.body(key)!.equals(PNG));
    assert.ok(url.includes(encodeURI(key).replace(/^\//, "")) || url.includes(key));
  });

  it("signs it afresh on /auth/me, so a stored URL is never permanent", async () => {
    const me = await call(server, "GET", "/auth/me", w.users.studentA);
    assert.equal(me.status, 200, me.text);
    assert.match(me.json.avatarUrl as string, /X-Amz-Signature=/);
  });

  it("removes the old object when the photo is replaced, and the object when it is removed", async () => {
    const before = avatars();
    assert.equal(before.length, 1);
    await upload(w.users.studentA);
    const after = avatars();
    assert.equal(after.length, 1);
    assert.notEqual(after[0], before[0]);

    const del = await call(server, "DELETE", "/auth/users/avatar", w.users.studentA);
    assert.equal(del.status, 200, del.text);
    assert.deepEqual(avatars(), []);
  });

  it("removes the photo when the account is deleted", async () => {
    const password = "a-long-test-password-1";
    await db.pool.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [w.users.studentUnlinked, await hashPassword(password)]);
    await upload(w.users.studentUnlinked);
    assert.equal(avatars().length, 1);
    const r = await call(server, "DELETE", "/auth/users/me", w.users.studentUnlinked, { password });
    assert.equal(r.status, 200, `${r.text}\n${server.logs().slice(-1500)}`);
    assert.deepEqual(avatars(), [], "the deleted account's photo is still stored");
  });
});
