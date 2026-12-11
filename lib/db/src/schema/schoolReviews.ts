import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";
import { users } from "./users";

export type ReviewSourceKind = "evaluation" | "homework" | "saved_material" | "class_resource" | "teaching_plan";
export type ReviewOrigin = "teacher_sent" | "manager_opened";
export type ReviewStatus = "pending" | "commented" | "approved";
export type ReviewSide = "teacher" | "manager";

/**
 * The frozen copy a review is about (spec 2026-12-04-school-manager-design.md §1). Taken when
 * a teacher sends an item with «أرسل للمدير» or a manager opens something that reached
 * students; sanitised on write (api-server lib/reviewSnapshot.ts), so nothing here names a
 * student or carries a share or join code. A review belongs to the SCHOOL: when the teacher
 * leaves, it stays (read-only, «معلم سابق»), and `teacher_id` is set null if the account goes.
 * Sending an item again after editing it is a new row; the earlier one stays as history.
 * Deferred from row-level security like school_staff: reads are checked in code
 * (api-server lib/schoolReviews.ts) because a manager reads other teachers' reviews.
 */
export const materialReviews = pgTable(
  "material_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    teacherId: uuid("teacher_id").references(() => users.id, { onDelete: "set null" }),
    sourceKind: text("source_kind").$type<ReviewSourceKind>().notNull(),
    sourceId: uuid("source_id").notNull(),
    /** The original's version (updated_at, or created_at) when it was copied; the staleness banner compares against it. */
    sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }).notNull(),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    title: text("title").notNull(),
    gradeId: text("grade_id").notNull().default(""),
    subjectId: text("subject_id").notNull().default(""),
    origin: text("origin").$type<ReviewOrigin>().notNull(),
    teacherNote: text("teacher_note").notNull().default(""),
    status: text("status").$type<ReviewStatus>().notNull().default("pending"),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    index("material_reviews_school_status_idx").on(t.schoolId, t.status, t.createdAt),
    index("material_reviews_teacher_idx").on(t.teacherId),
    index("material_reviews_source_idx").on(t.sourceKind, t.sourceId),
  ],
);

/** A note on a review, from the teacher or from a manager of the school. Plain text, length-capped by the route. */
export const reviewComments = pgTable(
  "review_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reviewId: uuid("review_id").notNull().references(() => materialReviews.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    /** Which side wrote it — kept, because `author_id` goes null with the account. */
    side: text("side").$type<ReviewSide>().notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [index("review_comments_review_idx").on(t.reviewId, t.createdAt)],
);

export type MaterialReviewRow = typeof materialReviews.$inferSelect;
export type ReviewCommentRow = typeof reviewComments.$inferSelect;
