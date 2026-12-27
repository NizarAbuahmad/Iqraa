/**
 * Deterministic evaluation generator — the DEMO_MODE path.
 *
 * What it will and will not do is the whole design. It builds questions from
 * real curriculum data: the objective's own wording supplies the subject, the
 * lesson's vocabulary supplies the key concepts a grader checks meaning
 * against. It does **not** invent subject content, which rules out four of the
 * eight types: multiple choice needs plausible distractors, true/false needs a
 * statement that is definitely true or false, matching needs real pairs, and
 * fill-in-the-blank needs a fact with a known missing word. Producing those
 * from a lesson title means writing plausible-looking questions that may not be
 * on the syllabus and may not have correct keys.
 *
 * The app already takes this line elsewhere — the quick-check generator falls
 * back to open questions "with no fabricated options" for non-maths topics, and
 * there is a test holding it there. This does the same, and reports the types
 * it declined so the teacher sees a shortfall rather than silently getting a
 * different evaluation than they asked for.
 *
 * Cognitive level comes from the *question*, not the objective. No objective in
 * the corpus is Remember and only 9 of 118 are Analyze or above, so inheriting
 * would make a four-competency breakdown impossible. Asking a recall question
 * about an Apply-level objective is ordinary practice and is what makes the
 * spread achievable.
 */
import {
  getLessonById,
  getObjectivesForLesson,
  itemsForUnit,
  usePolicy,
  type BankUsePolicy,
  type CurriculumObjective,
  type CurriculumSource,
  type SourceKind,
} from "@workspace/curriculum";
import {
  type BookItem,
  type BookItemKind,
  bookCitation,
  bookStatusLabel,
  displayMath,
  takeBookItem,
} from "@workspace/curriculum/bookItems";
import type { Difficulty, QuestionType } from "@workspace/db";
import {
  allocateQuestions,
  bookItemSlot,
  COMPETENCY_KEYS,
  MARKS_BY_COMPETENCY,
  type CompetencyKey,
} from "./competency.ts";
import type { AnswerKeyCheck } from "@workspace/math-verify";
import {
  takeConcreteChem,
  takeConcreteMath,
  takeElementaryMath,
  takeG10LessonMath,
  type DiffTier,
  type PracticeLesson,
} from "@workspace/math-practice";
import { mockableTypes, QUESTION_TYPES } from "./questionTypes.ts";
import { shuffleChoices } from "./choiceOrder.ts";
import { arDigits } from "./arabicNotes.ts";
import { typeListAr } from "./generationNotes.ts";
// A runtime import, not a cycle: validator.ts takes `GeneratedQuestion` from
// this file with `import type`, which is erased.
import { DUPLICATE_THRESHOLD, promptOf, stemSimilarity } from "./validator.ts";

export interface GeneratedQuestion {
  type: QuestionType;
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
  rubric: Record<string, unknown> | null;
  objectiveId: string;
  competencyKey: CompetencyKey;
  difficulty: Difficulty;
  marks: number;
  skill: string | null;
  gradingMode: string;
  /**
   * The latin, machine-checkable restatement of this question's key, when the
   * generator could supply one. Never produced here — the templates below
   * restate an objective in prose and have no symbolic answer to check — but
   * carried on the shared type because the LLM path fills it in and both paths
   * flow through the same verification pass.
   */
  check?: AnswerKeyCheck | null;
  aiMetadata: Record<string, unknown>;
}

export interface GenerationRequest {
  objectives: CurriculumObjective[];
  assessmentTypes: QuestionType[];
  count: number;
  difficulty: Difficulty;
  /**
   * Seeds the variation below. Omitted, one is drawn at random — two
   * generations of the same request then produce different papers, which is
   * what a teacher regenerating actually wants. The seed used is reported in
   * the result so `generationParams` can make the paper reproducible.
   */
  seed?: number;
  /**
   * The evaluation's subject. Only `"mathematics"` unlocks the concrete bank
   * below, because that is the only subject it holds items for — and a bank
   * item is the one way this generator can produce a question whose answer it
   * actually knows.
   */
  subjectId?: string;
  /**
   * The evaluation's grade ("grade-1".."grade-12"). A Grade 1–6 maths paper
   * draws generated arithmetic sized to the grade; the concrete bank is
   * Grade 10 and used to hand a Grade 2 class «x² = 49».
   */
  gradeId?: string;
}

export interface GenerationResult {
  questions: GeneratedQuestion[];
  /** The seed the variation ran on — store it to make the paper reproducible.
   *  Absent on the LLM path, whose variation is the model's own. */
  seed?: number;
  /** Requested types this generator will not fabricate. */
  unavailableTypes: QuestionType[];
  /** Set when fewer questions were produced than asked for. */
  shortfall: number;
  notes: string[];
  /** The same notes in Arabic, one for one and in the same order. */
  notesAr: string[];
  /**
   * What the knowledge bank holds for these objectives' units.
   *
   * A refusal on its own is a dead end: the teacher asked for multiple choice,
   * got told no, and is no closer to an exam. There are real question banks,
   * past papers and answer keys on file for most of these units, so the
   * refusal can end with where to look instead. It is not yet retrieval —
   * nothing has been extracted from those documents — and this is deliberately
   * shaped like the answer retrieval will give, so the seam is already here.
   */
  bankContext: BankContext;
}

