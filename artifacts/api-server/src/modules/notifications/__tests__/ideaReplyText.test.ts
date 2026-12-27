/**
 * What the push to a teacher whose idea was answered says, where it lands and when it is silent. Pure.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { IDEA_STATUSES } from "../../../lib/feedbackReply.ts";
import { PUSH_CHANNEL } from "../../../lib/pushNotifications.ts";
import { IDEA_REPLY_SCREEN, ideaReplyData, ideaReplyDelivery, ideaReplyText } from "../ideaReplyText.ts";
import { TITLE_MAX } from "../familyPushText.ts";

describe("ideaReplyText", () => {
  it("has a title within the limit and a body for every status", () => {
    for (const status of IDEA_STATUSES) {
      const t = ideaReplyText({ status, reply: "" });
      assert.ok([...t.title].length <= TITLE_MAX, status);
      assert.ok(t.body.length > 0, status);
    }
  });

  it("says something different for each status", () => {
    const bodies = IDEA_STATUSES.map(status => ideaReplyText({ status, reply: "" }).body);
    assert.equal(new Set(bodies).size, IDEA_STATUSES.length);
  });

  it("puts the admin's reply after the status line and cuts a long one", () => {
    const t = ideaReplyText({ status: "built", reply: "أضفناها في التحديث الأخير" });
    assert.ok(t.body.includes("أضفناها في التحديث الأخير"));
    assert.ok(t.body.indexOf("نفّذنا") < t.body.indexOf("أضفناها"));
    const long = ideaReplyText({ status: "planned", reply: "ا".repeat(300) });
    assert.ok([...long.body].length <= 160);
  });

  it("never uses the banned wording", () => {
    for (const status of IDEA_STATUSES) {
      const t = ideaReplyText({ status, reply: "" });
      for (const term of ["طلاب", "اقرأ", "Iqraa", "IQRA"]) {
        assert.ok(!t.title.includes(term) && !t.body.includes(term), `${term} in ${status}`);
      }
    }
  });
});

describe("ideaReplyDelivery and data", () => {
  it("rings on the messages channel by day and goes quiet 22:00 to 07:00 Amman", () => {
    const noon = new Date("2026-12-27T09:00:00Z"); // 12:00 Amman
    const midnight = new Date("2026-12-27T21:30:00Z"); // 00:30 Amman
    assert.deepEqual(ideaReplyDelivery(noon, true), { channelId: PUSH_CHANNEL.messages, sound: "default" });
    assert.deepEqual(ideaReplyDelivery(midnight, true), { channelId: PUSH_CHANNEL.quiet, sound: null });
    assert.deepEqual(ideaReplyDelivery(midnight, false), { channelId: PUSH_CHANNEL.messages, sound: "default" });
  });
  it("lands on the screen the app maps to /my-suggestions", () => {
    assert.deepEqual(ideaReplyData(), { screen: IDEA_REPLY_SCREEN });
    assert.equal(IDEA_REPLY_SCREEN, "my-suggestions");
  });
});
