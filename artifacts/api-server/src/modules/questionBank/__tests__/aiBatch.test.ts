import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  getBooksForSubjectGrade, getUnitsForBook, getLessonsForUnit, getObjectivesForLesson,
} from "@workspace/curriculum";
import {
  BATCH_TYPES, BATCH_KIND, planLessons, runBatch, toDraftRow, estimateUpperBoundUsd, completionCostUsd, verifierReachable,
  type BatchDeps, type BatchLesson,
} from "../aiBatch.ts";
import { AiBudgetExceededError, AiLiveModeOffError } from "../../../lib/aiBudget.ts";
import { allocateQuestions } from "../../assessment/competency.ts";
import { normalizeText } from "../../../lib/generationKey.ts";
import type { GeneratedQuestion } from "../../assessment/mockGenerator.ts";
import type { KeyRelationResult } from "../../../lib/mathVerifierClient.ts";
import type { BankRowInput } from "../fromBookItem.ts";

// ---------------------------------------------------------------- fixtures

const MODEL = "claude-sonnet-5-5";
const plan = (subject: "math" | "chem") => planLessons({ subject, lessons: [] }).lessons;
const withObjectives = (ls: BatchLesson[]) => ls.filter(l => l.objectives.length > 0);
const MATH = withObjectives(plan("math"));
const CHEM = withObjectives(plan("chem"));

type RawQ = Record<string, unknown>;
const opts = (texts: string[]) => texts.map((text, i) => ({ id: `o${i}`, text }));

/** A multiple-choice item; option 1 is the key. `check` is the model's Latin restatement. */
function mcq(lesson: BatchLesson, stem: string, key: string, check?: RawQ): RawQ {
  return {
    type: "multiple_choice", objectiveId: lesson.objectives[0]!.id, competencyKey: "application", marks: 2,
    body: { stem, options: opts(["خيار أول مختلف", key, "خيار ثالث مختلف", "خيار رابع مختلف"]) },
    expectedAnswer: { optionIds: ["o1"] },
    ...(check ? { check } : {}),
  };
}
const shortQ = (lesson: BatchLesson, prompt: string, model: string, check?: RawQ): RawQ => ({
  type: "short_answer", objectiveId: lesson.objectives[0]!.id, competencyKey: "knowledge", marks: 1,
  body: { prompt },
  expectedAnswer: { modelAnswer: model, keyConcepts: ["مفهوم"] },
  rubric: { criteria: [{ label: "الإجابة", marks: 1 }] },
  ...(check ? { check } : {}),
});
const tfQ = (lesson: BatchLesson, statement: string): RawQ => ({
  type: "true_false", objectiveId: lesson.objectives[0]!.id, competencyKey: "understanding", marks: 1,
  body: { statement }, expectedAnswer: { value: true },
});
const deriv = (answer: string, question = "x^3 - 4x"): RawQ => ({ topic: "derivative_polynomial", question, answer });

interface Harness {
  deps: BatchDeps;
  calls: { preflight: number; callModel: number; relate: number; write: number };
  prompts: { system: string; user: string }[];
  written: BankRowInput[];
}

function harness(opts: {
  replies: (lesson: BatchLesson | undefined, call: number) => RawQ[];
  relate?: (answer: string) => KeyRelationResult;
  grounding?: (subjectIsChem: boolean) => { block: string } | null;
  existing?: string[];
  aiCount?: number;
  cost?: number;
  write?: BatchDeps["write"];
  preflight?: () => void;
  callModel?: BatchDeps["callModel"];
  lessonsInOrder: BatchLesson[];
}): Harness {
  const h: Harness = { deps: undefined as never, calls: { preflight: 0, callModel: 0, relate: 0, write: 0 }, prompts: [], written: [] };
  let call = 0;
  h.deps = {
    preflight: () => { h.calls.preflight++; opts.preflight?.(); },
    grounding: objs => {
      const chem = objs[0]?.id.includes("chem") ?? false;
      return opts.grounding ? opts.grounding(chem) : null;
    },
    existingStems: async () => opts.existing ?? [],
    aiBatchCount: async () => opts.aiCount ?? 0,
    callModel: opts.callModel
      ? async p => { h.calls.callModel++; return opts.callModel!(p); }
      : async p => {
          h.calls.callModel++;
          h.prompts.push(p);
          const lesson = opts.lessonsInOrder[call];
          const questions = opts.replies(lesson, call);
          call++;
          return { parsed: { questions }, model: MODEL, costUsd: opts.cost ?? 0.01 };
        },
    relate: async (_t, _q, answer) => {
      h.calls.relate++;
      return opts.relate ? opts.relate(answer) : { relation: "equivalent", computed_answer: answer };
    },
    write: opts.write ?? (async rows => {
      h.calls.write++;
      h.written.push(...rows);
      return { insertedRefs: rows.map(r => r.originRef!), conflicted: 0 };
    }),
    now: () => new Date("2026-12-20T10:00:00Z"),
  };
  return h;
}