/** Bank material scoped to the units the requested objectives belong to. */
export interface BankContext {
  /** Counts by kind, over the units in scope. */
  byKind: Partial<Record<SourceKind, number>>;
  /**
   * The documents most likely to supply the types this generator declined:
   * question banks first, then past papers, then answer keys.
   */
  suggested: Array<{
    id: string;
    title: string;
    kind: SourceKind;
    authorAr: string | null;
    // The union, not a copy of its members: spelling them out here meant this
    // file silently claimed to know every policy the bank would ever have, and
    // adding one broke it here rather than where the decision was made.
    usePolicy: BankUsePolicy;
  }>;
  total: number;
  /**
   * How many of those documents nothing has been extracted from. Reported
   * because it is the whole distance between this and real retrieval — a
   * caller must not read `total` as "items we could serve".
   */
  pending: number;
  /** How many may not be reproduced. Counted, not estimated. */
  referenceOnly: number;
}

/** Kinds that could supply a real item, in the order worth reaching for. */
const ITEM_SOURCE_KINDS: readonly SourceKind[] = ["question-bank", "exam", "answer-key"];

/** English words for the note. The `kind` slugs are identifiers, not prose. */
const KIND_WORDS: Record<string, [one: string, many: string]> = {
  "question-bank": ["question bank", "question banks"],
  exam: ["past paper", "past papers"],
  "answer-key": ["answer key", "answer keys"],
};

/**
 * Summarise the bank for a set of objectives.
 *
 * Scoped by unit, because that is the granularity the bank is anchored at —
 * `objectiveIds` is empty on every document, and inventing an objective-level
 * claim from a unit tag is the mistake the manifest's own comments warn about.
 */
export function bankContextFor(objectives: readonly CurriculumObjective[]): BankContext {
  const byId = new Map<string, CurriculumSource>();
  for (const unitId of new Set(objectives.map(o => o.unitId))) {
    for (const item of itemsForUnit(unitId)) byId.set(item.id, item);
  }
  const items = [...byId.values()];

  const byKind: Partial<Record<SourceKind, number>> = {};
  for (const item of items) byKind[item.kind] = (byKind[item.kind] ?? 0) + 1;

  const suggested = items
    .filter(i => ITEM_SOURCE_KINDS.includes(i.kind))
    .sort((a, b) => ITEM_SOURCE_KINDS.indexOf(a.kind) - ITEM_SOURCE_KINDS.indexOf(b.kind)
      || a.title.localeCompare(b.title, "ar"))
    .slice(0, 5)
    .map(i => ({
      id: i.id,
      title: i.title,
      kind: i.kind,
      authorAr: i.authorAr,
      usePolicy: usePolicy(i),
    }));

  return {
    byKind,
    suggested,
    total: items.length,
    pending: items.filter(i => i.status === "pending").length,
    referenceOnly: items.filter(i => usePolicy(i) === "reference-only").length,
  };
}

/**
 * One sentence naming what exists, for the notes a teacher reads.
 *
 * Says the count rather than "most": the ratio of reference-only material
 * varies by unit, and a sentence that guesses at it is the kind of almost-true
 * claim this codebase has been bitten by.
 */
function bankNote(ctx: BankContext): string | null {
  if (!ctx.suggested.length) return null;
  const counts = ITEM_SOURCE_KINDS
    .map(k => {
      const n = ctx.byKind[k];
      if (!n) return null;
      const [one, many] = KIND_WORDS[k]!;
      return `${n} ${n === 1 ? one : many}`;
    })
    .filter(Boolean)
    .join(", ");
  const caveat = ctx.referenceOnly > 0
    ? ` ${ctx.referenceOnly} of the ${ctx.total} documents for these units are a named `
      + `teacher's own work and must not be reproduced verbatim.`
    : "";
  return `The library holds ${counts} for these units — real items to draw on, `
    + `but nothing has been extracted from them yet.${caveat}`;
}

/** `bankNote` in Arabic, from the same context so the two always say the same thing. */
const KIND_WORDS_AR: Record<string, string> = {
  "question-bank": "بنك أسئلة",
  exam: "امتحان سابق",
  "answer-key": "مفتاح إجابة",
};
function bankNoteAr(ctx: BankContext): string | null {
  if (!ctx.suggested.length) return null;
  const counts = ITEM_SOURCE_KINDS
    .map(k => {
      const n = ctx.byKind[k];
      return n ? `${KIND_WORDS_AR[k]} (${arDigits(n)})` : null;
    })
    .filter(Boolean)
    .join("، ");
  const caveat = ctx.referenceOnly > 0
    ? ` ومن وثائق هذه الوحدات (${arDigits(ctx.total)}) ما عدده ${arDigits(ctx.referenceOnly)} من عمل معلم بعينه، فلا يجوز نسخه حرفيًا.`
    : "";
  return `في المكتبة لهذه الوحدات: ${counts}؛ ففيها أسئلة حقيقية يمكن الرجوع إليها، `
    + `لكن لم يُستخرج منها شيء بعد.${caveat}`;
}

/**
 * Deterministic PRNG (mulberry32). `Math.random` cannot be seeded, and an
 * unseedable generator would make "reproduce the paper a teacher reported"
 * impossible — the seed goes into `generationParams` for exactly that.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface StemVariant {
  stem: (topic: string) => string;
  modelAnswer: (topic: string) => string;
}

/**
 * Arabic stems by cognitive demand — the verb sets the level, as in the
 * corpus. Several phrasings per level, because a generator that words every
 * regeneration identically reads as broken to the teacher pressing the
 * button. Each stem is paired with the model answer that matches *its* ask;
 * mixing them independently would grade a summary against a definition.
 * All phrasings still only restate the objective — nothing here invents
 * subject content, which is this generator's whole contract.
 */
