/**
 * Writing exam questions with a model.
 *
 * The mock generator beside this one is four Arabic sentence templates with an
 * objective title dropped in. It is honest about what it cannot do — it refuses
 * multiple choice, true/false, matching and fill-blank outright, because
 * plausible distractors and factual statements cannot be derived from an
 * objective's title without inventing subject content. Those four types are
 * exactly the ones that mark themselves, so until something can write them a
 * student link collects answers a teacher still has to mark by hand.
 *
 * This is that something. Three parts, split so the risky one is pure:
 *
 * - `buildGenerationPrompt` — what we ask for. Pure, so the contract with the
 *   model is readable and diffable rather than buried in a network call.
 * - `parseGeneratedQuestions` — what came back. Pure, and the part that has to
 *   assume the model is careless: this is where malformed items are dropped
 *   rather than allowed to reach the database.
 * - `generateWithModel` — the thin wrapper that actually calls out.
 *
 * **Nothing here decides whether a question is good enough to keep.** Output
 * goes to `validateGenerated`, the same gate the mock passes through, which
 * enforces objective scope, requested types, per-type structure, positive
 * marks and near-duplicate stems. A model that returns something plausible but
 * off-syllabus is rejected there, by rules that already existed.
 */
import type { CurriculumObjective } from "@workspace/curriculum";
import type { Difficulty, QuestionType } from "@workspace/db";
import { QUESTION_TYPES } from "./questionTypes.ts";
import {
  VERIFIABLE_TOPICS,
  isMathematicsSubject,
  parseAnswerKeyCheck,
} from "@workspace/math-verify";
import { MARKS_BY_COMPETENCY, competencyForBlooms, type CompetencyKey } from "./competency.ts";
import { scaleRubric } from "./marksTotal.ts";
import { arDigits } from "./arabicNotes.ts";
import type { BookSupplied } from "./bookQuestions.ts";
import type { GeneratedQuestion } from "./mockGenerator.ts";
import { variationBlock } from "../../lib/variation.ts";
import { FIRST_GRADE_EVALUATION_DIFFICULTY_EN, firstGradeClauseEn, firstGradeTypeNotesEn } from "../../lib/firstGrade.ts";
import { earlyEvaluationDifficultyEn, earlyGradeOf } from "../../lib/earlyGrade.ts";
import { figureFormatEn } from "../../lib/figurePrompt.ts";
import { figureConsistentWith, resolveFigure } from "@workspace/figure";

/**
 * Check topics whose answer a student reads straight off a plotted curve: an
 * equation's solutions are where the curve crosses an axis or a line, and the
 * grid ticks give the values. A question with one of these checks never keeps a
 * drawing — the figure gate cannot see it, because an equation is not a function
 * the tie in `figureConsistentWith` can compare.
 *
 * Every other `VERIFIABLE_TOPICS` entry computes something a picture does not
 * hand over: a derivative (an expression, or a slope the curve only suggests)
 * and a circle's centre or radius (a function graph never draws a circle). A
 * topic added later must be placed in one list or the other
 * (`llmGeneratorVisual.test.ts` fails until it is). The lesson-teaching verifier's
 * `system_solutions` is not an exam check topic, so it is not here.
 *
 * What this does NOT cover is a question with no `check` at all (a vertex, the
 * components of a vector): only rule 9 and the teacher's preview guard those.
 */
export const ANSWER_READABLE_FROM_DRAWING_TOPICS: ReadonlySet<string> = new Set([
  "equation_linear",
  "equation_quadratic",
  "equation_exponential",
]);

/** Bumped when the prompt changes shape, so usage rows stay comparable. */
export const GENERATION_PROMPT_VERSION = "exam-gen-10";

/**
 * What the model is told the official textbook already supplies for this paper
 * (see `planBook` in `bookQuestions.ts`). Absent, or `count === 0`, the prompt is
 * exactly what it was before this existed.
 */
export interface LlmSupplied extends BookSupplied {
  /** About how many of the paper's questions the book writes. */
  count: number;
  /** How many of each competency the model should write so the whole paper lands on target. Sums to the request's `count`. */
  newByCompetency: Record<CompetencyKey, number>;
  /** The whole paper: the model's questions plus the book's. */
  paperTotal: number;
  /**
   * A top-up only: how many questions the model already wrote in an earlier reply
   * (their stems are in the avoid list). Then `newByCompetency` is what remains
   * of its share, and the block says so. Absent or 0 on a first call.
   */
  alreadyWritten?: number;
}

const hasSupplied = (req: LlmGenerationRequest): req is LlmGenerationRequest & { supplied: LlmSupplied } =>
  req.supplied !== undefined && req.supplied.count > 0;

