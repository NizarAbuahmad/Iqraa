/**
 * Is a generated artifact actually usable, or just valid JSON?
 *
 * `generateContent` ran `extractJSON` over the model's reply and handed the
 * result straight to `res.json()`. Nothing checked that the object had the
 * fields the app reads. Two ways that goes wrong, both silent:
 *
 *  • A truncated response — the model spends its ceiling reasoning and gets
 *    cut off mid-object. `extractJSON` recovers a partial object, or `{}`.
 *  • A well-formed object of the wrong shape — the model answers in prose
 *    wrapped in JSON, or invents its own field names.
 *
 * In both cases the route answered **200** and the screen rendered an empty
 * lesson plan. No error anywhere: not in the logs, not in the UI, not in the
 * provenance badge, which said «ذكاء اصطناعي مباشر» because the call did
 * succeed. The teacher just saw a blank plan and assumed the app was broken.
 *
 * Failing closed is the honest option and it costs nothing: `RemoteAIService`
 * already falls back to `MockAIService` on a non-2xx, and `aiProvenance` then
 * labels the result «تعذّر الاتصال · محتوى تجريبي». Sample content that says
 * it is sample content beats real-looking content that is empty.
 *
 * The field lists are the app's own contract — what the screens and exports
 * index into. They match `REQUIRED_FIELDS` in `scripts/provider-eval.ts`,
 * which measured 12/12 conformance for the shipped model, so this bar is one
 * a working generation clears comfortably. It only fires when something is
 * genuinely wrong.
 */

import { stemFrame } from "@workspace/math-practice";
import { figureAnswerAgrees, figureLeaksAnswer, resolveFigure } from "@workspace/figure";
import { methodRow, validateSheet } from "@workspace/assessment-methods";
import { QUIZ_TYPE_ORDER, hasSentence, sameAsk, type QuizType } from "@workspace/exam-paper";

export type GenerationKind =
  | "lesson-plan"
  | "worksheet"
  | "homework"
  | "quiz"
  | "activity"
  | "classroom-activity"
  | "prompt-slides"
  | "lesson-teaching"
  | "infographic"
  | "assessment-method"
  | "solve";

/**
 * Fields whose absence leaves the screen with nothing to draw.
 *
 * Deliberately not the full type: cosmetic echoes of the request (a quiz's
 * `duration`, a lesson plan's `grade`) are not worth discarding an otherwise
 * complete artifact over. These are the load-bearing ones.
 */
export const REQUIRED_FIELDS: Record<GenerationKind, readonly string[]> = {
  "lesson-plan": [
    "title", "objectives", "materials", "introduction", "mainActivity",
    "guidedPractice", "independentPractice", "closure", "assessment",
    "differentiation", "homework",
  ],
  // Homework is built from the worksheet prompt and rendered by the worksheet
  // view, so it answers to the same contract.
  worksheet: ["title", "instructions", "sections", "answerKey"],
  homework: ["title", "instructions", "sections", "answerKey"],
  quiz: ["title", "questions"],
  activity: ["title", "objective", "materials", "steps"],
  "classroom-activity": ["activityName", "slides"],
  "prompt-slides": ["activityName", "slides"],
  // The explanation is the whole point of the call. A missing hook, example or
  // practice problem only costs the deck that one slide, so those are optional.
  "lesson-teaching": ["concepts"],
  // `subtitle` is decoration and may legitimately be short or absent.
  infographic: ["title", "keyFacts", "sections", "takeaway"],
  // The board's AI-solved problem. `problem` is deliberately absent: the route
  // shows the teacher's own text, so the model is not asked to restate it.
  solve: ["steps", "answer"],
  // The method id comes from the request, not the reply; `validateSheet` does the rest.
  "assessment-method": ["task", "instrument"],
};

/** Which required fields are missing or empty — [] means usable. */
export function missingFields(kind: GenerationKind, parsed: unknown): string[] {
  const required = REQUIRED_FIELDS[kind] ?? [];
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return [...required];
  }
  const obj = parsed as Record<string, unknown>;
  return required.filter((f) => {
    const v = obj[f];
    if (v === undefined || v === null) return true;
    // A whitespace-only string is the truncation signature, not a value.
    if (typeof v === "string") return v.trim() === "";
    if (Array.isArray(v)) return v.length === 0;
    return false;
  });
}

/**
 * Thrown when the model returned JSON the app cannot render.
 *
 * Carries the field list so the log names what was wrong — "generation failed"
 * with no detail is how the original bug stayed invisible.
 */
export class UnusableGenerationError extends Error {
  readonly kind: GenerationKind;
  readonly missing: string[];

  constructor(kind: GenerationKind, missing: string[]) {
    super(
      `The model returned JSON without the fields a ${kind} needs: ` +
        `${missing.join(", ")}. Nothing was rendered rather than rendering a blank ${kind}.`,
    );
    this.name = "UnusableGenerationError";
    this.kind = kind;
    this.missing = missing;
  }
}

/**
 * Throws `UnusableGenerationError` unless every required field is present.
 *
 * A quiz is also normalised in place against the request body (see
 * `normalizeQuiz`), as are a lesson plan's review and an assessment sheet; the
 * returned lines say what that changed, for the log. Empty for every other kind
 * and for an artifact that needed nothing.
 */
