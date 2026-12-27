import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { users } from "./users";

export const feedback = pgTable("feedback", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  materialType: text("material_type").notNull(), // 'lesson' | 'worksheet' | 'quiz' | 'flow' | 'activity' | 'slides'
  toolId: text("tool_id").notNull().default(""), // toolCatalog id, e.g. 'lesson-plan', 'simplify'
  rating: text("rating").notNull(), // 'up' | 'down'
  comment: text("comment").notNull().default(""),
  /** An idea's answer: 'received' | 'planned' | 'built' | 'not_now'. Thumbs rows stay 'received' and are never shown back. */
  status: text("status").notNull().default("received"),
  /** The admin's one-line reply, at most 300 characters (enforced by the route, lib/feedbackReply.ts). */
  reply: text("reply").notNull().default(""),
  /** Last time an admin changed the status or the reply. */
  answeredAt: timestamp("answered_at", { withTimezone: true }),
  answeredBy: uuid("answered_by").references(() => users.id, { onDelete: "set null" }),
  /** When the author last opened «اقتراحاتي» after an answer; older than answeredAt means an unseen reply. */
  seenByAuthorAt: timestamp("seen_by_author_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertFeedbackSchema = createInsertSchema(feedback).omit({
  id: true,
  createdAt: true,
  status: true,
  reply: true,
  answeredAt: true,
  answeredBy: true,
  seenByAuthorAt: true,
});

export type Feedback = typeof feedback.$inferSelect;
export type InsertFeedback = z.infer<typeof insertFeedbackSchema>;
