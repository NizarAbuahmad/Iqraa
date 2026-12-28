import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "..", "feedback.ts"), "utf8");
const notify = readFileSync(join(here, "..", "..", "lib", "ideaReplyNotify.ts"), "utf8");
const patch = src.slice(src.indexOf('router.patch("/feedback/:id"'));

describe("PATCH /feedback/:id", () => {
  it("exists and is for admins only", () => {
    assert.ok(src.includes('router.patch("/feedback/:id"'), "route missing");
    assert.match(patch.slice(0, 200), /requireRole\(\.\.\.ADMIN_ROLES\)/);
  });
  it("guards the id, validates through the pure parser and only answers ideas", () => {
    assert.match(patch, /UUID\.test\(id\)/);
    assert.match(patch, /parseIdeaReply\(req\.body\)/);
    assert.match(patch, /rating !== "idea"/);
  });
  it("writes nothing and pushes nothing when nothing changed", () => {
    assert.match(patch, /ideaReplyChanged\(/);
    assert.match(patch, /changed: false/);
  });
  it("answers 404 when the row was deleted between the read and the update, before any push", () => {
    const afterUpdate = patch.slice(patch.indexOf(".returning()"));
    assert.match(afterUpdate, /if \(!updated\)/);
    assert.ok(afterUpdate.indexOf("if (!updated)") < afterUpdate.indexOf("await pushWithin("));
    assert.match(afterUpdate.slice(0, afterUpdate.indexOf("await pushWithin(")), /404/);
  });
  it("awaits the push with pushWithin, before answering", () => {
    assert.match(patch, /await pushWithin\(/);
    assert.ok(patch.indexOf("await pushWithin(") < patch.indexOf("res.json({ changed: true"));
  });
});

describe("the mine routes are declared before the :id routes", () => {
  it("so `mine` is never read as an id", () => {
    const mine = src.indexOf('router.get("/feedback/mine"');
    const del = src.indexOf('router.delete("/feedback/:id"');
    assert.ok(mine !== -1 && del !== -1 && mine < del);
  });
});

describe("lib/ideaReplyNotify.ts", () => {
  it("reads the author's device tokens through the owner connection and never throws", () => {
    assert.match(notify, /systemDb as db/);
    assert.match(notify, /devicePushTokens/);
    assert.match(notify, /catch \(err\)/);
  });
  it("goes quiet at night through the shared helper", () => {
    assert.match(notify, /ideaReplyDelivery\(/);
    assert.match(notify, /quietHoursEnabled\(\)/);
  });
});
