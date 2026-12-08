/**
 * The readiness check: a short multiple-choice paper on a unit's «تعلمت سابقًا»
 * concepts, sent to a class before the lesson so the lesson plan's
 * prior-knowledge review can start with what the class actually missed.
 *
 * Pure: scope, prompt, parsing and the rows to store. The routes are in
 * `routes/readiness.ts`.
 *
 * ## Decisions
 *
 * - **One question per concept, at most five.** A one-question-per-concept
 *   paper makes "missed it" a fact about the concept, not a share of marks,
 *   so the review can say «أخطأ 14 من 22 طالبًا في…» and mean it.
 * - **Tagged with `prior:` objective ids** (`priorObjectiveId`), never one of
 *   the lesson's own objectives: these concepts come from earlier grades, and
 *   reporting "the class is weak on objective X" before X was taught would be
 *   false. `aggregateClass` then ranks the concepts like any objective.
 * - **The model writes the questions, the teacher sends them.** The draft is
 *   returned unsaved; the teacher reads and edits it, and only what they post
 *   to `POST /readiness` is stored. A question whose key the parser cannot
 *   pin to exactly one option is dropped from the draft, never guessed.
 */
import { getBookById, getLessonById, getUnitById } from "@workspace/curriculum";
import {
  getPriorKnowledgeForUnit,
  priorObjectiveId,
  resolvePriorObjective,
} from "@workspace/curriculum/prior-knowledge";

export const READINESS_MAX_CONCEPTS = 5;
export const READINESS_OPTION_COUNT = 4;
const OPTION_IDS = "abcd";
const MAX_TEXT = 500;

export interface ReadinessConcept {
  objectiveId: string;
  text: string;
}

export interface ReadinessScope {
  lessonId: string;
  lessonTitle: string;
  unitId: string;
  bookId: string;
  gradeId: string;
  subjectId: string;
  concepts: ReadinessConcept[];
}

/**
 * The lesson's unit, book and first five prior concepts, or null when the KB
 * lesson id is unknown or its unit prints no «تعلمت سابقًا».
 */
export function readinessScope(lessonId: string): ReadinessScope | null {
  const lesson = getLessonById(lessonId);
  const unit = lesson ? getUnitById(lesson.unitId) : undefined;
  const book = unit ? getBookById(unit.bookId) : undefined;
  if (!lesson || !unit || !book) return null;
  const concepts = getPriorKnowledgeForUnit(unit.id)
    .slice(0, READINESS_MAX_CONCEPTS)
    .map((text, i) => ({ objectiveId: priorObjectiveId(unit.id, i), text }));
  if (concepts.length === 0) return null;
  return {
    lessonId: lesson.id,
    lessonTitle: lesson.titleAr || lesson.title,
    unitId: unit.id,
    bookId: book.id,
    gradeId: book.gradeId,
    subjectId: book.subjectId,
    concepts,
  };
}

export type ReadinessSource = "ai" | "ai_edited" | "teacher";

export interface ReadinessQuestion {
  objectiveId: string;
  stem: string;
  options: string[];
  correctIndex: number;
  /**
   * Who wrote it, as `evaluation_questions.source` records it: the model's
   * draft as sent, the draft after the teacher changed it, or the teacher's own
   * (live AI off). The draft parser sets "ai"; a create request that names none
   * is stored as the teacher's.
   */
  source?: ReadinessSource;
}

