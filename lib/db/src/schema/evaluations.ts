/**
 * Evaluation authoring — the evaluation and its questions.
 *
 * The one structural decision worth stating: everything type-specific about a
 * question lives in jsonb (`body`, `expectedAnswer`, `rubric`), and the columns
 * stay the same for all eight assessment types. A ninth type is then one module
 * in the question-type registry plus one string — not a migration and a new set
 * of nullable columns that only apply to some rows.
 */
import {
  pgTable,
  text,
  timestamp,
  uuid,
  boolean,
  integer,
  numeric,
  jsonb,
  index,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { users } from "./users";
import { classGroups } from "./students";
import { levelScales, type CompetencyKey } from "./assessmentConfig";

export type EvaluationStatus = "draft" | "published" | "closed";
export type Difficulty = "basic" | "standard" | "advanced";

export type QuestionType =
  | "multiple_choice"
  | "true_false"
  | "matching"
  | "fill_blank"
  | "short_answer"
  | "open_ended"
  | "problem_solving"
  | "practical_task"
  /**
   * Read a printed passage aloud; the recording is transcribed and compared to
   * the passage. The one type whose prompt IS the answer key, which is why it
   * keeps its reference text in `body` and leaves `expectedAnswer` empty —
   * see `questionTypes.ts`.
   *
   * The column is `text()`, not a pg enum, so adding this needs no schema push.
   */
  | "read_aloud"
  /**
   * Dictation (إملاء). The prompt is spoken, not printed: the student hears a
   * word or sentence and writes it (`body.mode` = "write", grades 3 and up), or
   * taps the correctly spelled one among near-miss spellings (`mode` =
   * "choice", grades 1–2, who cannot yet type).
   *
   * Audio is optional. Without it the question means "the teacher reads it
   * aloud", which is how إملاء has always been taught and is the only mode that
   * works on a native device or in a room with one screen.
   *
   * Graded by a strict Arabic comparator that deliberately does not use
   * `normalizeArabic` — see `modules/assessment/dictation.ts`, which folds none
   * of the letters a spelling test is about.
   *
   * The column is `text()`, not a pg enum, so adding this needs no schema push.
   */
  | "dictation";

/**
 * How a question's marks are decided.
 *  deterministic     — exact/normalized comparison. Not a judgement.
 *  math_equivalence  — SymPy proves the student's answer equals the key.
 *  ai_rubric         — a model judges against a rubric. Carries confidence.
 *  manual            — teacher only (e.g. an offline practical task).
 */
export type GradingMode = "deterministic" | "math_equivalence" | "ai_rubric" | "manual";

/** Where the question came from. Matters for trust and for regeneration. */
export type QuestionSource = "ai" | "teacher" | "ai_edited";

export const evaluations = pgTable(
  "evaluations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teacherId: uuid("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default(""),
    titleAr: text("title_ar").notNull().default(""),

    /**
     * Short code a student types, or the tail of the link they open. Issued at
     * publish time and unique across every teacher, so a code identifies one
     * exam without a login. Null until published: an unpublished exam has no
     * link, because there is nothing to sit yet.
     *
     * The roster the link offers comes from `classGroupId` below — which is
     * why an exam must be attached to a class before it can be handed out.
     */
    shareCode: text("share_code").unique(),

    /**
     * When the link stops opening. Refreshed on every publish.
     *
     * `GET /take/:code` returns the class roster — every student's display
     * name — to anyone holding the code, with no login. That is the accepted
     * price of a link a teacher can write on a board for thirty students. What
     * was not accepted, and was simply never decided, is that the price ran
     * forever: the only check was `status === "published"`, so one photograph
     * of a whiteboard exposed a list of minors for as long as the exam existed.
     * `classGroups.joinCode` has had an expiry since it was written; this is
     * the same idea arriving late.
     *
     * Nullable, and null means no expiry — so every exam published before this
     * column existed keeps working exactly as it did. Closing those is a
     * backfill, which is a decision about live classrooms rather than a
     * migration, and it is written down in the PR that added this.
     *
     * Re-publishing extends it rather than issuing a new code: the code itself
     * is deliberately stable across re-publishes (see the publish route), so a
     * teacher who edits a paper the day before a sitting should not find the
     * link they already handed out has a week less life than they expect.
     */
    shareCodeExpiresAt: timestamp("share_code_expires_at", { withTimezone: true }),

    /**
     * The class this exam belongs to, chosen by the teacher after the fact —
     * never at authoring time. Same shape and same reasoning as
     * `saved_materials.class_group_id`: `SET NULL` because archiving a class
     * must not take the exam record with it, and one class per exam because a
     * paper used with two sections gets duplicated, which is the trade already
     * accepted for materials. Promote to `evaluation_assignments` (which has
     * carried this shape since Phase 4 and still has no writer) only if
     * teachers actually ask to share one paper across sections.
     */
    classGroupId: uuid("class_group_id").references(() => classGroups.id, {
      onDelete: "set null",
    }),

    // Curriculum scope — ids from @workspace/curriculum, resolved server-side.
    gradeId: text("grade_id").notNull(),
    subjectId: text("subject_id").notNull(),
    bookId: text("book_id").notNull(),
    unitId: text("unit_id"),
    lessonId: text("lesson_id"),
    /** At least one. Generation refuses to run unscoped. */
    objectiveIds: jsonb("objective_ids").$type<string[]>().notNull().default([]),

    difficulty: text("difficulty").$type<Difficulty>().notNull().default("standard"),
    targetQuestionCount: integer("target_question_count").notNull().default(10),
    /**
     * The total the teacher wants the paper out of (20, 40, 100…), or null to
     * keep what the generated questions add up to. Generation scales the
     * generated questions' marks to it (`marksTotal.ts`); a later edit to one
     * question's marks changes `totalMarks` and not this.
     */
    targetTotalMarks: integer("target_total_marks"),
    assessmentTypes: jsonb("assessment_types").$type<QuestionType[]>().notNull().default([]),
    language: text("language").notNull().default("ar"),

    status: text("status").$type<EvaluationStatus>().notNull().default("draft"),
    /**
     * Bumped when a published evaluation is edited. In-flight attempts keep the
     * snapshot they started with, so a mid-flight edit cannot corrupt a result
     * that is already half-answered.
     */
    version: integer("version").notNull().default(1),

    levelScaleId: uuid("level_scale_id").references(() => levelScales.id),
    timeLimitMin: integer("time_limit_min"),

    /**
     * When the sitting is planned — "YYYY-MM-DD" and an optional "HH:MM", plain
     * text like the schedule and plan tables so a day compares equal to the
     * calendar's local-date keys. Both null for the many exams that were never
     * given a day.
     *
     * Planning data, not access control: it does not open or close the student
     * link (`status` and `shareCodeExpiresAt` do that). It exists so teachers at
     * one school can see each other's dates and avoid putting a grade through
     * two exams on the same day — see `lib/examClashes.ts`. A time never exists
     * without a date (`lib/examDate.ts`).
     */
    examDate: text("exam_date"),
    examTime: text("exam_time"),
    shuffleQuestions: boolean("shuffle_questions").notNull().default(false),
    releaseResultsToStudent: boolean("release_results_to_student").notNull().default(false),
    /**
     * The teacher let students review this exam's answers: each question with
     * their answer, the correct one and, where prepared, `workedSteps`. Only on
     * a closed exam (`solutionsDecision`), cleared when it is re-published, and
     * read together with `releaseResultsToStudent` (`studentReviewReady`).
     */
    showSolutionsToStudent: boolean("show_solutions_to_student").notNull().default(false),
    /**
     * «تغذية راجعة فورية»: a student sees, as soon as they hand in, which
     * questions they got right and wrong — their own answer and the marks, never
     * the correct answer or the steps, which still wait for a closed exam and
     * `showSolutionsToStudent` (`modules/assessment/answerReview.ts`,
     * `feedbackReady`). A per-question mark is a mark, so it also needs the
     * results released: turning this on releases them (and publishing an exam
     * with it on does too), and hiding the results hides the feedback.
     */
    instantFeedback: boolean("instant_feedback").notNull().default(false),

    /** Denormalized sum of question marks; recomputed on every question write. */
    totalMarks: numeric("total_marks", { precision: 6, scale: 2 }).notNull().default("0"),

    /** Exact request handed to the generator — makes a result reproducible. */
    generationParams: jsonb("generation_params").$type<Record<string, unknown>>().notNull().default({}),
    generator: text("generator").$type<"mock" | "llm" | "worksheet">().notNull().default("mock"),
    modelId: text("model_id"),

    publishedAt: timestamp("published_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    /**
     * Soft delete from the teacher's lists. Only a draft or a closed exam can be
     * archived (`canArchiveEvaluation`), so the student link is already dead; the
     * attempts, results and what students and parents see are untouched.
     */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    /**
     * Set while a question-generation request for this exam is running, cleared
     * when it answers (`POST /evaluations/:id/generate`). A second request that
     * finds it set — the app gives up after 45 s and the teacher taps again while
     * the model is still writing — is refused instead of starting a second model
     * call. A claim older than the route's `GENERATION_CLAIM_MS` is treated as
     * dead, so a crashed instance cannot lock an exam for good.
     */
    generatingSince: timestamp("generating_since", { withTimezone: true }),
    /**
     * The exam this one re-checks, when a teacher made it from the class's gaps on
     * that exam («اختبار قصير للتحقق»). Otherwise an ordinary evaluation: publish,
     * marking, insights and the gate all treat it as one. `SET NULL`, so deleting
     * the source never takes the retest with it.
     */
    retestOfId: uuid("retest_of_id").references((): AnyPgColumn => evaluations.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    index("evaluations_retest_of_idx").on(t.retestOfId),
    index("evaluations_teacher_idx").on(t.teacherId),
    index("evaluations_status_idx").on(t.status),
    index("evaluations_exam_date_idx").on(t.examDate),
  ],
);

export const evaluationQuestions = pgTable(
  "evaluation_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    evaluationId: uuid("evaluation_id")
      .notNull()
      .references(() => evaluations.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull().default(0),
    type: text("type").$type<QuestionType>().notNull(),

    /** Type-specific prompt/options/scenario. See the plan doc §2.5. */
    body: jsonb("body").$type<Record<string, unknown>>().notNull().default({}),
    /** Answer key. **Never** included in a student-facing projection. */
    expectedAnswer: jsonb("expected_answer").$type<Record<string, unknown>>().notNull().default({}),
    /** Required when gradingMode is 'ai_rubric'. Also never sent to a student. */
    rubric: jsonb("rubric").$type<Record<string, unknown> | null>(),

    objectiveId: text("objective_id").notNull(),
    /**
     * The competency this question actually measures. Carried per question
     * rather than inherited from the objective, because most catalog objectives
     * have a defaulted Bloom's level — inheriting would put nearly every
     * question in one competency and make the breakdown meaningless.
     */
    competencyKey: text("competency_key").$type<CompetencyKey>().notNull(),
    skill: text("skill"),
    difficulty: text("difficulty").$type<Difficulty>().notNull().default("standard"),
    marks: numeric("marks", { precision: 5, scale: 2 }).notNull().default("1"),
    gradingMode: text("grading_mode").$type<GradingMode>().notNull().default("deterministic"),
    source: text("source").$type<QuestionSource>().notNull().default("ai"),

    /** Model, prompt hash, generation timestamp — provenance for AI output. */
    aiMetadata: jsonb("ai_metadata").$type<Record<string, unknown> | null>(),
    /**
     * SymPy's verdict on the ANSWER KEY at authoring time. A key the verifier
     * contradicts is dropped before a teacher ever sees the question.
     */
    verification: jsonb("verification").$type<Record<string, unknown> | null>(),
    /**
     * How to reach the key, step by step, for the students' review — written by
     * the model on the teacher's request (`POST /evaluations/:id/worked-steps`),
     * ending at the key it was given. Unchecked: the teacher reads it first.
     */
    workedSteps: jsonb("worked_steps").$type<string[] | null>(),

    /** Soft delete: a published evaluation's questions may be referenced by attempts. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    index("evaluation_questions_eval_order_idx").on(t.evaluationId, t.orderIndex),
    index("evaluation_questions_objective_idx").on(t.objectiveId),
  ],
);

export const insertEvaluationSchema = createInsertSchema(evaluations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  publishedAt: true,
  closedAt: true,
  archivedAt: true,
});

export const insertEvaluationQuestionSchema = createInsertSchema(evaluationQuestions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
});

export type Evaluation = typeof evaluations.$inferSelect;
export type InsertEvaluation = z.infer<typeof insertEvaluationSchema>;
export type EvaluationQuestion = typeof evaluationQuestions.$inferSelect;
export type InsertEvaluationQuestion = z.infer<typeof insertEvaluationQuestionSchema>;