export function assertUsableGeneration(
  kind: GenerationKind,
  parsed: unknown,
  body?: Record<string, unknown>,
): string[] {
  const missing = missingFields(kind, parsed);
  if (missing.length > 0) throw new UnusableGenerationError(kind, missing);
  if (kind === "prompt-slides") assertUsableDeck(parsed);
  if (kind === "assessment-method") {
    const adjusted = normalizeAssessmentSheet(parsed as Record<string, unknown>, body?.methodId);
    // The reply carries no methodId; the request's is the one the sheet answers to.
    const problems = validateSheet({ ...(parsed as object), methodId: body?.methodId });
    if (problems.length > 0) throw new UnusableGenerationError(kind, problems);
    return adjusted;
  }
  if (kind === "quiz") return normalizeQuiz(parsed, body?.questionTypes, quizWanted(body));
  if (kind === "lesson-plan") return normalizePriorReview(parsed as Record<string, unknown>);
  return [];
}

/**
 * Drops what a model added past an assessment method's shape, before
 * `validateSheet` would refuse the whole (paid for) sheet over it: items and
 * criteria past the method's maximum, any criteria at all on an answer key, and
 * level descriptors on a checklist. Only surplus is touched: too few items, a
 * wrong kind or an empty text is still the validator's to refuse. Mutates
 * `sheet`; returns what it changed.
 */
export function normalizeAssessmentSheet(sheet: Record<string, unknown>, methodId: unknown): string[] {
  const row = typeof methodId === "string" ? methodRow(methodId) : undefined;
  if (!row) return [];
  const notes: string[] = [];
  const cut = (part: Record<string, unknown>, key: string, max: number) => {
    const list = part[key];
    if (!Array.isArray(list) || list.length <= max) return;
    part[key] = list.slice(0, max);
    notes.push(`${key}: kept ${max} of ${list.length}`);
  };
  const { task, instrument } = sheet;
  if (task && typeof task === "object") cut(task as Record<string, unknown>, "items", row.items.max);
  if (!instrument || typeof instrument !== "object") return notes;
  const ins = instrument as Record<string, unknown>;
  cut(ins, "criteria", row.criteria.max);
  if (row.criteria.max === 0 && !Array.isArray(ins.criteria)) {
    ins.criteria = [];
    notes.push("criteria: emptied");
  }
  if (row.instrument === "checklist" && Array.isArray(ins.criteria)) {
    let dropped = 0;
    for (const c of ins.criteria) {
      if (c && typeof c === "object" && "levels" in c) {
        delete c.levels;
        dropped++;
      }
    }
    if (dropped) notes.push(`levels: dropped from ${dropped} checklist lines`);
  }
  return notes;
}

/**
 * `priorReview` is drawn and exported as one string (`plan.priorReview.trim()`
 * in the app's exports would throw on anything else). Since the prompt asks for
 * a routine per concept on its own lines (`PRIOR_REVIEW_SHAPE_AR`), a model may
 * hand back a list of lines, or of objects, instead: join them into lines.
 * Anything it cannot read as text is dropped — the section is optional and
 * the screen hides it when empty. Mutates `plan`; returns what it changed.
 */
export function normalizePriorReview(plan: Record<string, unknown>): string[] {
  const v = plan.priorReview;
  if (v === undefined || v === null || typeof v === "string") return [];
  const text = (x: unknown): string =>
    typeof x === "string" ? x.trim()
      : typeof x === "number" ? String(x)
      : Array.isArray(x) ? x.map(text).filter(Boolean).join("\n")
      : x && typeof x === "object" ? Object.values(x as Record<string, unknown>).map(text).filter(Boolean).join("\n")
      : "";
  const joined = text(v);
  if (joined) {
    plan.priorReview = joined;
    return ["priorReview: joined a structured review into lines"];
  }
  delete plan.priorReview;
  return ["priorReview: dropped an unreadable review"];
}

/**
 * The order a ministry exam paper puts its question types in — the «السؤال
 * الأول: ضع دائرة…», «السؤال الثاني: ضع إشارة ✓/✗…» structure every Jordanian
 * school exam follows. The prompt asks for it and `normalizeQuiz` enforces it,
 * so the app's screen, PDF, Word file and shared text all print the same
 * grouped paper from the same array. The list lives in `lib/exam-paper`; the
 * offline generator reads the same one.
 */
export { QUIZ_TYPE_ORDER, type QuizType };

const TRUE_RE = /^\s*(?:[أ-يa-z]\s*[).\-:]\s*)?(?:صح|صحيح|صحيحة|صواب|نعم|true|t|yes|✓|✔)\s*[.!]?\s*$/i;
const FALSE_RE = /^\s*(?:[أ-يa-z]\s*[).\-:]\s*)?(?:خطأ|خاطئ|خاطئة|لا|false|f|no|✗|✘|×)\s*[.!]?\s*$/i;