export function readinessPrompt(scope: ReadinessScope, language: "ar" | "en"): { system: string; user: string } {
  const list = scope.concepts.map(c => `- ${c.objectiveId}: ${c.text}`).join("\n");
  if (language === "en") {
    return {
      system:
        "You write short readiness checks for school teachers. Return JSON only. " +
        "Each question is multiple choice with exactly 4 options and exactly one correct option. " +
        "Test only the named prior concept, at the level a student is expected to know it before the lesson. " +
        "Never test the new lesson itself.",
      user:
        `Before the lesson "${scope.lessonTitle}", the class should already know:\n${list}\n\n` +
        "Write ONE question for each concept, in the order given.\n" +
        'Return {"questions":[{"objectiveId":"<id from the list>","stem":"...","options":["...","...","...","..."],"correctIndex":0}]}',
    };
  }
  return {
    system:
      "أنت تكتب اختبارات جاهزية قصيرة للمعلمين. أعد JSON فقط. " +
      "كل سؤال اختيار من متعدد بأربعة بدائل بالضبط، وبديل واحد صحيح فقط. " +
      "اختبر المفهوم السابق المذكور وحده، بالمستوى المتوقع من الطالب قبل الدرس، ولا تختبر الدرس الجديد نفسه.",
    user:
      `قبل درس «${scope.lessonTitle}» يُفترض أن يعرف الطلبة:\n${list}\n\n` +
      "اكتب سؤالًا واحدًا لكل مفهوم، بالترتيب نفسه.\n" +
      'أعد {"questions":[{"objectiveId":"<المعرّف من القائمة>","stem":"...","options":["...","...","...","..."],"correctIndex":0}]}',
  };
}

const text = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t && t.length <= MAX_TEXT ? t : null;
};

/** One question, or null if it is not a clean four-option item with one key. */
function readQuestion(raw: unknown, allowed: ReadonlySet<string>): ReadinessQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const q = raw as Record<string, unknown>;
  const objectiveId = typeof q["objectiveId"] === "string" ? q["objectiveId"] : "";
  const stem = text(q["stem"]);
  const options = Array.isArray(q["options"]) ? q["options"].map(text) : [];
  const correctIndex = q["correctIndex"];
  if (!allowed.has(objectiveId) || !stem) return null;
  if (options.length !== READINESS_OPTION_COUNT || options.some(o => o === null)) return null;
  const opts = options as string[];
  // Two identical options make "exactly one correct" untrue.
  if (new Set(opts.map(o => o.toLowerCase())).size !== opts.length) return null;
  if (!Number.isInteger(correctIndex) || (correctIndex as number) < 0 || (correctIndex as number) >= opts.length) {
    return null;
  }
  const source = q["source"];
  return {
    objectiveId,
    stem,
    options: opts,
    correctIndex: correctIndex as number,
    source: source === "ai" || source === "ai_edited" ? source : "teacher",
  };
}

/**
 * The model's reply as questions in the concepts' order, at most one per
 * concept. A malformed item is dropped (its concept then has no question in
 * the draft, and the teacher can write one).
 */
export function parseReadinessDraft(raw: unknown, concepts: readonly ReadinessConcept[]): ReadinessQuestion[] {
  const list = raw && typeof raw === "object" ? (raw as { questions?: unknown }).questions : undefined;
  if (!Array.isArray(list)) return [];
  const allowed = new Set(concepts.map(c => c.objectiveId));
  const byConcept = new Map<string, ReadinessQuestion>();
  for (const item of list) {
    const q = readQuestion(item, allowed);
    if (q && !byConcept.has(q.objectiveId)) byConcept.set(q.objectiveId, { ...q, source: "ai" });
  }
  return concepts.flatMap(c => byConcept.get(c.objectiveId) ?? []);
}

export type ReadinessCreate = {
  lessonId: string;
  classGroupId: string;
  title: string;
  language: "ar" | "en";
  questions: ReadinessQuestion[];
};

/**
 * The teacher's edited paper. Every question must name one of THIS lesson's
 * unit's concepts (checked against the curriculum, not the client's word), and
 * no concept twice.
 */
