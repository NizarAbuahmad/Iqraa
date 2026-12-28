/**
 * An admin's answer to a «اقترح ميزة» idea: a status and/or a short reply. Pure; routes/feedback.ts calls it.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { IDEA_REPLY_MAX, IDEA_STATUSES, ideaReplyChanged, isIdeaStatus, parseIdeaReply } from "../feedbackReply.ts";

describe("parseIdeaReply", () => {
  it("knows exactly four statuses, received first", () => {
    assert.deepEqual([...IDEA_STATUSES], ["received", "planned", "built", "not_now"]);
    assert.equal(isIdeaStatus("built"), true);
    assert.equal(isIdeaStatus("done"), false);
  });

  it("needs a status or a reply", () => {
    assert.equal(parseIdeaReply({}).ok, false);
    assert.equal(parseIdeaReply(undefined).ok, false);
    assert.equal(parseIdeaReply({ status: "planned" }).ok, true);
    assert.equal(parseIdeaReply({ reply: "شكرًا" }).ok, true);
  });

  it("refuses an unknown status and a reply that is not text", () => {
    assert.equal(parseIdeaReply({ status: "done" }).ok, false);
    assert.equal(parseIdeaReply({ reply: 5 }).ok, false);
  });

  it("trims the reply, and lets an admin clear it with an empty one", () => {
    assert.deepEqual(parseIdeaReply({ reply: "  سنعمل عليها  " }), { ok: true, value: { reply: "سنعمل عليها" } });
    assert.deepEqual(parseIdeaReply({ reply: "   " }), { ok: true, value: { reply: "" } });
  });

  it("refuses a reply over the cap instead of silently cutting the admin's words", () => {
    assert.equal(parseIdeaReply({ reply: "ا".repeat(IDEA_REPLY_MAX) }).ok, true);
    const long = parseIdeaReply({ reply: "ا".repeat(IDEA_REPLY_MAX + 1) });
    assert.equal(long.ok, false);
  });

  it("refuses the banned wording and names it", () => {
    for (const term of ["طلاب", "اقرأ", "Iqraa", "IQRA"]) {
      const r = parseIdeaReply({ reply: `نعمل مع ${term} قريبًا` });
      assert.equal(r.ok, false, term);
      assert.ok(!r.ok && r.error.includes(term), `the error should name ${term}`);
    }
    assert.equal(parseIdeaReply({ reply: "للطلبة وللمعلمين، اقرَأ الدرس" }).ok, true);
  });
});

describe("ideaReplyChanged", () => {
  const row = { status: "received", reply: "" };
  it("is false when nothing differs, or when the field is absent", () => {
    assert.equal(ideaReplyChanged(row, { status: "received" }), false);
    assert.equal(ideaReplyChanged(row, { reply: "" }), false);
    assert.equal(ideaReplyChanged({ status: "built", reply: "تم" }, { status: "built", reply: "تم" }), false);
  });
  it("is true when the status or the reply differs", () => {
    assert.equal(ideaReplyChanged(row, { status: "planned" }), true);
    assert.equal(ideaReplyChanged(row, { reply: "شكرًا" }), true);
    assert.equal(ideaReplyChanged({ status: "built", reply: "تم" }, { reply: "" }), true);
  });
});
