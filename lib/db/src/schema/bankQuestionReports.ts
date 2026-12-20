/**
 * A teacher's report that a question-bank question is wrong or unsuitable.
 *
 * Reports queue for a `system_admin` (routes/moderation.ts); nothing is retired until one is resolved as
 * `approved`. RLS (migration 0039) lets a teacher insert and read only their own reports; the app role can
 * neither update nor delete one. Admin reads and resolves go through the owner connection (systemDb).
 */
import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, uuid, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { users } from "./users";
import { bankQuestions } from "./bankQuestions";

export type BankQuestionReportStatus = "open" | "approved" | "dismissed";

export const bankQuestionReports = pgTable(
  "bank_question_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questionId: uuid("question_id").notNull().references(() => bankQuestions.id, { onDelete: "cascade" }),
    reporterUserId: uuid("reporter_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    reason: text("reason").notNull().default(""),
    status: text("status").$type<BankQuestionReportStatus>().notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
  },
  t => [
    check("bank_question_reports_status_chk", sql`${t.status} in ('open','approved','dismissed')`),
    // One open report per teacher per question, enforced by the database.
    uniqueIndex("bank_question_reports_open_uq").on(t.questionId, t.reporterUserId).where(sql`${t.status} = 'open'`),
    index("bank_question_reports_status_idx").on(t.status, t.createdAt),
    index("bank_question_reports_question_idx").on(t.questionId),
  ],
);

export type BankQuestionReportRow = typeof bankQuestionReports.$inferSelect;
export type BankQuestionReportInsert = typeof bankQuestionReports.$inferInsert;