const go = (lessons: BatchLesson[], over: { count?: number; capUsd?: number | null } = {}) =>
  ({ lessons, count: over.count ?? 10, capUsd: over.capUsd === undefined ? 5 : over.capUsd, go: true, model: MODEL });

// ---------------------------------------------------------------- planning

test("planLessons: maths ids are kbl-math-s and chemistry kbl-chem-s, counts match the catalog", () => {
  const count = (subjectId: string) => {
    let n = 0;
    for (const b of getBooksForSubjectGrade(subjectId, "grade-10"))
      for (const u of getUnitsForBook(b.id)) n += getLessonsForUnit(u.id).length;
    return n;
  };
  const math = plan("math");
  const chem = plan("chem");
  assert.ok(math.length > 0 && chem.length > 0);
  assert.equal(math.length, count("mathematics"));
  assert.equal(chem.length, count("chemistry"));
  assert.ok(math.every(l => l.lessonId.startsWith("kbl-math-s") && l.subject === "math"));
  assert.ok(chem.every(l => l.lessonId.startsWith("kbl-chem-s") && l.subject === "chem"));
  // never a Grade 9 (or any other grade's) lesson
  assert.ok([...math, ...chem].every(l => !l.lessonId.startsWith("kbl-g9-")));
  for (const l of [...math, ...chem]) {
    assert.deepEqual(l.objectives.map(o => o.id), getObjectivesForLesson(l.lessonId).map(o => o.id));
    assert.ok(l.titleAr.length > 0);
  }
  assert.equal(planLessons({ subject: null, lessons: [] }).lessons.length, math.length + chem.length);
});

test("planLessons: --lesson picks those lessons and returns an unknown id in `unknown`", () => {
  const wanted = MATH[0]!.lessonId;
  const r = planLessons({ subject: null, lessons: [wanted, "kbl-g9-nope", "kbl-math-s1-nccd-u99_l99"] });
  assert.deepEqual(r.lessons.map(l => l.lessonId), [wanted]);
  assert.deepEqual(r.unknown.sort(), ["kbl-g9-nope", "kbl-math-s1-nccd-u99_l99"]);
  // a chemistry lesson asked for under --subject=math is not silently dropped
  const mixed = planLessons({ subject: "math", lessons: [CHEM[0]!.lessonId] });
  assert.deepEqual(mixed.lessons, []);
  assert.deepEqual(mixed.unknown, [CHEM[0]!.lessonId]);
});

// ---------------------------------------------------------------- dry run

test("a dry run calls nothing and reports the plan with an upper-bound estimate", async () => {
  const lessons = [MATH[0]!, MATH[1]!, CHEM[0]!];
  const h = harness({ replies: () => { throw new Error("must not be called"); }, lessonsInOrder: lessons, grounding: () => ({ block: "B" }) });
  const report = await runBatch({ lessons, count: 10, capUsd: null, go: false, model: MODEL }, h.deps);
  assert.deepEqual(h.calls, { preflight: 0, callModel: 0, relate: 0, write: 0 });
  assert.equal(report.calls, 3);
  assert.ok(report.estimatedUsd > 0);
  assert.equal(report.estimatedUsd, estimateUpperBoundUsd(MODEL, 3, 10));
  assert.equal(report.inserted, 0);
  assert.equal(report.lessons, 3);
});

test("a dry run counts skips from grounding and the existing batch rows", async () => {
  const lessons = [MATH[0]!, CHEM[0]!];
  const h = harness({ replies: () => [], lessonsInOrder: lessons, grounding: () => null, aiCount: 0 });
  const r1 = await runBatch({ lessons, count: 10, capUsd: null, go: false, model: MODEL }, h.deps);
  assert.equal(r1.skipped.no_excerpts, 1); // chemistry without a book page
  assert.equal(r1.calls, 1); // maths is still batched
  const h2 = harness({ replies: () => [], lessonsInOrder: lessons, grounding: () => ({ block: "B" }), aiCount: 10 });
  const r2 = await runBatch({ lessons, count: 10, capUsd: null, go: false, model: MODEL }, h2.deps);
  assert.equal(r2.skipped.full, 2);
  assert.equal(r2.calls, 0);
});

// ---------------------------------------------------------------- verdicts

