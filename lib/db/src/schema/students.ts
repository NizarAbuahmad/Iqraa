/**
 * Roster — classes and students.
 *
 * A student row is still, first, **a name a teacher wrote down**: it needs no
 * account to exist and most never have one. That was once the whole story —
 * authenticating minors buys consent handling, password recovery for
 * fifteen-year-olds and a parent-facing support surface, none of which helps
 * anyone learn anything — and it is why an evaluation is delivered by link,
 * with the link itself as the identity (see `attempts.accessTokenHash`).
 *
 * Since 2026-09-04 a student or parent *may additionally* claim a row and get
 * a real `users` account: `claimCode` below is minted by the teacher, and
 * `rosterLinks` (schema/messaging.ts) records who claimed what. That exists so
 * in-app messaging has someone to address, and nothing else here depends on
 * it — a roster whose rows are all unclaimed behaves exactly as it did before.
 *
 * Everything here is owned by a teacher. There is still no tenant layer: a class,
 * a student and a roster are one teacher's. `schools` (schema/schools.ts) exists
 * only to widen one read — a colleague's exam dates, `GET /exam-calendar` — and
 * grants no access to anything in this file.
 */
import { pgTable, text, timestamp, uuid, index, unique, jsonb, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { users } from "./users";

export const classGroups = pgTable(
  "class_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teacherId: uuid("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull().default(""),
    /** Curriculum ids from `@workspace/curriculum` (e.g. 'grade-10'). */
    gradeId: text("grade_id").notNull().default(""),
    /** The primary subject — always `subjectIds[0]` (or '') for rows written since subjectIds existed. Kept for every reader of the single field. */
    subjectId: text("subject_id").notNull().default(""),
    /**
     * Every subject this teacher teaches this class. A Grade 1–3 class teacher
     * teaches one section several subjects; one subject per class made them
     * re-type the roster once per subject. Empty on rows from before this
     * column — readers fall back to `[subjectId]` (api-server
     * `lib/classSubjects.ts`) rather than relying on a backfill.
     */
    subjectIds: jsonb("subject_ids").$type<string[]>().notNull().default([]),
    academicYear: text("academic_year").notNull().default(""),
    /**
     * One shared code for the whole class: the joiner types it and picks their
     * own name off this class's roster. Reverses the deferral in
     * docs/student-evaluation-module-plan.md — minting one code per student was
     * six taps each, thirty times, and it was the reason nobody had contacts to
     * put in a group.
     *
     * The objection that deferred it (a code attached to the wrong name) is
     * paid for, not wished away: a name already held by a student account
     * cannot be claimed again — see lib/claimDecision.ts in the api-server.
     *
     * COMPLETE IN CODE, STILL SWITCHED OFF as of 2026-09-06. Minting
     * (POST /classes/:id/join-code), the public lookup (GET /auth/join/:code)
     * and the undo for a wrong claim (DELETE /students/:id/links/:userId) all
     * exist, and both columns are present in production and locally — verified
     * by an information_schema query, not by `verify-schema`, which checks
     * table names only and would report `ok` with a column missing.
     *
     * What still gates it is `STUDENT_ACCOUNTS`: false, so every one of those
     * routes answers 403. Turning it on is not a config change — legal.ts
     * states in print that no minor holds an account.
     *
     * Expiry is not optional here the way it might look. This code is the key
     * to an *unauthenticated* endpoint that lists children's names, so
     * regenerating is revocation on purpose and expiry is revocation by default
     * when a teacher never comes back. Longer-lived than `students.claimCode`'s
     * 30 days: a class code goes on the whiteboard in week 1 and gets redeemed
     * by stragglers in week 6.
     *
     * ponytail: fixed 180-day TTL. Make it per-class if a school's term dates
     * ever need to drive it.
     */
    joinCode: text("join_code").unique(),
    joinCodeExpiresAt: timestamp("join_code_expires_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    /**
     * «هدف الصف»: the class's weekly on-time-homework target, one of 50/60/70/80/90/100, or null for
     * no goal. Only the target is stored; each week's numbers are computed from homework and
     * homework_completions (docs/superpowers/specs/2026-12-13-class-goal-design.md).
     */
    homeworkGoalPercent: integer("homework_goal_percent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [index("class_groups_teacher_idx").on(t.teacherId)],
);

export const students = pgTable(
  "students",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teacherId: uuid("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    /**
     * The name in Arabic script, or '' when the teacher hasn't written it.
     * Rosters are often typed in Latin letters, and an Arabic parent letter
     * that greets «ولي أمر الطالب ahmad» reads as a mistake; the letter uses
     * this when it is Arabic and falls back to `displayName`. Never derived
     * from `displayName` — transliterating a real child's name would guess it.
     */
    displayNameAr: text("display_name_ar").notNull().default(""),
    /** School register number or similar. Optional, teacher's own reference. */
    externalRef: text("external_ref"),
    gradeId: text("grade_id").notNull().default(""),
    /**
     * The teacher's running note on this child — one field, overwritten, not a
     * history. What a teacher wants at a parent evening is the current picture
     * ("improving on word problems, still rushes"), and a timeline of every
     * edit is a bigger thing to build, read, and delete from.
     *
     * Distinct from `attempts.teacherComment`, which is about one sitting.
     * This one outlives any single test.
     *
     * ponytail: no history. Add a notes table if a teacher asks to see how a
     * child changed across the term.
     */
    teacherNote: text("teacher_note").notNull().default(""),
    /**
     * 'male' | 'female', or '' when the teacher hasn't said. Arabic inflects
     * almost every clause of a letter home for it, so the parent-letter tool
     * asks once and keeps the answer here. Never inferred from the name —
     * guessing would misgender a real child.
     */
    gender: text("gender").notNull().default(""),
    /**
     * A short code the teacher hands to a parent or the student themself, so
     * their self-serve signup can link to this exact roster row instead of
     * creating a dangling account. Mirrors `classGroups.joinCode`. Plain text,
     * not hashed like `attempts.accessTokenHash` — this grants a chat-linking
     * claim, not exam-answering access, so it's shared the same low-stakes
     * way a teacher already shares a join code.
     */
    claimCode: text("claim_code").unique(),
    claimCodeExpiresAt: timestamp("claim_code_expires_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [index("students_teacher_idx").on(t.teacherId)],
);

/**
 * Many-to-many on purpose: one student sits in several subjects, and the same
 * teacher may take them for more than one. Modelling a student as belonging to
 * a single class would force duplicate student rows and split their history.
 */
export const classMemberships = pgTable(
  "class_memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    classGroupId: uuid("class_group_id")
      .notNull()
      .references(() => classGroups.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    unique("class_memberships_unique").on(t.classGroupId, t.studentId),
    index("class_memberships_student_idx").on(t.studentId),
  ],
);

export const insertClassGroupSchema = createInsertSchema(classGroups).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export const insertStudentSchema = createInsertSchema(students).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export type ClassGroup = typeof classGroups.$inferSelect;
export type InsertClassGroup = z.infer<typeof insertClassGroupSchema>;
export type Student = typeof students.$inferSelect;
export type InsertStudent = z.infer<typeof insertStudentSchema>;
export type ClassMembership = typeof classMemberships.$inferSelect;