const STEM_VARIANTS: Record<CompetencyKey, StemVariant[]> = {
  knowledge: [
    {
      stem: t => `اذكر المفاهيم والمصطلحات الأساسية المتعلقة بـ: ${t}`,
      modelAnswer: t => `تشمل الإجابة الكاملة تسمية المفاهيم والمصطلحات الواردة في: ${t}`,
    },
    {
      stem: t => `عدّد أهم المصطلحات الواردة في: ${t}، وعرّف كلًّا منها بإيجاز.`,
      modelAnswer: t =>
        `تشمل الإجابة الكاملة تعداد مصطلحات: ${t}، مع تعريف موجز صحيح لكلٍّ منها.`,
    },
    {
      stem: t => `ما المفاهيم الأساسية التي يقوم عليها: ${t}؟ اذكرها.`,
      modelAnswer: t => `تشمل الإجابة الكاملة ذكر المفاهيم التي يقوم عليها: ${t}`,
    },
  ],
  understanding: [
    {
      stem: t => `اشرح بأسلوبك الخاص ما المقصود بـ: ${t}`,
      modelAnswer: t => `تشمل الإجابة الكاملة شرحًا بلغة الطالب لمعنى: ${t}`,
    },
    {
      stem: t => `وضّح بكلماتك معنى: ${t}، مع مثال يبيّن فهمك.`,
      modelAnswer: t =>
        `تشمل الإجابة الكاملة توضيحًا بلغة الطالب لمعنى: ${t}، مع مثال مناسب.`,
    },
    {
      stem: t => `لخّص الفكرة الرئيسة في: ${t} كما لو كنت تشرحها لزميل لك.`,
      modelAnswer: t => `تشمل الإجابة الكاملة تلخيصًا سليمًا بلغة الطالب للفكرة الرئيسة في: ${t}`,
    },
  ],
  application: [
    {
      stem: t => `طبّق ما تعلّمته: اعرض خطوات ${t}، مستعينًا بمثال من عندك.`,
      modelAnswer: t => `تشمل الإجابة الكاملة خطوات مرتّبة لتنفيذ: ${t}، مع مثال صحيح.`,
    },
    {
      stem: t => `نفّذ خطوات ${t} على مثال من اختيارك، مبيّنًا كل خطوة بوضوح.`,
      modelAnswer: t =>
        `تشمل الإجابة الكاملة تنفيذًا مرتّبًا لخطوات: ${t} على مثال صحيح من اختيار الطالب.`,
    },
    {
      stem: t => `استعمل ما تعلّمته في ${t} لحل مثال تكتبه بنفسك، مع إظهار الحل كاملًا.`,
      modelAnswer: t =>
        `تشمل الإجابة الكاملة مثالًا من إنشاء الطالب وحلًّا كاملًا صحيحًا يستعمل: ${t}`,
    },
  ],
  critical_thinking: [
    {
      stem: t => `حلّل الآتي: ${t}. بيّن متى يصلح هذا الأسلوب ومتى لا يصلح، مع تعليل إجابتك.`,
      modelAnswer: t => `تشمل الإجابة الكاملة تحليل: ${t}، مع تعليل واضح لحدود استعماله.`,
    },
    {
      stem: t => `قارن بين حالات يصلح فيها ${t} وحالات لا يصلح فيها، مع تعليل حكمك.`,
      modelAnswer: t =>
        `تشمل الإجابة الكاملة موازنة معلَّلة بين حالات صلاحية: ${t} وحدوده.`,
    },
    {
      stem: t => `ما نقاط القوة وما حدود الأسلوب المتّبع في: ${t}؟ علّل إجابتك.`,
      modelAnswer: t =>
        `تشمل الإجابة الكاملة بيان نقاط قوة: ${t} وحدوده، مع تعليل سليم.`,
    },
  ],
};

const DIFFICULTY_RUBRIC_AR: Record<CompetencyKey, string> = {
  knowledge: "ذكر المفاهيم الصحيحة",
  understanding: "وضوح الشرح ودقّته",
  application: "صحة الخطوات وسلامة المثال",
  critical_thinking: "عمق التحليل وقوة التعليل",
};

/**
 * The printed mark scheme for one open-response question.
 *
 * Nothing grades against these bands — a teacher reads them while marking by
 * hand — so a wrong band is quieter than a wrong grader and no less costly:
 * it moves real marks, and nothing on screen contradicts it.
 *
 * The partial band therefore only exists where a mark strictly between 0 and
 * full can be awarded. `knowledge` questions are worth 1 (MARKS_BY_COMPETENCY),
 * and the old `Math.max(1, Math.round(marks / 2))` floor made their
 * "partially correct" band worth **the full mark** — a rubric instructing a
 * teacher to award everything for an answer that same rubric calls incomplete.
 * The floor was there to avoid a partial band worth 0, identical to the
 * "incorrect" band; the honest answer to that is no partial band at all.
 */
function buildRubric(competency: CompetencyKey, marks: number): Record<string, unknown> {
  const full = marks;
  const partial = Math.round(marks / 2);
  const partialIsReal = partial > 0 && partial < full;
  return {
    criteria: [
      {
        id: "c1",
        label_ar: DIFFICULTY_RUBRIC_AR[competency],
        marks: full,
        levels: [
          { marks: full, descriptor_ar: "إجابة كاملة وصحيحة" },
          ...(partialIsReal
            ? [{ marks: partial, descriptor_ar: "إجابة صحيحة جزئيًا تنقصها بعض العناصر" }]
            : []),
          { marks: 0, descriptor_ar: "إجابة غير صحيحة أو غير متصلة بالسؤال" },
        ],
      },
    ],
  };
}

