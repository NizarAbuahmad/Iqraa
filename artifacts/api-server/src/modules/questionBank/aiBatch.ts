/**
 * The offline AI batch that fills the shared question bank with DRAFTS.
 *
 * Pure orchestration: the model, the maths verifier, the book grounding, the stem source and the
 * writer are all injected (`BatchDeps`), so this module imports no value from `@workspace/db`,
 * reads no environment and makes no network call of its own. `scripts/generate-question-bank.ts`
 * wires the real pieces; the tests wire fakes.
 *
 * What it reuses unchanged: the exam generator's prompt and parser (`llmGenerator.ts`), the
 * validator, SymPy's key check (`keyVerification.ts`), the grounding check and the bank's own
 * whitelist (`rebuildQuestion`). What it adds, deliberately:
 *   - a question whose key the verifier CONTRADICTS is dropped, not flagged (the paper generator
 *     keeps it because a teacher reads that paper; an admin reads many drafts);
 *   - a question that carries a drawing is dropped (the whitelist would strip the drawing and a
 *     figure question without its figure reads wrong);
 *   - a chemistry lesson is batched only when a book page is available to read the draft against.
 *
 * Honesty: the key basis is whatever `keyBasisForSave` says from the verifier's verdict, which is
 * `verified` only when SymPy confirmed it and `ai_unchecked` otherwise. Nothing here sets it by hand.
 */
import {
  getBooksForSubjectGrade, getUnitsForBook, getLessonsForUnit, getObjectivesForLesson,
  type CurriculumObjective,
} from "@workspace/curriculum";
import type { QuestionType } from "@workspace/db";
import { QUESTION_TYPES } from "../assessment/questionTypes.ts";
import { allocateQuestions } from "../assessment/competency.ts";
import {
  buildGenerationPrompt, parseGeneratedQuestions, generationPromptVersion, questionStem,
  type LlmGenerationRequest,
} from "../assessment/llmGenerator.ts";
import { validateGenerated, stemSimilarity, DUPLICATE_THRESHOLD } from "../assessment/validator.ts";
import { verifyAnswerKeys, type KeyVerification, type RelateKeyFn } from "../assessment/keyVerification.ts";
import { checkGrounding, type GroundingVerdict } from "../assessment/groundingCheck.ts";
import type { GeneratedQuestion } from "../assessment/mockGenerator.ts";
import { signatureLines } from "../../lib/variation.ts";
import { AiBudgetExceededError, AiLiveModeOffError, getPricing } from "../../lib/aiBudget.ts";
import { keyBasisForSave, questionIdentityHash } from "./keyBasis.ts";
import { rebuildQuestion } from "./rebuild.ts";
import type { BankRowInput } from "./fromBookItem.ts";
import type { SampleRow } from "./batchSample.ts";

/** The four types the quiz and worksheet converters round-trip. */
export const BATCH_TYPES: readonly QuestionType[] = ["multiple_choice", "true_false", "fill_blank", "short_answer"];
/** The `kind` the batch's model calls are recorded under in the usage ledger. */
export const BATCH_KIND = "question-bank-batch";

const GRADE_ID = "grade-10";
const SUBJECT_IDS = { math: "mathematics", chem: "chemistry" } as const;
const ID_PREFIX = { math: "kbl-math-s", chem: "kbl-chem-s" } as const;

export interface BatchLesson {
  lessonId: string;
  subject: "math" | "chem";
  titleAr: string;
  objectives: CurriculumObjective[];
}

/**
 * Every Grade 10 maths and chemistry lesson, in catalog order (a lesson with no objectives is kept
 * here so the run can report it as skipped). `lessons` restricts to those ids; an id that is not in
 * the planned set, or not under the chosen subject, comes back in `unknown` — never silently dropped.
 * The id prefix is checked as well as the book, so a lesson of another grade can never be planned.
 */