/**
 * The version of a prompt that states the competency mix and fixes the marks
 * (`quota` on the request). Kept apart from `GENERATION_PROMPT_VERSION` because a
 * request without a quota is still exactly the exam-gen-10 prompt.
 */
export const QUOTA_PROMPT_VERSION = "exam-gen-11";

/** The prompt version to record for a paper made from `req`: each block changes the text, so it changes the version. */
export function generationPromptVersion(req: Pick<LlmGenerationRequest, "supplied" | "quota">): string {
  const base = req.quota ? QUOTA_PROMPT_VERSION : GENERATION_PROMPT_VERSION;
  return req.supplied !== undefined && req.supplied.count > 0 ? `${base}+book` : base;
}

export interface LlmGenerationRequest {
  objectives: CurriculumObjective[];
  /**
   * The evaluation's catalog grade id («grade-4»). The prompt used to say
   * "Grade 10" for every paper, so a Grade 4 exam was written to Grade 10
   * framing. Absent or unrecognised leaves the grade unstated rather than wrong.
   */
  gradeId?: string;
  assessmentTypes: QuestionType[];
  count: number;
  difficulty: Difficulty;
  language: string;
  /**
   * Verbatim pages from the official textbook for these objectives, already
   * formatted and cited — see `lib/grounding.ts`.
   *
   * Optional, and absent is the common case: only six of the bank's 78
   * documents have been read. A question written from an objective's title
   * alone is what this exists to improve on, not to replace — the model is
   * asked to prefer the book's own numbers and phrasing when there is a book.
   */
  bookExcerpts?: string;
  /**
   * Stems from the paper this generation is replacing, so a teacher pressing
   * "regenerate" gets a real replacement rather than the same questions
   * reworded — see `lib/variation.ts`, which this reuses. Empty on a first
   * generation, so the prompt is unchanged on the common path.
   */
  avoid?: readonly string[];
  /** Set on the one retry after the first attempt repeated most of `avoid`. */
  insistent?: boolean;
  /**
   * Real textbook questions that will be added after the model's, so the model
   * can write the rest of the paper around them. Only text for the user message;
   * the model is told counts, never the book's stems.
   */
  supplied?: LlmSupplied;
  /**
   * How many questions of each competency the model writes; sums to `count`
   * (`allocateQuestions`, or `remainingQuota` for a top-up). With it the prompt
   * states the mix and the fixed marks per competency (`MARKS_BY_COMPETENCY`),
   * and the parser gives every question its competency's marks. When `supplied`
   * is set its own `newByCompetency` is the mix, so only the marks line is added.
   *
   * Absent, the prompt and parsing are exactly exam-gen-10's.
   */
  quota?: Record<CompetencyKey, number>;
}

/**
 * The stem text of a generated (or stored) question body, across the type
 * contracts above. `undefined` for a type with no single stem field
 * (`matching`) — that type is simply not tracked for repetition.
 */
export function questionStem(body: Record<string, unknown> | null | undefined): string | undefined {
  if (!body) return undefined;
  const v = body["stem"] ?? body["statement"] ?? body["prompt"] ?? body["template"];
  return typeof v === "string" ? v : undefined;
}

/**
 * The exact JSON shape each type must come back as.
 *
 * Spelled out per type rather than described in prose because the structural
 * rules in `questionTypes.ts` are unforgiving — an MCQ needs three or more
 * options with unique text and a correct id that exists — and a question that
 * fails them is thrown away after we have already paid for it.
 */
