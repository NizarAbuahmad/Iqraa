import { pgTable, text, boolean, timestamp, uuid, integer, jsonb, index, doublePrecision, date } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { schools } from "./schools";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  /**
   * Null for a parent or student who signed up with a teacher's code alone
   * (`POST /auth/redeem`) and has not added one yet. Unique still holds — Postgres
   * lets any number of rows carry NULL — so once set it identifies one account.
   * Every teacher account has one; anything that reads this for a non-teacher
   * must tolerate null.
   */
  email: text("email").unique(),
  // Nullable: a Google-only account never sets one.
  passwordHash: text("password_hash"),
  googleId: text("google_id").unique(),
  /**
   * sha256 of the personal login code issued at code-only signup — the only
   * credential such an account has until it adds an email and password. Never
   * the code itself; see api-server `lib/loginCode.ts` for why it exists and why
   * a plain hash is enough. Null on every account made the usual way.
   */
  loginCodeHash: text("login_code_hash").unique(),
  preferredLanguage: text("preferred_language").notNull().default("en"),
  role: text("role").notNull().default("teacher"),
  /**
   * A key (not a URL) of the profile photo — null means show initials. Since
   * 2026-12-27 a key under `user-avatars/` in the private `iqraa-media` bucket,
   * served by a signed, expiring URL; older photos are under `avatars/` in
   * `iqraa-public`, served by a public URL. Stored as a key so the API can sign
   * or compose the URL at serialization time and delete the object from the
   * right bucket (`api-server/src/lib/avatarStorage.ts`).
   */
  avatarKey: text("avatar_key"),
  emailVerified: boolean("email_verified").notNull().default(false),
  /** 'android' | 'ios' | 'web' — what the client said at registration
   *  (X-Iqraa-Platform, see mobile services/clientPlatform.ts). Null for
   *  accounts created before 2026-10-02. */
  signupPlatform: text("signup_platform"),
  /** Web only: the page or ?utm_source that brought the visitor to the app,
   *  captured on first load of the tab and sent at registration. */
  signupReferrer: text("signup_referrer"),
  /**
   * Set by a moderator acting on a report — see `routes/moderation.ts`.
   *
   * Null is the only "not suspended" state; a timestamp is both the flag and
   * the record of when, so there is no boolean to fall out of step with a
   * date. `authMiddleware` re-reads the user on every request, so a
   * suspension takes effect on the next call rather than when a token
   * expires, and login refuses outright.
   *
   * Deliberately not a delete: ejection has to be reversible, because the
   * first thing a wrongly-suspended teacher needs is their class back.
   */
  suspendedAt: timestamp("suspended_at", { withTimezone: true }),
  /** Shown to the suspended person. Without it they only see a door that stopped opening. */
  suspendedReason: text("suspended_reason").notNull().default(""),
  /**
   * This account's own monthly AI allowance in USD, set by a system_admin
   * (`PUT /admin/users/:id/ai-budget`). Null means the role's default
   * (`AI_USER_BUDGET_USD` / `AI_STUDENT_BUDGET_USD`). A column, not an env var:
   * every API deploy resets those vars, and a per-person list in deploy.yml
   * would put users' emails in a public repo.
   */
  aiBudgetUsd: doublePrecision("ai_budget_usd"),
  /**
   * Last Amman calendar day (YYYY-MM-DD) `aiBudgetUsd` applies, inclusive. From
   * the next day the account is back on its role default with no one having to
   * remember to clear it. Null = no end date.
   */
  aiBudgetUntil: date("ai_budget_until", { mode: "string" }),
  /**
   * When this teacher confirmed their school holds the parental consent that
   * lets them enter student information here — see `lib/rosterConsent.ts`.
   *
   * On the teacher, not on each student row, and not on a class: a teacher
   * types thirty names in one sitting, and a per-name checkbox is a checkbox
   * nobody reads. Schools obtain consent in a blanket form, so one
   * attestation at the point of first entry is both the honest shape and the
   * one a teacher will actually take seriously.
   *
   * ponytail: per-teacher, not per-class. Move it to classGroups if a school
   * ever needs to say yes for one class and no for another.
   */
  rosterConsentAt: timestamp("roster_consent_at", { withTimezone: true }),
  /**
   * Which wording they agreed to. A consent record that cannot say what was
   * consented to is close to worthless when someone asks, and legal wording
   * changes more often than schemas do.
   */
  rosterConsentVersion: text("roster_consent_version").notNull().default(""),
  /**
   * When this account accepted the terms of use and privacy policy, and which
   * wording (the date-shaped version `constants/legal.ts` shows). Required of
   * every account created from 2026-10-03 on — see
   * `api-server/src/lib/termsAcceptance.ts`. Null on older accounts: the
   * register checkbox existed but nothing recorded it, and «متابعة عبر
   * Google» never asked at all.
   */
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
  termsVersion: text("terms_version").notNull().default(""),
  /**
   * When a student who signed up with an email (no teacher's code) confirmed
   * they are an adult or have a guardian's agreement — see
   * `api-server/src/lib/ageConfirmation.ts`. Null for everyone else: a teacher
   * is not asked, and a parent or code-only student arrives through a teacher's
   * code, which already vouches for them.
   */
  guardianConfirmedAt: timestamp("guardian_confirmed_at", { withTimezone: true }),
  /**
   * When a parent approved this student's account by email (`guardian_consents`). Null until then. Read by
   * `api-server/src/lib/guardianGate.ts`; `guardianConfirmedAt` above is the older tick and is no longer written
   * once `GUARDIAN_APPROVAL` is on.
   */
  guardianApprovedAt: timestamp("guardian_approved_at", { withTimezone: true }),
  /**
   * Grade and subject catalog ids (`@workspace/curriculum`'s GRADES/SUBJECTS)
   * this teacher picked at signup. Empty on every non-teacher account, and on
   * a teacher who hasn't completed setup yet — that emptiness is the signal
   * the mobile routing gate reads to send them to `/setup-subjects` (see
   * `needsTeacherSetup` in routeGating.ts). Editable afterwards from the
   * profile screen, never enforced server-side beyond validating the ids
   * exist in the catalog: this narrows what the curriculum browser shows by
   * default, it does not gate access to any grade/subject's content.
   */
  gradeIds: jsonb("grade_ids").$type<string[]>().notNull().default([]),
  subjectIds: jsonb("subject_ids").$type<string[]>().notNull().default([]),
  /**
   * What `gradeIds`/`subjectIds` can't say: which subjects go with which
   * grade. Those two stay in sync as the union across this array (every
   * gradeId that appears, every subjectId that appears anywhere) so
   * `needsTeacherSetup` and every screen reading the flat fields keep working
   * unchanged — this is the one place the actual pairing lives, read by
   * `app/(tabs)/curriculum.tsx` to narrow a selected grade to *its* subjects
   * instead of every subject the teacher has ever picked for any grade.
   */
  teachingAssignments: jsonb("teaching_assignments").$type<{ gradeId: string; subjectIds: string[] }[]>().notNull().default([]),
  /**
   * The school a platform admin put this teacher in — null for everyone else,
   * and for every teacher until an admin acts. Set only by
   * `PUT /admin/users/:id/school`; there is deliberately no self-service path,
   * because membership is what lets a teacher read colleagues' exam dates.
   * `SET NULL` so deleting a school returns its teachers to "no school" rather
   * than deleting them.
   */
  schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
  /**
   * Which school notifications this account wants — `homework` (posted, and
   * the reminder the day before), `exams` (a date set or changed), `results`
   * (released, or a mark typed after the release). Opt-outs: a missing key is
   * ON, so `{}` — every account made before 2026-10-12 — gets all three, and
   * only `false` turns one off. Chat is not governed here. Read through
   * api-server `modules/notifications/pushPrefs.ts`; written only by
   * `PUT /auth/me/push-preferences`, which merges with `||` in SQL.
   */
  pushPrefs: jsonb("push_prefs").$type<Partial<Record<"homework" | "exams" | "results", boolean>>>().notNull().default({}),
  /**
   * A teacher's optional «عنك» answers, for the admin insights page
   * (docs/superpowers/specs/2026-11-19-admin-user-insights-design.md). Each is
   * one value from a closed list (api-server `lib/teacherProfile.ts`) or null
   * for "not answered". Set only through `PATCH /auth/users/profile`, which
   * refuses them from a student or parent account — they are never asked of
   * anyone who may be a minor.
   */
  gender: text("gender"), // 'male' | 'female' | 'unspecified'
  ageRange: text("age_range"), // '20-29' | '30-39' | '40-49' | '50+'
  governorate: text("governorate"), // one of Jordan's 12, by id
  yearsTeaching: text("years_teaching"), // '0-2' | '3-5' | '6-10' | '11+'
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  lastLogin: timestamp("last_login", { withTimezone: true }),
}, t => [index("users_school_idx").on(t.schoolId)]);

