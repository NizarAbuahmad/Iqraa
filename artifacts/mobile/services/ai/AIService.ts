/**
 * AIService – Abstract AI layer.
 *
 * Architecture note: All AI provider calls MUST pass through this service.
 * Controllers and UI components NEVER call AI providers directly.
 * Swap the concrete implementation (currently MockAIService) by changing
 * the factory at the bottom without touching any calling code.
 */

export interface AIRequest {
  grade: string;
  subject: string;
  topic: string;
  duration?: number;
  language?: 'arabic' | 'english';
  additionalContext?: string;
  /**
   * Catalog unit id (`kbu-math-s1-nccd-u2`), when the screen knows it.
   *
   * The server uses it to pull the unit's own textbook pages into the prompt.
   * Optional because it can be recovered from `topic`, but a resolved id beats
   * a title match — see `generatorUnitId` in `services/kbContext.ts`.
   */
  unitId?: string;
  /**
   * Curriculum lesson id (`resolveGeneratorGrounding(...).lesson.id`), when the
   * screen knows it.
   *
   * The server keys the shared artifact pool on this in preference to `topic`.
   * A lesson title does not identify a lesson — CLAUDE.md records
   * `searchKBSemantic(title)` returning a different lesson for 16 of the
   * picker's 63 — and once artifacts are shared between teachers, two lessons
   * whose titles normalise alike would be served each other's worksheets.
   */
  lessonId?: string;
  /** Candidate values for a lesson plan, computed by the client from the lesson id; the live prompt shows them to the model. */
  lessonValues?: PlanValue[];
  /**
   * A scope wider than one lesson — a unit, a semester or the whole book.
   *
   * `scopeKey` is id-only and part of the artifact pool's cache key, so a
   * «الفصل الأول كاملًا» paper is never served as one lesson's. `unitIds` are
   * the NCCD units in range (the server pools book pages across them); the
   * digest itself travels in `additionalContext`. Absent for a single lesson,
   * which keeps using `lessonId` / `unitId` exactly as before.
   */
  scope?: { kind: 'unit' | 'semester' | 'book'; scopeKey: string; unitIds: string[] };
  /**
   * How a wide scope's questions are spread over its lessons. Part of the
   * strict cache key; absent for a single lesson.
   */
  distribution?: 'balanced' | 'random';
  /**
   * The lessons of a wide scope, each with a short code the model tags a
   * question with, and — for `balanced` only — the per-question plan as
   * lesson codes. The offline path ignores `slots` and re-plans from `lessons`
   * (some lessons have no offline bank); the live prompt renders the plan as
   * per-lesson counts. Neither is hashed into the cache key: both are a pure
   * function of the scope and the count.
   */
  coverage?: {
    lessons: Array<{ code: string; id: string; unitId: string; title: string }>;
    slots?: string[];
  };
  /**
   * How many student-book figures this lesson has (`figuresForLesson().length`).
   *
   * The server cannot work this out: the crops and `figure-lesson-map.json`
   * are bundled into the app, not shipped to the API. It uses the count to
   * decide one thing — whether the model is allowed to write «في الشكل
   * المجاور». With figures, that sentence lands on a paper whose appendix
   * prints them; without, it points at nothing.
   *
   * Only four subjects have any figures at all (both maths, both chemistry,
   * financial literacy), so this is `0` or absent for most lessons and the
   * server falls back to the stricter prompt. Omitted is read as none.
   */
  bookFigureCount?: number;
  /**
   * `'none'`: the app found no lesson for this request in its grade and subject,
   * so the API must not attach book pages by the topic's title (`noLessonField`
   * in `services/kbContext.ts`). Absent: the API grounds as before.
   */
  grounding?: 'none';
  /**
   * Who wrote `additionalContext`.
   *
   * `'curriculum'` — the app derived it from the KB for this lesson. It is the
   * same text for every teacher who asks the same question, so the artifact can
   * be shared with them. `'teacher'` — it contains material the teacher
   * supplied (a pasted note, an attached document); the artifact is generated
   * fresh and never pooled.
   *
   * Omitted is read by the server as `'teacher'`. Fail closed: a screen that
   * forgets to say gets a cache miss, never someone else's material.
   */
  contextSource?: 'curriculum' | 'teacher';
  /**
   * Worksheet only: the quiz questions a class missed and the wrong choice most picked
   * (at most 4, computed by the app from the answer tally — no student in it). The live
   * prompt aims new questions at them; the offline generator ignores it. A request
   * carrying it is private to one class's results: `contextSource` is `'teacher'`.
   */
  remedial?: { stem: string; wrongChoice?: string }[];
  /**
   * The teacher asked for a replacement for what is on screen, not another
   * copy of it.
   *
   * The server answers this from the variant pool when it can — free, and
   * guaranteed different — and otherwise steers a fresh generation away from
   * `avoid`. Without it a "regenerate" is a byte-identical request and comes
   * back as the same paper reworded, which is the one thing the button is for.
   */
  regenerate?: boolean;
  /**
   * Ask for questions that carry a drawing (`WorksheetQuestion.visual` / `QuizQuestion.visual`,
   * Grade 7 «العلاقات بين الزوايا» today). Default off: the caller renders `visual` and stores it;
   * leave off anywhere a question is rebuilt from text, options and answer, which would print
   * «في الشكل المجاور» with no figure. Read by the offline worksheet and quiz generators, and sent
   * whole to `/generate/worksheet|quiz`, where it makes a maths prompt describe the drawing format,
   * lets the question's `visual` through the server's gate, and is part of the pool key.
   */
  figures?: boolean;
  /** Question stems and headings already on screen, so a regeneration does not
   *  repeat them. Sent by the screen because it is the only party that knows
   *  what the teacher is actually looking at. */
  avoid?: string[];
  /** `variantId`s from the pool this teacher already holds, echoed back so the
   *  server does not serve them again. */
  excludeVariantIds?: string[];
  // Lesson plan extras
  teachingStyle?: TeachingStyleValue;
  objectives?: string;
  /**
   * Free-text notes on prior topics the teacher wants re-explained in class —
   * from earlier lessons or earlier grades — because some students haven't
   * fully grasped them. Lesson-plan only; distinct from `objectives` (this
   * lesson's own learning outcomes) and from `additionalContext` (delivery
   * instructions).
   */
  priorTopicsNotes?: string;
  /**
   * Lesson-plan only: also return `ministryRoles` — the teacher's and the
   * learner's role for each of the Ministry form's four stages. Set by the
   * Ministry-template export; part of the strict cache key.
   */
  ministryRoles?: boolean;
  // Worksheet extras
  difficulty?: 'easy' | 'medium' | 'hard' | 'mixed';
  numQuestions?: number;
  /** The four format kinds ('match' …) are worksheet-only: the bank builds them (see worksheetFormats.ts). */
  questionTypes?: Array<'multiple_choice' | 'short_answer' | 'fill_blank' | 'true_false' | 'word_problem' | 'match' | 'order' | 'spot_error' | 'graph'>;
  /** When true and priorKnowledge is non-empty, prepend a "مراجعة سابقة" warm-up.
   *  Shared by worksheet and lesson-plan generation. */
  includePriorReview?: boolean;
  /** Grounded unit prior-knowledge concepts (never invent when empty). */
  priorKnowledge?: string[];
  /**
   * Lesson-plan only: how the teacher's class did on the latest readiness
   * check for this lesson («اختبار جاهزية», `services/readinessOrder.ts`).
   * Concepts most of the class missed are reviewed first and named with the
   * count; concepts nearly everyone knew get only a quick oral question. Sent
   * only with `includePriorReview`; part of the strict cache key.
   */
  priorReadiness?: {
    studentCount: number;
    concepts: { text: string; missed: number; answered: number }[];
  };
  // Quiz extras
  totalMarks?: number;
  // Activity extras
  activityType?: 'individual' | 'group' | 'discussion' | 'hands-on' | 'game' | 'debate' | 'role-play' | 'presentation' | 'peer-teaching' | 'think-pair-share' | 'press-conference' | 'gallery-walk' | 'fishbowl' | 'numbered-heads' | 'reciprocal' | 'jigsaw' | 'inside-outside' | 'solution-chain' | 'say-it-back';
  /**
   * Which slot in the lesson this activity fills.
   *
   * A warm-up is short prior-knowledge retrieval, not a shortened version of
   * the main activity. The lesson flow used to generate both from the same
   * call with only the duration changed, so a teacher got the same four steps
   * and the same three problems twice in one lesson.
   */
  activityVariant?: 'main' | 'warmup';
  /**
   * Continue the concrete-item selection from the previous generation instead
   * of restarting it, so two activities in the same lesson do not pose the
   * same problems. Set by `lessonFlowRunner` on the calls that follow the
   * warm-up; only the deterministic bank honours it.
   */
  continueMathPractice?: boolean;
}