export function parseReadinessCreate(
  body: unknown,
): { ok: true; value: ReadinessCreate; scope: ReadinessScope } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Body must be an object" };
  const b = body as Record<string, unknown>;
  const lessonId = typeof b["lessonId"] === "string" ? b["lessonId"] : "";
  const classGroupId = typeof b["classGroupId"] === "string" ? b["classGroupId"] : "";
  const language = b["language"] === "en" ? "en" : "ar";
  const scope = lessonId ? readinessScope(lessonId) : null;
  if (!scope) return { ok: false, error: "This lesson has no prior-knowledge list" };
  if (!classGroupId) return { ok: false, error: "classGroupId is required" };
  const raw = Array.isArray(b["questions"]) ? b["questions"] : null;
  if (!raw || raw.length === 0 || raw.length > READINESS_MAX_CONCEPTS) {
    return { ok: false, error: `Send 1 to ${READINESS_MAX_CONCEPTS} questions` };
  }
  const allowed = new Set(scope.concepts.map(c => c.objectiveId));
  const questions: ReadinessQuestion[] = [];
  for (const [i, item] of raw.entries()) {
    const q = readQuestion(item, allowed);
    if (!q) return { ok: false, error: `Question ${i + 1} needs a stem, 4 different options and one correct option` };
    if (questions.some(x => x.objectiveId === q.objectiveId)) {
      return { ok: false, error: `Question ${i + 1} repeats a concept` };
    }
    questions.push(q);
  }
  // An English lesson's paper is in English whatever the UI language (the route
  // stores `language: "en"` for it), so its title is too.
  const titleLang = scope.subjectId === "english" ? "en" : language;
  const title =
    text(b["title"]) ??
    (titleLang === "en" ? `Readiness check: ${scope.lessonTitle}` : `اختبار جاهزية: ${scope.lessonTitle}`);
  return { ok: true, value: { lessonId, classGroupId, title, language, questions }, scope };
}

/** The `evaluation_questions` fields a readiness question is stored as. */
export function readinessQuestionRow(q: ReadinessQuestion): {
  type: "multiple_choice";
  body: { stem: string; options: { id: string; text: string }[] };
  expectedAnswer: { optionIds: string[] };
} {
  return {
    type: "multiple_choice",
    body: { stem: q.stem, options: q.options.map((t, j) => ({ id: OPTION_IDS[j]!, text: t })) },
    expectedAnswer: { optionIds: [OPTION_IDS[q.correctIndex]!] },
  };
}

export interface ReadinessConceptResult {
  objectiveId: string;
  text: string;
  /** Students who got the concept's question wrong. */
  missed: number;
  /** Students whose marked paper had the question. */
  answered: number;
}

/**
 * Per-concept results from `aggregateClass` rows, most-missed first. With one
 * question per concept a student is either below the gap line on it or not,
 * so `studentsBelowGap` is exactly "got it wrong".
 */
export function readinessResults(
  objectiveScores: readonly { objectiveId: string; studentsBelowGap: number; studentCount: number }[],
  /**
   * The concept texts the paper was sent with (`generationParams.readiness.concepts`).
   * They win over today's curriculum: a `prior:` id names a POSITION in the book's
   * list, so an edit to the data would otherwise file stored results under
   * another concept. Papers stored before the texts were kept fall back to the
   * curriculum lookup.
   */
  storedConcepts: readonly unknown[] = [],
): ReadinessConceptResult[] {
  const stored = new Map<string, string>();
  for (const c of storedConcepts) {
    const o = c as { objectiveId?: unknown; text?: unknown } | null;
    if (o && typeof o.objectiveId === "string" && typeof o.text === "string" && o.text.trim()) {
      stored.set(o.objectiveId, o.text);
    }
  }
  return objectiveScores
    .flatMap(o => {
      const text = stored.get(o.objectiveId) ?? resolvePriorObjective(o.objectiveId)?.text;
      return text
        ? [{ objectiveId: o.objectiveId, text, missed: o.studentsBelowGap, answered: o.studentCount }]
        : [];
    })
    .sort((a, b) => b.missed / Math.max(1, b.answered) - a.missed / Math.max(1, a.answered));
}