export function planLessons(filter: { subject: "math" | "chem" | null; lessons: readonly string[] }): {
  lessons: BatchLesson[];
  unknown: string[];
} {
  const planned: BatchLesson[] = [];
  const subjects = filter.subject ? [filter.subject] : (["math", "chem"] as const);
  for (const subject of subjects) {
    for (const book of getBooksForSubjectGrade(SUBJECT_IDS[subject], GRADE_ID)) {
      for (const unit of getUnitsForBook(book.id)) {
        for (const lesson of getLessonsForUnit(unit.id)) {
          if (!lesson.id.startsWith(ID_PREFIX[subject])) continue;
          planned.push({
            lessonId: lesson.id, subject, titleAr: lesson.titleAr,
            objectives: getObjectivesForLesson(lesson.id),
          });
        }
      }
    }
  }
  if (filter.lessons.length === 0) return { lessons: planned, unknown: [] };
  const byId = new Map(planned.map(l => [l.lessonId, l]));
  const lessons: BatchLesson[] = [];
  const unknown: string[] = [];
  for (const id of filter.lessons) {
    const hit = byId.get(id);
    if (hit) lessons.push(hit);
    else unknown.push(id);
  }
  return { lessons, unknown };
}

export type SkipReason = "no_objectives" | "no_excerpts" | "full";

export interface BatchDeps {
  /** assertLiveModeEnabled + assertBudgetAvailable; throws. */
  preflight(): void;
  /** Book pages for the objectives, or null. */
  grounding(objectives: readonly CurriculumObjective[]): { block: string } | null;
  /** Stems already in the bank for the lesson (catalog rows of any status) and the book's own items. */
  existingStems(lessonId: string): Promise<string[]>;
  /** Non-retired `ai_batch` rows of the lesson. */
  aiBatchCount(lessonId: string): Promise<number>;
  callModel(prompt: { system: string; user: string }): Promise<{ parsed: unknown; model: string; costUsd: number }>;
  relate: RelateKeyFn;
  write(rows: BankRowInput[]): Promise<{ insertedRefs: string[]; conflicted: number }>;
  now?(): Date;
}

export interface BatchReport {
  lessons: number;
  skipped: Record<SkipReason, number>;
  calls: number;
  generated: number;
  rejected: number;
  /** Replies the model sent that held no readable `questions` list at all. */
  unreadableReplies: number;
  droppedVisual: number;
  droppedContradicted: number;
  droppedDuplicate: number;
  unreachable: number;
  inserted: number;
  conflicted: number;
  /** A dry run: an upper bound. A real run: the cost of the calls made so far. */
  estimatedUsd: number;
  stopped: null | "cap" | "budget" | "live_off" | "verifier_down";
  inserted_rows: SampleRow[];
}

const INPUT_TOKENS_UPPER_BOUND = 8000;
const outputTokens = (count: number) => Math.min(24000, Math.max(8000, 2000 + 700 * count));

/** The priciest listed model; a dry run that is not told the model prices against it, so it only over-estimates. */
const ESTIMATE_FALLBACK_MODEL = "claude-fable-5";

/** An UPPER BOUND: every call is assumed to send about 8000 input tokens and fill its output ceiling. */
export function estimateUpperBoundUsd(model: string, calls: number, count: number): number {
  const p = getPricing(model);
  const perCall = (INPUT_TOKENS_UPPER_BOUND * p.input + outputTokens(count) * p.output) / 1_000_000;
  return calls * perCall;
}