/**
 * Key concepts an AI grader checks meaning against. Drawn from the lesson's own
 * vocabulary — real curriculum data — plus the objective's substantive words.
 * Grading against invented concepts would be worse than grading against none.
 */
function keyConceptsFor(objective: CurriculumObjective): string[] {
  const lesson = getLessonById(objective.lessonId);
  const vocabulary = (lesson?.keywordsAr?.length ? lesson.keywordsAr : lesson?.keywords) ?? [];
  const fromObjective = (objective.descriptionAr || objective.description)
    .split(/[\s،,.:]+/)
    .filter(w => w.length > 3)
    .slice(0, 6);
  return [...new Set([...vocabulary.slice(0, 6), ...fromObjective])].slice(0, 8);
}

/**
 * The chemistry bank's view of an objective's lesson: its title, key words and
 * every objective's wording, so the bank picks its topic family from the lesson
 * as a whole. Picked from one objective's wording, 24 of the 77 chemistry
 * objectives named no family and fell to the catch-all (mixtures, density,
 * states of matter), and a paper on Bohr's model got 9 of 14 questions from it;
 * over the whole lesson none does (measured 2026-12-18). The draw also passes
 * `allowRepeat: false`, so a spent family hands the slot back to the templates
 * rather than to the catch-all or to any unused item in the bank.
 */
function chemLessonOf(objective: CurriculumObjective): PracticeLesson {
  const lesson = getLessonById(objective.lessonId);
  const siblings = getObjectivesForLesson(objective.lessonId);
  return {
    id: objective.lessonId,
    titleAr: lesson?.titleAr ?? objective.lessonTitleAr ?? "",
    titleEn: "",
    objectives: (siblings.length ? siblings : [objective]).map(o => o.descriptionAr || o.description),
    keyConceptsAr: lesson?.keywordsAr ?? [],
    keyConceptsEn: [],
  };
}

/** What a bank item asks: one step with one right option. */
type BankDemand = "knowledge" | "application";
const BANK_DEMANDS: ReadonlySet<CompetencyKey> = new Set<CompetencyKey>(["knowledge", "application"]);
type BankMcq = { body: Record<string, unknown>; expectedAnswer: Record<string, unknown>; objectiveId: string };

/**
 * The competency a bank item demands, read from the item itself rather than the
 * slot it fills: a calculation (a digit in the stem or an option) is
 * application, anything else is recall, knowledge. Coarse on purpose — a bank
 * item has one right option and is never analysis — but it is the item's own,
 * where the slot's label put «ما حالات المادة الثلاث؟» at critical thinking
 * for 4 marks and a law-of-sines calculation at knowledge for 1.
 */
export function bankDemand(mcq: { body: Record<string, unknown> }): BankDemand {
  const options = Array.isArray(mcq.body["options"]) ? (mcq.body["options"] as Array<{ text?: unknown }>) : [];
  const text = [String(mcq.body["stem"] ?? ""), ...options.map(o => String(o?.text ?? ""))].join(" ");
  return /[0-9\u0660-\u0669]/.test(text) ? "application" : "knowledge";
}

/** Difficulty as the practice bank tiers it. */
const BANK_TIER: Record<Difficulty, DiffTier> = {
  basic: "easy",
  standard: "medium",
  advanced: "hard",
};

/**
 * A multiple-choice question drawn from a concrete bank.
 *
 * This is the only route by which this generator produces a self-marking
 * question, and it works for exactly one reason: the bank's items are built so
 * the answer is known by construction, with real misconception distractors
 * rather than invented ones. Everything else here restates an objective in
 * prose and leaves the marking to a teacher.
 *
 * Returns null rather than guessing whenever the item does not map cleanly —
 * too few options, or an answer that is not among them. A wrong `optionIds`
 * here would not look like a bug; it would silently mark a correct student
 * answer wrong, automatically, for the whole class.
 */
function bankMultipleChoice(
  objective: CurriculumObjective,
  difficulty: Difficulty,
  marks: number,
  session: Set<string>,
  // Optional for the same reason it is on the request: an evaluation created
  // before subjects were recorded has none, and that falls to the maths bank
  // exactly as it did before chemistry existed.
  subjectId: string | undefined,
  gradeId: string | undefined,
): { body: Record<string, unknown>; expectedAnswer: Record<string, unknown> } | null {
  const topic = objective.descriptionAr || objective.description;
  // Which bank is decided by the evaluation's own subject, never by the
  // objective text: a chemistry objective mentioning «المعادلة الكيميائية»
  // would otherwise reach the maths bank's family detection and come back
  // with a quadratic.
  const primary = Number(gradeId?.match(/^grade-(\d+)$/)?.[1]);
  // A thin Grade 10 lesson is served by its own generator ahead of the family
  // it shares (`G10_LESSON_FIRST` in lib/math-practice), found by the lesson's
  // title: `topic` is the objective's wording, which no generator matches.
  const own = subjectId !== "chemistry" && primary === 10
    ? takeG10LessonMath("multiple_choice", objective.lessonTitleAr ?? "", null, BANK_TIER[difficulty], "ar", marks, session)
    : null;
  const banked = own ?? (subjectId !== "chemistry" && primary >= 1 && primary <= 9
    ? takeElementaryMath("multiple_choice", topic, null, primary, BANK_TIER[difficulty], "ar", marks, session)
    : subjectId === "chemistry"
      ? takeConcreteChem("multiple_choice", "", chemLessonOf(objective), BANK_TIER[difficulty], "ar", marks, session, false)
      : takeConcreteMath("multiple_choice", topic, null, BANK_TIER[difficulty], "ar", marks, session));
  // Grade 10: a lesson none of the banked families is about may still have a generator
  const item = banked ?? (subjectId !== "chemistry" && primary === 10
    ? takeElementaryMath("multiple_choice", topic, null, 10, BANK_TIER[difficulty], "ar", marks, session)
    : null);
  if (!item?.options || item.options.length < 3) return null;

  const texts = item.options.map(o => o.trim()).filter(Boolean);
  if (texts.length !== item.options.length) return null;
  if (new Set(texts).size !== texts.length) return null;

  const correctIndex = texts.indexOf(item.answer.trim());
  if (correctIndex < 0) return null;

  const options = texts.map((text, i) => ({ id: `o${i}`, text }));
  return {
    body: { stem: item.text, multiSelect: false, options },
    expectedAnswer: { optionIds: [options[correctIndex]!.id] },
  };
}