/** The model's name for a type, mapped onto ours; `null` for anything else. */
function quizTypeOf(raw: unknown, options: unknown[]): QuizType | null {
  const t = typeof raw === "string" ? raw.toLowerCase() : "";
  if (/multi|mcq|choice|اختيار/.test(t)) return "multiple_choice";
  if (/true|false|tf|صح|خطأ/.test(t)) return "true_false";
  if (/blank|fill|complet|فراغ|أكمل/.test(t)) return "fill_blank";
  if (/short|open|essay|answer|قصير|مقال/.test(t)) return "short_answer";
  // No usable label: read the shape instead of discarding a sound question.
  if (options.length >= 3) return "multiple_choice";
  if (options.length === 2 && options.every(o => TRUE_RE.test(String(o)) || FALSE_RE.test(String(o)))) return "true_false";
  if (options.length === 0 && t === "") return "short_answer";
  return null;
}

/**
 * Make a generated quiz honour what the teacher asked for, before it is
 * stored and served to every teacher who asks for that lesson.
 *
 * The prompt states the allowed types, the order and the true/false shape;
 * this is what happens when the model treats that as a suggestion. Three
 * things, all in place on `parsed.questions`:
 *
 *  - a question of a type the teacher did not tick is dropped (the model's
 *    own labels are mapped first, so "True/False" is not thrown away for
 *    not being spelled `true_false`);
 *  - a true/false question always carries exactly the two options the app
 *    renders and marks against, with `correctAnswer` one of them, whether the
 *    model wrote `options`, wrote «صحيح»/"T", or wrote nothing;
 *  - questions are grouped by type in `QUIZ_TYPE_ORDER`, stably, so the paper
 *    reads as a ministry exam rather than an interleaved list.
 *
 * `requested` absent or unrecognised means every type is allowed — a caller
 * that does not send `questionTypes` has not asked for a restriction.
 *
 * Throws when nothing survives: an all-MCQ reply to a صح/خطأ request is not a
 * quiz the teacher can use, and serving it would also pool it.
 */
export function normalizeQuiz(parsed: unknown, requested: unknown, count?: number | null): string[] {
  const obj = parsed as Record<string, unknown>;
  const list = Array.isArray(obj.questions) ? (obj.questions as unknown[]) : [];
  const asked = Array.isArray(requested)
    ? requested.filter((t): t is QuizType => (QUIZ_TYPE_ORDER as readonly string[]).includes(String(t)))
    : [];
  const allowed = new Set<QuizType>(asked.length ? asked : QUIZ_TYPE_ORDER);
  const notes: string[] = [];
  const dropped: string[] = [];

  const kept: { q: Record<string, unknown>; rank: number }[] = [];
  list.forEach((item, i) => {
    if (item === null || typeof item !== "object" || Array.isArray(item)) return;
    const q = item as Record<string, unknown>;
    const options = Array.isArray(q.options) ? q.options : [];
    const type = quizTypeOf(q.type, options);
    if (!type || !allowed.has(type)) {
      dropped.push(`#${i + 1} ${String(q.type ?? "?")}`);
      return;
    }
    q.type = type;
    if (type === "true_false") {
      const answer = String(q.correctAnswer ?? "");
      const arabic = /[؀-ۿ]/.test(`${String(q.text ?? "")}${answer}${options.join("")}`);
      const pair = arabic ? ["صح", "خطأ"] : ["True", "False"];
      q.options = pair;
      if (TRUE_RE.test(answer)) q.correctAnswer = pair[0];
      else if (FALSE_RE.test(answer)) q.correctAnswer = pair[1];
      else if (answer === "" && typeof q.answer === "boolean") q.correctAnswer = q.answer ? pair[0] : pair[1];
    } else if (type !== "multiple_choice" && options.length === 0) {
      delete q.options;
    }
    kept.push({ q, rank: QUIZ_TYPE_ORDER.indexOf(type) });
  });

  if (kept.length === 0) {
    throw new UnusableGenerationError("quiz", [
      `questions (none of the ${list.length} returned were of the requested types: ${[...allowed].join(", ")})`,
    ]);
  }
  if (dropped.length) notes.push(`dropped ${dropped.length} question(s) of unrequested types: ${dropped.join(", ")}`);
  const ordered = kept.map((k, i) => ({ ...k, i })).sort((a, b) => a.rank - b.rank || a.i - b.i).map(k => k.q);
  if (ordered.some((q, i) => q !== kept[i]!.q)) notes.push("reordered questions into ministry type order");
  // More than the teacher asked for changes the paper's length and marks. Cut
  // from the largest block, last question first, so no type disappears the way
  // it would if the tail were simply sliced off (the written block is last).
  if (count && ordered.length > count) {
    const before = ordered.length;
    while (ordered.length > count) {
      const sizes = new Map<unknown, number>();
      for (const q of ordered) sizes.set(q.type, (sizes.get(q.type) ?? 0) + 1);
      const biggest = [...sizes.entries()].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
      const at = ordered.map(q => q.type).lastIndexOf(biggest as string);
      ordered.splice(at, 1);
    }
    notes.push(`trimmed ${before - ordered.length} surplus question(s) to the ${count} requested`);
  }
  obj.questions = ordered;
  return notes;
}

/** How many questions the teacher asked for; `null` when the request did not say (or said nonsense). */
export function quizWanted(body: Record<string, unknown> | undefined): number | null {
  const n = Number(body?.numQuestions);
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : null;
}

