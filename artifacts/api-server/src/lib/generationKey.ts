/**
 * Turns a generation request into its cache keys.
 *
 * `strictKey` is what `artifactCache.ts` actually looks artifacts up by;
 * `coarseKey` is still recorded rather than served on, because the parameters
 * it drops are the ones phase 2 proposes to serve by slicing a superset, and
 * the gap between the two repeat rates is what says whether that phase earns
 * its complexity — see `docs/ai-cost-savings-plan.md`.
 * Getting the normalisation right matters more than the hashing: an
 * un-normalised key space is what makes a cache miss most of the time, and
 * you cannot tell that from a hit-rate number taken after the fact.
 *
 * Deliberately free of any import that touches the database or the OpenAI
 * client — both throw at module scope without their env vars, which would
 * make this untestable under `node --test` (see CLAUDE.md).
 */
import { createHash } from "node:crypto";

import { parseCoverage } from "./coverage.ts";
import { hasEarlyMathWording, isFirstGrade, isSecondGrade, isThirdGrade } from "./firstGrade.ts";
import { slideFigureKindsFor, wantsFigures } from "./figurePrompt.ts";
import { EARLY_DIFFICULTY_KINDS, EARLY_DIFFICULTY_VERSION, earlyGradeOf } from "./earlyGrade.ts";
import { parseRemedial } from "./remedial.ts";
import { valuesKeyOf } from "./lessonValues.ts";

/**
 * The kinds whose prompt carries the Grade 1 clause (`firstGrade.ts`), and the
 * date it entered them. A Grade 1 request of one of these kinds is keyed with
 * this date, so an artifact pooled before the clause existed — a «حرف الباء»
 * plan that asks six-year-olds for a paragraph — is never served again. Every
 * other grade's key leaves the field out (`hash` drops `undefined`), so no
 * other pool restarts. Bump the date when the clause changes.
 */
export const FIRST_GRADE_KINDS: ReadonlySet<string> = new Set([
  "lesson-plan", "worksheet", "homework", "quiz", "activity",
  // the clause reached these the same day, in a second change
  "lesson-teaching", "prompt-slides", "classroom-activity", "infographic",
]);
/** The kinds whose prompt may carry the drawing format (`figures: true`), and so whose key says so. */
const FIGURE_KINDS: ReadonlySet<string> = new Set(["worksheet", "homework", "quiz"]);
export const FIRST_GRADE_CLAUSE_VERSION = "2026-11-13";
/** The date the Grade 2 clause entered the same kinds (`isSecondGrade`): a Grade 2 request of them is keyed with it. */
export const SECOND_GRADE_CLAUSE_VERSION = "2026-11-15";
/** The date the Grade 3 clause entered the same kinds (`isThirdGrade`). */
export const THIRD_GRADE_CLAUSE_VERSION = "2026-11-20";
/**
 * The date the maths counting-wording line (`hasEarlyMathWording` in firstGrade.ts) entered
 * the Grade 1–3 maths clause. Its own field, so only those maths pools restart — bumping the
 * grade dates above would also restart every Grade 1–3 Arabic, English and science pool.
 */
export const EARLY_MATH_WORDING_VERSION = "2026-12-05";

/**
 * The date the lesson plan's prior-knowledge review became a taught routine
 * (check → re-teach → confirm, `PRIOR_REVIEW_SHAPE_AR` in `prompts.ts`) rather
 * than "a paragraph". Only a plan that asks for a review is keyed with it, so a
 * plan pooled with the old one-line review is not served again and no other
 * lesson plan's pool restarts. The condition is the prompt's own
 * (`lessonPlanPromptAr`). Bump the date when that clause changes.
 * 2026-12-10: concepts past the third go under a named heading, «أسئلة شفهية
 * سريعة:», instead of "a last line", which a live plan copied as a label.
 * 2026-12-11: the re-teach covers all its concept's title promises, and each
 * quick oral question is named for, and stays with, its own concept.
 * 2026-12-17: a title that names two cases (losing or gaining) has each worked.
 */