export const TYPE_CONTRACTS: Partial<Record<QuestionType, string>> = {
  multiple_choice:
    '{"type":"multiple_choice","body":{"stem":"…","multiSelect":false,' +
    '"options":[{"id":"a","text":"…"},{"id":"b","text":"…"},{"id":"c","text":"…"},{"id":"d","text":"…"}]},' +
    '"expectedAnswer":{"optionIds":["b"]}}  — 4 options, all different, exactly one correct, ' +
    "and every distractor must be a mistake a student could actually make",
  true_false:
    '{"type":"true_false","body":{"statement":"…"},"expectedAnswer":{"value":false}}' +
    "  — a statement that is unambiguously true or false, never a matter of opinion",
  matching:
    '{"type":"matching","body":{"left":[{"id":"l1","text":"…"}],"right":[{"id":"r1","text":"…"}]},' +
    '"expectedAnswer":{"pairs":[{"left":"l1","right":"r1"}]}}  — every left item needs exactly one pair',
  fill_blank:
    '{"type":"fill_blank","body":{"template":"… {{1}} … {{2}} …"},' +
    '"expectedAnswer":{"blanks":[{"accept":["…","…"]},{"accept":["…"]}]}}' +
    "  — one entry in blanks per {{n}}, and accept must list every spelling a correct student might write",
  // These four are graded by a human (practical_task) or, once Tier 3 exists,
  // an AI rubric grader (the other three) — never by `questionTypes.ts`'s own
  // `grade()`, which none of them define. All three ai_rubric types need
  // `modelAnswer` and `keyConcepts` in `expectedAnswer`: the same fields the
  // mock generator always fills in, and — unlike the four contracts above —
  // not optional. `validateGenerated` calls each type's own `validate()`
  // before anything is persisted, and `questionTypes.ts`'s shared open-response
  // validator rejects any question missing either field, model-written or
  // not. A contract that omits them (as this one used to for all three) is
  // not a smaller ask — it is asking the model to write a question that
  // cannot pass the gate that already exists for it.
  short_answer:
    '{"type":"short_answer","body":{"prompt":"…"},' +
    '"expectedAnswer":{"modelAnswer":"…","keyConcepts":["…","…"]},' +
    '"rubric":{"criteria":[{"label":"…","marks":2}]}}',
  open_ended:
    '{"type":"open_ended","body":{"prompt":"…"},' +
    '"expectedAnswer":{"modelAnswer":"…","keyConcepts":["…","…"]},' +
    '"rubric":{"criteria":[{"label":"…","marks":2}]}}',
  problem_solving:
    '{"type":"problem_solving","body":{"prompt":"…","scenario":"…"},' +
    '"expectedAnswer":{"modelAnswer":"…","keyConcepts":["…","…"]},' +
    '"rubric":{"criteria":[{"label":"…","marks":2}]}}',
  // Graded manually against successCriteria, never by an AI rubric — a
  // rubric example here would be as misleading as omitting successCriteria
  // is disqualifying, since `practicalTask.validate()` requires the latter
  // and never looks for the former.
  practical_task:
    '{"type":"practical_task","body":{"prompt":"…"},' +
    '"expectedAnswer":{"successCriteria":["…","…"]}}' +
    "  — no rubric; a teacher marks this by hand against the success criteria",
};

const DIFFICULTY_NOTE: Record<Difficulty, string> = {
  basic: "Lean on recall and comprehension. A well-prepared student should find most of it straightforward.",
  standard: "A balanced paper: some recall, most application, a little analysis.",
  advanced: "Weight towards application and analysis. Recall alone should not pass it.",
};

/** The level's meaning for this grade: Grade 1 and grades 2–4 have their own (`firstGrade.ts`, `earlyGrade.ts`). */
function difficultyNoteFor(gradeId: string | undefined, difficulty: Difficulty): string {
  if (gradeId === "grade-1") return FIRST_GRADE_EVALUATION_DIFFICULTY_EN[difficulty]!;
  const g = earlyGradeOf({ gradeId });
  return g ? earlyEvaluationDifficultyEn(g)[difficulty] : DIFFICULTY_NOTE[difficulty];
}

/**
 * Is this a mathematics paper?
 *
 * Matched on `subjectId`, never on the subject's display name. CLAUDE.md
 * records the name-matching version of this question as a repeat offender —
 * `isMathContext` tests a string, so a mislabelled subject serves maths
 * questions under a chemistry title. An id is not a display string, does not
 * localise, and cannot drift.
 *
 * Used to decide whether the prompt insists on a machine-checkable key: the
 * verifier only proves derivatives, circles and equations, so asking a
 * chemistry paper for one would produce keys it must then refuse.
 */
export function paperIsMathematics(objectives: readonly CurriculumObjective[]): boolean {
  return objectives.some(o => isMathematicsSubject(o.subjectId));
}

/** ", Grade 4" for «grade-4»; nothing for an id we do not recognise. */
export function gradeClause(gradeId: string | undefined): string {
  const n = Number(gradeId?.match(/^grade-(\d{1,2})$/)?.[1]);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? `, Grade ${n}` : "";
}

const COMPETENCY_ORDER: readonly CompetencyKey[] = [
  "knowledge",
  "understanding",
  "application",
  "critical_thinking",
];

/**
 * The paragraph that tells the model what the textbook already supplies.
 * English, like the rest of the prompt's instructions. Every number is "about":
 * the real draw is made after the model answers and can differ by a question.
 * `count` is what the model is asked to write (the request's own count).
 */