/** The questions a parsed quiz holds, or [] for anything that is not one. */
function quizQuestions(parsed: unknown): Record<string, unknown>[] {
  const list = (parsed as { questions?: unknown } | null)?.questions;
  return Array.isArray(list) ? list.filter((q): q is Record<string, unknown> => !!q && typeof q === "object") : [];
}

/** How many more questions a reply owes the teacher; 0 when it is complete or the request named no count. */
export function quizShortfall(parsed: unknown, body: Record<string, unknown> | undefined): number {
  const want = quizWanted(body);
  return want === null ? 0 : Math.max(0, want - quizQuestions(parsed).length);
}

/**
 * The stems already on the paper — what a top-up must not repeat. Only the
 * text: a whole paper in the prompt would cost more input than the call.
 */
export function quizStems(parsed: unknown): string[] {
  return quizQuestions(parsed).map(q => String(q.text ?? "").replace(/\s+/g, " ").trim()).filter(Boolean);
}

// ─── Repeated asks ──────────────────────────────────────────────────────────
//
// The prompt asks for no idea twice and no more than two questions opening the
// same way; nothing checked the reply. A paper that asks «أوجد الكتلة المولية»
// of five compounds, or one definition in four wordings, was served and pooled
// for every teacher who asks for that lesson. These count the questions that
// are each the same kind of ask (`sameKind` on `stemFrame`, three words changed
// at most, as `dominantKind` in the evaluation validator), and let the route
// replace what is over a kind's share with new questions.
//
// Quizzes only. A worksheet or homework is practice, where the same exercise
// with new numbers is the point.

/**
 * How many questions of one kind a paper of `n` may hold: a third, and never
 * fewer than three. Looser than the evaluation validator's quarter, which only
 * warns: this replaces questions, at the cost of a model call, and a maths
 * lesson that teaches one skill asks it several times on purpose. Measured
 * 2026-10-17 on the offline generator's 10- and 20-question quizzes for a
 * sample of lessons: a quarter would have replaced questions on every maths
 * paper (14 of 14, 61 questions), most of them «أوجد حل المعادلة: …» on a
 * lesson about solving that equation.
 */
export function kindQuota(n: number): number {
  return Math.max(3, Math.ceil(n / 3));
}

/** Questions grouped by kind, each joining the first group whose first question it matches. */
function kindOf(groups: string[], text: string): number {
  const frame = stemFrame(text);
  if (!hasSentence(frame)) return -1; // only symbols — no sentence to share
  const at = groups.findIndex(g => sameAsk(g, frame));
  if (at >= 0) return at;
  groups.push(frame);
  return groups.length - 1;
}

/**
 * Positions of the questions past their kind's share, in paper order — the
 * first `kindQuota` of each kind stay. `want` is the length the paper is meant
 * to have (the teacher's count), so a short reply is judged by its full size.
 */
export function quizRepeats(parsed: unknown, want?: number | null): number[] {
  const questions = quizQuestions(parsed);
  const quota = kindQuota(want ?? questions.length);
  const groups: string[] = [];
  const counts: number[] = [];
  const over: number[] = [];
  questions.forEach((q, i) => {
    const kind = kindOf(groups, String(q.text ?? ""));
    if (kind < 0) return;
    counts[kind] = (counts[kind] ?? 0) + 1;
    if (counts[kind]! > quota) over.push(i);
  });
  return over;
}

/** The text of the questions at `at` — positions from `quizRepeats`, which `quizStems` (it skips blanks) does not share. */
export function quizStemsAt(parsed: unknown, at: readonly number[]): string[] {
  const questions = quizQuestions(parsed);
  return at.map(i => String(questions[i]?.text ?? "").replace(/\s+/g, " ").trim()).filter(Boolean);
}

/**
 * Take a top-up reply that was asked for both the missing questions and
 * replacements for `repeats`. Each new question that is not itself one more of
 * a kind already at its share replaces a repeat — taking its marks, so the
 * paper's total does not move — and once the repeats are gone the rest are
 * appended for the missing count. A repeat nothing replaced stays: a paper is
 * never made shorter to make it more varied. Nor left short for it: a new
 * question that is one too many of its kind still fills a missing place when
 * nothing fresher came back. Returns how many were replaced.
 */
export function absorbQuizTopUp(base: unknown, extra: unknown, repeats: readonly number[], want?: number | null): number {
  const obj = base as Record<string, unknown>;
  const questions = quizQuestions(base);
  const quota = kindQuota(want ?? questions.length);
  const pending = new Set(repeats);
  const groups: string[] = [];
  const counts: number[] = [];
  questions.forEach((q, i) => {
    if (pending.has(i)) return;
    const kind = kindOf(groups, String(q.text ?? ""));
    if (kind >= 0) counts[kind] = (counts[kind] ?? 0) + 1;
  });
  const slots = [...repeats];
  const appended: Record<string, unknown>[] = [];
  const spare: Record<string, unknown>[] = [];
  let replaced = 0;
  for (const q of quizQuestions(extra)) {
    const kind = kindOf(groups, String(q.text ?? ""));
    if (kind >= 0 && (counts[kind] ?? 0) >= quota) {
      spare.push(q);
      continue;
    }
    if (kind >= 0) counts[kind] = (counts[kind] ?? 0) + 1;
    const slot = slots.shift();
    if (slot === undefined) {
      appended.push(q);
      continue;
    }
    const old = questions[slot]!;
    if (old.points !== undefined) q.points = old.points;
    questions[slot] = q;
    replaced += 1;
  }
  // Never longer than asked, or than it was when the request named no count.
  const target = want ?? questions.length;
  const merged = [...questions, ...appended, ...spare].slice(0, Math.max(questions.length, target));
  merged.forEach((q, i) => { q.id = `q${i + 1}`; });
  obj.questions = merged;
  return replaced;
}

