import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { convertWorksheet } from "../fromWorksheet.ts";

const GOOD = { kind: "angles", vertex: "O", rays: [{ deg: 0, label: "A" }, { deg: 50, label: "B" }, { deg: 180, label: "C" }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: "x" }] };
const sheet = (visual: unknown) => ({
  sections: [{ questions: [{ text: "ما قياس BOC؟", points: 2, options: ["130°", "50°", "40°"], visual }] }],
  answerKey: [{ num: 1, answer: "130°" }],
});

describe("an assigned worksheet's drawing", () => {
  it("rides on the exam question's body.visual, gated", () => {
    const r = convertWorksheet(sheet(GOOD) as any, "ar");
    assert.ok(r.ok);
    assert.deepEqual((r as any).questions[0].body.visual, GOOD);
  });
  it("is dropped, with the question kept, when it fails the gate", () => {
    const r = convertWorksheet(sheet({ kind: "angles", rays: [], arcs: [] }) as any, "ar");
    assert.ok(r.ok);
    assert.ok(!("visual" in (r as any).questions[0].body));
  });
});
