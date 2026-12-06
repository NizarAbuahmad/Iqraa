import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SNAPSHOT_MAX_BYTES, SnapshotError, assertSafe, classResourceSnapshot, evaluationSnapshot, homeworkSnapshot,
  savedMaterialSnapshot, scrubKeys, seal, teachingPlanSnapshot,
} from "../reviewSnapshot.ts";

const text = (v: unknown) => JSON.stringify(v);
/** Everything a snapshot must never carry, as values AND as keys. */
const LEAKS = ["SHARECODE-1", "JOINCODE-2", "student-uuid-3", "طالبة_سرية", "a@example.test", "class-uuid-4"];

describe("scrubKeys and assertSafe", () => {
  it("removes forbidden keys at any depth and keeps the rest", () => {
    const out = scrubKeys({ a: 1, shareCode: "x", b: [{ studentId: "s", keep: "ok", nested: { email: "e", fine: true } }] });
    assert.deepEqual(out, { a: 1, b: [{ keep: "ok", nested: { fine: true } }] });
  });
  it("assertSafe throws on a forbidden key and passes a clean value", () => {
    assert.throws(() => assertSafe({ ok: { joinCode: "x" } }), (e: unknown) => e instanceof SnapshotError && e.code === "forbidden");
    assert.doesNotThrow(() => assertSafe({ ok: [{ title: "t" }] }));
  });
  it("seal refuses a snapshot over the cap", () => {
    assert.throws(() => seal({ big: "x".repeat(SNAPSHOT_MAX_BYTES + 1) }), (e: unknown) => e instanceof SnapshotError && e.code === "too_large");
  });
});

describe("evaluationSnapshot", () => {
  const ev = { title: "Quiz", titleAr: "اختبار الوحدة", gradeId: "grade-10", subjectId: "mathematics", difficulty: "standard", language: "ar", totalMarks: "20.00", timeLimitMin: 40, targetQuestionCount: 2 };
  const q = (i: number) => ({
    orderIndex: i, type: "multiple_choice", marks: "2.00", competencyKey: "knowing", skill: null, difficulty: "standard", workedSteps: null,
    body: { prompt: `سؤال ${i}`, options: ["أ", "ب"], studentId: "student-uuid-3" },
    expectedAnswer: { value: "أ", shareCode: "SHARECODE-1" }, rubric: null,
  });
  it("keeps the questions and their keys, in order, and drops what carries a student or a code", () => {
    const s = evaluationSnapshot(ev, [q(1), q(0)]);
    const qs = s.questions as { body: { prompt: string }; expectedAnswer: { value: string } }[];
    assert.deepEqual(qs.map(x => x.body.prompt), ["سؤال 0", "سؤال 1"]);
    assert.equal(qs[0]!.expectedAnswer.value, "أ");
    assert.equal(s.title, "اختبار الوحدة");
    for (const leak of LEAKS) assert.ok(!text(s).includes(leak), leak);
  });
  it("never carries the exam's own codes, class or generation parameters even if the input does", () => {
    const dirty = { ...ev, shareCode: "SHARECODE-1", classGroupId: "class-uuid-4", generationParams: { a: 1 } } as typeof ev;
    const s = evaluationSnapshot(dirty, [q(0)]);
    for (const leak of LEAKS) assert.ok(!text(s).includes(leak), leak);
    assert.ok(!("generationParams" in s));
  });
});

describe("homeworkSnapshot", () => {
  it("keeps title, instructions, the due day in Amman and the resources, never a material id or class", () => {
    const s = homeworkSnapshot({
      title: "واجب", instructions: "حل التمارين", dueAt: new Date("2026-12-10T20:59:59.999Z"), requiresSubmission: true,
      resources: [
        { kind: "library", source: "yt", nativeId: "n1", title: "فيديو", mediaKind: "video", url: "https://x.test/v", thumbnailUrl: null },
        { kind: "material", materialId: "class-uuid-4", title: "ورقة", type: "worksheet" },
        { kind: "game", lessonId: "l1", game: "memory", title: "لعبة" },
      ],
    });
    assert.equal(s.dueDate, "2026-12-10");
    assert.equal(s.requiresSubmission, true);
    assert.equal((s.resources as unknown[]).length, 3);
    assert.ok(!text(s).includes("class-uuid-4"));
    assert.ok(!text(s).includes("materialId"));
  });
});

describe("savedMaterialSnapshot", () => {
  it("redacts the owner's quoted notes, keeps picker state only, and drops the share link", () => {
    const s = savedMaterialSnapshot({
      type: "lesson", title: "الجذور", subject: "Mathematics", grade: "10", topic: "الجذور", language: "ar",
      content: { intro: "ملاحظات خاصة عن ريم ثم نص الدرس", shareCode: "SHARECODE-1", audience: { x: 1 } },
      formState: { notes: "ملاحظات خاصة عن ريم", gradeIdx: 0, additionalContext: "طالبة_سرية" },
      shareCode: "SHARECODE-1",
    } as never);
    assert.ok(!text(s).includes("ملاحظات خاصة عن ريم"));
    assert.ok(!text(s).includes("طالبة_سرية"));
    assert.ok(!text(s).includes("SHARECODE-1"));
    assert.deepEqual(s.formState, { gradeIdx: 0 });
    assert.equal(s.type, "lesson");
  });
});

describe("classResourceSnapshot and teachingPlanSnapshot", () => {
  it("a class resource keeps what was added, not the class", () => {
    const s = classResourceSnapshot({ kind: "library", librarySource: "yt", title: "فيديو", mediaKind: "video", url: "https://x.test/v", thumbnailUrl: null, classGroupId: "class-uuid-4" } as never);
    assert.equal(s.title, "فيديو");
    assert.ok(!text(s).includes("class-uuid-4"));
  });
  it("a teaching plan keeps its schedule and drops the owner's notes", () => {
    const s = teachingPlanSnapshot({
      title: "خطة الفصل", schoolName: "مدرسة", grades: "العاشر", subjectId: "mathematics", topics: "", date: "", time: "",
      notes: "ملاحظة عن طالبة_سرية", entries: [{ lessonId: "l1", date: "2026-12-10" }, { lessonId: 5, date: "x" }] as never,
    });
    assert.ok(!text(s).includes("طالبة_سرية"));
    assert.deepEqual(s.entries, [{ lessonId: "l1", date: "2026-12-10" }]);
  });
});