export const refreshTokens = pgTable("refresh_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").unique().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  /**
   * One sign-in's whole chain of rotated tokens.
   *
   * `/auth/refresh` rotates: the token presented is retired and a new one
   * issued. Before this column that retirement was a DELETE, so a stolen token
   * replayed after the victim's client had already rotated simply found no row
   * and answered 401 — identical to an expired or made-up token. The theft was
   * invisible, and the thief's own token, minted at the rotation they won, kept
   * working for its full term.
   *
   * With a family id, a replay is recognisable: the row is still there and
   * carries a `rotatedAt`. That is a fact about a token that cannot happen
   * innocently, and the answer is to end every token descended from the same
   * sign-in — the legitimate client's included, because there is no way to tell
   * which of the two holders is the real one. Both get signed out; only one of
   * them can sign back in.
   */
  familyId: uuid("family_id").notNull().defaultRandom(),
  /**
   * When this token was exchanged for its successor. Null means live.
   *
   * Rows are kept past rotation rather than deleted, which is the whole
   * mechanism — a deleted row cannot tell you it was used twice. They are
   * pruned once expired (see `pruneExpiredRefreshTokens`), so the table's
   * steady-state size is one row per rotation within the token's lifetime, not
   * one per rotation ever.
   */
  rotatedAt: timestamp("rotated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").unique().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  used: boolean("used").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * DEPLOY NOTE — one-time backfill required alongside this table's push,
 * against production, before this deploy goes live:
 *
 *   UPDATE users SET email_verified = true
 *   WHERE password_hash IS NOT NULL AND email_verified = false;
 *
 * Login now refuses an unverified password account (see routes/auth.ts).
 * Every account created before this table existed has emailVerified=false
 * and no way to have earned true — skipping this locks out every existing
 * teacher. New registrations start false and verify through the code this
 * table stores; existing ones are grandfathered in once, here.
 */