export const PRIOR_REVIEW_CLAUSE_VERSION = "2026-12-17";

/**
 * The date easy and hard quizzes stopped getting the rule asking for a spread of cognitive demand
 * (`quizVarietyRule` in prompts.ts). Only those two levels are keyed with it, so a pooled one written
 * under that rule is not served again and medium and mixed pools carry on.
 */
export const QUIZ_LEVEL_CLAUSE_VERSION = "2026-12-26";

export function asksForPriorReview(body: Record<string, unknown>): boolean {
  const concepts = Boolean(body.includePriorReview)
    && Array.isArray(body.priorKnowledge) && body.priorKnowledge.length > 0;
  const notes = typeof body.priorTopicsNotes === "string" && body.priorTopicsNotes.trim().length > 0;
  return concepts || notes;
}

/**
 * Bump when a prompt changes in a way that makes previously generated
 * artifacts wrong or stale. It is part of both keys, so a bump partitions new
 * traffic from old rather than silently mixing them.
 */
export const PROMPT_VERSION = "2026-10-04.1";

/**
 * A kind whose prompt changed on its own. Bumping `PROMPT_VERSION` restarts
 * every pooled kind at once; an entry here restarts only that kind's pool.
 *
 * - `lesson-teaching`, 2026-10-30: the section gained `mistake` (Slides
 *   Maker's «اكتشف الخطأ» slide). Older pooled sections have none and would
 *   otherwise be served forever. Students are unaffected: their approved
 *   explanations are read by lesson, not by this key (`lessonExplanationStore.ts`).
 *   2026-10-31: concepts gained optional `shape`, `icon`, `chart` and `photo`.
 *   2026-11-01: rule 14 (accuracy). The first student review of 50 pooled
 *   sections rejected 17 for wrong or missing answers and false rules, and
 *   the rejected ones would otherwise be served again on every prefill rerun.
 *   2026-11-02: rule 15 and the `check` blocks. The worked example and the
 *   practice are computed by the math verifier, and the route asks once more
 *   when it disagrees; a row stored before this has no verdicts and would sit
 *   in the pool looking unchecked forever.
 *   2026-11-03: the check's examples became placeholders in the output shape
 *   (the model had copied the example check into chemistry lessons), a descriptive
 *   answer carries no check, and the kind moved to the documents model.
 *   2026-11-03 (second): rule 16. A maths lesson may ask for one `visual` (a
 *   graph or vectors) on a concept or the worked example; a row stored before
 *   this has none, so a maths lesson's pooled section would never draw one.
 */
const PROMPT_VERSION_BY_KIND: Readonly<Record<string, string>> = {
  "lesson-teaching": "2026-11-03.2",
};

/** The version a kind's pool is keyed and stored under. */
export function promptVersionFor(kind: string): string {
  return Object.hasOwn(PROMPT_VERSION_BY_KIND, kind) ? PROMPT_VERSION_BY_KIND[kind]! : PROMPT_VERSION;
}

/** Parameters the plan proposes to serve by slicing one superset artifact,
 *  rather than by generating a separate artifact per combination. They are in
 *  the strict key and out of the coarse key; the gap between the two repeat
 *  rates is the measurement. */
const SLICED_FIELDS = [
  "duration",
  "difficulty",
  "numQuestions",
  "totalMarks",
] as const;

const STRICT_ONLY_FIELDS = [
  ...SLICED_FIELDS,
  "teachingStyle",
  "activityType",
  "groupType",
  "teachingGoal",
  "objectives",
  "questionTypes",
  "includePriorReview",
  "priorKnowledge",
  "priorTopicsNotes",
  // A class's readiness-check counts reorder and name the review
  // (`readinessClauseAr` in prompts.ts); absent on every other request.
  "priorReadiness",
  "ministryRoles",
  "homework",
  // The classroom builder's prompt changes on it (board → "printed handouts,
  // no projector"; screen → "do not print the slides"), so a board deck must
  // not be served to a projector request from the pool.
  "classroomSetup",
  // How a wide scope's questions are spread over its lessons. A balanced paper
  // and a random one for the same semester are different artifacts. Absent for
  // a single lesson, so no existing key changes. (The lesson TABLE is hashed
  // separately, as `coverageHash` below; the slot plan is not hashed at all.)
  "distribution",
] as const;