function verdictReply(lesson: BatchLesson): RawQ[] {
  return [
    // verified: the check answer is the key option
    mcq(lesson, "أوجد مشتقة الاقتران ق(س) = س³ − ٤س عند إيجاد قاعدة القوة", "3x^2 - 4", deriv("3x^2 - 4")),
    // contradicted: the verifier will disagree
    mcq(lesson, "جد مشتقة الاقتران هـ(س) = ٢س⁴ باستخدام قاعدة القوة للمشتقات", "8x^3", deriv("8x^3", "2*x^4")),
    // no check at all
    tfQ(lesson, "مجموع زوايا المثلث الداخلية يساوي مئة وثمانين درجة دائمًا"),
    // undecided
    mcq(lesson, "احسب مشتقة ل(س) = س² + ٥س + ٦ بطريقة التفاضل المباشر", "2x + 5", deriv("2x + 5", "x^2 + 5*x + 6")),
    // key_unlinked: the checked answer is not the graded key
    shortQ(lesson, "ما مشتقة الثابت سبعة بالنسبة إلى المتغير في الاقتران الثابت؟", "الصفر لأن الثابت لا يتغير", deriv("12", "7*x")),
    // verifier unreachable (last, so the earlier checks were judged)
    mcq(lesson, "اشتق الاقتران م(س) = ٣س³ − س للحصول على الميل عند أي نقطة", "9x^2 - 1", deriv("9x^2 - 1", "3*x^3 - x")),
  ];
}

const verdictRelate = (answer: string): KeyRelationResult => {
  if (answer === "3x^2 - 4") return { relation: "equivalent", computed_answer: "3*x**2 - 4" };
  if (answer === "8x^3") return { relation: "distinct", computed_answer: "8*x**3 + 1" };
  if (answer === "2x + 5") return { relation: "indeterminate", computed_answer: null };
  if (answer === "9x^2 - 1") return { relation: "error", computed_answer: null, error: "timeout" };
  throw new Error(`relate should not be asked about ${answer}`);
};

test("verdicts: contradicted is dropped, verified is verified, everything else is ai_unchecked", async () => {
  const lesson = MATH[0]!;
  const h = harness({ replies: l => verdictReply(l!), relate: verdictRelate, lessonsInOrder: [lesson] });
  const r = await runBatch(go([lesson]), h.deps);
  assert.equal(r.droppedContradicted, 1);
  assert.equal(r.unreachable, 1);
  assert.equal(h.written.length, 5);
  const byCode = new Map(h.written.map(row => [(row.verification as { key: { code: string } }).key.code, row]));
  assert.deepEqual([...byCode.keys()].sort(), ["key_unlinked", "no_key", "undecided", "verified", "verifier_unreachable"]);
  for (const [code, row] of byCode) {
    assert.equal(row.keyBasis, code === "verified" ? "verified" : "ai_unchecked", code);
  }
  const verified = byCode.get("verified")!;
  const key = (verified.verification as { key: Record<string, unknown> }).key;
  assert.equal(key["verified"], true);
  assert.equal(key["source"], "sympy");
  assert.equal(key["computedAnswer"], "3*x**2 - 4");
  assert.equal(r.inserted, 5);
});

test("every written row is a catalog draft with the batch's provenance", async () => {
  const lesson = MATH[0]!;
  const h = harness({ replies: l => verdictReply(l!), relate: verdictRelate, lessonsInOrder: [lesson] });
  await runBatch(go([lesson]), h.deps);
  assert.ok(h.written.length > 0);
  for (const row of h.written) {
    assert.equal(row.ownerId, null);
    assert.equal(row.visibility, "catalog");
    assert.equal(row.status, "draft");
    assert.equal(row.origin, "ai_batch");
    assert.equal(row.lessonId, lesson.lessonId);
    assert.match(row.originRef!, /^[^:]+:kbl-.+:[0-9a-f]{64}$/);
    assert.equal(row.originRef, `${MODEL}:${lesson.lessonId}:${row.stemHash}`);
    assert.match(row.stemHash, /^[0-9a-f]{64}$/);
    assert.ok(["verified", "ai_unchecked"].includes(row.keyBasis));
    const v = row.verification as { key: unknown; grounding: { status: string }; batch: Record<string, unknown> };
    assert.ok(v.key && v.grounding && typeof v.grounding.status === "string");
    assert.equal(v.batch["model"], MODEL);
    assert.equal(v.batch["generatedAt"], "2026-12-20T10:00:00.000Z");
    assert.equal(typeof v.batch["promptVersion"], "string");
    assert.ok(row.objectiveId && row.competencyKey);
    assert.equal(typeof row.marks, "string");
  }
});

// ---------------------------------------------------------------- duplicates and visuals

const SIM_WORDS = Array.from({ length: 20 }, (_, i) => `ww${String(i + 10)}`);
const simStem = (n: number) => SIM_WORDS.slice(0, n).join(" ");

