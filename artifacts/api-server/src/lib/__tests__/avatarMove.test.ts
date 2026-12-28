/**
 * Moving profile photos stored before 2026-12-27 out of the public bucket
 * (`scripts/move-legacy-avatars.ts`). The order is the safety: copy, then
 * point the account at the copy only if it still holds the old key, then
 * delete the public object. A user who changed their photo meanwhile keeps
 * theirs, and no account is ever left pointing at an object that is gone.
 * Then every `avatars/` object no account refers to (a replaced photo whose
 * delete failed, the photo of a deleted account) is deleted too.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { moveLegacyAvatars, type AvatarMoveDeps } from "../avatarMove.ts";

const JPG = Buffer.from("jpeg-bytes");

function world(opts: { publicObjects?: Record<string, Buffer>; users?: Record<string, string | null> } = {}) {
  const pub = new Map(Object.entries(opts.publicObjects ?? {}));
  const priv = new Map<string, Buffer>();
  const users = new Map(Object.entries(opts.users ?? {}));
  let n = 0;
  const failing = { write: new Set<string>(), deletePublic: new Set<string>(), swapAfterWrite: false, swapBeforeWrite: false, currentKey: false, list: false, deletePublicAlways: new Set<string>() };
  const beforeSwap: Array<(userId: string) => void> = [];
  const referencedElsewhere = new Set<string>();
  const deps: AvatarMoveDeps = {
    legacyRows: async () =>
      [...users].filter(([, k]) => k?.startsWith("avatars/")).map(([id, key]) => ({ id, key: key! })),
    readPublic: async key => (pub.has(key) ? { body: pub.get(key)!, contentType: "image/jpeg" } : null),
    writePrivate: async (key, body) => {
      if (failing.write.has(key)) throw new Error("R2 down");
      priv.set(key, body);
    },
    swapKey: async (userId, from, to) => {
      for (const hook of beforeSwap) hook(userId);
      if (failing.swapBeforeWrite) throw new Error("connection reset");
      if (users.get(userId) !== from) return false;
      users.set(userId, to);
      // The UPDATE committed, then the reply was lost.
      if (failing.swapAfterWrite) throw new Error("connection reset");
      return true;
    },
    currentKey: async userId => {
      if (failing.currentKey) throw new Error("connection reset");
      return users.get(userId) ?? null;
    },
    deletePrivate: async key => void priv.delete(key),
    deletePublic: async key => {
      if (failing.deletePublicAlways.has(key)) throw new Error("R2 down");
      if (failing.deletePublic.has(key)) {
        failing.deletePublic.delete(key); // fails once, like a brownout
        throw new Error("R2 down");
      }
      pub.delete(key);
    },
    listPublicAvatars: async () => {
      if (failing.list) throw new Error("R2 down");
      return { keys: [...pub.keys()].filter(k => k.startsWith("avatars/")), truncated: false };
    },
    isReferenced: async key => [...users.values()].includes(key) || referencedElsewhere.has(key),
    newKey: ext => `user-avatars/new-${++n}${ext}`,
  };
  return { deps, pub, priv, users, failing, beforeSwap };
}

describe("moveLegacyAvatars", () => {
  it("changes nothing without apply, and says what it would do", async () => {
    const w = world({ publicObjects: { "avatars/a.jpg": JPG, "avatars/orphan.jpg": JPG }, users: { u1: "avatars/a.jpg" } });
    const r = await moveLegacyAvatars(w.deps, { apply: false });
    assert.equal(r.applied, false);
    assert.deepEqual(r.toMove, [{ userId: "u1", key: "avatars/a.jpg" }]);
    assert.deepEqual(r.orphans, ["avatars/orphan.jpg"]);
    assert.equal(w.pub.size, 2);
    assert.equal(w.priv.size, 0);
    assert.equal(w.users.get("u1"), "avatars/a.jpg");
  });

  it("copies the photo private, points the account at it, and deletes the public one", async () => {
    const w = world({ publicObjects: { "avatars/a.jpg": JPG }, users: { u1: "avatars/a.jpg", u2: "user-avatars/x.png", u3: null } });
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.deepEqual(r.moved, [{ userId: "u1", from: "avatars/a.jpg", to: "user-avatars/new-1.jpg" }]);
    assert.equal(w.users.get("u1"), "user-avatars/new-1.jpg");
    assert.deepEqual(w.priv.get("user-avatars/new-1.jpg"), JPG);
    assert.equal(w.pub.size, 0);
    assert.equal(w.users.get("u2"), "user-avatars/x.png");
    assert.deepEqual(r.failed, []);
  });

  it("keeps the extension, so the copy is served as the same kind of image", async () => {
    const w = world({ publicObjects: { "avatars/b.webp": JPG }, users: { u1: "avatars/b.webp" } });
    await moveLegacyAvatars(w.deps, { apply: true });
    assert.equal(w.users.get("u1"), "user-avatars/new-1.webp");
  });

  it("leaves an account alone that changed its photo meanwhile, and drops the copy", async () => {
    const w = world({ publicObjects: { "avatars/a.jpg": JPG }, users: { u1: "avatars/a.jpg" } });
    w.beforeSwap.push(id => w.users.set(id, "user-avatars/chosen-just-now.jpg"));
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.deepEqual(r.moved, []);
    assert.deepEqual(r.changedMeanwhile, [{ userId: "u1", key: "avatars/a.jpg" }]);
    assert.equal(w.users.get("u1"), "user-avatars/chosen-just-now.jpg");
    assert.equal(w.priv.size, 0, "the unused copy is deleted");
    // Nobody refers to the old public photo now, so the sweep removes it.
    assert.equal(w.pub.size, 0);
  });

  it("reports a photo whose public object is already gone, and leaves its account as it is", async () => {
    const w = world({ users: { u1: "avatars/gone.jpg" } });
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.deepEqual(r.missing, [{ userId: "u1", key: "avatars/gone.jpg" }]);
    assert.equal(w.users.get("u1"), "avatars/gone.jpg");
  });

  it("keeps the public photo, and the account on it, when the copy cannot be written", async () => {
    const w = world({ publicObjects: { "avatars/a.jpg": JPG }, users: { u1: "avatars/a.jpg" } });
    w.failing.write.add("user-avatars/new-1.jpg");
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.equal(r.failed.length, 1);
    assert.equal(r.failed[0].key, "avatars/a.jpg");
    assert.equal(w.users.get("u1"), "avatars/a.jpg");
    assert.ok(w.pub.has("avatars/a.jpg"), "still referenced, so the sweep must not delete it");
  });

  it("retries a public delete that failed after the move, in the sweep", async () => {
    const w = world({ publicObjects: { "avatars/a.jpg": JPG }, users: { u1: "avatars/a.jpg" } });
    w.failing.deletePublic.add("avatars/a.jpg");
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.equal(w.users.get("u1"), "user-avatars/new-1.jpg");
    assert.equal(w.pub.size, 0);
    assert.deepEqual(r.orphansDeleted, ["avatars/a.jpg"]);
  });

  it("deletes the public photos no account refers to, and only those", async () => {
    const w = world({
      publicObjects: { "avatars/deleted-account.jpg": JPG, "avatars/kept.jpg": JPG, "figures/book/p1.png": JPG },
      users: { u1: "avatars/kept.jpg" },
    });
    w.failing.write.add("user-avatars/new-1.jpg"); // u1's move fails, so its photo stays referenced
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.deepEqual(r.orphansDeleted, ["avatars/deleted-account.jpg"]);
    assert.ok(w.pub.has("avatars/kept.jpg"));
    assert.ok(w.pub.has("figures/book/p1.png"), "nothing outside avatars/ is touched");
  });

  it("says when the listing was cut short, so the sweep is run again", async () => {
    const w = world({ publicObjects: { "avatars/x.jpg": JPG } });
    const listed = w.deps.listPublicAvatars;
    w.deps.listPublicAvatars = async () => ({ ...(await listed()), truncated: true });
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.equal(r.orphansTruncated, true);
  });

  it("keeps both copies when the swap committed but its reply was lost", async () => {
    const w = world({ publicObjects: { "avatars/a.jpg": JPG }, users: { u1: "avatars/a.jpg" } });
    w.failing.swapAfterWrite = true;
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    // Read back, the account holds the copy: it moved, and the copy must survive.
    assert.equal(w.users.get("u1"), "user-avatars/new-1.jpg");
    assert.ok(w.priv.has("user-avatars/new-1.jpg"), "the copy the account points at is kept");
    assert.deepEqual(r.moved, [{ userId: "u1", from: "avatars/a.jpg", to: "user-avatars/new-1.jpg" }]);
  });

  it("drops the copy when the swap failed before it wrote", async () => {
    const w = world({ publicObjects: { "avatars/a.jpg": JPG }, users: { u1: "avatars/a.jpg" } });
    w.failing.swapBeforeWrite = true;
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.equal(w.users.get("u1"), "avatars/a.jpg");
    assert.equal(w.priv.size, 0);
    assert.ok(w.pub.has("avatars/a.jpg"), "still referenced, kept");
    assert.equal(r.failed[0].step, "update");
  });

  it("deletes neither copy when the swap failed and the account cannot be read back", async () => {
    const w = world({ publicObjects: { "avatars/a.jpg": JPG }, users: { u1: "avatars/a.jpg" } });
    w.failing.swapAfterWrite = true;
    w.failing.currentKey = true;
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.ok(w.priv.has("user-avatars/new-1.jpg"), "the copy is kept: the account may point at it");
    assert.ok(w.pub.has("avatars/a.jpg"), "and the sweep does not delete the original either");
    assert.equal(r.failed.some(f => f.step === "update"), true);
  });

  it("deletes nothing in the sweep when it finds more orphans than the cap", async () => {
    const w = world({ publicObjects: { "avatars/1.jpg": JPG, "avatars/2.jpg": JPG, "avatars/3.jpg": JPG } });
    const r = await moveLegacyAvatars(w.deps, { apply: true, maxOrphans: 2 });
    assert.equal(r.sweepRefused, true);
    assert.deepEqual(r.orphansDeleted, []);
    assert.equal(w.pub.size, 3);
    const dry = await moveLegacyAvatars(w.deps, { apply: false, maxOrphans: 2 });
    assert.equal(dry.sweepRefused, true, "a dry run says so too");
  });

  it("deletes a copy that nothing refers to once the run is over", async () => {
    // The API removed the photo between the swap and the end of the run.
    const w = world({ publicObjects: { "avatars/a.jpg": JPG }, users: { u1: "avatars/a.jpg" } });
    const swap = w.deps.swapKey;
    w.deps.swapKey = async (id, from, to) => {
      const ok = await swap(id, from, to);
      w.users.set(id, null);
      return ok;
    };
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.equal(w.priv.size, 0);
    assert.deepEqual(r.copiesDropped, ["user-avatars/new-1.jpg"]);
  });

  it("keeps the report when the sweep's listing fails", async () => {
    const w = world({ publicObjects: { "avatars/a.jpg": JPG }, users: { u1: "avatars/a.jpg" } });
    w.failing.list = true;
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.equal(r.moved.length, 1);
    assert.equal(r.failed.some(f => f.step === "list"), true);
  });

  it("reports a public photo left behind after its move as a failure", async () => {
    const w = world({ publicObjects: { "avatars/a.jpg": JPG }, users: { u1: "avatars/a.jpg" } });
    w.failing.deletePublicAlways.add("avatars/a.jpg");
    const r = await moveLegacyAvatars(w.deps, { apply: true });
    assert.equal(r.moved.length, 1);
    assert.ok(r.failed.some(f => f.key === "avatars/a.jpg"), "it is still public, so the run is not clean");
  });
});