// ─── Worksheet and homework counts ──────────────────────────────────────────
//
// The same silent shortfall as a quiz — asked for 20, a model returns 10 in a
// valid reply — but the count means something different here, so the quiz
// helpers above do not serve:
//
//  - the questions live in `sections[].questions`, with a parallel `answerKey`;
//  - a worksheet's worked example counts INSIDE the number the teacher picked
//    (the prompt says so: sections hold n-1 when an example is present), and a
//    homework never has one;
//  - a prior-knowledge review (2-3 questions) is ON TOP of the number.
//
// Getting any of those wrong would ask a model for questions the teacher did
// not want, or trim ones they did.

/** The review a worksheet carries on top of the count, as the prompt asks for it (2-3 questions). */
const MIN_REVIEW_QUESTIONS = 2;
const MAX_REVIEW_QUESTIONS = 3;

function worksheetSections(parsed: unknown): { questions: Record<string, unknown>[] }[] {
  const list = (parsed as { sections?: unknown } | null)?.sections;
  if (!Array.isArray(list)) return [];
  return list
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object" && !Array.isArray(s))
    .map(s => ({
      ...s,
      questions: Array.isArray(s.questions)
        ? s.questions.filter((q): q is Record<string, unknown> => !!q && typeof q === "object")
        : [],
    }));
}

/** Every question across a worksheet's sections. */
export function worksheetQuestionCount(parsed: unknown): number {
  return worksheetSections(parsed).reduce((n, s) => n + s.questions.length, 0);
}

function reviewRequested(body: Record<string, unknown> | undefined): boolean {
  return body?.includePriorReview === true && Array.isArray(body?.priorKnowledge) && body.priorKnowledge.length > 0;
}

/**
 * How many more questions a worksheet or homework reply owes the teacher.
 *
 * The least it may hold: the picked number, less the worked example it
 * carries, plus the review's lower bound where one was asked for. A reply at
 * or above that owes nothing — better to miss a shortfall hidden under a
 * longer-than-minimum review than to ask for questions nobody wanted.
 */
export function worksheetShortfall(parsed: unknown, body: Record<string, unknown> | undefined): number {
  const want = quizWanted(body);
  if (want === null) return 0;
  const example = (parsed as { workedExample?: unknown } | null)?.workedExample ? 1 : 0;
  const least = want - example + (reviewRequested(body) ? MIN_REVIEW_QUESTIONS : 0);
  return Math.max(0, least - worksheetQuestionCount(parsed));
}

