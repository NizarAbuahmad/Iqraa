/**
 * Which wrong answer did the class choose?
 *
 * The gaps panel says WHICH objective the class missed and how many students
 * are under the line. It cannot say what they chose instead, and that is the
 * difference between "reteach it" and "reteach it knowing they all picked the
 * sign-flipped option". This module counts it. It is pure — rows in, counts
 * out — and it never sees a student: a question's answers arrive as bare
 * responses, so a name cannot leak into anything built from the output.
 *
 * Only single-answer multiple choice and true/false are tallied. A
 * multi-select question has no single "wrong option", and the other types
 * need grouping or reading rules this module does not have.
 *
 * "A pattern" is deliberately strict (spec 2026-12-04, Section 1): one
 * student's slip is not a class misconception. The thresholds are constants
 * here so they can be tuned in one place once a real class has used it.
 */

/** Students who must have chosen the top wrong option. */
export const MIN_DISTRACTOR_STUDENTS = 3;
/** Share of those who sat the question that the top wrong option must reach. */
export const MIN_DISTRACTOR_SHARE = 0.25;
/** Finished papers the class needs before anything is called a pattern. */
export const MIN_CLASS_PAPERS = 8;
/** Questions sent to the AI per objective. */
export const MAX_FLAGGED_PER_OBJECTIVE = 3;

export type TalliedType = "multiple_choice" | "true_false";

export interface TallyQuestion {
  id: string;
  objectiveId: string;
  type: string;
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
}

export interface TallyAnswer {
  questionId: string;
  response: Record<string, unknown>;
}

export interface OptionTally {
  id: string;
  text: string;
  count: number;
  isKey: boolean;
}

export interface QuestionTally {
  questionId: string;
  objectiveId: string;
  type: TalliedType;
  stem: string;
  /** Answer rows for this question: chose something, chose several, or left it blank. */
  sat: number;
  unanswered: number;
  correct: number;
  /** An id no longer in the options, or several picks on a single-answer question. */
  other: number;
  options: OptionTally[];
  topDistractor: OptionTally | null;
  /** Top wrong option meets the student and share rules, whatever the class size. */
  candidate: boolean;
  /** `candidate` in a class of at least `MIN_CLASS_PAPERS` finished papers. */
  pattern: boolean;
}

export interface ClassTally {
  classPapers: number;
  classBigEnough: boolean;
  byObjective: Record<string, QuestionTally[]>;
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

type Shape = { type: TalliedType; stem: string; options: OptionTally[] };

function shapeOf(q: TallyQuestion): Shape | null {
  if (q.type === "true_false") {
    const key = q.expectedAnswer["value"];
    if (typeof key !== "boolean") return null;
    return {
      type: "true_false",
      stem: str(q.body["statement"]),
      options: [
        { id: "true", text: "صح", count: 0, isKey: key === true },
        { id: "false", text: "خطأ", count: 0, isKey: key === false },
      ],
    };
  }
  if (q.type === "multiple_choice") {
    if (q.body["multiSelect"] === true) return null;
    const keys = new Set(list(q.expectedAnswer["optionIds"]).map(str));
    const options = list(q.body["options"]).map(o => {
      const r = (o ?? {}) as Record<string, unknown>;
      const id = str(r["id"]);
      return { id, text: str(r["text"]), count: 0, isKey: keys.has(id) };
    });
    if (options.length === 0 || options.some(o => !o.id)) return null;
    // No option matches the stored key: we cannot say which choices are wrong.
    if (!options.some(o => o.isKey)) return null;
    return { type: "multiple_choice", stem: str(q.body["stem"]), options };
  }
  return null;
}

/** The option ids a response picked. Empty means it was left blank. */
function pickedIds(type: TalliedType, response: Record<string, unknown>): string[] {
  if (type === "true_false") {
    const v = response["value"];
    return typeof v === "boolean" ? [String(v)] : [];
  }
  return list(response["optionIds"]).map(str).filter(Boolean);
}

export function tallyClass(
  questions: readonly TallyQuestion[],
  answers: readonly TallyAnswer[],
  classPapers: number,
): ClassTally {
  const byQuestion = new Map<string, TallyAnswer[]>();
  for (const a of answers) {
    const rows = byQuestion.get(a.questionId);
    if (rows) rows.push(a);
    else byQuestion.set(a.questionId, [a]);
  }

  const classBigEnough = classPapers >= MIN_CLASS_PAPERS;
  const byObjective: Record<string, QuestionTally[]> = {};

  for (const q of questions) {
    const shape = shapeOf(q);
    if (!shape) continue;
    const byId = new Map(shape.options.map(o => [o.id, o]));
    let sat = 0;
    let unanswered = 0;
    let correct = 0;
    let other = 0;

    for (const row of byQuestion.get(q.id) ?? []) {
      sat += 1;
      const ids = pickedIds(shape.type, row.response);
      if (ids.length === 0) {
        unanswered += 1;
      } else if (ids.length > 1) {
        other += 1;
      } else {
        const opt = byId.get(ids[0]!);
        if (!opt) {
          other += 1;
        } else {
          opt.count += 1;
          if (opt.isKey) correct += 1;
        }
      }
    }

    let topDistractor: OptionTally | null = null;
    for (const o of shape.options) {
      if (!o.isKey && o.count > 0 && (!topDistractor || o.count > topDistractor.count)) topDistractor = o;
    }
    const candidate =
      topDistractor !== null &&
      topDistractor.count >= MIN_DISTRACTOR_STUDENTS &&
      sat > 0 &&
      topDistractor.count / sat >= MIN_DISTRACTOR_SHARE;

    (byObjective[q.objectiveId] ??= []).push({
      questionId: q.id,
      objectiveId: q.objectiveId,
      type: shape.type,
      stem: shape.stem,
      sat,
      unanswered,
      correct,
      other,
      options: shape.options,
      topDistractor,
      candidate,
      pattern: candidate && classBigEnough,
    });
  }

  // Most widespread wrong answer first. Array.prototype.sort is stable, so ties
  // keep the paper's own question order.
  for (const tallies of Object.values(byObjective)) {
    tallies.sort((a, b) => (b.topDistractor?.count ?? 0) - (a.topDistractor?.count ?? 0));
  }

  return { classPapers, classBigEnough, byObjective };
}

/** The questions an AI call is worth making for: patterns only, capped. */
export function flaggedFor(tallies: readonly QuestionTally[]): QuestionTally[] {
  return tallies.filter(q => q.pattern).slice(0, MAX_FLAGGED_PER_OBJECTIVE);
}