/**
 * A textbook page the server actually attached to the prompt — a citation a
 * teacher can check, not just a lesson match. Mirrors `GroundedSource` in
 * `artifacts/api-server/src/lib/grounding.ts`; present only when
 * `withGrounding` found real book passages for the request.
 */
export interface GroundedSource {
  sourceId: string;
  /** The document as a teacher would name it. */
  titleAr: string;
  /** 1-based page in that document. */
  page: number;
}

export interface LessonPlanOutput {
  title: string;
  grade: string;
  subject: string;
  duration: number;
  objectives: string[];
  materials: string[];
  /** Plan for a short warm-up reviewing prior material — present only when
   *  the teacher asked for it via `priorTopicsNotes` or `includePriorReview`. */
  priorReview?: string;
  introduction: string;
  mainActivity: string;
  guidedPractice: string;
  independentPractice: string;
  closure: string;
  assessment: string;
  differentiation: string;
  homework: string;
  /** Only when the request set `ministryRoles`: four stages, in form order. */
  ministryRoles?: Array<{ teacher: string; learner: string }>;
  /** 1–3 values the lesson can teach: the book's own lines or suggestions from the fixed list. Absent on older plans and on plans with no lesson. */
  values?: PlanValue[];
  /** The drawings of the lesson's book pack (`bookFirst.ts`), shown under the plan. */
  bookVisuals?: Figure[];
  sources?: GroundedSource[];
  variantId?: string;
  /** Present when a spending cap turned this into a saved copy — see
   *  `servedReason` in api-server's routes/generate.ts. The screen must say so
   *  rather than present a repeat as newly generated. */
  servedReason?: 'quota' | 'budget';
  /** Present on an offline regenerate where some narrative sections could not
   *  change (the offline generator has one phrasing for most of them) — `count`
   *  of `of` are word-for-word the plan before. See `QuizOutput.repeated`. */
  repeated?: { count: number; of: number };
}