const ARABIC_DIACRITICS = /[ً-ْٰـ]/g;

/**
 * Who wrote the `additionalContext` riding on a request.
 *
 * This distinction is the difference between a cache that works and one that
 * never hits. Every generator screen sends `additionalContext`, but almost all
 * of it is `buildGeneratorContext()` output — curriculum text the app derives
 * from the lesson, byte-identical for any teacher who asks the same question,
 * and perfectly safe to share. Only the chat/document path puts material the
 * *teacher* supplied in that field. Reading "context present" as "private"
 * would have excluded essentially every request from the shared pool.
 *
 * Absent is read as `teacher`. Fail closed: a caller that forgets to say gets
 * a cache miss, never someone else's pasted material.
 */
export type ContextSource = "curriculum" | "teacher";

export function contextSourceOf(body: Record<string, unknown>): ContextSource {
  return body.contextSource === "curriculum" ? "curriculum" : "teacher";
}

/**
 * The id-only key of a wide scope («الفصل الأول كاملًا», «الكتاب كاملًا»), when
 * the request carries one. It is part of both keys: a semester paper is not a
 * lesson's, and a topic string alone («الفصل الأول كاملًا») is the same for
 * every grade and subject. Absent for a single lesson, which is why adding it
 * leaves every existing key — and so the whole pool — untouched.
 */
export function scopeKeyOf(body: Record<string, unknown>): string | undefined {
  const scope = body.scope;
  if (typeof scope !== "object" || scope === null) return undefined;
  const key = (scope as Record<string, unknown>).scopeKey;
  return typeof key === "string" && key.length > 0 && key.length <= 200 ? key : undefined;
}

/**
 * Normalise a free-text field so two spellings of one lesson are one key.
 *
 * Arabic makes this load-bearing rather than cosmetic: the same lesson title
 * turns up with and without diacritics, with tatweel padding, and with any of
 * أ إ آ for the same alef. Left alone, each variant is its own cache entry.
 */
export function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizeValue(value: unknown): unknown {
  if (typeof value === "string") {
    const text = normalizeText(value);
    return text === "" ? undefined : text;
  }
  if (Array.isArray(value)) {
    const items = value.map(normalizeValue).filter((v) => v !== undefined);
    if (items.length === 0) return undefined;
    // Sorted: ['mcq','short'] and ['short','mcq'] are the same request, and an
    // unsorted key would make them two.
    return items.map((v) => JSON.stringify(v)).sort();
  }
  if (value === null || value === "" || value === undefined) return undefined;
  return value;
}

