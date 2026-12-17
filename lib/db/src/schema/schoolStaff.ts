import { index, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";
import { users } from "./users";

export type SchoolStaffRole = "manager";

/**
 * Who manages a school — a permission on an ordinary teacher account, not a role
 * (spec 2026-12-04-school-manager-design.md §1). In v1 a manager is also a member
 * (`users.school_id`) of the school; moving a teacher out deletes the row
 * (api-server lib/schoolMembership.ts `setTeacherSchool`). `subject_ids` is for
 * subject coordinators later: null means every subject, and nothing reads it yet.
 */
export const schoolStaff = pgTable(
  "school_staff",
  {
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<SchoolStaffRole>().notNull().default("manager"),
    subjectIds: jsonb("subject_ids").$type<string[] | null>(),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [primaryKey({ columns: [t.schoolId, t.userId] }), index("school_staff_user_idx").on(t.userId)],
);

/**
 * A teacher waiting to join a school. A row here, never a status on membership —
 * the same rule as `roster_link_requests`: nothing that reads `users.school_id`
 * (the exam calendar, every manager read) can see it, so waiting grants nothing
 * by construction. One open request per teacher.
 */
export const schoolJoinRequests = pgTable(
  "school_join_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    teacherId: uuid("teacher_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [unique("school_join_requests_teacher_unique").on(t.teacherId), index("school_join_requests_school_idx").on(t.schoolId)],
);