test("a stem above the near-duplicate threshold is dropped; exactly at it is kept", async () => {
  const lesson = MATH[0]!;
  // 17 shared tokens of 20 => Jaccard 0.85 exactly (not above), 18 of 20 => 0.9 (above)
  const atThreshold = harness({
    replies: l => [mcq(l!, simStem(20), "جواب أول")], existing: [simStem(17)], lessonsInOrder: [lesson],
  });
  const r1 = await runBatch(go([lesson]), atThreshold.deps);
  assert.equal(r1.droppedDuplicate, 0);
  assert.equal(atThreshold.written.length, 1);

  const above = harness({
    replies: l => [mcq(l!, simStem(20), "جواب أول")], existing: [simStem(18)], lessonsInOrder: [lesson],
  });
  const r2 = await runBatch(go([lesson]), above.deps);
  assert.equal(r2.droppedDuplicate, 1);
  assert.equal(above.written.length, 0);
});

test("two near-identical questions in one run: one survives", async () => {
  const lesson = MATH[0]!;
  const h = harness({
    replies: l => [mcq(l!, simStem(20), "جواب أول"), mcq(l!, simStem(19), "جواب ثان")], lessonsInOrder: [lesson],
  });
  const r = await runBatch(go([lesson]), h.deps);
  assert.equal(h.written.length, 1);
  // the validator may take it first (rejected) or this pass (droppedDuplicate); never both, never neither
  assert.equal(r.rejected + r.droppedDuplicate, 1);
});

test("a question carrying a drawing is dropped, not stored without it", async () => {
  const lesson = MATH[0]!;
  // the question-level `visual` is the parser's only door for a drawing
  const drawn: RawQ = {
    ...mcq(lesson, "ما ميل المستقيم الممثل بالرسم المجاور في المستوى الإحداثي؟", "ميل موجب"),
    visual: { kind: "function-graph", functions: [{ expr: "2*x+1" }], x: [-5, 5] },
  };
  const plainQ = mcq(lesson, "سؤال عادي مختلف تمامًا عن المستقيمات والرسوم والأشكال", "جواب");
  const h = harness({ replies: () => [drawn, plainQ], lessonsInOrder: [lesson] });
  const r = await runBatch(go([lesson]), h.deps);
  assert.equal(r.generated, 2);
  assert.equal(r.droppedVisual, 1);
  assert.equal(h.written.length, 1);
  assert.ok(!JSON.stringify(h.written[0]!.body).includes("function-graph"));
});

test("a drawing the parser removes (a shape) still drops the question; so does a stem that points at a figure", async () => {
  const lesson = MATH[0]!;
  const shape: RawQ = {
    ...mcq(lesson, "احسب مساحة الدائرة التي نصف قطرها خمسة سنتيمترات تقريبًا", "٧٨٫٥"),
    visual: { kind: "shape", shape: "circle", unit: "cm", measure: "radius", len: { value: 5, show: "given" } },
  };
  const inBody: RawQ = mcq(lesson, "جد قيمة المقدار العددي الآتي بعد التبسيط الكامل للحدود", "جواب ب");
  (inBody["body"] as Record<string, unknown>)["visual"] = { kind: "function-graph", functions: [{ expr: "x" }], x: [-5, 5] };
  const pointsAtFigure = mcq(lesson, "اعتمادًا على الشكل المجاور ما قيمة الزاوية المجهولة في المثلث", "جواب ج");
  const keep = mcq(lesson, "سؤال سليم عن المشتقة الأولى لكثير حدود من الدرجة الثالثة", "جواب د");
  const h = harness({ replies: () => [shape, inBody, pointsAtFigure, keep], lessonsInOrder: [lesson] });
  const r = await runBatch(go([lesson]), h.deps);
  assert.equal(r.droppedVisual, 3);
  assert.equal(h.written.length, 1);
  assert.ok(JSON.stringify(h.written[0]!.body).includes("جواب د"));
});

test("duplicates cost no verifier call", async () => {
  const lesson = MATH[0]!;
  const dup = mcq(lesson, simStem(20), "3x^2 - 4", deriv("3x^2 - 4"));
  const h = harness({ replies: () => [dup], existing: [simStem(20)], lessonsInOrder: [lesson] });
  const r = await runBatch(go([lesson]), h.deps);
  assert.equal(r.droppedDuplicate, 1);
  assert.equal(h.calls.relate, 0);
  assert.equal(h.written.length, 0);
});

test("chemistry never reaches the verifier, even when the model sends a check", async () => {
  const lesson = CHEM[0]!;
  const withCheck = mcq(lesson, "ما مشتقة الدالة التي ذكرها الكتاب في هذا الدرس الكيميائي؟", "3x^2 - 4", deriv("3x^2 - 4"));
  const h = harness({
    replies: () => [withCheck], lessonsInOrder: [lesson], grounding: () => ({ block: "نص من الكتاب المدرسي" }),
  });
  await runBatch(go([lesson]), h.deps);
  assert.equal(h.calls.relate, 0);
  assert.equal(h.written.length, 1);
  assert.equal(h.written[0]!.keyBasis, "ai_unchecked");
  assert.equal((h.written[0]!.verification as { key: { code: string } }).key.code, "no_key");
});

