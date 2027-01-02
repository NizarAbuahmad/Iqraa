import { check, index, integer, pgTable, primaryKey, smallint, text, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { schools } from "./schools";
import { users } from "./users";

export type AppraisalStatus = "draft" | "final";

/**
 * A school manager's appraisal of one of the school's teachers (spec 2026-12-29-teacher-appraisal-design.md §3).
 * The appraisal belongs to the SCHOOL: when the teacher leaves it stays (read-only, «معلم سابق»), and
 * `teacher_id` goes null if the account is deleted. A final row is frozen — a correction is a NEW row that
 * names the old one in `supersedes_id`. Deferred from row-level security like material_reviews: access is
 * decided in code (api-server lib/teacherAppraisals.ts) because a manager reads other teachers' rows.
 */
export const teacherAppraisals = pgTable(
  "teacher_appraisals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    teacherId: uuid("teacher_id").references(() => users.id, { onDelete: "set null" }),
    managerId: uuid("manager_id").references(() => users.id, { onDelete: "set null" }),
    /** Which criteria list (api-server lib/appraisalCriteria.ts) the ratings were written against. */
    criteriaVersion: integer("criteria_version").notNull().default(1),
    status: text("status").$type<AppraisalStatus>().notNull().default("draft"),
    /** Empty string when there is none (not nullable: one less state to read). */
    overallComment: text("overall_comment").notNull().default(""),
    finalisedAt: timestamp("finalised_at", { withTimezone: true }),
    supersedesId: uuid("supersedes_id").references((): AnyPgColumn => teacherAppraisals.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    index("teacher_appraisals_school_teacher_idx").on(t.schoolId, t.teacherId, t.createdAt),
    index("teacher_appraisals_teacher_idx").on(t.teacherId),
    index("teacher_appraisals_supersedes_idx").on(t.supersedesId),
    check("teacher_appraisals_status_check", sql`${t.status} in ('draft', 'final')`),
  ],
);

/** One criterion's rating (1–4) and optional note. Written only while the appraisal is a draft. */
export const teacherAppraisalRatings = pgTable(
  "teacher_appraisal_ratings",
  {
    appraisalId: uuid("appraisal_id").notNull().references(() => teacherAppraisals.id, { onDelete: "cascade" }),
    /** An id from the criteria constant; validated by the route, not by a foreign key. */
    criterion: text("criterion").notNull(),
    rating: smallint("rating").notNull(),
    note: text("note").notNull().default(""),
  },
  t => [
    primaryKey({ columns: [t.appraisalId, t.criterion] }),
    check("teacher_appraisal_ratings_rating_range", sql`${t.rating} between 1 and 4`),
  ],
);

export type TeacherAppraisalRow = typeof teacherAppraisals.$inferSelect;
export type TeacherAppraisalRatingRow = typeof teacherAppraisalRatings.$inferSelect;