/**
 * A problem solved in full at the top of a worksheet, for the class to study.
 *
 * Not a question and not numbered: nobody answers it. It counts toward the
 * total the teacher picked (see `generateWorksheet`), and a worksheet may have
 * none — a lesson with no solved item, or a model that left it out.
 */
export interface WorksheetWorkedExample {
  /** The book example's drawing. */
  visual?: Figure;
  problem: string;
  /** One line of working per step, in order; the last states the result. */
  steps: string[];
  answer: string;
  /** Asks the student to say in a sentence why the first step was valid. */
  selfExplain?: string;
  /**
   * Taken from the offline question bank, whose working a person wrote and
   * checked. Absent on anything a model wrote; see `WorksheetQuestion.fromBank`
   * and `workingProvenance`.
   */
  fromBank?: true;
}

/**
 * A virtual lab: the simulation the student opens on its own site. Absent on
 * every generated worksheet.
 */
export interface WorksheetLab {
  url: string;
  simName: string;
  attribution: string;
  /** What to do in the simulation, one step each, in order. */
  steps: string[];
}

export interface WorksheetOutput {
  title: string;
  instructions: string;
  /** Solved in full before the questions; absent when there is nothing honest to show. */
  workedExample?: WorksheetWorkedExample;
  sections: WorksheetSection[];
  answerKey: WorksheetAnswerKeyItem[];
  sources?: GroundedSource[];
  variantId?: string;
  /** Present when a spending cap turned this into a saved copy — see
   *  `servedReason` in api-server's routes/generate.ts. The screen must say so
   *  rather than present a repeat as newly generated. */
  servedReason?: 'quota' | 'budget';
  /** Present when the lesson's question bank ran out before the requested
   *  count, so the paper is shorter than asked for. The screen says so — a
   *  short paper with no explanation reads as a bug. */
  shortfall?: { requested: number; produced: number };
  /** Present on an offline regenerate whose bank could not avoid repeating some
   *  of the questions already on screen — see `QuizOutput.repeated`. */
  repeated?: { count: number; of: number };
  lab?: WorksheetLab;
  /** Formats the teacher asked for that this lesson's bank cannot supply, so the
   *  screen can say so instead of silently handing back a plainer paper.
   *  `word_problem`: the lesson has no real-life story left, so the ticked word
   *  problem's place holds a problem to work through under a plainer heading. */
  missingFormats?: MissingKind[];
}

/** What `WorksheetOutput.missingFormats` can name. */
export type MissingKind = FormatKind | 'word_problem';

export interface WorksheetSection {
  /**
   * The question type this section contains, or `'mixed'` when it holds more
   * than one.
   *
   * Sections are grouped by DIFFICULTY, not by type, so a section genuinely
   * can be mixed — the generator rotates through the teacher's selected types
   * within each difficulty bucket. This field used to be set to whichever type
   * happened to come last in the bucket, so a section of 2 MCQs and 2 short
   * answers reported `short_answer`.
   *
   * Server-generated worksheets are shaped by the model against the prompt in
   * `artifacts/api-server/src/lib/prompts.ts`, which does not yet offer
   * `'mixed'` — so a live-generated mixed section can still carry a single
   * type. Fix that there if this field ever gains a consumer.
   */
  type: 'multiple_choice' | 'short_answer' | 'fill_blank' | 'true_false' | 'word_problem' | 'mixed'
    | 'match' | 'order' | 'spot_error' | 'graph';
  title: string;
  questions: WorksheetQuestion[];
}

/** A structured question format (spec 2026-10-11), beside the plain-text kinds. */
export type WorksheetQuestionFormat =
  | { kind: 'match'; stem: string; left: string[]; right: string[]; pairs: number[] }
  | { kind: 'order'; stem: string; steps: string[]; order: number[] }
  | { kind: 'spot_error'; stem: string; steps: string[]; wrongStep: number; fix: string; why: string }
  | { kind: 'graph'; stem: string; exprs: string[]; window: { xMin: number; xMax: number; yMin: number; yMax: number } }
  /**
   * ارسم on paper (spec 2026-12-06, slice 1b). `blank` is what the student is given (one ray, no arc —
   * read only through `resolveFigure(…, { allowBlank: true })`); `finished` is the key's drawing and an
   * ANSWER: it never reaches the student's paper, the send payload or a homework copy. It is optional because
   * a teacher who retypes the key drops it (the figure was made for the replaced key) while the question stays
   * a paper-only draw question.
   */
  | { kind: 'draw'; stem: string; blank: Figure; finished?: Figure };