test("aiBatch.ts loads in a bare child process with no environment", () => {
  const file = fileURLToPath(new URL("../aiBatch.ts", import.meta.url));
  const out = spawnSync(process.execPath, ["--experimental-strip-types", "-e", `import(${JSON.stringify(file)}).then(m => console.log(typeof m.runBatch))`], {
    env: { PATH: process.env["PATH"] ?? "" }, encoding: "utf8",
  });
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /function/);
});

// ---------------------------------------------------------------- idempotence

test("a second run inserts nothing: inserted + conflicted equals the survivors", async () => {
  const lesson = MATH[0]!;
  const seen = new Set<string>();
  const write: BatchDeps["write"] = async rows => {
    const refs: string[] = [];
    let conflicted = 0;
    for (const r of rows) {
      const k = `${r.lessonId}|${r.stemHash}`;
      if (seen.has(k)) conflicted++;
      else { seen.add(k); refs.push(r.originRef!); }
    }
    return { insertedRefs: refs, conflicted };
  };
  const mk = () => harness({ replies: l => verdictReply(l!), relate: verdictRelate, lessonsInOrder: [lesson], write });
  const first = await runBatch(go([lesson]), mk().deps);
  const second = await runBatch(go([lesson]), mk().deps);
  assert.equal(first.inserted, 5);
  assert.equal(second.inserted, 0);
  assert.equal(second.conflicted, 5);
  assert.equal(second.inserted + second.conflicted, first.inserted + first.conflicted);
});

// ---------------------------------------------------------------- budget and errors

test("a budget stop on the second lesson keeps the first lesson's rows and returns normally", async () => {
  const lessons = [MATH[0]!, MATH[1]!];
  let n = 0;
  const h = harness({
    replies: l => [mcq(l!, `سؤال فريد رقم ${l!.lessonId} عن المشتقات والنهايات في الدرس الحالي`, "جواب")],
    lessonsInOrder: lessons,
    callModel: async () => {
      n++;
      if (n === 2) throw new AiBudgetExceededError(2, 2);
      const q = mcq(lessons[0]!, "سؤال أول فريد عن المشتقات في الدرس الأول من الكتاب", "جواب");
      return { parsed: { questions: [q] }, model: MODEL, costUsd: 0.01 };
    },
  });
  const r = await runBatch(go(lessons), h.deps);
  assert.equal(r.stopped, "budget");
  assert.equal(h.written.length, 1);
  assert.equal(h.written[0]!.lessonId, lessons[0]!.lessonId);
  assert.equal(r.calls, 1);
});

test("preflight failing before the first call is a budget stop with no calls", async () => {
  const lessons = [MATH[0]!];
  const h = harness({ replies: () => [], lessonsInOrder: lessons, preflight: () => { throw new AiBudgetExceededError(3, 2); } });
  const r = await runBatch(go(lessons), h.deps);
  assert.equal(r.stopped, "budget");
  assert.equal(r.calls, 0);
  assert.equal(h.calls.callModel, 0);
});

test("live mode off is its own stop", async () => {
  const lessons = [MATH[0]!];
  const h = harness({ replies: () => [], lessonsInOrder: lessons, preflight: () => { throw new AiLiveModeOffError(); } });
  const r = await runBatch(go(lessons), h.deps);
  assert.equal(r.stopped, "live_off");
  const h2 = harness({
    replies: () => [], lessonsInOrder: lessons,
    callModel: async () => { throw new AiLiveModeOffError(); },
  });
  assert.equal((await runBatch(go(lessons), h2.deps)).stopped, "live_off");
});

test("any other error from the model call propagates", async () => {
  const lessons = [MATH[0]!];
  const h = harness({ replies: () => [], lessonsInOrder: lessons, callModel: async () => { throw new TypeError("boom"); } });
  await assert.rejects(runBatch(go(lessons), h.deps), TypeError);
});

// ---------------------------------------------------------------- chemistry, maths, full, cap

test("chemistry with no book page is skipped and never reaches the model", async () => {
  const lessons = [CHEM[0]!];
  const h = harness({ replies: () => [], lessonsInOrder: lessons, grounding: () => null });
  const r = await runBatch(go(lessons), h.deps);
  assert.equal(r.skipped.no_excerpts, 1);
  assert.equal(h.calls.callModel, 0);
  assert.equal(h.calls.preflight, 0);
});

test("chemistry with a page is batched and every row is ai_unchecked with no_key", async () => {
  const lesson = CHEM[0]!;
  const h = harness({
    replies: l => [
      mcq(l!, "أي العبارات الآتية تصف الذرة بصورة صحيحة وفق ما ورد في الكتاب المدرسي؟", "جواب"),
      tfQ(l!, "تتكون النواة من البروتونات والنيوترونات في الذرة المستقرة"),
    ],
    lessonsInOrder: [lesson], grounding: () => ({ block: "الذرة تتكون من نواة وإلكترونات تدور حولها" }),
  });
  const r = await runBatch(go([lesson]), h.deps);
  assert.equal(r.calls, 1);
  assert.equal(h.written.length, 2);
  for (const row of h.written) {
    assert.equal(row.keyBasis, "ai_unchecked");
    const v = row.verification as { key: { code: string }; grounding: { status: string } };
    assert.equal(v.key.code, "no_key");
    assert.ok(["supported", "weak", "uncheckable"].includes(v.grounding.status));
  }
  assert.equal(h.calls.relate, 0);
});