function suppliedBlock(s: LlmSupplied, count: number): string[] {
  const types = Object.entries(s.byType)
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([t, n]) => `${n} ${t}`)
    .join(", ");
  const competencies = COMPETENCY_ORDER.filter(c => (s.byCompetency[c] ?? 0) > 0)
    .map(c => `${c} ${s.byCompetency[c]} (${s.byCompetency[c]! * MARKS_BY_COMPETENCY[c]} marks)`)
    .join(", ");
  const toWrite = COMPETENCY_ORDER.map(c => `${c} ${s.newByCompetency[c] ?? 0}`).join(", ");
  return [
    `This paper has ${s.paperTotal} questions in all. About ${s.count} of them are already written from the official textbook `
      + "and will be added after yours.",
    `Those are: ${types}; by competency ${competencies}.`,
    `You will not see them and must not try to reproduce them; write only the ${count} other questions. `
      + "Count them when you spread the questions across the listed types "
      + "(rule 2 applies to the whole paper, not only to your share).",
    ...((s.alreadyWritten ?? 0) > 0
      ? [
        `You already wrote ${s.alreadyWritten} question${s.alreadyWritten === 1 ? "" : "s"} in an earlier reply `
          + "(their stems are in the avoid list); the quota below is what remains of your share.",
      ]
      : []),
    `To bring the whole paper to its target mix, write about: ${toWrite}.`,
    "",
  ];
}

