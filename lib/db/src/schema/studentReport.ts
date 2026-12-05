/**
 * The whole-student report's two stored things (the rest is computed on read):
 * a teacher's rating of one student on one skill for one semester, and a
 * teacher's short note for the semester. Teacher-only in phase 1 — no family
 * or student read path exists. See
 * docs/superpowers/specs/2026-12-04-student-report-design.md.
 *
 * `skill` is the KEY from lib/student-report (text, like `competency_key`, so a
 * skill is a code change and not a migration). "Unrated" is NO ROW: a default
 * would read as «يحتاج إلى دعم».
 */
import { sql } from "drizzle-orm";
import { check, index, pgTable, smallint, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";
import { classGroups, students } from "./students";

export const studentSkillRatings = pgTable(
  "student_skill_ratings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** A roster row (`students.id`), keyed the way `homework_completions` is. */
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    classGroupId: uuid("class_group_id")
      .notNull()
      .references(() => classGroups.id, { onDelete: "cascade" }),
    /** 1 or 2 — see `semesterOf` in lib/student-report. */
    semester: smallint("semester").notNull(),
    skill: text("skill").notNull(),
    /** 1 to 4. */
    level: smallint("level").notNull(),
    ratedBy: uuid("rated_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    unique("student_skill_ratings_unique").on(t.studentId, t.classGroupId, t.semester, t.skill),
    index("student_skill_ratings_class_semester_idx").on(t.classGroupId, t.semester),
    check("student_skill_ratings_level_range", sql`${t.level} between 1 and 4`),
    check("student_skill_ratings_semester_range", sql`${t.semester} in (1, 2)`),
  ],
);

export const studentReportNotes = pgTable(
  "student_report_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    classGroupId: uuid("class_group_id")
      .notNull()
      .references(() => classGroups.id, { onDelete: "cascade" }),
    semester: smallint("semester").notNull(),
    /** Plain text, at most 600 characters (REPORT_NOTE_MAX); the routes enforce it. */
    note: text("note").notNull(),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    unique("student_report_notes_unique").on(t.studentId, t.classGroupId, t.semester),
    check("student_report_notes_semester_range", sql`${t.semester} in (1, 2)`),
  ],
);

export type StudentSkillRating = typeof studentSkillRatings.$inferSelect;
export type StudentReportNote = typeof studentReportNotes.$inferSelect;