/**
 * A real question from the NCCD books, for the objective's own lesson.
 *
 * Joined by `objective.lessonId`, never by title. Unit-test multiple choice
 * self-marks; an exercise or a unit-test open question becomes a short answer
 * the teacher marks against the key. None carries a `check`: only `verified`
 * items may reach the verification pass, and a `computed` key proves nothing about whether the
 * stem was read correctly — so it must not earn the «تم التحقق» badge.
 *
 * Returns null whenever the lesson has no item of a requested shape, so the
 * caller falls through to the generated bank exactly as it did before.
 */
export function bookQuestion(args: {
  objective: CurriculumObjective;
  difficulty: Difficulty;
  /**
   * Competency and marks for the item that was actually drawn. A function of
   * the kind because the kind is only known once an item is taken: the mock
   * path fixes both by slot, the live path by kind (see `bookQuestions.ts`).
   */
  slot: (kind: BookItemKind) => { competency: CompetencyKey; marks: number };
  wantChoice: boolean;
  wantShort: boolean;
  session: Set<string>;
  rng: () => number;
  /**
   * Questions already accepted for this paper. A book item the validator would
   * reject as a near-duplicate of one of these is skipped here instead, so the
   * paper is not shortened by a rejection. (Until 2026-10-15 the similarity
   * dropped every number, so two different systems scored ~1.00 and this was
   * the only thing keeping the second one off the paper with a false reason.)
   */
  accepted: readonly GeneratedQuestion[];
  /**
   * Draw from this list instead of the lesson's served items — for callers (and
   * tests) that hold their own. Absent means the lesson's items, as always.
   */
  pool?: readonly BookItem[];
}): GeneratedQuestion | null {
  const { objective, difficulty, session, rng, accepted, pool } = args;
  const lessonId = objective.lessonId;
  if (!lessonId) return null;
  const tier = BANK_TIER[difficulty];
  // Each pass spends one item, so this is bounded by the lesson's pool.
  for (;;) {
    // A short answer is wanted: an exercise and a unit-test open question both
    // answer that, so they are drawn from their union (one `rng()` call either
    // way, so a pool holding only exercises draws what it always drew).
    const item =
      (args.wantChoice && takeBookItem({ lessonId, kind: "unit-test-mcq", tier, session, rng, ...(pool ? { pool } : {}) })) ||
      (args.wantShort && takeBookItem({ lessonId, kind: ["exercise", "unit-test"], tier, session, rng, ...(pool ? { pool } : {}) })) ||
      null;
    if (!item) return null;
    const { competency, marks } = args.slot(item.kind);
    const built = buildBookQuestion(item, objective, competency, difficulty, marks);
    // A malformed item is spent and the slot falls through, as before.
    if (!built) return null;
    // The validator's own measure and threshold, imported rather than copied.
    const prompt = promptOf(built);
    const clash = accepted.some(a => stemSimilarity(promptOf(a), prompt) > DUPLICATE_THRESHOLD);
    if (!clash) return built;
  }
}

/**
 * Unit-test multiple choice becomes a self-marking choice question; `exercise`
 * and `unit-test` (an open question from the same test) become a short answer.
 */
function buildBookQuestion(
  item: BookItem,
  objective: CurriculumObjective,
  competency: CompetencyKey,
  difficulty: Difficulty,
  marks: number,
): GeneratedQuestion | null {
  // Stored Latin, shown converted (x² / −): see displayMath. The instruction
  // too — one of them carries maths («أجد قيمة f′(-1)»).
  const prompt = displayMath(`${item.instruction}\n${item.stem}`);
  const common = {
    objectiveId: objective.id,
    competencyKey: competency,
    difficulty,
    marks,
    skill: objective.skills?.[0] ?? null,
    check: null,
    aiMetadata: {
      generator: "book",
      note: `from the NCCD ${bookCitation(item, "en")}; not model-authored`,
      bookItemId: item.id,
      bookStatus: item.status,
      bookCitationAr: bookCitation(item, "ar"),
      bookCitationEn: bookCitation(item, "en"),
      bookLabelAr: bookStatusLabel(item, "ar"),
      bookLabelEn: bookStatusLabel(item, "en"),
      objectiveBloomsSource: objective.bloomsSource,
    },
  };

  // A graph question's drawing (the book item's own `visual`, written only where the question
  // fixes the curve). The student view gates it again (`studentVisual`), as for a model's.
  const visual = item.visual ? { visual: item.visual } : {};

  if (item.kind === "unit-test-mcq") {
    // Find the key among the RAW strings, then convert for display: matching
    // the converted text against the raw answer would never find it.
    const raw = item.options ?? [];
    const correct = raw.findIndex(o => o === item.computedAnswer);
    const options = raw.map((text, i) => ({ id: `o${i}`, text: displayMath(text) }));
    // An answer not among the options would mark a correct student wrong, for
    // the whole class, with nothing to show why. Spend the item and fall through.
    if (options.length < 3 || correct < 0) return null;
    return {
      ...common,
      type: "multiple_choice",
      body: { stem: prompt, multiSelect: false, options, ...visual },
      expectedAnswer: { optionIds: [options[correct]!.id] },
      rubric: null,
      gradingMode: QUESTION_TYPES["multiple_choice"].defaultGradingMode,
    };
  }
  return {
    ...common,
    type: "short_answer",
    body: { prompt, ...visual },
    expectedAnswer: {
      modelAnswer: displayMath(item.computedAnswer),
      keyConcepts: [displayMath(item.computedAnswer)],
    },
    rubric: buildRubric(competency, marks),
    gradingMode: QUESTION_TYPES["short_answer"].defaultGradingMode,
  };
}