export function buildGenerationPrompt(req: LlmGenerationRequest): {
  system: string;
  user: string;
} {
  // A programming error, caught before anything is sent: the per-competency
  // targets are what the model is asked to write, so they must add up to it.
  // (`paperTotal` is only text in the block; nothing is asserted about it.)
  if (hasSupplied(req)) {
    const toWrite = COMPETENCY_ORDER.reduce((n, c) => n + (req.supplied.newByCompetency[c] ?? 0), 0);
    if (toWrite !== req.count) throw new Error("supplied.newByCompetency must sum to count");
  }
  if (req.quota) {
    const toWrite = COMPETENCY_ORDER.reduce((n, c) => n + (req.quota![c] ?? 0), 0);
    if (toWrite !== req.count) throw new Error("quota must sum to count");
  }
  const arabic = req.language !== "en";
  const contracts = req.assessmentTypes
    .map(t => `- ${t}: ${TYPE_CONTRACTS[t] ?? "{}"}`)
    .join("\n");
  const objectives = req.objectives
    .map(o => `- id "${o.id}": ${o.descriptionAr || o.description}`)
    .join("\n");
  // Only a maths paper gets pushed on the check block: those are the topics the
  // verifier can actually prove.
  const isMaths = paperIsMathematics(req.objectives);

  const system = [
    `You write exam questions for the Jordanian national curriculum${gradeClause(req.gradeId)}.`,
    arabic
      ? "Every question you write is in Modern Standard Arabic, as a Jordanian teacher would phrase it "
        + "for their own class. Write every mathematical expression exactly as the Jordanian textbook "
        + "prints it: Latin variables (x, y, a, b, c, n) and Western digits (0-9), never the Arabic letters "
        + "س ص أ ب ج and never Arabic-Indic digits. Option labels may be Arabic, the maths inside them may not. "
        + "Surrounding prose stays Arabic. The \"check\" field described below is never shown to a "
        + "student: it is read by a computer algebra system, and it is always Latin."
      : "Write in clear English.",
    "",
    "Rules you do not break:",
    "1. Every question measures one of the listed objectives, and carries that objective's exact id. Nothing outside them.",
    "2. You only produce the question types listed. Never substitute a different type. Spread the count "
      + "across every listed type as evenly as it allows, and order the paper as a Jordanian ministry exam "
      + "does — each type in one consecutive block, in the order the types are listed. Roughly half of "
      + "any true/false statements are false, each wrong in a specific detail.",
    "3. Distractors are plausible wrong answers a real student would pick — never filler, never obviously absurd, never 'none of the above'.",
    "4. Never write a question whose answer is a matter of opinion unless the type is open_ended.",
    // The quarter is the line `dominantKind` (validator.ts) warns the teacher at,
    // so the model is told the same rule the paper is checked against.
    "5. Do not repeat yourself. Two questions that test the same fact or skill in the same way are one question, "
      + "however differently they are worded. Spread the paper over different parts of the objectives, and vary the "
      + "form of the questions: no more than a quarter of them may open with the same words or be the same sentence "
      + "with different numbers.",
    "6. Whenever a question's answer is symbolic — an expression, a value, a solution set, a point — you "
      + "include \"check\", in Latin notation. It is verified by a computer algebra system before any "
      + "teacher sees the question, so a key you are not sure of is worth more to us checked than omitted. "
      + "Written in Arabic it cannot be checked at all, and the question goes out unverified.",
    // The figure rule the deck generator has had since decks shipped checks
    // reading «يمثل الرسم البياني…» beside an empty slide (`FIGURE_RULE_AR` in
    // `lib/prompts.ts`). The exam generator never had one, so nothing stopped
    // a stem pointing at a picture that was not on the paper.
    //
    // Deliberately NOT the same rule. The deck's is a flat ban, because that
    // path can only draw a curve it can derive from equations in the text.
    // The exam paper now carries the lesson's own book figures in a panel, so
    // a general reference is honest here — what is not honest is a *specific*
    // one. The panel shows every figure the lesson has, in book order, chosen
    // by nothing; a stem saying «الشكل ٣» or "the figure below" names one the
    // model never saw and cannot have picked.
    "7. The paper shows the lesson's own textbook diagrams together, in one panel, in book order. "
      + "You may write a question that refers to them in general (\"استعن بأشكال الدرس\"). "
      + "Never name or number a specific one — not \"الشكل ٣\", not \"the figure below\", not \"الشكل المجاور\" — "
      + "and never describe what one contains. You have not seen these images. "
      + "A question that depends on identifying one of them cannot be answered from this paper.",
    ...(isMaths
      ? [
        "8. This is a mathematics paper. Where a question's answer is what one of the check topics below "
          + "computes, it has a \"check\". Where the objective allows, prefer phrasing a question as the "
          + "thing a topic computes — solve this equation, differentiate this function, find this circle's "
          + "centre — over asking about it, so more of the paper can be verified. Where no topic fits, "
          + "leave \"check\" out: a question nobody can verify is better than a check for the wrong question.",
        "9. A question may carry ONE drawing, in a question-level \"visual\" field (a sibling of \"check\", never inside \"body\"), when it is about a graph or a vector. "
          + "The stem must state everything the question needs — write the function out, give the vectors' components — so the drawing only illustrates and the question is answerable without it. "
          + "Attach a drawing only where it illustrates the question, never to a question whose answer can be read straight off it (the roots, the vertex, the intersection points, or the components of a vector the student is asked to find). "
          + "The drawing is yours, so the stem may say «في الرسم المرافق»; never name a textbook figure (rule 7 still holds).",
      ]
      : []),
    // Grades 1 to 3 (`firstGrade.ts`); empty for any other grade. Only Grade 1 limits the types.
    ...(req.gradeId === "grade-1" || req.gradeId === "grade-2" || req.gradeId === "grade-3"
      ? [
        firstGradeClauseEn({ gradeId: req.gradeId, subjectId: req.objectives[0]?.subjectId }, "paper").trim(),
        req.gradeId === "grade-1" ? firstGradeTypeNotesEn(req.assessmentTypes) : "",
      ].filter(Boolean)
      : []),
    "",
    "Return JSON only: {\"questions\": [ … ]}. No prose, no markdown fence.",
  ].join("\n");

  const user = [
    `Write ${req.count} questions.`,
    "",
    ...(hasSupplied(req) ? suppliedBlock(req.supplied, req.count) : []),
    // The book block above already gives the mix when the book supplies questions.
    ...(req.quota && !hasSupplied(req)
      ? [
        "Write exactly this many questions of each competency (competencyKey below), so every one is measured "
          + `by at least two where the count allows: ${COMPETENCY_ORDER.map(c => `${c} ${req.quota![c] ?? 0}`).join(", ")}.`,
        "",
      ]
      : []),
    "Objectives (use these ids verbatim):",
    objectives,
    "",
    // Before the type contracts, not after: this is what the questions are
    // *about*, and a model that has read the contracts first tends to write to
    // the shape and treat the content as decoration.
    ...(req.bookExcerpts
      ? [
        req.bookExcerpts,
        "",
        "Prefer the book's own worked values, notation and vocabulary over inventing your own. "
          + "Do not write a question about something the excerpts do not cover unless an objective requires it.",
        "",
      ]
      : []),
    "Allowed types and the exact JSON each must use:",
    contracts,
    "",
    `Difficulty: ${req.difficulty}. ${difficultyNoteFor(req.gradeId, req.difficulty)}`,
    "",
    "Each question object also needs:",
    '  "objectiveId": one of the ids above',
    '  "competencyKey": one of knowledge | understanding | application | critical_thinking —',
    "    the cognitive demand of THIS question, which is not the same as its objective's level.",
    "    A recall question about an application objective is knowledge.",
    req.quota
      ? `  "marks": fixed by competency — ${COMPETENCY_ORDER.map(c => `${c} ${MARKS_BY_COMPETENCY[c]}`).join(", ")}; `
        + "a rubric's criteria marks add up to the question's marks"
      : '  "marks": a positive number, larger for questions that demand more work',
    '  "skill": a two-to-four word label for what it actually tests, or null',
    "",
    // The stem stays Arabic for the class; this is the same maths in the only
    // notation SymPy reads. Optional on purpose — a question with no symbolic
    // answer must not be forced to invent one, and an absent check costs the
    // question nothing beyond going out unverified.
    'When the answer is something a computer algebra system can check, include:',
    '  "check": {"topic": …, "question": …, "answer": …} — all in LATIN notation (x, 0-9), never Arabic.',
    `    topic is one of: ${VERIFIABLE_TOPICS.join(" | ")}`,
    '    question is the payload the topic needs: the expression for a derivative ("x^3 - 4x"),',
    '      the expression and point separated by @ for derivative_at_point ("x^4@2"),',
    '      the equation for an equation topic ("2x + 5 = 13") or a circle ("(x-4)^2 + (y+1)^2 = 9").',
    '    answer is your key in latin form ("3x^2 - 4", "x = 4", "(4, -1)").',
    // Measured on 2026-10-12 (gpt-5.4-mini, ~125 maths questions): 18 of 64 checks
    // were thrown away because the model stretched a topic over a computation that
    // is not one (an area, an exponent law), and the verifier "disagreed" with a
    // correct discriminant and a correct maximum because the check solved the
    // equation / differentiated instead of answering what the stem asked.
    '    What each topic computes — the check answer is exactly this, nothing else:',
    '      derivative_polynomial: the derivative expression. derivative_at_point: the number f\'(point).',
    '      circle_center: the centre "(h, k)". circle_radius: the radius.',
    '      equation_linear | equation_quadratic | equation_exponential: the solution(s) of that equation',
    '        ("x = 4", "x = 1 or x = 3"). Join several solutions with "or". A comma between them counts as a',
    '        list only when a space follows it and every value belongs to the one variable; «x = 2, y = 3» is a',
    '        system and «1,000» is a number, and the verifier will not judge either.',
    '    The check must answer the SAME question the stem asks, not a nearby one. The solver does only what its',
    '      topic says, so a check for another quantity makes a correct question look wrong. When the stem asks',
    '      for the discriminant, a maximum or minimum value, a vertex, the sum or product of the roots, the',
    '      number of solutions, a factored form, the equation of a tangent or a line, an area, an arc length, or',
    '      a velocity or slope taken from a derivative, or an answer that drops one of the equation\'s roots (a',
    '      length or an age, where the negative root is discarded: "x = 12" when the equation also gives -12),',
    '      leave "check" out. Do not stretch a topic to fit — an',
    '      area or an exponent law is not an equation, and a check that says so is thrown away.',
    // The two statements of the key are now compared. A check whose answer is not
    // the question's own key is never marked verified, so it earns nothing.
    '    The check answer must be THE SAME answer as the key you give the class — the correct option, the',
    '      accepted blank, or the model answer — written in Latin. It is compared with that key; a check that',
    '      disagrees with it is discarded as unlinked, however correct the maths. State the final answer in',
    '      the model answer itself (for example "المشتقة هي 3x^2 - 4" for the check answer "3x^2 - 4").',
    '      Per type — multiple choice: the check answer is what the correct option states, as a bare value (the',
    '      option «٧» is "7"), and every option is written in that same form so only one of them matches.',
    '      Fill in the blank: only when ONE blank holds the checked answer by itself; a question with several',
    '      blanks has no single check, so leave it out. Short answer: the model answer states the final answer',
    '      as its own expression ("x = 2 أو x = 3"), with any unit after it.',
    // The permission to omit is deliberate, and now covers a topic that does not
    // fit as well as an answer that is prose: a model badgered into inventing a
    // check for the wrong question produces a key the verifier then judges, which
    // is a worse outcome than no key.
    '    Leave "check" out when the answer is prose, a definition, a quantity no topic computes, or',
    '      otherwise not symbolic.',
    // One complete object beats three paragraphs describing one. It exists
    // mainly to show the two notations sitting side by side in a single
    // question — Arabic in the stem a student reads, Latin in the field the
    // machine reads — which is the exact distinction the rules above are
    // asking the model to hold.
    ...(isMaths
      ? [
        "",
        "A complete example of a maths question, showing the Arabic a student reads and the Latin the",
        "verifier reads in the same object:",
        '{"type":"short_answer","objectiveId":"<one of the ids above>","competencyKey":"application",'
          + '"marks":3,"skill":"اشتقاق كثيرة حدود",'
          + '"body":{"prompt":"أوجد مشتقة الاقتران f(x) = x^3 - 4x"},'
          + '"expectedAnswer":{"modelAnswer":"المشتقة هي 3x^2 - 4","keyConcepts":["المشتقة","كثيرة الحدود"]},'
          + '"rubric":{"criteria":[{"label":"صحة الاشتقاق","marks":3}]},'
          + '"check":{"topic":"derivative_polynomial","question":"x^3 - 4x","answer":"3x^2 - 4"}}',
      ]
      : []),
    // Maths only, like rule 9 in the system prompt. The format text is read from
    // the gate's own limits (`figurePrompt.ts`), so it cannot drift from them.
    ...(isMaths
      ? ["", 'For a question about a graph or a vector you may also include "visual" (see rule 9):', figureFormatEn()]
      : []),
    variationBlock({ variantIndex: 0, isArabic: arabic, avoid: req.avoid ?? [], insistent: req.insistent }),
  ].join("\n");

  return { system, user };
}