/** The row a draft becomes, built from what `rebuildQuestion` returns and never from the raw generated body. */
export function toDraftRow(args: {
  q: GeneratedQuestion;
  verification: KeyVerification;
  grounding: GroundingVerdict;
  lessonId: string;
  model: string;
  promptVersion: string;
  generatedAt: string;
}): BankRowInput | null {
  const { q, verification, grounding, lessonId, model, promptVersion, generatedAt } = args;
  const rebuilt = rebuildQuestion({
    type: q.type, body: q.body, expectedAnswer: q.expectedAnswer, rubric: q.rubric,
    difficulty: q.difficulty, marks: q.marks,
  });
  if (!rebuilt.ok) return null;
  const v = rebuilt.value;
  const hash = questionIdentityHash(v.type, v.body);
  return {
    ownerId: null,
    visibility: "catalog",
    lessonId,
    type: v.type,
    body: v.body,
    expectedAnswer: v.expectedAnswer,
    rubric: v.rubric,
    difficulty: v.difficulty,
    marks: String(v.marks),
    gradingMode: QUESTION_TYPES[v.type].defaultGradingMode,
    objectiveId: q.objectiveId,
    competencyKey: q.competencyKey,
    keyBasis: keyBasisForSave({ kind: "evaluation_question", source: "ai", verification, aiMetadata: null }),
    verification: {
      key: verification,
      grounding: { status: grounding.status, ...(grounding.support !== undefined ? { support: grounding.support } : {}) },
      batch: { model, promptVersion, generatedAt },
    },
    status: "draft",
    origin: "ai_batch",
    // Idempotence does NOT rest on this: the model is part of it, so a re-run on another model gets a
    // fresh originRef. What stops it is the per-lesson stem-hash unique index (a catalog stem keeps its
    // slot, even once retired) and the existing-stems near-duplicate filter before generation.
    originRef: `${model}:${lessonId}:${hash}`,
    stemHash: hash,
  };
}

/**
 * A stem that POINTS at a figure the bank does not store (we drop drawings), so it cannot stand alone.
 * Only reference phrases count: a bare «الشكل» is ordinary maths and chemistry vocabulary
 * («الشكل العام للمعادلة», «الشكل الهندسي للجزيء») and must not cost a good question.
 */
const FIGURE_REFS = new RegExp([
  "الشكل\\s+(?:المجاور|التالي|الآتي|الاتي|أدناه|ادناه|أعلاه|اعلاه|السابق)",
  "في\\s+الشكل",
  "(?:الرسم|المخطط)(?:\\s+البياني)?\\s+(?:المجاور|التالي|الآتي|الاتي|أدناه|ادناه|أعلاه|اعلاه|السابق)",
  "انظر\\s+(?:إلى|الى)\\s+(?:الشكل|الرسم|المخطط)",
  "(?:اعتمادًا|اعتمادا|بالاعتماد)\\s+على\\s+(?:الشكل|الرسم|المخطط)",
  "(?:the|this)\\s+(?:figure|diagram|graph|chart)\\s+(?:shown|above|below|given|on)",
  "(?:figure|diagram|graph|chart)\\s+(?:shown|above|below)",
  "(?:using|from|in|see)\\s+the\\s+(?:figure|diagram|graph|chart)",
].join("|"), "i");

/**
 * What one completion cost. A provider reply with no `usage` is NOT free: it is priced at the per-call
 * upper bound, so the cap still trips, and flagged so the report can say how often it happened.
 */
export function completionCostUsd(
  usage: { prompt_tokens?: number; completion_tokens?: number } | null | undefined,
  model: string,
  count: number,
): { costUsd: number; usageMissing: boolean } {
  if (!usage) return { costUsd: estimateUpperBoundUsd(model, 1, count), usageMissing: true };
  const p = getPricing(model);
  return {
    costUsd: ((usage.prompt_tokens ?? 0) * p.input + (usage.completion_tokens ?? 0) * p.output) / 1_000_000,
    usageMissing: false,
  };
}

const emptyReport = (lessons: number): BatchReport => ({
  lessons, skipped: { no_objectives: 0, no_excerpts: 0, full: 0 }, calls: 0, generated: 0, rejected: 0, unreadableReplies: 0,
  droppedVisual: 0, droppedContradicted: 0, droppedDuplicate: 0, unreachable: 0, inserted: 0, conflicted: 0,
  estimatedUsd: 0, stopped: null, inserted_rows: [],
});

