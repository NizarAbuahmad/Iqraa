import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseReportBody, REASON_MAX } from "../reportBody.ts";

const ok = (v: unknown) => {
  const r = parseReportBody(v);
  assert.equal(r.ok, true, JSON.stringify(v));
  return r.ok ? r.value.reason : "";
};
const bad = (v: unknown) => {
  const r = parseReportBody(v);
  assert.equal(r.ok, false, JSON.stringify(v));
  if (!r.ok) assert.equal(r.code, "invalid_reason");
};

describe("parseReportBody", () => {
  it("takes a missing or empty body as no reason", () => {
    assert.equal(ok(undefined), "");
    assert.equal(ok(null), "");
    assert.equal(ok({}), "");
    assert.equal(ok({ reason: "   " }), "");
  });

  it("trims the reason", () => {
    assert.equal(ok({ reason: "  خطأ  " }), "خطأ");
  });

  it("allows 500 characters and refuses 501", () => {
    assert.equal(REASON_MAX, 500);
    assert.equal(ok({ reason: "ا".repeat(500) }).length, 500);
    bad({ reason: "ا".repeat(501) });
  });

  it("refuses a non-string reason and a non-object body", () => {
    bad({ reason: 5 });
    bad({ reason: ["x"] });
    bad({ reason: null });
    bad([]);
    bad("خطأ");
  });
});
