import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bankReportPush, shouldNotifyAdminsOfBankReport, BANK_REPORT_PUSH_SCREEN } from "../bankReportPush.ts";

describe("bankReportPush", () => {
  it("carries the lesson label and the reports screen, and nothing the teacher wrote", () => {
    // A caller holding more than the label (a reason, the question text) must not leak it into the push.
    const input = { lessonLabel: "المشتقة الأولى", reason: "المفتاح خاطئ والسؤال الأصلي كذا", questionText: "احسب مشتقة س^٢" };
    const push = bankReportPush(input);
    assert.ok(push.body.includes("المشتقة الأولى"));
    assert.ok(!push.body.includes("المفتاح خاطئ"));
    assert.ok(!push.body.includes("احسب"));
    assert.ok(!push.title.includes("المفتاح"));
    assert.deepEqual(push.data, { screen: "question-bank-reports" });
    assert.equal(BANK_REPORT_PUSH_SCREEN, "question-bank-reports");
  });
});

describe("shouldNotifyAdminsOfBankReport", () => {
  it("tells admins of a new teacher report only", () => {
    assert.equal(shouldNotifyAdminsOfBankReport({ created: true, role: "teacher" }), true);
    assert.equal(shouldNotifyAdminsOfBankReport({ created: false, role: "teacher" }), false);
    assert.equal(shouldNotifyAdminsOfBankReport({ created: true, role: "system_admin" }), false);
  });
});
