/**
 * The question bank: reusable questions a teacher can put on a paper.
 *
 * One table for two audiences. `owner_id IS NULL` is the shared catalog (book
 * items, admin-approved questions); a non-null `owner_id` is one teacher's own
 * question. RLS (migration 0038) lets a teacher read approved catalog rows and
 * their own, and write only their own private rows; the catalog is written
 * through the owner connection (systemDb) only.
 *
 * Question columns mirror `evaluation_questions` so a bank question can become
 * one without translation. `key_basis` says HOW the key was established —
 * never set 'verified' from a code-computed fallback.
 */
import { sql } from "drizzle-orm";
import {
  pgTable, text, timestamp, uuid, numeric, jsonb, index, uniqueIndex, check,
} from "drizzle-orm/pg-core";
import { users } from "./users";
import type { QuestionType, Difficulty } from "./evaluations";
import type { CompetencyKey } from "./assessmentConfig";

export type BankVisibility = "catalog" | "private"; // "school" is reserved: the API rejects it
export type BankStatus = "draft" | "approved" | "retired";
export type BankKeyBasis =
  | "verified" | "computed" | "book-key" | "admin_approved_ai" | "ai_unchecked" | "teacher";
export type BankOrigin = "book" | "ai_batch" | "saved_from_paper" | "typed";
export type BankGradingMode = "deterministic" | "math_equivalence" | "ai_rubric" | "manual";

export const bankQuestions = pgTable(
  "bank_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** null = shared catalog. */
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "cascade" }),
    visibility: text("visibility").$type<BankVisibility>().notNull().default("private"),
    /** KB lesson id (never a title). */
    lessonId: text("lesson_id").notNull(),
    type: text("type").$type<QuestionType>().notNull(),
    body: jsonb("body").notNull(),
    expectedAnswer: jsonb("expected_answer").notNull(),
    rubric: jsonb("rubric"),
    difficulty: text("difficulty").$type<Difficulty>().notNull().default("standard"),
    marks: numeric("marks", { precision: 5, scale: 2 }).notNull().default("1"),
    gradingMode: text("grading_mode").$type<BankGradingMode>().notNull().default("manual"),
    objectiveId: text("objective_id"),
    competencyKey: text("competency_key").$type<CompetencyKey>(),
    keyBasis: text("key_basis").$type<BankKeyBasis>().notNull(),
    /** What a verifier or the book page said; shape is the source's own. */
    verification: jsonb("verification"),
    status: text("status").$type<BankStatus>().notNull().default("draft"),
    origin: text("origin").$type<BankOrigin>().notNull(),
    /** e.g. the book item id; makes a seed idempotent. */
    originRef: text("origin_ref"),
    /** sha256 of the normalised stem; see modules/questionBank/stemHash.ts. */
    stemHash: text("stem_hash").notNull(),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [
    // One stem once per owner per lesson. Catalog rows share owner NULL, which
    // a plain unique index treats as distinct — hence the COALESCE form.
    uniqueIndex("bank_questions_owner_lesson_stem_uq").on(
      sql`coalesce(${t.ownerId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      t.lessonId,
      t.stemHash,
    ),
    // origin_ref identifies a catalog item (the book item id) and nothing else: scoped to the catalog, a teacher's
    // private rows (e.g. several questions saved from one paper) never clash with it or with each other.
    uniqueIndex("bank_questions_origin_ref_uq")
      .on(t.origin, t.originRef)
      .where(sql`${t.originRef} is not null and ${t.ownerId} is null`),
    index("bank_questions_lesson_idx").on(t.lessonId, t.status),
    index("bank_questions_owner_idx").on(t.ownerId),
    check("bank_questions_visibility_chk", sql`${t.visibility} in ('catalog','private')`),
    check("bank_questions_status_chk", sql`${t.status} in ('draft','approved','retired')`),
    check(
      "bank_questions_key_basis_chk",
      sql`${t.keyBasis} in ('verified','computed','book-key','admin_approved_ai','ai_unchecked','teacher')`,
    ),
    check("bank_questions_origin_chk", sql`${t.origin} in ('book','ai_batch','saved_from_paper','typed')`),
    // book and ai_batch questions exist only in the catalog; a private row can never claim them.
    check("bank_questions_catalog_origin_chk", sql`${t.origin} not in ('book','ai_batch') or ${t.visibility} = 'catalog'`),
    // catalog rows have no owner; private rows must have one.
    check(
      "bank_questions_owner_visibility_chk",
      sql`(${t.visibility} = 'catalog' and ${t.ownerId} is null) or (${t.visibility} = 'private' and ${t.ownerId} is not null)`,
    ),
  ],
);

export type BankQuestionRow = typeof bankQuestions.$inferSelect;
export type BankQuestionInsert = typeof bankQuestions.$inferInsert;
