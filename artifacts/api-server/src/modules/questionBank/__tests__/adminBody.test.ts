import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_IDS_MAX, parseIdsBody, parseDraftsQuery, parseReportsQuery, parseResolveBody, SUBJECT_PREFIX, lessonLabelOf, groundingOf, subjectOf,
} from "../adminBody.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("parseIdsBody takes 1..200 uuids, lower-cases and de-duplicates", () => {
  assert.deepEqual(parseIdsBody({ ids: [id(1), id(2)] }), [id(1), id(2)]);
  assert.deepEqual(parseIdsBody({ ids: [id(1), id(1), id(1).toUpperCase()] }), [id(1)]);
  assert.equal(ADMIN_IDS_MAX, 200);
  assert.equal(parseIdsBody({ ids: Array.from({ length: 200 }, (_, i) => id(i + 1)) })?.length, 200);
  for (const bad of [
    { ids: [] }, { ids: Array.from({ length: 201 }, (_, i) => id(i + 1)) }, { ids: ["nope"] }, { ids: [id(1), 5] },
    {}, { ids: id(1) }, null, "x", [id(1)],
  ]) assert.equal(parseIdsBody(bad), null, JSON.stringify(bad)?.slice(0, 40));
});

test("parseDraftsQuery defaults and every error", () => {
  const ok = parseDraftsQuery({});
  assert.deepEqual(ok, { ok: true, value: { status: "draft", subject: null, lessonId: null, limit: 50, offset: 0 } });
  const full = parseDraftsQuery({ status: "approved", subject: "chem", lessonId: "kbl-chem-s1-x", limit: "200", offset: "10" });
  assert.deepEqual(full, { ok: true, value: { status: "approved", subject: "chem", lessonId: "kbl-chem-s1-x", limit: 200, offset: 10 } });
  for (const bad of [
    { status: "retired" }, { status: "x" }, { subject: "physics" }, { lessonId: "L1" }, { lessonId: "" },
    { limit: "0" }, { limit: "201" }, { limit: "1.5" }, { limit: "abc" }, { offset: "-1" }, { offset: "x" },
    { status: ["draft", "approved"] },
  ]) assert.equal(parseDraftsQuery(bad).ok, false, JSON.stringify(bad));
});

test("subjectOf reads the Grade 10 id prefix and nothing else", () => {
  assert.equal(subjectOf("kbl-math-s2-nccd-u6_l3"), "math");
  assert.equal(subjectOf("kbl-chem-s1-nccd-u1_l1"), "chem");
  assert.equal(subjectOf("kbl-g9-math-s1-nccd-u1_l1"), null);
  assert.equal(subjectOf("L1"), null);
  assert.deepEqual(SUBJECT_PREFIX, { math: "kbl-math-", chem: "kbl-chem-" });
});

test("lessonLabelOf comes from the catalog, never from a title", () => {
  const l = lessonLabelOf("kbl-math-s2-nccd-u6_l3")!;
  assert.ok(l);
  for (const k of ["ar", "en", "unitAr", "unitEn"] as const) assert.ok(l[k].length > 0, k);
  assert.equal(lessonLabelOf("kbl-nope"), null);
});

test("groundingOf reads verification.grounding and nothing else", () => {
  assert.deepEqual(groundingOf({ grounding: { status: "weak", support: 0.2 } }), { status: "weak", support: 0.2 });
  assert.deepEqual(groundingOf({ grounding: { status: "uncheckable" } }), { status: "uncheckable" });
  assert.equal(groundingOf({ bookItemId: "x" }), null);
  assert.equal(groundingOf(null), null);
  assert.equal(groundingOf({ grounding: { status: "fine" } }), null);
  assert.equal(groundingOf({ grounding: "supported" }), null);
});

test("parseReportsQuery defaults, clamps the limit, and rejects what is not a plain value", () => {
  assert.deepEqual(parseReportsQuery({}), { ok: true, value: { status: "open", limit: 50, offset: 0 } });
  assert.deepEqual(parseReportsQuery({ status: "dismissed", limit: "7", offset: "3" }), { ok: true, value: { status: "dismissed", limit: 7, offset: 3 } });
  assert.deepEqual(parseReportsQuery({ status: "approved" }), { ok: true, value: { status: "approved", limit: 50, offset: 0 } });
  const clamp = (limit: string) => (parseReportsQuery({ limit }) as { ok: true; value: { limit: number } }).value.limit;
  assert.equal(clamp("0"), 1);
  assert.equal(clamp("500"), 200);
  for (const bad of [
    { status: "draft" }, { status: "x" }, { status: ["open"] }, { status: { a: 1 } }, { limit: ["5"] }, { limit: "abc" },
    { limit: "1.5" }, { offset: "-1" }, { offset: ["1"] }, { offset: "x" },
  ]) assert.equal(parseReportsQuery(bad).ok, false, JSON.stringify(bad));
});

test("parseResolveBody takes only approved or dismissed", () => {
  assert.equal(parseResolveBody({ outcome: "approved" }), "approved");
  assert.equal(parseResolveBody({ outcome: "dismissed" }), "dismissed");
  for (const bad of [{ outcome: "open" }, { outcome: "APPROVED" }, { outcome: ["approved"] }, {}, null, "approved", [], { outcome: 1 }]) {
    assert.equal(parseResolveBody(bad), null, JSON.stringify(bad));
  }
});