const COMPETENCIES: readonly CompetencyKey[] = [
  "knowledge",
  "understanding",
  "application",
  "critical_thinking",
];

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export interface ParseResult {
  questions: GeneratedQuestion[];
  /** Items the model returned that could not be used, and why. */
  discarded: { index: number; reason: string }[];
  /**
   * Drawings the model proposed that were not kept, and why. The question they
   * belonged to stays; only the drawing goes.
   */
  visualsDropped: { index: number; reason: string }[];
}

/**
 * Turn whatever the model returned into questions, discarding what cannot be
 * used.
 *
 * Deliberately forgiving about *shape* and strict about *substance*: a missing
 * `skill` is filled in, an unknown competency falls back to the objective's
 * Bloom's level, but a question with no objective id, an unrequested type, or
 * no marks is dropped here rather than sent on to be rejected later with a
 * worse error message.
 *
 * Everything that survives still faces `validateGenerated`. This function is
 * not a quality gate; it is a shape gate.
 */
export function parseGeneratedQuestions(
  raw: unknown,
  req: LlmGenerationRequest,
  meta: { model: string },
): ParseResult {
  const root = asRecord(raw);
  const list = Array.isArray(root?.["questions"]) ? (root!["questions"] as unknown[]) : [];
  const allowedTypes = new Set<string>(req.assessmentTypes);
  const objectivesById = new Map(req.objectives.map(o => [o.id, o]));

  const questions: GeneratedQuestion[] = [];
  const discarded: { index: number; reason: string }[] = [];
  const visualsDropped: { index: number; reason: string }[] = [];
  const maths = paperIsMathematics(req.objectives);

  list.forEach((item, index) => {
    const drop = (reason: string): void => {
      discarded.push({ index, reason });
    };
    const q = asRecord(item);
    if (!q) return drop("not an object");

    const type = String(q["type"] ?? "");
    if (!allowedTypes.has(type)) return drop(`type "${type}" was not requested`);
    const typeModule = QUESTION_TYPES[type as QuestionType];
    if (!typeModule) return drop(`unknown type "${type}"`);

    const objectiveId = String(q["objectiveId"] ?? "");
    const objective = objectivesById.get(objectiveId);
    // Scope is checked again in the validator; catching it here means the
    // discard carries a reason a human can read, instead of a rejection index.
    if (!objective) return drop(`objective "${objectiveId}" is not in this evaluation`);

    const body = asRecord(q["body"]);
    if (!body) return drop("body is missing");

    const competencyRaw = String(q["competencyKey"] ?? "");
    const competencyKey = COMPETENCIES.includes(competencyRaw as CompetencyKey)
      ? (competencyRaw as CompetencyKey)
      // The objective's own Bloom's level is a poor substitute — see
      // competency.ts on why demand is not inherited — but it beats dropping a
      // question that is otherwise sound over one missing string.
      : competencyForBlooms(objective.effectiveBloomsLevel);

    // Asked with a quota, the marks are the competency's own (the prompt says
    // so): the level is marks-weighted on that scale, and a model's own numbers
    // would put one paper on a scale no other paper uses.
    const marks = req.quota ? MARKS_BY_COMPETENCY[competencyKey] : Number(q["marks"]);
    if (!Number.isFinite(marks) || marks <= 0) return drop("marks must be a positive number");

    const skill = typeof q["skill"] === "string" && q["skill"].trim() ? q["skill"].trim() : null;

    // Absent or malformed both give null, and neither is an error: a question
    // with no symbolic answer is the normal case, and a broken check costs the
    // question only its chance at being verified, never its place in the paper.
    const check = parseAnswerKeyCheck(q["check"]);

    // The model's only door for a drawing is the question-level field; a
    // `visual` it tucked inside `body` is removed either way.
    const { visual: _inBody, ...bodyRest } = body;
    if ("visual" in body) {
      visualsDropped.push({
        index,
        reason: "a drawing inside body is ignored; the question-level visual is the only door",
      });
    }
    let visual: ReturnType<typeof resolveFigure> = null;
    if (q["visual"] !== undefined && q["visual"] !== null) {
      if (!maths) {
        visualsDropped.push({ index, reason: "drawings are offered on maths papers only" });
      } else {
        visual = resolveFigure(q["visual"]);
        if (!visual) visualsDropped.push({ index, reason: "the drawing is outside the limits" });
        else if (visual.kind !== "function-graph" && visual.kind !== "vectors") {
          // The exam prompt only invites graphs and vectors. Angle and shape drawings are checked against their
          // answer key and offered behind QUESTION_FIGURES_LIVE on worksheets and quizzes; this door has neither
          // the flag nor that check, so a model that volunteers one here gets the question without it.
          visualsDropped.push({ index, reason: "only function graphs and vectors are offered on an exam" });
          visual = null;
        } else if (check && ANSWER_READABLE_FROM_DRAWING_TOPICS.has(check.topic)) {
          visualsDropped.push({
            index,
            reason: "the answer would be readable off the drawing (an equation's roots or a system's intersection)",
          });
          visual = null;
        } else if (!figureConsistentWith(visual, check?.question)) {
          visualsDropped.push({ index, reason: "the drawn function differs from the check" });
          visual = null;
        }
      }
    }

    questions.push({
      type: type as QuestionType,
      body: visual ? { ...bodyRest, visual } : bodyRest,
      expectedAnswer: asRecord(q["expectedAnswer"]) ?? {},
      // Asked with a quota the marks were fixed above, so a rubric the model
      // wrote for its own number is moved onto them (a teacher marking by hand
      // reads the criteria's marks beside the question's).
      rubric: req.quota ? rubricOnMarks(asRecord(q["rubric"]), marks) : asRecord(q["rubric"]),
      objectiveId,
      competencyKey,
      difficulty: req.difficulty,
      marks: Math.round(marks * 100) / 100,
      skill,
      gradingMode: typeModule.defaultGradingMode,
      check,
      // Provenance, so a question can always answer "where did you come from".
      // `evaluations.generator` records the same at the evaluation level.
      aiMetadata: {
        model: meta.model,
        promptVersion: generationPromptVersion(req),
        source: "llm",
      },
    });
  });

  return { questions, discarded, visualsDropped };
}