function hash(parts: Record<string, unknown>): string {
  // Sorted entries so key order in the request body cannot change the hash.
  const canonical = JSON.stringify(
    Object.entries(parts)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  return createHash("sha256").update(canonical).digest("hex").slice(0, 16);
}

/**
 * Fail closed on anything unexpected. Missing, zero or non-numeric means "no
 * figures", which selects the stricter prompt — the one that forbids referring
 * to a figure at all. Wrong in the permissive direction would print «انظر
 * الشكل المجاور» on a paper with no figure anywhere on it, which is the exact
 * bug the graph rule was written to stop.
 */
export function hasBookFigures(body: Record<string, unknown>): boolean {
  const n = body.bookFigureCount;
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

export type GenerationKeys = {
  coarseKey: string;
  strictKey: string;
  /** The request carries context the teacher supplied. Such a request is
   *  never read from or written to the shared pool. */
  hasContext: boolean;
  /** The request may be served from, and stored in, the globally shared pool.
   *  The inverse of `hasContext`, named for what the caller decides with it. */
  shareable: boolean;
};

/**
 * `kind` and `model` are part of both keys: a worksheet and a quiz for one
 * lesson are different artifacts, and an artifact generated by a different
 * model is not interchangeable with one that was not.
 *
 * `additionalContext` is never hashed into the coarse key — the coarse key is
 * the lesson, not the prose about it. It *is* hashed into the strict key
 * whatever its provenance: curriculum context is derived from the KB, so a KB
 * edit should partition new traffic from old exactly as a prompt edit does.
 *
 * Whether the context makes the request private is a separate question, and
 * `contextSource` is what answers it — see `ContextSource` above.
 */
export function generationKeys(
  kind: string,
  model: string,
  body: Record<string, unknown>,
  /** Overridable so a test can prove the version really is part of the hash.
   *  Callers pass nothing; a prompt edit bumps the constant (or the kind's entry) instead. */
  promptVersion: string = promptVersionFor(kind),
): GenerationKeys {
  const context = typeof body.additionalContext === "string" ? body.additionalContext.trim() : "";
  // A remedial request is derived from one class's results: private whatever
  // else the body says, and not only when it also carries context — a body
  // with no `additionalContext` would otherwise pool it.
  const remedial = parseRemedial(body.remedial);
  const hasContext = (context.length > 0 && contextSourceOf(body) === "teacher") || remedial.length > 0;

  const shared: Record<string, unknown> = {
    kind,
    model,
    promptVersion,
    // lessonId when the client sent one — a stable id beats a typed string.
    lesson: normalizeValue(body.lessonId ?? body.topic),
    // Only present for a unit / semester / book request — see `scopeKeyOf`.
    scope: normalizeValue(scopeKeyOf(body)),
    subject: normalizeValue(body.subject),
    grade: normalizeValue(body.grade),
    // The prompt builders' own rule (`language !== "english"`), not a
    // normalised one: "English" gets an Arabic artifact, so it must be keyed
    // as Arabic, or that artifact is served to every English request.
    language: body.language === "english" ? "english" : "arabic",
    // In BOTH keys, unlike `activityType`. A warm-up is not a slice of the
    // main activity that a superset artifact could be cut from — it is a
    // different artifact, and sharing a coarse key with the lesson activity
    // is how the two came to be identical in the first place.
    activityVariant: normalizeValue(body.activityVariant),
    // Only on a Grade 1 request of a kind whose prompt has the Grade 1 clause.
    firstGrade: FIRST_GRADE_KINDS.has(kind) && isFirstGrade(body) ? FIRST_GRADE_CLAUSE_VERSION : undefined,
    // Only on a Grade 2 request of those kinds: the Grade 2 clause entered them on this date.
    secondGrade: FIRST_GRADE_KINDS.has(kind) && isSecondGrade(body) ? SECOND_GRADE_CLAUSE_VERSION : undefined,
    // Only on a Grade 3 request of those kinds: the Grade 3 clause entered them on this date.
    thirdGrade: FIRST_GRADE_KINDS.has(kind) && isThirdGrade(body) ? THIRD_GRADE_CLAUSE_VERSION : undefined,
    // Only on a Grade 1–3 maths request of those kinds: its clause gained the counting-wording line.
    earlyMathWording: FIRST_GRADE_KINDS.has(kind) && hasEarlyMathWording(body) ? EARLY_MATH_WORDING_VERSION : undefined,
    // Only on a grade 2–4 worksheet, homework or quiz: its level wording is its own (`earlyGrade.ts`).
    earlyDifficulty: EARLY_DIFFICULTY_KINDS.has(kind) && earlyGradeOf(body) ? EARLY_DIFFICULTY_VERSION : undefined,
    // Only on a worksheet, homework or quiz that takes a drawing (`wantsFigures`: the live-figures env flag
    // on, maths, an angles or plane-shape topic, a Grade 1-2 number-line / counters topic, or a chart topic of
    // any grade (bar / picture / dot / stem-and-leaf, and since slice 4b tally / line / double bar / pie / box plot /
    // histogram, and since slice 4c the G6 class-interval histogram, the G9 frequency-density histogram and the G10 cumulative
    // frequency curve), `figures: true`; the key says "figures", never which mode: the mode follows the topic, which is in the key):
    // its prompt carries the drawing format and its questions may carry a `visual`. A figure-bearing artifact must never be served to a request that did not
    // ask for figures (its consumers would drop the drawing and print a stem that leans on it), nor a plain one
    // to a request that did. Absent otherwise, so with the flag off (the default) no key changes, whatever
    // the request carries, and no existing or pregenerated pool is orphaned.
    figures: FIGURE_KINDS.has(kind) && wantsFigures(body) ? true : undefined,
    // Only on a lesson explanation offered the built-in slide drawings (`slideFigureKindsFor`: the live-figures env
    // flag on, maths, Grade 1-3, and a lesson that takes one): its prompt carries them and its concepts and worked
    // example may carry a `visual`. Never served to a request that was not offered them, nor the reverse; absent
    // otherwise, so with the flag off (the default) no key changes and no existing pool is orphaned.
    slideFigures: kind === "lesson-teaching" && slideFigureKindsFor("lesson-teaching", body).length > 0 ? true : undefined,
    // Only on an easy or a hard quiz: its variety rule keeps to that level.
    quizLevel: kind === "quiz" && (body.difficulty === "easy" || body.difficulty === "hard") ? QUIZ_LEVEL_CLAUSE_VERSION : undefined,
    // Only on a lesson plan that asks for a prior-knowledge review.
    priorReview: kind === "lesson-plan" && asksForPriorReview(body) ? PRIOR_REVIEW_CLAUSE_VERSION : undefined,
  };

  const strict: Record<string, unknown> = { ...shared };
  for (const field of STRICT_ONLY_FIELDS) {
    strict[field] = normalizeValue(body[field]);
  }
  // The topic goes into every prompt verbatim, so a request that sends a real
  // lessonId with a made-up topic must not land on that lesson's pooled key.
  strict.topic = normalizeValue(body.topic);
  // The system prompt differs on it (whether «انظر الشكل» is allowed), so a
  // paper that cites a figure must not reach a client that has none.
  strict.bookFigures = hasBookFigures(body);
  // Hashed from the parse (what the prompt prints), and only when present, so no existing key moves.
  if (remedial.length > 0) {
    strict.remedialHash = createHash("sha256").update(JSON.stringify(remedial)).digest("hex").slice(0, 16);
  }
  // The lesson table is rendered into the prompt (code, title) and tags every
  // question (id), so a request that sends a different table asks for a
  // different paper under the same scope key and must not share its slot — or
  // a crafted table would poison the key an honest client reads. An honest
  // client's table follows from scope + language, so honest keys are unchanged
  // by it. Only code / id / title: NOT the slot plan, which a Regenerate
  // rotates, and any rotation is an equally valid plan. Read through
  // `parseCoverage`, the prompt's own parser, so what is hashed is what the
  // model is shown, and junk coverage (which renders nothing) contributes
  // nothing. Titles are hashed as rendered, like `additionalContext`, not
  // normalised: two spellings are two prompts. Absent for a single lesson, so
  // no existing key changes.
  const coverage = parseCoverage(body);
  if (coverage) {
    strict.coverageHash = createHash("sha256")
      .update(JSON.stringify(coverage.lessons.map((l) => [l.code, l.id, l.title])))
      .digest("hex")
      .slice(0, 16);
  }
  // The values clause names the candidates, so a plan made without them (or with another set, once the book's
  // values fill in) must not be served to a request that has them. Rebuilt server-side from the names only;
  // absent for every request without candidates, so no existing key moves.
  if (kind === "lesson-plan") {
    strict.valuesHash = valuesKeyOf(body);
  }
  if (context.length > 0) {
    strict.contextHash = createHash("sha256").update(context).digest("hex").slice(0, 16);
  }

  return {
    coarseKey: hash(shared),
    strictKey: hash(strict),
    hasContext,
    shareable: !hasContext,
  };
}