/**
 * The objective's wording as a template sentence takes it. Objectives end with a
 * full stop (a few with a question mark), and the templates add their own
 * punctuation after the topic, so stems printed «…وكيفية تشكلها.؟ اذكرها.» and
 * «…بالصيغ الكيميائية.، مع مثال».
 */
function stemTopic(objective: CurriculumObjective): string {
  return (objective.descriptionAr || objective.description).trim().replace(/[\s.،,؛;:?؟!]+$/u, "");
}

/**
 * Open-response type best suited to a competency. Recall and comprehension fit
 * a short answer; application and analysis need room to show working.
 */
function pickType(
  competency: CompetencyKey,
  available: QuestionType[],
): QuestionType | null {
  const preference: Record<CompetencyKey, QuestionType[]> = {
    knowledge: ["short_answer", "open_ended", "problem_solving", "practical_task"],
    understanding: ["short_answer", "open_ended", "problem_solving", "practical_task"],
    application: ["problem_solving", "open_ended", "short_answer", "practical_task"],
    critical_thinking: ["open_ended", "problem_solving", "short_answer", "practical_task"],
  };
  return preference[competency].find(t => available.includes(t)) ?? null;
}

export function generateMockEvaluation(req: GenerationRequest): GenerationResult {
  const notes: string[] = [];
  const notesAr: string[] = [];
  const seed = req.seed ?? Math.floor(Math.random() * 0xffffffff);
  const rng = mulberry32(seed);
  /*
    Maths and chemistry unlock multiple choice. `mockable: false` on that type
    is the right default — distractors cannot be invented from an objective's
    title — but it stops being true when there is a bank of items whose answers
    are known by construction, which is exactly what these banks are.
    Bank-backed types are added here rather than by flipping the flag, because
    the flag describes the general case and this is the exception to it.

    This is what makes a self-marking evaluation possible with live AI off. For
    every other subject the banks hold nothing, so nothing changes.
  */
  const bankBacked: QuestionType[] =
    req.subjectId === "mathematics" || req.subjectId === "chemistry"
      ? ["multiple_choice"]
      : [];
  // Per-request, never the bank module's own set — see takeConcreteMath.
  const bankSession = new Set<string>();

  const available = [
    ...mockableTypes(req.assessmentTypes),
    ...req.assessmentTypes.filter(t => bankBacked.includes(t)),
  ];
  const unavailableTypes = req.assessmentTypes.filter(t => !available.includes(t));

  if (req.objectives.length === 0) {
    return {
      questions: [],
      seed,
      unavailableTypes,
      shortfall: req.count,
      notes: ["No learning objectives were provided, so nothing could be generated."],
      notesAr: ["لم تُختر أي نتاجات تعلّم، فلم يُكتب أي سؤال."],
      // No objectives means no units, so nothing to scope the bank by. An
      // empty context, not the whole bank.
      bankContext: bankContextFor([]),
    };
  }

  const bankContext = bankContextFor(req.objectives);

  if (available.length === 0) {
    const pointer = bankNote(bankContext);
    const pointerAr = bankNoteAr(bankContext);
    return {
      questions: [],
      seed,
      unavailableTypes,
      shortfall: req.count,
      notes: [
        "None of the requested question types can be produced without inventing " +
          "subject content. Add an open-response type, write these questions by " +
          "hand, or switch the generator to a real model.",
        ...(pointer ? [pointer] : []),
      ],
      notesAr: [
        "لا يمكن كتابة أيٍّ من أنواع الأسئلة المطلوبة دون اختلاق محتوى علمي. "
          + "أضف نوعًا من الأسئلة ذات الإجابة المفتوحة، أو اكتب هذه الأسئلة بيدك، أو شغّل التوليد بالذكاء الاصطناعي.",
        ...(pointerAr ? [pointerAr] : []),
      ],
      bankContext,
    };
  }

  if (unavailableTypes.length > 0) {
    notes.push(
      `Skipped ${unavailableTypes.join(", ")}: these need distractors or factual ` +
        `statements that cannot be derived from the curriculum text alone.`,
    );
    notesAr.push(
      `لم تُكتب أسئلة ${typeListAr(unavailableTypes)}: فهي تحتاج إلى بدائل خاطئة مقنعة أو عبارات علمية `
        + "لا يمكن استخراجها من نص المنهاج وحده.",
    );
    const pointer = bankNote(bankContext);
    if (pointer) notes.push(pointer);
    const pointerAr = bankNoteAr(bankContext);
    if (pointerAr) notesAr.push(pointerAr);
  }

  const allocation = allocateQuestions(req.count, req.difficulty);
  const questions: GeneratedQuestion[] = [];

  // Round-robin the objectives so every one a teacher chose is actually
  // covered. Filling questions objective-by-objective would spend the whole
  // budget on the first one when the count is small. The order is shuffled
  // per generation (Fisher–Yates on the seeded rng): coverage is unchanged —
  // a full cycle still visits every objective — but which objective lands in
  // which competency slot differs between papers.
  const objectives = [...req.objectives];
  for (let i = objectives.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [objectives[i], objectives[j]] = [objectives[j]!, objectives[i]!];
  }

  let objectiveCursor = 0;
  // Which objectives already have a template question at each competency. The
  // phrasings of one competency are one ask in different verbs — «اذكر
  // المفاهيم…» and «ما المفاهيم… اذكرها» — so a second template question on the
  // same objective at the same level is the same question again, however it is
  // worded. A paper asking for more than the objectives can supply used to fill
  // the gap with exactly that: a 20-question paper on a one-objective lesson
  // restated it in every phrasing there is (found 2026-10-15).
  const templated = new Map<CompetencyKey, Set<string>>(COMPETENCY_KEYS.map(c => [c, new Set<string>()]));
  let restatementsSkipped = 0;
  const mcqAvailable = available.includes("multiple_choice");
  // Real book items fill at most half a paper, so a quiz does not become a
  // photocopy of the exercise book; the generated bank fills the rest. Only
  // maths has book items. They share `bookSession` with nothing else: the
  // generated bank's own session set spends bank ids, not these.
  const bookQuota = req.subjectId === "mathematics" ? Math.floor(req.count / 2) : 0;
  const bookSession = new Set<string>();

  /** A drawn bank item as a question, labelled for what it asks (`bankDemand`). */
  const bankQuestion = (mcq: BankMcq): GeneratedQuestion => {
    const demand = bankDemand(mcq);
    const source = objectives.find(o => o.id === mcq.objectiveId);
    return {
      type: "multiple_choice",
      body: mcq.body,
      expectedAnswer: mcq.expectedAnswer,
      rubric: null,
      objectiveId: mcq.objectiveId,
      competencyKey: demand,
      difficulty: req.difficulty,
      marks: MARKS_BY_COMPETENCY[demand],
      skill: source?.skills?.[0] ?? null,
      gradingMode: QUESTION_TYPES["multiple_choice"].defaultGradingMode,
      aiMetadata: {
        generator: "mock",
        // Deliberately different wording from the template note below:
        // this one is a real item with a known answer, not a restated
        // objective, and a teacher reviewing the paper should be able to
        // tell those apart.
        note: "drawn from the curated concrete maths bank; not model-authored",
        objectiveBloomsSource: source?.bloomsSource,
      },
    };
  };

  // Bank items drawn for a slot of the other demand wait here for a slot of
  // their own, so a draw is not wasted and no item is labelled for its slot.
  const spareBank: Record<BankDemand, BankMcq[]> = { knowledge: [], application: [] };
  /** `slot` null: no slot of its own (the top-up below), so any demand will do. */
  const takeBankFor = (slot: CompetencyKey | null, anyDemand: boolean, draw: () => BankMcq | null): BankMcq | null => {
    const own = slot && BANK_DEMANDS.has(slot) ? (slot as BankDemand) : null;
    if (own && spareBank[own].length > 0) return spareBank[own].shift()!;
    if (anyDemand && !own) {
      const spare = spareBank.knowledge.shift() ?? spareBank.application.shift();
      if (spare) return spare;
    }
    for (let tries = 0; tries < 3; tries += 1) {
      const mcq = draw();
      if (!mcq) break;
      const demand = bankDemand(mcq);
      if (anyDemand || demand === own) return mcq;
      spareBank[demand].push(mcq);
    }
    return anyDemand ? (spareBank.knowledge.shift() ?? spareBank.application.shift() ?? null) : null;
  };
  let bookUsed = 0;

  for (const competency of COMPETENCY_KEYS) {
    const wanted = allocation[competency];
    const type = pickType(competency, available);
    // `pickType` only ever returns an open-response type. Without this second
    // condition a request for self-marking types alone — which is precisely
    // what the quick-evaluation preset sends — fell through every competency
    // and produced an empty paper.
    if (!type && !mcqAvailable) continue;

    // A random starting phrasing, then cycle: consecutive questions of the
    // same competency never share a stem wording, and regenerating re-rolls
    // the start. Cycling rather than drawing each one keeps near-duplicates
    // away from the validator's similarity gate.
    const variants = STEM_VARIANTS[competency];
    const variantOffset = Math.floor(rng() * variants.length);

    for (let i = 0; i < wanted; i += 1) {
      // Book and bank items are distinct questions whatever their objective, so
      // they take the slot's own; only the template may move on to an objective
      // it has not yet asked about at this competency (see `templated` above).
      let objective = objectives[objectiveCursor % objectives.length]!;
      objectiveCursor += 1;
      const variant = variants[(variantOffset + i) % variants.length]!;
      const marks = MARKS_BY_COMPETENCY[competency];

      // A book item carries its kind's competency, as on the live path
      // (`bookItemSlot`): its multiple choice is understanding and its exercises
      // application. So it is drawn only into a slot of that competency, and
      // the label is the item's, never the slot's.
      const bookChoice = mcqAvailable && bookItemSlot("unit-test-mcq").competency === competency;
      const bookShort = available.includes("short_answer") && bookItemSlot("exercise").competency === competency;
      if (bookUsed < bookQuota && (bookChoice || bookShort)) {
        const book = bookQuestion({
          objective,
          difficulty: req.difficulty,
          slot: bookItemSlot,
          wantChoice: bookChoice,
          wantShort: bookShort,
          session: bookSession,
          rng,
          accepted: questions,
        });
        if (book) {
          questions.push(book);
          bookUsed += 1;
          continue;
        }
      }

      // The bank first, when the subject has one. A question that marks itself
      // is worth more to a teacher than a prose prompt they mark by hand, so
      // this only falls through to the templates when the bank has nothing
      // left for the objective.
      //
      // A bank item is one step with one right option: a calculation
      // (application) or a recall (knowledge), as `bankDemand` reads it, and it
      // is labelled so. It fills a knowledge or application slot of its own
      // demand; one drawn for the other is kept for a later slot of its kind.
      // Understanding and critical thinking go to the templates, unless the
      // paper has no open type to write them in — then an item still fills the
      // slot, labelled for what it asks.
      const bankHere = mcqAvailable && (BANK_DEMANDS.has(competency) || !type);
      if (bankHere) {
        const mcq = takeBankFor(competency, !type, () => {
          const drawn = bankMultipleChoice(objective, req.difficulty, marks, bankSession, req.subjectId, req.gradeId);
          return drawn && { ...drawn, objectiveId: objective.id };
        });
        if (mcq) {
          questions.push(bankQuestion(mcq));
          continue;
        }
      }

      if (!type) continue;
      const askedHere = templated.get(competency)!;
      if (askedHere.has(objective.id)) {
        const fresh = objectives.find(o => !askedHere.has(o.id));
        if (!fresh) {
          restatementsSkipped += 1;
          continue;
        }
        objective = fresh;
      }
      askedHere.add(objective.id);
      const topic = stemTopic(objective);
      const typeModule = QUESTION_TYPES[type];
      const needsRubric = typeModule.defaultGradingMode === "ai_rubric";

      const body: Record<string, unknown> = { prompt: variant.stem(topic) };
      if (type === "problem_solving") {
        body["scenario"] = `موقف صفّي مرتبط بـ: ${objective.lessonTitleAr || topic}`;
      }
      if (type === "practical_task") {
        body["materials"] = [];
        body["steps"] = [];
        body["submission"] = "text";
      }

      const expectedAnswer: Record<string, unknown> =
        type === "practical_task"
          ? { successCriteria: [DIFFICULTY_RUBRIC_AR[competency]] }
          : {
              modelAnswer: variant.modelAnswer(topic),
              keyConcepts: keyConceptsFor(objective),
            };

      questions.push({
        type,
        body,
        expectedAnswer,
        rubric: needsRubric ? buildRubric(competency, marks) : null,
        objectiveId: objective.id,
        competencyKey: competency,
        difficulty: req.difficulty,
        marks,
        skill: objective.skills?.[0] ?? null,
        gradingMode: typeModule.defaultGradingMode,
        aiMetadata: {
          generator: "mock",
          // Say plainly what this is. A teacher reviewing the evaluation should
          // not have to guess whether a model wrote the question.
          note: "template-derived from curriculum objective; not model-authored",
          objectiveBloomsSource: objective.bloomsSource,
          objectiveEffectiveBlooms: objective.effectiveBloomsLevel,
          generatedAt: new Date().toISOString(),
        },
      });
    }
  }

  // A paper still short once every slot has had its turn is topped up from the
  // bank: first the items set aside for a slot of the other demand, then fresh
  // draws, each labelled for what it asks. The slots' mix is a target the
  // bank's own items cannot always meet; a paper that is honest about its mix
  // and full beats one that is either short or mislabelled.
  if (mcqAvailable) {
    let misses = 0;
    while (questions.length < req.count && misses < objectives.length) {
      const objective = objectives[objectiveCursor % objectives.length]!;
      objectiveCursor += 1;
      const mcq = takeBankFor(null, true, () => {
        const drawn = bankMultipleChoice(
          objective,
          req.difficulty,
          MARKS_BY_COMPETENCY.application,
          bankSession,
          req.subjectId,
          req.gradeId,
        );
        return drawn && { ...drawn, objectiveId: objective.id };
      });
      if (!mcq) {
        misses += 1;
        continue;
      }
      misses = 0;
      questions.push(bankQuestion(mcq));
    }
  }

  const shortfall = req.count - questions.length;
  if (shortfall > 0) {
    notes.push(`Produced ${questions.length} of ${req.count} requested questions.`);
    notesAr.push(`كُتب من الأسئلة ${arDigits(questions.length)} من أصل ${arDigits(req.count)} طلبتها.`);
  }
  if (restatementsSkipped > 0) {
    notes.push(
      `${restatementsSkipped} question${restatementsSkipped === 1 ? " was" : "s were"} left out rather than ` +
        `asking about the same objective at the same level a second time in other words. ` +
        `Choose more objectives, or switch the generator to a real model, for a longer paper.`,
    );
    notesAr.push(
      `تُركت أسئلة عددها ${arDigits(restatementsSkipped)} بدل أن يُسأل عن النتاج نفسه في المستوى نفسه مرة ثانية بكلمات أخرى. `
        + "اختر نتاجات أكثر، أو شغّل التوليد بالذكاء الاصطناعي، لاختبار أطول.",
    );
  }

  // Shuffled here, on the paper's own seed, so replaying the seed replays the
  // option order and the keyed ids too (the route shuffles only live output).
  const shuffled = shuffleChoices(questions, mulberry32((seed ^ 0x9e3779b9) >>> 0));
  return { questions: shuffled, seed, unavailableTypes, shortfall: Math.max(0, shortfall), notes, notesAr, bankContext };
}