test("a maths lesson with no excerpts is still batched and its grounding is uncheckable", async () => {
  const lesson = MATH[0]!;
  const h = harness({ replies: l => [tfQ(l!, "مشتقة الاقتران الثابت تساوي صفرًا لكل قيمة من قيم المتغير")], lessonsInOrder: [lesson], grounding: () => null });
  const r = await runBatch(go([lesson]), h.deps);
  assert.equal(r.calls, 1);
  assert.equal((h.written[0]!.verification as { grounding: { status: string } }).grounding.status, "uncheckable");
});

test("a lesson already holding `count` batch rows is skipped as full", async () => {
  const lesson = MATH[0]!;
  const h = harness({ replies: () => [], lessonsInOrder: [lesson], aiCount: 10 });
  const r = await runBatch(go([lesson], { count: 10 }), h.deps);
  assert.equal(r.skipped.full, 1);
  assert.equal(h.calls.callModel, 0);
  const h2 = harness({ replies: l => [tfQ(l!, "مشتقة الاقتران الثابت تساوي صفرًا لكل قيمة من قيم المتغير")], lessonsInOrder: [lesson], aiCount: 9 });
  assert.equal((await runBatch(go([lesson], { count: 10 }), h2.deps)).calls, 1);
});

test("a lesson with no objectives is skipped", async () => {
  const empty: BatchLesson = { lessonId: "kbl-math-s1-empty", subject: "math", titleAr: "فارغ", objectives: [] };
  const h = harness({ replies: () => [], lessonsInOrder: [empty] });
  const r = await runBatch(go([empty]), h.deps);
  assert.equal(r.skipped.no_objectives, 1);
  assert.equal(h.calls.callModel, 0);
});

test("the cap stops before the next call; one call may overshoot by its own cost", async () => {
  const lessons = [MATH[0]!, MATH[1]!, MATH[2]!];
  const reply = (l: BatchLesson | undefined) => [tfQ(l!, `عبارة فريدة عن الدرس ${l!.lessonId} تختلف عن غيرها في الألفاظ كلها`)];
  const capped = harness({ replies: reply, lessonsInOrder: lessons, cost: 0.02 });
  const r = await runBatch(go(lessons, { capUsd: 0.01 }), capped.deps);
  assert.equal(capped.calls.callModel, 1);
  assert.equal(r.stopped, "cap");
  assert.equal(r.estimatedUsd, 0.02);
  const free = harness({ replies: reply, lessonsInOrder: lessons, cost: 0.02 });
  const r2 = await runBatch(go(lessons, { capUsd: null }), free.deps);
  assert.equal(free.calls.callModel, 3);
  assert.equal(r2.stopped, null);
  assert.ok(Math.abs(r2.estimatedUsd - 0.06) < 1e-9);
});

// ---------------------------------------------------------------- the prompt

test("the request carries the objectives, the excerpts, the avoid list and the quota", async () => {
  const lesson = MATH[0]!;
  const existing = ["حل المعادلة الأولى بطريقة التحليل ثم تحقق من الجذور جميعها", "ما قيمة المشتقة الأولى عند النقطة المعطاة في السؤال"];
  const h = harness({
    replies: () => [], lessonsInOrder: [lesson], existing, grounding: () => ({ block: "EXCERPT-BLOCK-UNIQUE-77" }),
  });
  await runBatch(go([lesson], { count: 7 }), h.deps);
  assert.equal(h.prompts.length, 1);
  const text = `${h.prompts[0]!.system}\n${h.prompts[0]!.user}`;
  for (const o of lesson.objectives) assert.ok(text.includes(o.descriptionAr || o.description), o.id);
  assert.ok(text.includes("EXCERPT-BLOCK-UNIQUE-77"));
  for (const s of existing) assert.ok(text.includes(normalizeText(s)), s);
  const quota = allocateQuestions(7, "standard");
  for (const [k, n] of Object.entries(quota)) assert.ok(text.includes(`${k} ${n}`), `${k} ${n}`);
  assert.ok(text.includes("Grade 10"));
  for (const t of BATCH_TYPES) assert.ok(text.includes(t), t);
});