function stopReason(e: unknown): "budget" | "live_off" {
  if (e instanceof AiBudgetExceededError) return "budget";
  if (e instanceof AiLiveModeOffError) return "live_off";
  throw e;
}

/** A trivially checkable relation (d/dx x^2 = 2x) asked of the verifier before a paid run starts. */
export async function verifierReachable(relate: RelateKeyFn): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const r = await relate("derivative_polynomial", "x^2", "2x");
    if (r.relation === "equivalent") return { ok: true };
    return { ok: false, reason: r.error ? `verifier answered ${r.error}` : `verifier answered "${r.relation}" to a known-equivalent pair` };
  } catch (e) {
    return { ok: false, reason: `verifier call threw: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export async function runBatch(
  args: {
    lessons: readonly BatchLesson[]; count: number; capUsd: number | null; go: boolean; model?: string; sink?: SampleRow[];
    /** Stop (`stopped: "verifier_down"`) after this many maths lessons in a row whose keys the verifier could not be asked about. Off when absent. */
    stopAfterUnreachableLessons?: number;
  },
  deps: BatchDeps,
): Promise<BatchReport> {
  const report = emptyReport(args.lessons.length);
  const now = deps.now ?? (() => new Date());
  const quota = allocateQuestions(args.count, "standard");
  const promptVersion = generationPromptVersion({ quota });

  let unreachableStreak = 0;
  for (const lesson of args.lessons) {
    if (lesson.objectives.length === 0) { report.skipped.no_objectives++; continue; }
    const grounding = deps.grounding(lesson.objectives);
    // Chemistry has no verifier: a book page is the only outside thing a draft can be read against.
    if (lesson.subject === "chem" && !grounding) { report.skipped.no_excerpts++; continue; }
    if ((await deps.aiBatchCount(lesson.lessonId)) >= args.count) { report.skipped.full++; continue; }

    if (!args.go) { report.calls++; continue; }

    // The spend of a call is known only after it, so one call can overshoot the cap by its own cost.
    if (args.capUsd !== null && report.estimatedUsd >= args.capUsd) { report.stopped = "cap"; break; }
    try {
      deps.preflight();
    } catch (e) {
      report.stopped = stopReason(e);
      break;
    }

    const existing = await deps.existingStems(lesson.lessonId);
    const request: LlmGenerationRequest = {
      objectives: lesson.objectives,
      gradeId: GRADE_ID,
      assessmentTypes: [...BATCH_TYPES],
      count: args.count,
      difficulty: "standard",
      language: "ar",
      quota,
      ...(grounding ? { bookExcerpts: grounding.block } : {}),
      avoid: signatureLines(existing.map(question => ({ question }))),
    };
    let reply: Awaited<ReturnType<BatchDeps["callModel"]>>;
    try {
      reply = await deps.callModel(buildGenerationPrompt(request));
    } catch (e) {
      report.stopped = stopReason(e);
      break;
    }
    report.calls++;
    report.estimatedUsd += reply.costUsd;

    // 4. parse one reply item at a time, so a drawing the parser removed (an angle or shape drawing,
    //    one tucked inside `body`, an answer readable off it) is attributable to ITS question: the
    //    question would otherwise be stored without the figure it was written around.
    const rawItems = (reply.parsed as { questions?: unknown } | null)?.questions;
    if (!Array.isArray(rawItems)) report.unreadableReplies++;
    const parsedQs: GeneratedQuestion[] = [];
    for (const item of Array.isArray(rawItems) ? rawItems : []) {
      const one = parseGeneratedQuestions({ questions: [item] }, request, { model: reply.model });
      report.rejected += one.discarded.length;
      report.generated += one.questions.length;
      if (one.questions.length === 0) continue;
      if (one.visualsDropped.length > 0) { report.droppedVisual++; continue; }
      parsedQs.push(one.questions[0]!);
    }
    // structure, types, marks, in-reply near-duplicates
    const validated = validateGenerated(parsedQs, {
      allowedObjectiveIds: lesson.objectives.map(o => o.id),
      allowedTypes: BATCH_TYPES,
    });
    report.rejected += validated.rejected.length;

    // 5. a question that carries a drawing, or whose stem points at one
    const drawn = (q: GeneratedQuestion) => "visual" in q.body || FIGURE_REFS.test(questionStem(q.body) ?? "");
    report.droppedVisual += validated.accepted.filter(drawn).length;
    const plain = validated.accepted.filter(q => !drawn(q));

    // 6. near-duplicates of what the bank holds, and of earlier survivors of this lesson,
    //    before the verifier so a duplicate costs no SymPy call
    const seen = [...existing];
    const fresh: GeneratedQuestion[] = [];
    for (const q of plain) {
      const stem = questionStem(q.body) ?? "";
      if (seen.some(x => stemSimilarity(x, stem) > DUPLICATE_THRESHOLD)) { report.droppedDuplicate++; continue; }
      seen.push(stem);
      fresh.push(q);
    }

    // 7. the key check, then drop what the verifier contradicts. Chemistry has no verifier: its
    //    `check` is removed so it can never be judged (let alone verified) by a maths solver.
    const toVerify = lesson.subject === "chem" ? fresh.map(q => ({ ...q, check: null })) : fresh;
    const checked = await verifyAnswerKeys(toVerify, deps.relate);
    const unreachableHere = checked.kept.filter(k => k.verification.code === "verifier_unreachable").length;
    report.unreachable += unreachableHere;
    if (lesson.subject === "math" && toVerify.some(q => q.check)) {
      // a lesson the verifier actually judged resets the streak; one it could not be asked about extends it
      if (unreachableHere > 0) unreachableStreak++;
      else if (checked.kept.some(k => k.verification.code !== "no_key")) unreachableStreak = 0;
    }
    const survivors = checked.kept.filter(k => k.verification.code !== "contradicted");
    report.droppedContradicted += checked.kept.length - survivors.length;

    // 9. does the book page support what the key says
    const verdicts = grounding
      ? checkGrounding(survivors.map(s => s.question), grounding.block)
      : survivors.map((_, index): GroundingVerdict => ({ index, status: "uncheckable" }));

    // 10. the whitelist
    const generatedAt = now().toISOString();
    const rows: BankRowInput[] = [];
    survivors.forEach((s, i) => {
      const row = toDraftRow({
        q: s.question, verification: s.verification, grounding: verdicts[i]!, lessonId: lesson.lessonId,
        model: reply.model, promptVersion, generatedAt,
      });
      if (row) rows.push(row);
      else report.rejected++;
    });

    // 11. write
    if (rows.length > 0) {
      const res = await deps.write(rows);
      report.inserted += res.insertedRefs.length;
      report.conflicted += res.conflicted;
      const made = new Set(res.insertedRefs);
      for (const row of rows) {
        if (!made.has(row.originRef!)) continue;
        const sampleRow: SampleRow = {
          lessonId: lesson.lessonId, lessonTitleAr: lesson.titleAr, type: row.type,
          body: row.body as Record<string, unknown>,
          expectedAnswer: row.expectedAnswer as Record<string, unknown>,
          keyBasis: row.keyBasis, verification: row.verification as Record<string, unknown>,
        };
        report.inserted_rows.push(sampleRow);
        args.sink?.push(sampleRow); // survives a later throw, so a failed run can still write its sample
      }
    }

    // A verifier that stays down turns every maths draft into an unchecked one at full price: stop.
    if (args.stopAfterUnreachableLessons && unreachableStreak >= args.stopAfterUnreachableLessons) {
      report.stopped = "verifier_down";
      break;
    }
  }

  if (!args.go) report.estimatedUsd = estimateUpperBoundUsd(args.model ?? ESTIMATE_FALLBACK_MODEL, report.calls, args.count);
  return report;
}