export interface WorksheetQuestion {
  text: string;
  options?: string[];
  answer?: string;
  points: number;
  /**
   * Drawn from the offline question bank, which a person wrote and checked.
   * Set only where an item is taken from it; live-AI and template questions
   * leave it absent, and the screens read absent as "nobody reviewed this
   * answer" — never as «من بنك الأسئلة المُراجَع».
   */
  fromBank?: true;
  /** The KB lesson this question was written for — set on a wide-scope paper. */
  lessonId?: string;
  /** The model's raw lesson code (`L3`). Mapped to `lessonId` on arrival and then removed. */
  lesson?: string;
  /**
   * A figure from the lesson's own student book, attached to this question by
   * the teacher. Never set by a generator: the model that wrote the questions
   * never saw the book's figures, so it cannot know which one goes with which
   * item — a person matches them, as `BookFiguresPanel` explains.
   */
  figure?: QuestionFigure;
  /** A structured format (spec 2026-10-11). `text` is still the whole question in plain text. */
  format?: WorksheetQuestionFormat;
  /**
   * A drawing the question is about (angles today). Not the book picture a teacher attaches
   * (`figure`): this one is built from the same numbers as the answer, gated by `resolveFigure`
   * wherever it is stored or read, and dropped when the question's text, options or key is edited.
   */
  visual?: Figure;
}

/** A book figure as a question carries it — the same shape as `BookFigureRef`. */
export interface QuestionFigure {
  uri: string;
  /** 1-based page in the source PDF. */
  page: number;
  /** Already cites the book and page, e.g. «كتاب الطالب · الفصل الأول · صفحة ٤٥». */
  caption: string;
}

export interface WorksheetAnswerKeyItem {
  num: number;
  answer: string;
  /** The working behind `answer`, one line per step — teacher's copy only. */
  solution?: string[];
  /** `solution` names the book page the question came from; it is not working anyone wrote. */
  fromBook?: true;
}

export interface QuizOutput {
  title: string;
  duration: number;
  totalPoints: number;
  questions: QuizQuestion[];
  sources?: GroundedSource[];
  variantId?: string;
  /** Present when a spending cap turned this into a saved copy — see
   *  `servedReason` in api-server's routes/generate.ts. The screen must say so
   *  rather than present a repeat as newly generated. */
  servedReason?: 'quota' | 'budget';
  /** Present when the lesson's question bank ran out before the requested
   *  count — see `WorksheetOutput.shortfall`. */
  shortfall?: { requested: number; produced: number };
  /** Present on an offline regenerate whose bank could not avoid repeating
   *  some of the questions already on screen: `count` of `of` are the same as
   *  the paper before. The screen says so rather than pass it off as new. */
  repeated?: { count: number; of: number };
}

export interface QuizQuestion {
  id: string;
  /** In ministry-paper order — see `QUIZ_TYPE_ORDER` in `services/quizPaper.ts`. */
  type: 'multiple_choice' | 'true_false' | 'fill_blank' | 'short_answer';
  text: string;
  options?: string[];
  correctAnswer: string;
  points: number;
  explanation: string;
  /** See `WorksheetQuestion.fromBank`. */
  fromBank?: true;
  /** The KB lesson this question was written for — set on a wide-scope paper. */
  lessonId?: string;
  /** The model's raw lesson code (`L3`). Mapped to `lessonId` on arrival and then removed. */
  lesson?: string;
  /** See `WorksheetQuestion.visual`. */
  visual?: Figure;
}

export interface ActivityStep {
  stepNumber: number;
  title: string;
  description: string;
  durationMin: number;
}

export interface ActivityOutput {
  /** See `LessonPlanOutput.bookVisuals`. */
  bookVisuals?: Figure[];
  title: string;
  activityType: string;
  totalDuration: number;
  objective: string;
  groupSize: string;
  materials: string[];
  steps: ActivityStep[];
  teacherTips: string[];
  differentiation: string;
  assessment: string;
  sources?: GroundedSource[];
  variantId?: string;
  /** Present when a spending cap turned this into a saved copy — see
   *  `servedReason` in api-server's routes/generate.ts. The screen must say so
   *  rather than present a repeat as newly generated. */
  servedReason?: 'quota' | 'budget';
}

// ─── Interactive Classroom Engine ────────────────────────────────────────────

export interface TeacherCompanion {
  expectedAnswer: string;
  commonMisconceptions?: string;
  teachingTips?: string;
  suggestedQuestions?: string[];
  differentiationTips?: string;
}

