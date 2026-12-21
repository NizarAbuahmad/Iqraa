import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SCHOOL_FEEDBACK_SCREEN, SCHOOL_REVIEW_SCREEN, reviewFeedbackText, reviewPushData, reviewSentText } from "../schoolReviewText.ts";
import { TITLE_MAX } from "../familyPushText.ts";

describe("school review push copy", () => {
  it("names the teacher and the material, neutral in gender", () => {
    const t = reviewSentText({ teacherName: "ريم أحمد", title: "خطة الفصل" });
    assert.match(t.body, /خطة الفصل/);
    assert.match(t.body, /ريم أحمد/);
    assert.ok(t.title.length <= TITLE_MAX);
  });
  it("copes with an empty teacher name and a very long title", () => {
    const t = reviewSentText({ teacherName: "  ", title: "ع".repeat(500) });
    assert.ok(t.body.length < 200);
    assert.doesNotMatch(t.body, /«»/);
  });
  it("feedback says which: a note, or approval", () => {
    assert.match(reviewFeedbackText({ kind: "comment", title: "ورقة" }).body, /ملاحظة/);
    assert.match(reviewFeedbackText({ kind: "approved", title: "ورقة" }).body, /اعتُمدت/);
  });
  it("carries the screen and ids the app routes on", () => {
    assert.deepEqual(reviewPushData(SCHOOL_REVIEW_SCREEN, "r1", "s1"), { screen: "school-reviews", reviewId: "r1", schoolId: "s1" });
    assert.equal(SCHOOL_FEEDBACK_SCREEN, "manager-notes");
  });
});