export const emailVerificationTokens = pgTable("email_verification_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  // sha256 of the 6-digit code — never the code itself, same as the other token tables.
  codeHash: text("code_hash").notNull(),
  // Wrong-guess counter. A 6-digit code is only 1e6 possibilities, so this
  // caps brute-forcing one token far below its 15-minute expiry.
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  used: boolean("used").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * A parent's approval of a student's account. Owner-only like the other token tables: the parent has no account,
 * so the public route reads it on `systemDb`, and no role the app uses has any grant on it.
 *
 * `tokenHash` and `expiresAt` stay null until the mail is issued: sign-up queues a request before the student has
 * verified their own email, and the plaintext token must exist only when it is mailed (it is never stored).
 * A student has one current request: a newer one sets `supersededAt` on the older.
 */
export const guardianConsents = pgTable(
  "guardian_consents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    parentEmail: text("parent_email").notNull(),
    tokenHash: text("token_hash").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decision: text("decision").$type<"approved" | "declined">(),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
  },
  t => [
    index("guardian_consents_user_idx").on(t.userId),
    index("guardian_consents_parent_idx").on(t.parentEmail, t.createdAt),
  ],
);

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  lastLogin: true,
  emailVerified: true,
});

export const selectUserSchema = createSelectSchema(users);

export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type RefreshToken = typeof refreshTokens.$inferSelect;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type EmailVerificationToken = typeof emailVerificationTokens.$inferSelect;