export interface ActivitySlide {
  /** This slide is the lesson's book material; every other one is labelled external (`bookFirst.ts`). */
  fromBook?: true;
  slideNumber: number;
  type: 'intro' | 'challenge' | 'reveal' | 'summary' | 'bingo-call' | 'relay-problem' | 'question' | 'graph' | 'media' | 'scoreboard' | 'podium' | 'divider';
  title: string;
  content: string;
  hint?: string;
  answer?: string;
  unlockCode?: string;
  /** 0 = no auto-timer (teacher controls pace) */
  durationSeconds: number;
  teacher?: TeacherCompanion;
  /**
   * This slide's substance lives in the teacher panel, not on the wall.
   *
   * Guided and independent practice carry a deliberately bare prompt: the
   * plan's text for them is facilitation narration ("swap boards, then answer
   * in front of the class"), which the class must not read off a screen. See
   * the comment at the practice block in `lessonSlides.ts`.
   *
   * The cost of that split is a slide that is ~90% empty and reads as broken
   * mid-lesson, with nothing saying the content is one tap away. The presenter
   * renders a cue when this is set. It is a declared flag rather than "content
   * looks short", because the warm-up and example slides are the same `type`
   * with the same teacher panel and DO carry real content — a heuristic would
   * put the cue on them too.
   *
   * Presenter-only on purpose: the HTML and PPTX exports have no teacher-notes
   * button, so a cue pointing at one would dangle. Those renderers ignore it.
   */
  teacherLed?: boolean;
  /**
   * Whole-class MCQ payload — only for type 'question'.
   * Options are display-ready (already shuffled); wrong options are built
   * from real misconception distractors so the show of hands tells the
   * teacher WHICH mistake the class is making.
   */
  options?: string[];
  correctIndex?: number;
  /** True when the answer key passed its correctness check. */
  verified?: boolean;
  /**
   * HOW the answer was checked — the badge must not overclaim.
   *  'symbolic' — SymPy proved it (re-derived and compared). Only the
   *               derivative slice supports this today.
   *  'bank'     — hand-authored item from the reviewed question bank.
   *               Correct, but nobody "verified it mathematically".
   */
  verifiedBy?: 'symbolic' | 'bank';
  /** The answer SymPy computed on its own — the projected evidence. */
  computedAnswer?: string;
  /**
   * The slide was written by a model, not taken from the curriculum book or
   * the reviewed bank — Slides Maker's generated teaching section. Such a
   * slide may still earn a 'symbolic' badge, but never 'bank': the first
   * live deck labelled a generated chemistry example «إجابة من بنك الأسئلة
   * المُراجَع», which nobody had reviewed.
   */
  aiWritten?: boolean;
  /**
   * GeoGebra commands for type 'graph' — e.g. ['f(x)=x^2', 'g(x)=x+1'].
   * The class screen embeds them on web and opens GeoGebra on native, so
   * the teacher can drag/zoom the curve live in front of the class.
   */
  graphCommands?: string[];
  /**
   * A drawable visual — a plot, a chart, and later flows and figures.
   *
   * Data rather than an embed on purpose: the deck has three renderers and
   * only data survives all three. `graphCommands` predates this and is a
   * GeoGebra iframe, which is why both exports could only print the equation
   * as text. `visualForSlide` in services/deckVisuals.ts derives a plot from
   * those commands when no explicit visual is set, so older saved decks gain
   * the picture too.
   */
  visual?: import('../deckVisuals.ts').VisualBlock;
  /**
   * A picture for the slide's heading, by name — chosen by the model for what
   * the slide is ABOUT (an atom for atomic structure, a leaf for photosynthesis).
   * Drawn in the heading chip when the title carries no emoji of its own, and
   * on a section break. Anything not in `DECK_SECTION_ICONS` is dropped on the
   * server and again by `polishDeck`, so a renderer only ever sees a name it can
   * draw.
   */
  icon?: import('../deckIcons.ts').DeckIconName;
  /** The visual is the answer: the presenter draws it only after the reveal. */
  visualOnReveal?: boolean;
  /** Media payload for type 'media' — projected image, video, audio, or a linked document. */
  /**
   * A picture that sits BESIDE this slide's text rather than replacing it.
   *
   * Distinct from `mediaUrl` on purpose. That field is already overloaded —
   * on a `media` slide it is the subject of the slide, and on slide 1 or a
   * `divider` it is a full-bleed background (see `attachBackgroundImage`) —
   * so a third meaning on the same key would be unreadable at the call site
   * and impossible to render unambiguously.
   *
   * Set only when there is a real figure to show. Every content slide in the
   * deck was a single vertical column, so the book's diagram of a rule became
   * its own slide *after* the rule, and a class saw the statement and the
   * picture of it a click apart. With this the two share a slide.
   *
   * The renderers must treat it as optional and fall back to the single
   * column when it is absent — most lessons have no figure at all (four of
   * sixteen subjects have any), and a two-column layout with an empty column
   * is worse than the one column it replaced.
   */
  sideImageUrl?: string;
  /** Book and page for `sideImageUrl`, same provenance rule as `mediaCaption`. */
  sideImageCaption?: string;
  /** Links behind `sideImageCaption` when it is an Unsplash credit. See `services/photoCredit.ts`. */
  sideImageCredit?: PhotoCredit;
  /**
   * How to DRAW this slide — deliberately separate from `type`, which says
   * what the slide IS.
   *
   * Every teaching slide in every deck used to render as a title above a
   * column of bullets, so two tools producing genuinely different content
   * still produced decks that looked identical. A layout changes only the
   * drawing, so `type` keeps driving timers, answer keys, video placement and
   * accent colour exactly as before, and a renderer that has not learned a
   * layout yet falls back to the ordinary one instead of drawing nothing.
   *
   * `services/slideLayout.ts` decides whether a layout's data is complete
   * enough to draw; all three renderers ask it rather than checking fields.
   */
  layout?: 'statement' | 'stat' | 'compare' | 'steps' | 'timeline' | 'stats' | 'table' | 'flow' | 'quote' | 'photo' | 'concepts'
    | 'cycle' | 'tree' | 'venn' | 'mindmap';
  /** The figure and its caption, for `layout: 'stat'`. */
  stat?: { value: string; label: string; source?: string };
  /** The two sides, for `layout: 'compare'`. */
  compare?: { leftTitle: string; left: string[]; rightTitle: string; right: string[] };
  /** The dated or ordered events, for `layout: 'timeline'`. */
  timeline?: { label: string; text: string }[];
  /** Two to four figures side by side, for `layout: 'stats'`. */
  stats?: { value: string; label: string }[];
  /** A small grid, for `layout: 'table'`: every row has one cell per header. */
  table?: { headers: string[]; rows: string[][] };
  /** A process drawn as boxes and arrows, for `layout: 'flow'`; `cycle` loops it back to the start. */
  flow?: { steps: string[]; cycle?: boolean };
  /**
   * A quotation, definition or key principle set large, for `layout: 'quote'`;
   * `by` says whose words they are. (`layout: 'photo'` has no payload of its
   * own: the picture is `sideImageUrl`, the sentence over it is `content`.)
   */
  quote?: { text: string; by?: string };
  /**
   * Two to six short key terms drawn as a grid of cards, for `layout: 'concepts'`.
   * Written by the deck builders (Slides Maker's key-ideas slides), not asked of
   * the model: the Prompt Slides prompt does not describe it.
   */
  concepts?: string[];
  /** Stages on a circle, for `layout: 'cycle'` (3–6). */
  cycle?: { stages: { label: string; note?: string }[] };
  /** A classification, for `layout: 'tree'`: one root, 2–4 branches, 0–4 leaves each. */
  tree?: { root: string; branches: { label: string; leaves?: string[] }[] };
  /** Two or three sets, for `layout: 'venn'`; `shared` is what all of them have. */
  venn?: { sets: { label: string; only: string[] }[]; shared: string[] };
  /** One idea and 3–6 linked ones, for `layout: 'mindmap'`; a role draws an arrow. */
  mindmap?: { center: string; nodes: { text: string; role?: 'cause' | 'effect' }[] };
  /**
   * A short English photo-search phrase the generator asked for on this slide.
   *
   * Only `/generate/prompt-slides` emits it, and it is a REQUEST, not content:
   * `services/promptSlidesMedia.ts` turns it into a real `sideImageUrl` and the
   * renderers ignore it. It survives on the slide so a deck reopened from the
   * workspace can be re-illustrated without regenerating the text.
   */
  mediaPrompt?: string;
  mediaKind?: 'image' | 'video' | 'audio' | 'document';
  /**
   * Image URL / data URI, or a YouTube watch/share link.
   * Also doubles as a full-bleed background photo on the title slide
   * (index 0) and on 'divider' slides — those types render `content` as
   * a big centered label over the image with a dark gradient, not as a
   * dedicated media slide.
   */
  mediaUrl?: string;
  mediaCaption?: string;
  /** Links behind `mediaCaption` when it is an Unsplash credit. See `services/photoCredit.ts`. */
  mediaCredit?: PhotoCredit;
  /**
   * Position of this question in the game's scoring ledger (Class Challenge).
   *
   * Deliberately NOT the same as slideNumber: intro, scoreboard and podium
   * slides sit between questions, so "question 3" and "slide 3" diverge
   * immediately. Awarding points keys off this, so a wrong value credits the
   * wrong question and corrupts every streak after it.
   */
  questionIndex?: number;
}