test("an unreadable reply is counted, not silently a call with no questions", async () => {
  const lessons = [MATH[0]!, MATH[1]!];
  let n = 0;
  const h = harness({
    replies: () => [], lessonsInOrder: lessons,
    callModel: async () => {
      n++;
      return { parsed: n === 1 ? null : { questions: [] }, model: MODEL, costUsd: 0.01 };
    },
  });
  const r = await runBatch(go(lessons), h.deps);
  assert.equal(r.calls, 2);
  assert.equal(r.unreadableReplies, 1);
});

test("completionCostUsd prices the usage, and a missing usage costs the per-call upper bound", () => {
  const exact = completionCostUsd({ prompt_tokens: 1_000_000, completion_tokens: 1_000_000 }, MODEL, 10);
  assert.deepEqual(exact, { costUsd: 12, usageMissing: false }); // $2 in + $10 out per million
  for (const usage of [undefined, null]) {
    const missing = completionCostUsd(usage, MODEL, 10);
    assert.equal(missing.usageMissing, true);
    assert.equal(missing.costUsd, estimateUpperBoundUsd(MODEL, 1, 10));
    assert.ok(missing.costUsd > 0);
  }
});

test("with a missing usage priced at the upper bound the cap still trips", async () => {
  const lessons = [MATH[0]!, MATH[1]!];
  const bound = completionCostUsd(null, MODEL, 10).costUsd;
  const h = harness({
    replies: () => [], lessonsInOrder: lessons,
    callModel: async () => ({ parsed: { questions: [] }, model: MODEL, costUsd: bound }),
  });
  const r = await runBatch(go(lessons, { capUsd: bound / 2 }), h.deps);
  assert.equal(r.stopped, "cap");
  assert.equal(r.calls, 1);
});

test("rows written before a later failure are still handed to the sink", async () => {
  const lessons = [MATH[0]!, MATH[1]!];
  let n = 0;
  const sink: Parameters<typeof runBatch>[0]["sink"] = [];
  const h = harness({
    replies: () => [], lessonsInOrder: lessons,
    callModel: async () => {
      n++;
      if (n === 2) throw new TypeError("boom");
      return { parsed: { questions: [tfQ(lessons[0]!, "عبارة فريدة عن المشتقات تكفي لأن تُحفظ في العينة")] }, model: MODEL, costUsd: 0.01 };
    },
  });
  await assert.rejects(runBatch({ ...go(lessons), sink }, h.deps), TypeError);
  assert.equal(sink!.length, 1);
});

test("only a phrase that points at a figure drops a question; the word alone does not", async () => {
  const lesson = MATH[0]!;
  const kept = [
    "ما الصيغة التي تدل على الشكل العام للمعادلة التربيعية في المتغير س؟",
    "أي العبارات تصف الشكل الهندسي للجزيء في المركب المذكور بالدرس؟",
  ];
  const dropped = [
    "جد قيمة الزاوية المجهولة في الشكل المجاور للمثلث القائم",
    "اعتمادًا على الشكل الآتي احسب محيط المستطيل المعطى",
    "ما ميل المستقيم في الرسم البياني المجاور للدالة الخطية",
    "انظر إلى الشكل ثم حدد نوع المثلث من حيث الزوايا",
    "اعتمادًا على الرسم أدناه جد مساحة الدائرة المعطاة",
    "Using the figure above, find the unknown angle in the triangle",
    "Read the graph shown and state the slope of the line drawn",
  ];
  const h = harness({
    replies: l => [...kept, ...dropped].map((stem, i) => mcq(l!, stem, `جواب ${i}`)), lessonsInOrder: [lesson],
  });
  const r = await runBatch(go([lesson], { count: 20 }), h.deps);
  assert.equal(r.droppedVisual, dropped.length);
  const stems = h.written.map(row => (row.body as { stem: string }).stem);
  for (const s of kept) assert.ok(stems.includes(s), s);
  for (const s of dropped) assert.ok(!stems.includes(s), s);
});

test("verifierReachable is true only for a clean equivalent answer", async () => {
  const mk = (r: KeyRelationResult) => async () => r;
  assert.deepEqual(await verifierReachable(mk({ relation: "equivalent", computed_answer: "2*x" })), { ok: true });
  for (const bad of [
    { relation: "error", computed_answer: null, error: "timeout" },
    { relation: "error", computed_answer: null, error: "client_error:fetch failed" },
    { relation: "error", computed_answer: null, error: "http_401" },
    { relation: "distinct", computed_answer: "3" },
  ] as KeyRelationResult[]) {
    assert.equal((await verifierReachable(mk(bad))).ok, false, JSON.stringify(bad));
  }
  assert.equal((await verifierReachable(async () => { throw new Error("down"); })).ok, false);
});

