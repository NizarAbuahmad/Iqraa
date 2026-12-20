import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bankQuestionReportedBodyHtml } from "../email.ts";

describe("bankQuestionReportedBodyHtml", () => {
  it("carries the lesson and the reason, escaped", () => {
    const html = bankQuestionReportedBodyHtml({ lessonLabel: "الدوال <b>", reason: "<script>x</script>\nسطر" });
    assert.match(html, /الدوال &lt;b&gt;/);
    assert.match(html, /&lt;script&gt;x&lt;\/script&gt;<br \/>سطر/);
    assert.doesNotMatch(html, /<script>/);
  });

  it("omits the reason block when none was given", () => {
    const html = bankQuestionReportedBodyHtml({ lessonLabel: "درس" });
    assert.doesNotMatch(html, /سبب البلاغ|Reason given/);
  });
});