export interface ClassroomActivity {
  activityName: string;
  activityType: string;
  grade: string;
  subject: string;
  lesson: string;
  duration: number;
  difficulty: 'easy' | 'standard' | 'advanced';
  groupType: 'individual' | 'pairs' | 'groups' | 'whole-class';
  learningObjective: string;
  materials: string[];
  teacherPreparation: string;
  /**
   * English photo-search phrases for the cover background and the section
   * break, describing the DECK'S OWN topic.
   *
   * Only `/generate/prompt-slides` emits it, and it exists because the older
   * Slides Maker's `deckPhotoQueries()` cannot serve this tool: that map keys
   * off the curriculum subject, which there IS the deck's topic and here is
   * only the teacher's profile. A deck about Mother's Day, built by a maths
   * teacher, searched Unsplash for "mathematics equations chalkboard" and got
   * a photo that had nothing to do with it — which reads, correctly, as the
   * pictures not working.
   *
   * English regardless of the deck's language: Unsplash is an English index
   * and an Arabic query returns nothing at all.
   */
  deckPhotoQueries?: string[];
  slides: ActivitySlide[];
  teacherNotes: string[];
  answerKey: string[];
  printables: string[];
  assessment: string;
  extensionChallenge: string;
  /** The pool variant this deck came from — see `AIRequest.regenerate`. */
  variantId?: string;
  /**
   * Present only on Class Challenge decks. Its presence is what switches the
   * presentation screen into game mode (scoreboard strip, award row on reveal,
   * podium), so a normal deck can never accidentally start scoring.
   */
  game?: ClassGameConfig;
  /**
   * The look this deck is drawn in, by `DeckThemeId`. Absent means "the
   * subject's" — `resolveDeckTheme` picks from `subject` — so every deck built
   * or saved before themes existed still opens, and a teacher's own choice is
   * the only thing that ever sets it.
   */
  themeId?: import('../deckTheme.ts').DeckThemeId;
}