/** The text of every question already on the paper — what a top-up must not repeat. */
export function worksheetStems(parsed: unknown): string[] {
  return worksheetSections(parsed)
    .flatMap(s => s.questions)
    .map(q => String(q.text ?? "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/**
 * Add a top-up reply's sections to the paper, its answer-key entries numbered
 * straight on from the questions already there. The base keeps its title,
 * instructions and worked example; the extra contributes only questions.
 */
export function mergeWorksheetTopUp(base: unknown, extra: unknown): void {
  const obj = base as Record<string, unknown>;
  const have = worksheetQuestionCount(base);
  const baseKey = Array.isArray(obj.answerKey) ? (obj.answerKey as unknown[]) : [];
  const extraKey = Array.isArray((extra as { answerKey?: unknown } | null)?.answerKey)
    ? ((extra as { answerKey: unknown[] }).answerKey)
    : [];
  const added = worksheetSections(extra).filter(s => s.questions.length > 0);
  obj.sections = [...worksheetSections(base), ...added];
  obj.answerKey = [
    ...baseKey,
    ...extraKey
      .filter((k): k is Record<string, unknown> => !!k && typeof k === "object")
      .map((k, i) => ({ ...k, num: have + i + 1 })),
  ];
}

/**
 * Cut a worksheet that came back longer than asked, from the end — the last
 * question of the last section first, dropping a section it empties — with the
 * answer key cut to match.
 *
 * What the teacher's own review request adds is NOT surplus, so up to three
 * more than the picked number is left alone when one was asked for. Returns how
 * many questions were removed.
 */
export function trimWorksheet(parsed: unknown, body: Record<string, unknown> | undefined): number {
  const want = quizWanted(body);
  if (want === null) return 0;
  const obj = parsed as Record<string, unknown>;
  const example = obj.workedExample ? 1 : 0;
  const most = want - example + (reviewRequested(body) ? MAX_REVIEW_QUESTIONS : 0);
  const sections = worksheetSections(parsed);
  let surplus = worksheetQuestionCount(parsed) - most;
  if (surplus <= 0) return 0;
  const removed = surplus;
  while (surplus > 0 && sections.length > 0) {
    const last = sections[sections.length - 1]!;
    last.questions.pop();
    surplus -= 1;
    if (last.questions.length === 0) sections.pop();
  }
  obj.sections = sections;
  if (Array.isArray(obj.answerKey)) obj.answerKey = (obj.answerKey as unknown[]).slice(0, worksheetQuestionCount(parsed));
  return removed;
}

/** A deck shorter than this is not a lesson, whatever the teacher asked for. */
const MIN_USABLE_DECK_SLIDES = 5;

/**
 * The structural floor for a slide deck, on top of the field list above.
 *
 * `REQUIRED_FIELDS` can only ask whether `slides` is a non-empty array, so a
 * deck of one slide reading `{title:"x"}` passed — and a teacher got six blank
 * cards behind a badge saying live AI had produced them. These are the two
 * things a deck cannot be usable without, and both are cheap for a working
 * generation to clear.
 *
 * Deliberately only these two. The softer bars — a `teacher` block on every
 * slide, at least one question, at least one divider — are prompt quality, and
 * failing a paid generation over them would spend the teacher's money and hand
 * back nothing. `logDeckShortfalls` reports those instead.
 */
export function assertUsableDeck(parsed: unknown): void {
  const slides = (parsed as { slides?: unknown })?.slides;
  if (!Array.isArray(slides) || slides.length < MIN_USABLE_DECK_SLIDES) {
    throw new UnusableGenerationError("prompt-slides", [
      `slides (need at least ${MIN_USABLE_DECK_SLIDES}, got ${Array.isArray(slides) ? slides.length : 0})`,
    ]);
  }
  const blank = slides.filter(s => {
    if (s === null || typeof s !== "object" || Array.isArray(s)) return true;
    const slide = s as Record<string, unknown>;
    const title = typeof slide.title === "string" ? slide.title.trim() : "";
    const content = typeof slide.content === "string" ? slide.content.trim() : "";
    // A `stat` or `compare` slide keeps its substance outside `content` — the
    // figure and its caption, the two columns — and the prompt never asks for
    // a body on those. Refusing them here threw away a whole paid deck over
    // the one slide the model had laid out best.
    const stat = slide.stat as { value?: unknown } | undefined;
    const compare = slide.compare as { left?: unknown; right?: unknown } | undefined;
    const hasStat = typeof stat?.value === "string" && stat.value.trim() !== "";
    const hasCompare = Array.isArray(compare?.left) && compare.left.length > 0
      && Array.isArray(compare?.right) && compare.right.length > 0;
    // The structure layouts (timeline … mindmap) keep their words in a payload of their own too.
    const filled = (v: unknown) => Array.isArray(v) && v.length > 0;
    const hasStructure = filled(slide.timeline) || filled(slide.stats)
      || filled((slide.table as { rows?: unknown } | undefined)?.rows)
      || filled((slide.flow as { steps?: unknown } | undefined)?.steps)
      || filled((slide.cycle as { stages?: unknown } | undefined)?.stages)
      || filled((slide.tree as { branches?: unknown } | undefined)?.branches)
      || filled((slide.venn as { sets?: unknown } | undefined)?.sets)
      || filled((slide.mindmap as { nodes?: unknown } | undefined)?.nodes)
      || (typeof (slide.quote as { text?: unknown } | undefined)?.text === "string"
        && ((slide.quote as { text: string }).text.trim() !== ""));
    return !title || !(content || hasStat || hasCompare || hasStructure);
  });
  if (blank.length > 0) {
    throw new UnusableGenerationError("prompt-slides", [
      `${blank.length} of ${slides.length} slides have an empty title or body`,
    ]);
  }
}

/** What a generated deck is missing that is worth knowing but not worth refusing. */
export function deckShortfalls(parsed: unknown): string[] {
  const slides = (parsed as { slides?: unknown })?.slides;
  if (!Array.isArray(slides)) return [];
  const out: string[] = [];
  const objects = slides.filter(
    (s): s is Record<string, unknown> => s !== null && typeof s === "object" && !Array.isArray(s),
  );
  const withTeacher = objects.filter(s => !!s.teacher).length;
  if (withTeacher < objects.length) {
    out.push(`${objects.length - withTeacher}/${objects.length} slides carry no teacher notes`);
  }
  if (!objects.some(s => s.type === "question" || s.type === "challenge")) {
    out.push("no question or worked-example slide");
  }
  if (!objects.some(s => s.type === "divider")) out.push("no divider slide");
  // A laid-out slide is meant to be one line (statement) or keeps its body
  // outside `content` (stat, compare), so it is not a thin slide.
  // Not the cover: the prompt asks for one line there on purpose, so counting
  // it flagged every deck ever generated as having at least one thin slide.
  const thin = objects.filter((s, i) => i > 0 && !s.layout && typeof s.content === "string" && !s.content.includes("\n")).length;
  if (thin > 0) out.push(`${thin}/${objects.length} slides are a single unbroken line`);
  return out;
}

/**
 * The most lines a worked solution or worked example may run to.
 *
 * Eight is two more than the longest the offline bank carries. Past that the
 * model is rambling or has put a whole lesson in one field, and a pooled
 * artifact would show it to every teacher who asks for that lesson.
 */
const MAX_WORKING_LINES = 8;
/** One line is an answer, not working. */
const MIN_EXAMPLE_STEPS = 2;

const isLine = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isLines = (v: unknown, min: number): v is string[] =>
  Array.isArray(v) && v.length >= min && v.length <= MAX_WORKING_LINES && v.every(isLine);

/**
 * A question's drawing is kept only as the gate rebuilds it, and only if a bare-number key fits it.
 * A refused drawing removes the drawing, never the question; the model's other fields are untouched.
 * This runs before anything is stored or pooled, so a bad figure never reaches another teacher.
 * When `allowed` is false (the request did not ask for figures) every drawing is removed.
 */
function gatedVisual(q: unknown, answer: unknown, allowed: boolean, chartModes?: readonly string[]): unknown {
  if (q === null || typeof q !== "object" || Array.isArray(q) || !("visual" in q)) return q;
  const { visual, ...rest } = q as Record<string, unknown>;
  if (!allowed) return rest;
  const figure = resolveFigure(visual);
  if (!figure) return rest;
  // A chart of a mode the topic's lesson does not draw is dropped (a Grade 5 line-graph paper whose model returns a pie): the clause told the
  // model only the modes of its lesson (`chartModesFor`). Without a list every mode the gate knows is kept, as before.
  if (figure.kind === "chart" && chartModes !== undefined && !chartModes.includes(figure.mode)) return rest;
  // A JSON-number key (`40`) is judged like its string; anything else (words, absent) cannot be judged.
  const key = typeof answer === "number" && Number.isFinite(answer) ? String(answer) : answer;
  if (typeof key === "string" && (!figureAnswerAgrees(figure, key) || figureLeaksAnswer(figure, key))) return rest;
  return { ...rest, visual: figure };
}

/**
 * Drop the optional teaching extras on a worksheet that are not well formed.
 *
 * `workedExample` and each answer-key row's `solution` are asked for by the
 * worksheet prompt but are deliberately NOT in `REQUIRED_FIELDS`: a paper
 * without them is still a usable paper, and refusing a paid generation over a
 * missing extra would spend the teacher's allowance for nothing. Letting a
 * malformed one through is worse, though — this artifact is stored in the
 * shared pool and projected to a class, and a worked example is the one thing
 * on the page students are told to study. So a bad extra is removed and the
 * rest of the paper kept, rather than failing either way.
 *
 * Whitelists the fields it keeps, so a model that invents a sibling field does
 * not get it stored. Also removes `fromBank` from every worksheet, homework and
 * quiz question — see the comment inside.
 *
 * A question's `visual` (a drawing) is kept only when the request asked for
 * figures (`opts.figures === true`) and only as `resolveFigure` rebuilds it;
 * without the flag every `visual` is removed, because a drawing nobody asked for
 * would be stored, pooled and handed to a consumer that drops it. A request
 * with no flag — no caller has one but the generate routes — strips.
 * `chartModes` (the generate routes pass `chartModesFor(topic)`) limits a kept CHART to the modes its topic's lesson draws; absent, no
 * mode is refused.
 */
export function sanitizeWorksheetExtras<T>(kind: GenerationKind, parsed: T, opts?: { figures?: boolean; chartModes?: readonly string[] }): T {
  if (kind !== "worksheet" && kind !== "homework" && kind !== "quiz") return parsed;
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return parsed;
  const out: Record<string, unknown> = { ...(parsed as Record<string, unknown>) };

  // `fromBank` means "taken from the reviewed offline question bank" and only the
  // app's own bank path may set it. A model writing it would stamp its own work
  // as reviewed, and the stamp would be pooled for every teacher.
  const unmarked = (qs: unknown): unknown =>
    Array.isArray(qs)
      ? qs.map(q => {
          if (q === null || typeof q !== "object" || Array.isArray(q) || !("fromBank" in q)) return q;
          const { fromBank: _selfCertified, ...rest } = q as Record<string, unknown>;
          return rest;
        })
      : qs;
  const figures = opts?.figures === true;
  const chartModes = opts?.chartModes;
  if (kind === "quiz") {
    if ("questions" in out) {
      out.questions = unmarked(out.questions);
      if (Array.isArray(out.questions)) {
        out.questions = out.questions.map(q =>
          gatedVisual(q, (q as Record<string, unknown> | null)?.correctAnswer, figures, chartModes),
        );
      }
    }
    return out as T;
  }
  // The answer key is matched to questions by their number across the sections,
  // as every other worksheet consumer does. A model that numbers it differently
  // only gets the answer check skipped for the row that does not match — the
  // gate itself still runs.
  const key = Array.isArray(out.answerKey) ? (out.answerKey as ({ num?: unknown; answer?: unknown } | null)[]) : [];
  let num = 0;
  const withKey = (qs: unknown): unknown =>
    Array.isArray(qs)
      ? qs.map(q => {
          num += 1;
          return gatedVisual(q, key.find(k => k?.num === num)?.answer, figures, chartModes);
        })
      : qs;
  if (Array.isArray(out.sections)) {
    out.sections = out.sections.map(sec =>
      sec !== null && typeof sec === "object" && !Array.isArray(sec) && "questions" in sec
        ? { ...(sec as Record<string, unknown>), questions: withKey(unmarked((sec as Record<string, unknown>).questions)) }
        : sec,
    );
  }

  if ("workedExample" in out) {
    const ex = out.workedExample as Record<string, unknown> | null;
    const ok =
      ex !== null && typeof ex === "object" && !Array.isArray(ex) &&
      isLine(ex.problem) && isLine(ex.answer) && isLines(ex.steps, MIN_EXAMPLE_STEPS);
    if (ok) {
      out.workedExample = {
        problem: ex.problem,
        steps: ex.steps,
        answer: ex.answer,
        ...(isLine(ex.selfExplain) ? { selfExplain: ex.selfExplain } : {}),
      };
    } else {
      delete out.workedExample;
    }
  }

  if (Array.isArray(out.answerKey)) {
    out.answerKey = out.answerKey.map(row => {
      if (row === null || typeof row !== "object" || Array.isArray(row) || !("solution" in row)) return row;
      if (isLines((row as Record<string, unknown>).solution, 1)) return row;
      const { solution: _dropped, ...rest } = row as Record<string, unknown>;
      return rest;
    });
  }
  return out as T;
}

/**
 * Pull JSON out of a model response.
 *
 * Models wrap JSON in markdown fences, prepend "Here is the JSON:", or trail a
 * sentence after the closing brace — all of which are the model being helpful
 * and all of which break `JSON.parse`. The brace-matching fallback is for those
 * cases, not for truncation: a response cut off mid-object still parses to
 * something plausible, which is why `assertUsableGeneration` exists downstream.
 *
 * Lives here rather than in a route because two routes now need it, and a
 * second copy would drift the moment one of them met a new way of being
 * helpful.
 */
export function extractJSON(raw: string): unknown {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return parseRepairing(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) return parseRepairing(match[0]);
    throw new Error("Could not parse JSON from AI response");
  }
}

/**
 * A maths lesson makes the model write LaTeX, and a lone backslash in a JSON
 * string («\(x^2\)», «\sqrt») is an illegal escape: `JSON.parse` throws and
 * the teacher got a 500 for a reply that was otherwise fine (seen in
 * production 2026-09-30, one lesson plan of 32). Strict parse first, so a valid
 * reply is never touched; only on failure are the illegal escapes doubled.
 *
 * The other half of the same mistake is silent: \b \f \t \n \r are legal JSON
 * escapes, so a LaTeX «\frac» or «\theta» parses without error as a form feed
 * or a tab and the lesson prints «rac{1}{2}». `restoreLatexEscapes` turns those
 * back into a literal backslash, but only when the letters after the escape
 * spell a LaTeX command — an ordinary «\n» followed by a word is left alone.
 * The prompts also tell the model not to write LaTeX; this is the backstop.
 */
const LATEX_AFTER: Record<string, RegExp> = {
  f: /^(?:rac|orall)(?![a-z])/,
  t: /^(?:heta|imes|ext|frac|ilde|riangle)(?![a-z])/,
  n: /^(?:eq|abla)(?![a-z])/,
  r: /^(?:ight|angle)(?![a-z])/,
  b: /^(?:eta|inom|egin|oldsymbol)(?![a-z])/,
};

/** Exported for the test: a JSON text in, the same text with LaTeX escapes made literal. */
export function restoreLatexEscapes(text: string): string {
  // Pairs are consumed whole, so «\\frac» (an escaped backslash) is never touched.
  return text.replace(/\\(["\\/]|u[0-9a-fA-F]{4}|[bfnrt]|[\s\S])/g, (m, esc: string, offset: number) => {
    const after = LATEX_AFTER[esc];
    if (after && after.test(text.slice(offset + 2, offset + 12))) return "\\\\" + esc;
    return m;
  });
}

function parseRepairing(text: string): unknown {
  text = restoreLatexEscapes(text);
  try {
    return JSON.parse(text);
  } catch (err) {
    // Valid escapes are consumed as pairs, so «\\alpha» keeps its one literal backslash.
    const escaped = text.replace(
      /\\(["\\/bfnrt]|u[0-9a-fA-F]{4})|\\/g,
      (m, ok) => (ok ? m : "\\\\"),
    );
    const repaired = dropTrailingCommas(escaped);
    if (repaired === text) throw err;
    return JSON.parse(repaired);
  }
}

/**
 * Remove a comma that stands right before a closing `}` or `]`, outside strings.
 *
 * A model writing a long object sometimes leaves one behind («"x": 1,\n    }»),
 * which `JSON.parse` rejects with «Expected double-quoted property name» — seen
 * in production 2026-11-21 on a Claude lesson plan, a 500 for a plan that was
 * otherwise whole. Walks the text tracking string state (and escapes inside
 * strings), so a «, }» the model wrote as Arabic or English prose is never
 * touched. Only runs after a strict parse has failed.
 */
export function dropTrailingCommas(text: string): string {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === "\\") {
        out += text[i + 1] ?? "";
        i++;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j++;
      if (text[j] === "}" || text[j] === "]") continue;
    }
    out += ch;
  }
  return out;
}