test("a verifier that stays down stops the run after N lessons in a row; one judged lesson resets the count", async () => {
  const lessons = [MATH[0]!, MATH[1]!, MATH[2]!, MATH[3]!, MATH[4]!];
  const reply = (l: BatchLesson | undefined) => [
    mcq(l!, `سؤال فريد عن ${l!.lessonId} يتضمن قاعدة القوة للمشتقات في الدرس`, "3x^2 - 4", deriv("3x^2 - 4")),
  ];
  const down = harness({ replies: reply, lessonsInOrder: lessons, relate: () => ({ relation: "error", computed_answer: null, error: "timeout" }) });
  const r = await runBatch({ ...go(lessons), stopAfterUnreachableLessons: 3 }, down.deps);
  assert.equal(r.stopped, "verifier_down");
  assert.equal(r.calls, 3);

  const free = harness({ replies: reply, lessonsInOrder: lessons, relate: () => ({ relation: "error", computed_answer: null, error: "timeout" }) });
  const all = await runBatch(go(lessons), free.deps);
  assert.equal(all.stopped, null);
  assert.equal(all.calls, 5);

  let n = 0;
  const flaky = harness({
    replies: reply, lessonsInOrder: lessons,
    relate: a => (++n === 3 ? { relation: "equivalent", computed_answer: a } : { relation: "error", computed_answer: null, error: "timeout" }),
  });
  const rr = await runBatch({ ...go(lessons), stopAfterUnreachableLessons: 3 }, flaky.deps);
  assert.equal(rr.calls, 5); // down, down, judged (reset), down, down
  assert.equal(rr.stopped, null);
});

// ---------------------------------------------------------------- toDraftRow

const verdictOf = { verified: false, source: "unchecked", code: "no_key", reason: "r", checkedAt: "t" } as const;
function generated(over: Partial<GeneratedQuestion> = {}): GeneratedQuestion {
  return {
    type: "multiple_choice",
    body: { stem: "ما عاصمة الأردن؟", options: opts(["عمان", "إربد", "الزرقاء"]) },
    expectedAnswer: { optionIds: ["o0"] },
    rubric: null, objectiveId: "obj-1", competencyKey: "knowledge", difficulty: "standard", marks: 1,
    skill: null, gradingMode: "deterministic", check: null, aiMetadata: {},
    ...over,
  };
}
const rowArgs = (q: GeneratedQuestion) => ({
  q, verification: { ...verdictOf }, grounding: { index: 0, status: "weak" as const, support: 0.2 },
  lessonId: "kbl-math-s1-x", model: MODEL, promptVersion: "exam-gen-9", generatedAt: "2026-12-20T10:00:00.000Z",
});

test("toDraftRow rebuilds from the whitelist: an invented field never reaches the row", () => {
  const q = generated({
    body: { stem: "ما عاصمة الأردن؟", options: opts(["عمان", "إربد", "الزرقاء"]), evil: "x", visual: { kind: "x" } },
    expectedAnswer: { optionIds: ["o0"], evil: "y", verified: true },
  });
  const row = toDraftRow(rowArgs(q))!;
  assert.ok(row);
  assert.ok(!JSON.stringify(row).includes("evil"));
  assert.equal((row.body as Record<string, unknown>)["visual"], undefined);
  assert.equal(row.keyBasis, "ai_unchecked");
  assert.deepEqual((row.verification as { grounding: unknown }).grounding, { status: "weak", support: 0.2 });
  assert.equal(row.marks, "1");
  assert.equal(row.gradingMode, "deterministic");
});

test("toDraftRow returns null for a question the whitelist refuses", () => {
  const bad = generated({ body: { stem: "سؤال", options: opts(["واحد"]) } });
  assert.equal(toDraftRow(rowArgs(bad)), null);
});

test("the verified basis comes only from the verifier's verdict", () => {
  const yes = toDraftRow({ ...rowArgs(generated()), verification: { verified: true, source: "sympy", code: "verified", checkedAt: "t" } })!;
  assert.equal(yes.keyBasis, "verified");
  // a verdict that says verified:true with another code is not enough
  const odd = toDraftRow({ ...rowArgs(generated()), verification: { verified: true, source: "sympy", code: "edited", checkedAt: "t" } })!;
  assert.equal(odd.keyBasis, "ai_unchecked");
});

// ---------------------------------------------------------------- pins

test("aiBatch.ts source pins: no db value import, no env, no foreign key basis, uses keyBasisForSave", () => {
  const src = readFileSync(new URL("../aiBatch.ts", import.meta.url), "utf8");
  assert.ok(!/^import(?!\s+type)[^;]*from\s+["']@workspace\/db["']/m.test(src), "imports a value from @workspace/db");
  assert.ok(!src.includes("process.env"));
  assert.ok(!/["'`](computed|book-key|teacher|admin_approved_ai)["'`]/.test(src), "names a key basis it must never write");
  assert.match(src, /import\s*\{[^}]*keyBasisForSave[^}]*\}\s*from\s*["']\.\/keyBasis\.ts["']/);
  assert.equal(BATCH_KIND, "question-bank-batch");
  assert.deepEqual([...BATCH_TYPES], ["multiple_choice", "true_false", "fill_blank", "short_answer"]);
});