export interface ClassGameConfig {
  teamCount: number;
  /** Scoreable questions in the deck — the ledger's upper bound. */
  questionCount: number;
  /** The deck's language, which team names follow — an English game in an Arabic UI. */
  isAr?: boolean;
}

export interface ClassroomActivityRequest {
  grade: string;
  subject: string;
  topic: string;
  activityType: string;
  duration: number;
  difficulty: 'easy' | 'standard' | 'advanced';
  groupType: 'individual' | 'pairs' | 'groups' | 'whole-class';
  teachingGoal: 'warm-up' | 'practice' | 'revision' | 'assessment' | 'critical-thinking';
  language: 'arabic' | 'english';
  /**
   * Whether the room has a projector for the deck, or only a board. Decides
   * whether the activity asks the teacher to print what the slides already
   * show — see applyClassroomSetup in classroomRouting.ts.
   */
  classroomSetup?: 'screen' | 'board';
  additionalContext?: string;
  /** Catalog unit id, so the server can ground the prompt — see `AIRequest.unitId`. */
  unitId?: string;
  /** See the identically named fields on `AIRequest` — same meaning, same
   *  reasons; this request type predates the shared one and has never been
   *  merged with it. */
  lessonId?: string;
  bookFigureCount?: number;
  contextSource?: 'curriculum' | 'teacher';
  regenerate?: boolean;
  avoid?: string[];
  excludeVariantIds?: string[];
  /**
   * How many questions to generate. Honoured by 'quick-check', which defaults
   * to 4 — the size of a standalone whole-class check. Slides Maker asks for
   * more because it splits them across the lesson: two checks mid-lesson and
   * a three-question exit ticket need five distinct items, and reusing a
   * mid-lesson question as an exit-ticket question would measure nothing.
   */
  numQuestions?: number;
  /** A unit / semester / book revision session — see `AIRequest.scope`. Absent for one lesson. */
  scope?: AIRequest['scope'];
  /** The lessons of that scope (no `slots` — see `buildScopeRequest`). Absent for one lesson. */
  coverage?: AIRequest['coverage'];
}

/**
 * Whether a request is for a revision session over a unit, a semester or the
 * whole book rather than one lesson.
 *
 * Read from `scope` alone — there is no separate flag: the scope key is
 * already in the cache key, and a lesson request (no `scope`) must stay
 * byte-identical. The teaching tools' offline generators branch on this and
 * the server's `revisionClauseAr/En` on the same field.
 */
export function isRevisionRequest(req: { scope?: { kind: string } | null }): boolean {
  return !!req.scope;
}

/**
 * A deck built directly from the teacher's own free-text description, not a
 * curriculum topic — see `app/ai-tools/prompt-slides.tsx`. Deliberately not
 * an extension of `ClassroomActivityRequest`: there is no lesson to ground,
 * no book to prefer over the model, and no `unitId`/`lessonId`/`excludeVariantIds`
 * because this request is never pooled (see `routes/generate.ts` on the server —
 * the prompt is carried as `additionalContext` with `contextSource: 'teacher'`
 * forced server-side specifically so it is never shared between teachers).
 */
export interface PromptSlidesRequest {
  /** The teacher's own words — the entire spec for the deck. */
  prompt: string;
  grade: string;
  subject: string;
  language: 'arabic' | 'english';
  /** Capped at 20 both here and server-side; left unset lets the model pick 6–10. */
  slideCount?: number;
  /** Same meaning as `ClassroomActivityRequest.classroomSetup`. */
  classroomSetup?: 'screen' | 'board';
  regenerate?: boolean;
  avoid?: string[];
}