/** A rubric whose criteria add up to `marks`, from whatever they added up to. */
function rubricOnMarks(rubric: Record<string, unknown> | null, marks: number): Record<string, unknown> | null {
  const criteria = rubric?.["criteria"];
  if (!rubric || !Array.isArray(criteria)) return rubric;
  const sum = criteria.reduce((s: number, c) => s + (Number((c as Record<string, unknown>)?.["marks"]) || 0), 0);
  return sum > 0 ? scaleRubric(rubric, sum, marks) : rubric;
}

export interface LlmGenerationResult extends ParseResult {
  model: string;
  notes: string[];
  /** The same notes in Arabic, one for one. */
  notesAr: string[];
}

/**
 * Ask the model, and hand back what it said.
 *
 * `callModel` is injected so the parsing and prompt above can be tested without
 * a network or a key, and so the route keeps ownership of budget guards and
 * usage recording — this module does not decide whether spending is allowed.
 */
export async function generateWithModel(
  req: LlmGenerationRequest,
  callModel: (prompt: { system: string; user: string }) => Promise<{ parsed: unknown; model: string }>,
): Promise<LlmGenerationResult> {
  const prompt = buildGenerationPrompt(req);
  const { parsed, model } = await callModel(prompt);
  const result = parseGeneratedQuestions(parsed, req, { model });

  const notes: string[] = [];
  const notesAr: string[] = [];
  if (result.discarded.length > 0) {
    // Said out loud rather than swallowed: a teacher who asked for 15 and got
    // 11 is owed the reason, and silently short papers are how a generator's
    // decline goes unnoticed.
    notes.push(
      `Discarded ${result.discarded.length} malformed question(s) from the model: ` +
        result.discarded.map(d => `#${d.index + 1} ${d.reason}`).join("; "),
    );
    // The reasons are a developer's (type ids, field names); the count is the teacher's.
    notesAr.push(
      `استُبعدت أسئلة كتبها النموذج عددها ${arDigits(result.discarded.length)}، لأنها لم تأتِ بالصيغة المطلوبة.`,
    );
  }
  return { ...result, model, notes, notesAr };
}