/**
 * One clarifying question the teacher answers by tapping, before the deck is
 * generated. Shaped to match `ClarificationOption` in `teachingAssistant.ts` —
 * same idea, except the labels arrive already in the teacher's language
 * because the server wrote them, so there is no ar/en pair to carry.
 */
export interface PromptSlidesQuestion {
  id: string;
  question: string;
  options: { id: string; label: string }[];
}

/** What the teacher tapped: question id → option label, in their language. */
export type PromptSlidesAnswers = Record<string, string>;

// ─── Lesson Flow Engine ──────────────────────────────────────────────────────

/**
 * A complete, coherent lesson journey generated in one tap.
 * Each field is the output of an individual generator, aligned to the same
 * topic, grade, and duration.
 */
export interface LessonFlowOutput {
  topic: string;
  grade: string;
  subject: string;
  duration: number;
  /** Learning objectives extracted from the lesson plan generator. */
  objectives: string[];
  /** 10-min warm-up activity to open the lesson. */
  warmup: ActivityOutput;
  /** Main interactive classroom activity. */
  activity: ActivityOutput;
  /** Teacher-led guided practice notes (rich text). */
  guidedPractice: string;
  /** Student worksheet for independent practice. */
  worksheet: WorksheetOutput;
  /** 3-question exit ticket to close the lesson. */
  exitTicket: QuizOutput;
}

/**
 * Per-call options every generator accepts.
 *
 * `signal` exists so a teacher who presses Cancel actually stops the request
 * rather than only stopping the spinner. That distinction matters more here
 * than in most apps: live generation is metered against `AI_BUDGET_USD`, so a
 * cancel that abandoned the UI while the request ran on would keep spending
 * against a cap the teacher thinks they just protected.
 */
/**
 * The explanation section of a Slides Maker deck, from
 * `/generate/lesson-teaching` (api-server `lib/lessonTeachingPrompt.ts`).
 *
 * Model output, so every field is optional here even where the prompt asks
 * for it: `buildLessonDeck` cleans it through `usableTeaching` and places only
 * what survives.
 */
export interface LessonTeachingOutput {
  hook?: { question?: string; teacherNote?: string };
  concepts?: {
    title?: string; points?: string[]; teacherNote?: string; misconception?: string;
    /** `{ layout, [layout]: payload }` — drawn instead of the points when the gate accepts it. */
    shape?: Record<string, unknown>;
    icon?: string;
    chart?: unknown;
    /** An English photo-search phrase. */
    photo?: string;
    /** A drawing (graph or vectors); gated by `resolveFigure` where it is used. */
    visual?: unknown;
  }[];
  workedExample?: {
    problem?: string; steps?: string[]; answer?: string;
    /** A drawing (graph or vectors); gated by `resolveFigure` where it is used. */
    visual?: unknown;
  };
  practice?: { problem?: string; hint?: string; answer?: string };
  /** A student's wrong solution built from a real misconception, for «اكتشف الخطأ». */
  mistake?: { claim?: string; hint?: string; answer?: string };
}

export interface GenerateOptions {
  signal?: AbortSignal;
  /** The caller labels and adds book material itself (the deck builder), so skip `bookFirst.ts`. */
  plain?: boolean;
}

export type { InfographicOutput } from './infographic.ts';
import type { InfographicOutput } from './infographic.ts';
import type { FormatKind } from '@workspace/math-practice';
import type { Figure } from '@workspace/figure';
import type { PlanValue } from '@workspace/curriculum/values';
import type { TeachingStyleValue } from '@workspace/lesson-style';
import type { PhotoCredit } from '../photoCredit.ts';

export abstract class AIService {
  abstract generateLessonPlan(req: AIRequest, opts?: GenerateOptions): Promise<LessonPlanOutput>;
  abstract generateWorksheet(req: AIRequest, opts?: GenerateOptions): Promise<WorksheetOutput>;
  abstract generateQuiz(req: AIRequest, opts?: GenerateOptions): Promise<QuizOutput>;
  abstract generateHomework(req: AIRequest, opts?: GenerateOptions): Promise<WorksheetOutput>;
  abstract generateActivity(req: AIRequest, opts?: GenerateOptions): Promise<ActivityOutput>;
  abstract generateClassroomActivity(req: ClassroomActivityRequest, opts?: GenerateOptions): Promise<ClassroomActivity>;
  abstract generateInfographic(req: AIRequest, opts?: GenerateOptions): Promise<InfographicOutput>;
  // `generatePromptSlides` is deliberately NOT here. Every generator above has
  // an offline twin in MockAIService; prompt-slides does not, because the only
  // honest offline deck it could produce was a page of "edit this text"
  // placeholders that teachers read as a broken feature. It lives on
  // RemoteAIService alone and fails loudly when the model cannot be reached.
}
