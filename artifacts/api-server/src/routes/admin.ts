/**
 * Admin usage summary — real counts from data already durably stored
 * (users, saved materials, evaluations, feedback), not a second analytics
 * pipeline. Deep usage/trace data (screens visited, tool opens) lives in
 * PostHog already; this endpoint deliberately doesn't try to duplicate it —
 * see STATUS.md. The one exception, since 2026-11-19, is coarse time spent
 * (minutes per app area per day, `usage_minutes`), read by
 * routes/adminInsights.ts — see «Admin user insights» in the log.
 */
import { Router, type NextFunction, type Request, type Response } from "express";
import { hashPassword } from "../lib/passwordHash.js";
import {
  aiGenerations,
  classGroups,
  systemDb as db, // Acts without (or beyond) the caller's identity — see lib/db/src/scopedPool.ts.
  evaluations,
  feedback,
  manualMetrics,
  parentContacts,
  refreshTokens,
  savedMaterials,
  schools,
  schoolStaff,
  siteSignups,
  students,
  users,
} from "@workspace/db";
import { and, asc, desc, eq, getTableColumns, gte, ilike, inArray, isNotNull, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { ensureJoinCode, lockSchool, setTeacherSchool } from "../lib/schoolMembership.js";
import { getBudgetStatus, getUserBudgetLimitUsd, parseUserBudgetOverride } from "../lib/aiBudget.js";
import { currentPeriodStart } from "../lib/aiUsageLog.js";
import { RATE_LIMITS } from "../lib/rateLimit.js";
import { parseSchoolAssignment, parseSchoolIdFilter, parseSchoolInput } from "../lib/adminSchools.js";
import { parseDateRange, parseMetricInput, parsePublicIdea, parseSiteSignup, parseUserChannel, parseUserCohort, siteKeyMatches, toCsv, UUID } from "../lib/adminMetrics.js";
import { notifyAdminsOfWaitlistSignup } from "../lib/adminNotify.js";
import { AMMAN_OFFSET_HOURS, addDays, ammanDay, ammanDayStart, buildDailySeries, parseDays } from "../lib/dailyActivity.js";
import { configuredAutoMetrics } from "../lib/autoMetrics.js";
import { APP_INVITE_SUBJECT, appInviteBodyHtml, appInviteUrl, sendAppInviteEmail, sendBroadcast } from "../lib/email.js";
import { isValidEmailAddress } from "../lib/emailAddress.js";
import { unsubscribePage } from "../lib/emailUnsubscribe.ts";
import { suppressedAmong, suppressEmail } from "../lib/emailSuppression.ts";
import {
  parseBroadcast,
  pickRecipients,
  renderBroadcastBody,
  unsubscribeUrl,
  UPDATES_CONSENT_FROM,
  verifyUnsubscribe,
} from "../lib/siteMail.js";
import {
  authMiddleware,
  requireRole,
  type AuthenticatedRequest,
} from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { createRateLimiter } from "../lib/rateLimit.js";
import {
  canAdminSetPassword,
  isStrongPassword,
  PASSWORD_POLICY_MESSAGE,
} from "../lib/passwordPolicy.js";

const router = Router();
const ADMIN_ROLES = ["school_admin", "system_admin"];


router.get("/admin/usage-summary", authMiddleware, requireRole(...ADMIN_ROLES), async (_req, res) => {
  try {
    const [
      [{ count: totalUsers }],
      materialsByType,
      [{ count: totalEvaluations }],
      feedbackByRating,
      [{ count: usersWithoutRecovery }],
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(users),
      db
        .select({ type: savedMaterials.type, count: sql<number>`count(*)::int` })
        .from(savedMaterials)
        .groupBy(savedMaterials.type),
      db.select({ count: sql<number>`count(*)::int` }).from(evaluations),
      db
        .select({ rating: feedback.rating, count: sql<number>`count(*)::int` })
        .from(feedback)
        .groupBy(feedback.rating),
      /**
       * Accounts with a password and no Google account to fall back on —
       * the ones that removing password reset on 2026-09-10 left with no
       * way back in at all. Counted here rather than guessed at, because it
       * is the number that decides whether a reset flow is worth building
       * an email provider for, or whether the admin set-password route
       * below already over-serves the problem.
       */
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(and(isNotNull(users.passwordHash), isNull(users.googleId))),
    ]);

    const since30 = sql`now() - interval '30 days'`;
    const periodStart = currentPeriodStart();
    const [
      usersByRole,
      signupsByDay,
      [authSplit],
      [active],
      aiByKind,
      topSpenders,
      [classCounts],
      parentLettersByChannel,
      [emailCounts],
    ] = await Promise.all([
      db
        .select({
          role: users.role,
          count: sql<number>`count(*)::int`,
          suspended: sql<number>`count(${users.suspendedAt})::int`,
        })
        .from(users)
        .groupBy(users.role),
      db
        .select({
          day: sql<string>`to_char(${users.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
          role: users.role,
          count: sql<number>`count(*)::int`,
        })
        .from(users)
        .where(gte(users.createdAt, since30))
        .groupBy(sql`1`, users.role)
        .orderBy(sql`1`),
      db
        .select({
          google: sql<number>`count(${users.googleId})::int`,
          // Password accounts only: a parent or student who signed up from a
          // teacher's code has neither, and counting them here would make the
          // split say "password" for a child who has never typed one.
          password: sql<number>`count(*) filter (where ${users.googleId} is null and ${users.passwordHash} is not null)::int`,
          codeOnly: sql<number>`count(*) filter (where ${users.googleId} is null and ${users.passwordHash} is null and ${users.loginCodeHash} is not null)::int`,
        })
        .from(users),
      // "Active" = generated something with AI or saved a material. Logging in
      // alone doesn't count — the question is whether the tool is being used.
      db.execute<{ d7: number; d30: number }>(sql`
        select
          count(distinct user_id) filter (where created_at >= now() - interval '7 days')::int as d7,
          count(distinct user_id)::int as d30
        from (
          select user_id, created_at from ai_generations
            where created_at >= now() - interval '30 days' and user_id is not null
          union all
          select user_id, created_at from saved_materials
            where created_at >= now() - interval '30 days'
        ) a`).then((r) => r.rows),
      db
        .select({
          kind: aiGenerations.kind,
          count: sql<number>`count(*)::int`,
          hits: sql<number>`count(*) filter (where ${aiGenerations.cacheStatus} = 'hit')::int`,
          costUsd: sql<number>`coalesce(sum(${aiGenerations.costUsd}), 0)::float`,
          p50Ms: sql<number | null>`percentile_cont(0.5) within group (order by ${aiGenerations.durationMs})::int`,
          p95Ms: sql<number | null>`percentile_cont(0.95) within group (order by ${aiGenerations.durationMs})::int`,
        })
        .from(aiGenerations)
        .where(gte(aiGenerations.createdAt, periodStart))
        .groupBy(aiGenerations.kind)
        .orderBy(desc(sql`4`)),
      db
        .select({
          userId: aiGenerations.userId,
          email: users.email,
          role: users.role,
          costUsd: sql<number>`sum(${aiGenerations.costUsd})::float`,
          count: sql<number>`count(*)::int`,
        })
        .from(aiGenerations)
        .innerJoin(users, eq(users.id, aiGenerations.userId))
        .where(gte(aiGenerations.createdAt, periodStart))
        .groupBy(aiGenerations.userId, users.email, users.role)
        .orderBy(desc(sql`4`))
        .limit(10),
      db
        .execute<{ classes: number; students: number; students30d: number }>(sql`
          select
            (select count(*)::int from ${classGroups}) as classes,
            (select count(*)::int from ${students}) as students,
            (select count(*)::int from ${students} where ${students.createdAt} >= now() - interval '30 days') as "students30d"`)
        .then((r) => r.rows),
      db
        .select({
          channel: parentContacts.channel,
          total: sql<number>`count(*)::int`,
          last30d: sql<number>`count(*) filter (where ${parentContacts.createdAt} >= now() - interval '30 days')::int`,
        })
        .from(parentContacts)
        .groupBy(parentContacts.channel),
      db
        .select({
          waitlist: sql<number>`count(*) filter (where ${siteSignups.kind} = 'waitlist')::int`,
          contact: sql<number>`count(*) filter (where ${siteSignups.kind} = 'contact')::int`,
          idea: sql<number>`count(*) filter (where ${siteSignups.kind} = 'idea')::int`,
        })
        .from(siteSignups),
    ]);

    const signupPlatforms = await db
      .select({ platform: sql<string>`coalesce(${users.signupPlatform}, 'unknown')`, count: sql<number>`count(*)::int` })
      .from(users)
      .groupBy(sql`1`)
      .orderBy(desc(sql`2`));

    res.json({
      totalUsers,
      totalEvaluations,
      signupPlatforms,
      usersWithoutRecovery,
      materialsByType: Object.fromEntries(materialsByType.map((r) => [r.type, r.count])),
      feedbackByRating: Object.fromEntries(feedbackByRating.map((r) => [r.rating, r.count])),
      usersByRole,
      suspendedCount: usersByRole.reduce((n, r) => n + r.suspended, 0),
      signupsByDay,
      authSplit,
      activeUsers7d: active?.d7 ?? 0,
      activeUsers30d: active?.d30 ?? 0,
      ai: { budget: getBudgetStatus(), byKind: aiByKind, topSpenders },
      classes: classCounts,
      parentLetters: parentLettersByChannel,
      siteSignups: emailCounts,
      limits: {
        userBudgetUsd: getUserBudgetLimitUsd("teacher"),
        studentBudgetUsd: getUserBudgetLimitUsd("student"),
        rateLimits: [...RATE_LIMITS].map(([name, l]) => ({ name, ...l })).sort((a, b) => a.name.localeCompare(b.name)),
      },
    });
  } catch (err) {
    logger.error({ err }, "admin usage summary failed");
    res.status(500).json({ error: "Failed to fetch usage summary" });
  }
});

/**
 * POST /admin/users/:id/password
 *
 * The stopgap for an account with no way back in. Password reset was removed
 * on 2026-09-10 because there is no email provider to send a token through,
 * which left an email+password account on a non-Google address with no
 * recovery route at all (see STATUS.md). Until a reset flow returns, this is
 * the only one, and it costs an out-of-band conversation with an admin.
 *
 * `system_admin` only, and never onto another admin — see `canAdminSetPassword`
 * for why that second half matters more than the first.
 *
 * Every session the account holds is revoked with the change. A password set
 * to lock someone out is worth nothing while the refresh token they already
 * hold keeps minting access tokens for another 30 days.
 *
 * ponytail: no audit table, so the log line below is the audit trail. Add one
 * if this endpoint ever runs often enough that grepping logs stops working.
 */
const setPasswordLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  name: "admin-set-password",
});

router.post(
  "/admin/users/:id/password",
  authMiddleware,
  requireRole("system_admin"),
  setPasswordLimiter,
  async (req: AuthenticatedRequest, res) => {
    try {
      const { password } = req.body as { password?: unknown };
      if (typeof password !== "string" || !password || !isStrongPassword(password)) {
        res.status(400).json({ error: PASSWORD_POLICY_MESSAGE });
        return;
      }

      const targetId = req.params["id"] as string;
      if (!UUID.test(targetId)) {
        res.status(404).json({ error: "User not found" });
        return;
      }

      const [target] = await db
        .select({ id: users.id, email: users.email, role: users.role })
        .from(users)
        .where(eq(users.id, targetId))
        .limit(1);

      if (!target) {
        res.status(404).json({ error: "User not found" });
        return;
      }

      if (!canAdminSetPassword(req.user!.role, target)) {
        res.status(403).json({ error: "Cannot set the password of an admin account" });
        return;
      }

      const passwordHash = await hashPassword(password);
      // One transaction: the user row stays locked until the sessions are gone,
      // which is what an in-flight `/auth/refresh` waits on.
      const revoked = await db.transaction(async tx => {
        await tx.update(users).set({ passwordHash }).where(eq(users.id, target.id));
        return tx
          .delete(refreshTokens)
          .where(eq(refreshTokens.userId, target.id))
          .returning({ id: refreshTokens.id });
      });

      // Names both people and never the password — this line is the only
      // record that the change happened.
      logger.info(
        {
          actorId: req.user!.id,
          targetId: target.id,
          sessionsRevoked: revoked.length,
        },
        "admin set user password",
      );

      res.json({
        ok: true,
        userId: target.id,
        email: target.email,
        sessionsRevoked: revoked.length,
      });
    } catch (err) {
      logger.error({ err }, "admin set password failed");
      res.status(500).json({ error: "Failed to set password" });
    }
  },
);

/**
 * GET /admin/daily-activity?days=30 — people active each day, split into new and returning.
 *
 * "Active" is the same definition as `activeUsers7d/30d` in usage-summary: generated something with
 * AI or saved a material. Opening the app or signing in is not recorded anywhere durable
 * (`users.last_login` is only stamped at sign-in), so those are PostHog's to count.
 * "New" = the account was created on that same day; "returning" = created on an earlier day. A person
 * is counted once per day however much they did. `signups` is accounts created that day, active or not.
 * Days are Amman calendar days (fixed UTC+3), oldest first, quiet days zero-filled.
 * System admin only: the numbers span every school.
 */
router.get("/admin/daily-activity", authMiddleware, requireRole("system_admin"), async (req, res) => {
  const parsed = parseDays(req.query["days"]);
  if ("error" in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    const endDay = ammanDay(new Date());
    const since = ammanDayStart(addDays(endDay, -(parsed.days - 1)));
    // A day in Amman local time: shift the UTC wall clock by the fixed offset, then drop the time.
    const local = (col: SQL) => sql`((${col} at time zone 'UTC') + make_interval(hours => ${AMMAN_OFFSET_HOURS}))::date`;

    const [activity, signups] = await Promise.all([
      db.execute<{ day: string; active: number; new_users: number; returning_users: number }>(sql`
        select to_char(p.day, 'YYYY-MM-DD') as day,
               count(*)::int as active,
               (count(*) filter (where ${local(sql`u.created_at`)} = p.day))::int as new_users,
               (count(*) filter (where ${local(sql`u.created_at`)} < p.day))::int as returning_users
        from (
          select distinct a.user_id, ${local(sql`a.created_at`)} as day
          from (
            select user_id, created_at from ai_generations
              where created_at >= ${since} and user_id is not null
            union all
            select user_id, created_at from saved_materials
              where created_at >= ${since}
          ) a
        ) p
        join users u on u.id = p.user_id
        group by p.day`).then((r) => r.rows),
      db.execute<{ day: string; count: number }>(sql`
        select to_char(${local(sql`created_at`)}, 'YYYY-MM-DD') as day, count(*)::int as count
        from users
        where created_at >= ${since}
        group by 1`).then((r) => r.rows),
    ]);

    res.json({
      timezone: "Asia/Amman",
      days: buildDailySeries(
        endDay,
        parsed.days,
        activity.map((r) => ({ day: r.day, active: r.active, newUsers: r.new_users, returningUsers: r.returning_users })),
        signups,
      ),
    });
  } catch (err) {
    logger.error({ err }, "admin daily activity failed");
    res.status(500).json({ error: "Failed to load daily activity" });
  }
});

const PAGE = 30;
const offsetOf = (v: unknown) => {
  const n = Math.floor(Number(v));
  // `?offset=1e400` is Infinity, which `|| 0` lets through to Postgres.
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * GET /admin/users?q=&status=all|suspended&role=&schoolId=&from=&to=&channel=all|web|app|unknown&cohort=all|new|returning&offset=
 * Newest first, with this month's AI spend so a heavy user stands out.
 * `from`/`to` is when the account was made, unless `cohort=returning` (parseUserCohort).
 */
router.get("/admin/users", authMiddleware, requireRole(...ADMIN_ROLES), async (req, res) => {
  try {
    const q = typeof req.query["q"] === "string" ? req.query["q"].trim().slice(0, 100) : "";
    const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    const range = parseDateRange(req.query as Record<string, unknown>);
    if ("error" in range) {
      res.status(400).json({ error: range.error });
      return;
    }
    let schoolId: string | undefined;
    try {
      schoolId = parseSchoolIdFilter(req.query["schoolId"]);
    } catch (msg) {
      res.status(400).json({ error: String(msg) });
      return;
    }
    const channel = parseUserChannel(req.query["channel"]);
    if ("error" in channel) {
      res.status(400).json({ error: channel.error });
      return;
    }
    const cohort = parseUserCohort(req.query["cohort"], !!range.from);
    if ("error" in cohort) {
      res.status(400).json({ error: cohort.error });
      return;
    }
    // Inside the range, on both ends; `to` is already the day after (parseDateRange).
    const inRange = (col: SQL) =>
      and(range.from ? sql`${col} >= ${range.from}` : undefined, range.to ? sql`${col} < ${range.to}` : undefined) ?? sql`true`;
    // Came back inside the range: signed in, or did what the daily-activity chart counts
    // as active. Table names written out for the same reason as `spend` below.
    const cameBack = or(
      inRange(sql`"users"."last_login"`),
      sql`exists (select 1 from "ai_generations" where "ai_generations"."user_id" = "users"."id" and ${inRange(sql`"ai_generations"."created_at"`)})`,
      sql`exists (select 1 from "saved_materials" where "saved_materials"."user_id" = "users"."id" and ${inRange(sql`"saved_materials"."created_at"`)})`,
    );
    const where = and(
      q ? or(ilike(users.email, like), ilike(users.firstName, like), ilike(users.lastName, like)) : undefined,
      req.query["status"] === "suspended" ? isNotNull(users.suspendedAt) : undefined,
      // The schools screen lists teachers, and a school's own teachers.
      typeof req.query["role"] === "string" && req.query["role"] ? eq(users.role, req.query["role"]) : undefined,
      schoolId ? eq(users.schoolId, schoolId) : undefined,
      channel.channel === "web" ? eq(users.signupPlatform, "web") : undefined,
      channel.channel === "app" ? inArray(users.signupPlatform, ["android", "ios"]) : undefined,
      channel.channel === "unknown" ? isNull(users.signupPlatform) : undefined,
      // Returning: made before the range, back inside it. Otherwise the range is when it was made.
      cohort.cohort === "returning" ? and(lt(users.createdAt, range.from!), cameBack) : undefined,
      cohort.cohort !== "returning" && range.from ? gte(users.createdAt, range.from) : undefined,
      cohort.cohort !== "returning" && range.to ? lt(users.createdAt, range.to) : undefined,
    );
    // Table names written out, not interpolated. In a single-table select drizzle
    // renders interpolated columns unqualified, so this once read `user_id = id`
    // inside the subquery — comparing ai_generations.user_id with its own id — and
    // every row showed $0. It only came right when the school join below made
    // drizzle qualify them; spelling it out keeps it right without that join.
    const spend = sql<number>`coalesce((
      select sum("ai_generations"."cost_usd") from "ai_generations"
      where "ai_generations"."user_id" = "users"."id" and "ai_generations"."created_at" >= ${currentPeriodStart()}
    ), 0)::float`;
    const [items, [{ total }]] = await Promise.all([
      db
        .select({
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
          role: users.role,
          google: sql<boolean>`${users.googleId} is not null`,
          signupPlatform: users.signupPlatform,
          signupReferrer: users.signupReferrer,
          createdAt: users.createdAt,
          lastLogin: users.lastLogin,
          suspendedAt: users.suspendedAt,
          suspendedReason: users.suspendedReason,
          schoolId: users.schoolId,
          schoolName: schools.name,
          monthSpendUsd: spend,
          // This account's own monthly allowance; null = the role default.
          aiBudgetUsd: users.aiBudgetUsd,
          // Last Amman day it applies; null = no end date.
          aiBudgetUntil: users.aiBudgetUntil,
        })
        .from(users)
        .leftJoin(schools, eq(schools.id, users.schoolId))
        .where(where)
        .orderBy(desc(users.createdAt))
        .limit(PAGE)
        .offset(offsetOf(req.query["offset"])),
      db.select({ total: sql<number>`count(*)::int` }).from(users).where(where),
    ]);
    res.json({ items, total });
  } catch (err) {
    logger.error({ err }, "admin users list failed");
    res.status(500).json({ error: "Failed to list users" });
  }
});

/**
 * Schools — who counts as a colleague for the exam calendar (GET /exam-calendar).
 *
 * `system_admin` only, deliberately narrower than the rest of this file's
 * ADMIN_ROLES: membership decides whose exam dates a teacher can read, so a
 * `school_admin` who could assign teachers could place themselves in any school
 * and read its calendar. Membership is never self-declared; see lib/db/src/schema/schools.ts.
 */
const SCHOOL_ADMIN_ROLES = ["system_admin"];

/** GET /admin/schools — every school with its teacher count, A to Z. */
router.get("/admin/schools", authMiddleware, requireRole(...SCHOOL_ADMIN_ROLES), async (_req, res) => {
  try {
    const items = await db
      .select({
        id: schools.id,
        name: schools.name,
        createdAt: schools.createdAt,
        // Written out, not interpolated: in a single-table select drizzle renders
        // columns unqualified, so `${users.schoolId} = ${schools.id}` becomes
        // `school_id = id` and compares users.school_id with users.id — always 0.
        teacherCount: sql<number>`(select count(*)::int from "users" where "users"."school_id" = "schools"."id")`,
      })
      .from(schools)
      .orderBy(asc(schools.name));
    const staff = await db
      .select({ schoolId: schoolStaff.schoolId, id: users.id, firstName: users.firstName, lastName: users.lastName })
      .from(schoolStaff)
      .innerJoin(users, eq(users.id, schoolStaff.userId));
    const managersOf = (id: string) => staff.filter(s => s.schoolId === id).map(({ schoolId: _s, ...m }) => m);
    res.json({ items: items.map(sc => ({ ...sc, managers: managersOf(sc.id) })) });
  } catch (err) {
    logger.error({ err }, "admin schools list failed");
    res.status(500).json({ error: "Failed to list schools" });
  }
});

/** POST /admin/schools { name } */
router.post(
  "/admin/schools",
  authMiddleware,
  requireRole(...SCHOOL_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    let input: { name: string };
    try {
      input = parseSchoolInput(req.body);
    } catch (msg) {
      res.status(400).json({ error: String(msg) });
      return;
    }
    try {
      const [school] = await db.insert(schools).values({ name: input.name }).returning();
      logger.info({ actorId: req.user!.id, schoolId: school!.id }, "admin created school");
      res.status(201).json({ school });
    } catch (err) {
      logger.error({ err }, "admin create school failed");
      res.status(500).json({ error: "Failed to create the school" });
    }
  },
);

/**
 * PUT /admin/users/:id/school { schoolId | null }
 *
 * Teachers only — a parent or student in a school would read colleagues' exam
 * dates through nothing but a role check on the calendar route, and has no
 * business there. `null` removes the teacher from their school.
 */
router.put(
  "/admin/users/:id/school",
  authMiddleware,
  requireRole(...SCHOOL_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    const targetId = req.params["id"] as string;
    if (!UUID.test(targetId)) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    let schoolId: string | null;
    try {
      schoolId = parseSchoolAssignment(req.body);
    } catch (msg) {
      res.status(400).json({ error: String(msg) });
      return;
    }
    try {
      const [target] = await db.select({ role: users.role, schoolId: users.schoolId }).from(users).where(eq(users.id, targetId)).limit(1);
      if (!target) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      if (target.role !== "teacher") {
        res.status(400).json({ error: "Only a teacher can be placed in a school" });
        return;
      }
      if (schoolId) {
        const [school] = await db.select({ id: schools.id }).from(schools).where(eq(schools.id, schoolId)).limit(1);
        if (!school) {
          res.status(404).json({ error: "School not found" });
          return;
        }
      }
      const leaving = target.schoolId && target.schoolId !== schoolId ? target.schoolId : null;
      await db.transaction(async tx => {
        // Lock the school being left, as the manager routes do, so a manager's
        // departure cannot race another change to that school's managers.
        if (leaving) await lockSchool(tx, leaving);
        await setTeacherSchool(tx, targetId, schoolId);
      });
      // ponytail: the log line is the audit trail, as for set-password above.
      logger.info({ actorId: req.user!.id, targetId, schoolId }, "admin set user school");
      res.json({ ok: true, schoolId });
    } catch (err) {
      logger.error({ err }, "admin set school failed");
      res.status(500).json({ error: "Failed to update the school" });
    }
  },
);

/**
 * PUT /admin/schools/:schoolId/managers/:userId — name a school's manager
 * (spec 2026-12-04-school-manager-design.md). The teacher must already be in the
 * school (v1: a manager is a member). Naming one makes the school's join code.
 */
router.put(
  "/admin/schools/:schoolId/managers/:userId",
  authMiddleware,
  requireRole(...SCHOOL_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    const schoolId = req.params["schoolId"] as string;
    const userId = req.params["userId"] as string;
    if (!UUID.test(schoolId) || !UUID.test(userId)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    try {
      const code = await db.transaction(async tx => {
        await lockSchool(tx, schoolId);
        // Read after the lock: a move out of the school waits on the same lock.
        const [t] = await tx.select({ schoolId: users.schoolId, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
        if (!t || t.role !== "teacher" || t.schoolId !== schoolId) return null;
        await tx.insert(schoolStaff).values({ schoolId, userId, role: "manager", grantedBy: req.user!.id }).onConflictDoNothing();
        return ensureJoinCode(tx, schoolId);
      });
      if (code === null) {
        res.status(400).json({ error: "Put the teacher in this school first" });
        return;
      }
      logger.info({ actorId: req.user!.id, schoolId, userId }, "admin named school manager");
      res.json({ ok: true, code });
    } catch (err) {
      logger.error({ err }, "admin name manager failed");
      res.status(500).json({ error: "Failed to name the manager" });
    }
  },
);

/** DELETE /admin/schools/:schoolId/managers/:userId — the admin may remove even the last one. */
router.delete(
  "/admin/schools/:schoolId/managers/:userId",
  authMiddleware,
  requireRole(...SCHOOL_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    const schoolId = req.params["schoolId"] as string;
    const userId = req.params["userId"] as string;
    if (!UUID.test(schoolId) || !UUID.test(userId)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    try {
      await db.transaction(async tx => {
        await lockSchool(tx, schoolId);
        await tx.delete(schoolStaff).where(and(eq(schoolStaff.schoolId, schoolId), eq(schoolStaff.userId, userId)));
      });
      logger.info({ actorId: req.user!.id, schoolId, userId }, "admin removed school manager");
      res.json({ ok: true });
    } catch (err) {
      logger.error({ err }, "admin remove manager failed");
      res.status(500).json({ error: "Failed to remove the manager" });
    }
  },
);

/**
 * PUT /admin/users/:id/ai-budget { usd: number | null, until?: "YYYY-MM-DD" | null }
 *
 * One account's own monthly AI allowance, replacing the role default
 * (`AI_USER_BUDGET_USD` / `AI_STUDENT_BUDGET_USD`) for that account only. Null
 * returns it to the default. `until` ends it by itself after that Amman day.
 * system_admin only: it decides how much of the
 * project's money one person may spend. Stored on the user, so a deploy (which
 * resets the env vars) does not undo it.
 */
router.put(
  "/admin/users/:id/ai-budget",
  authMiddleware,
  requireRole("system_admin"),
  async (req: AuthenticatedRequest, res) => {
    const targetId = req.params["id"] as string;
    if (!UUID.test(targetId)) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    let usd: number | null;
    let until: string | null;
    try {
      ({ usd, until } = parseUserBudgetOverride(req.body, ammanDay(new Date())));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
      return;
    }
    try {
      const updated = await db
        .update(users)
        .set({ aiBudgetUsd: usd, aiBudgetUntil: until })
        .where(eq(users.id, targetId))
        .returning({ id: users.id });
      if (updated.length === 0) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      // ponytail: the log line is the audit trail, as for set-password above.
      logger.info({ actorId: req.user!.id, targetId, aiBudgetUsd: usd, aiBudgetUntil: until }, "admin set user AI budget");
      res.json({ ok: true, aiBudgetUsd: usd, aiBudgetUntil: until });
    } catch (err) {
      logger.error({ err }, "admin set AI budget failed");
      res.status(500).json({ error: "Failed to update the AI limit" });
    }
  },
);

/**
 * POST /admin/users/:id/suspend { reason }
 *
 * Blocking from the users list, rather than only from a chat report. The
 * suspension itself is the existing one (auth middleware 403s every route but
 * /auth/me and account deletion); unblocking is the existing
 * POST /moderation/users/:id/unsuspend. Never onto an admin, for the same
 * reason moderation refuses it: an admin could lock every other admin out.
 */
router.post(
  "/admin/users/:id/suspend",
  authMiddleware,
  requireRole(...ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    try {
      const targetId = req.params["id"] as string;
      if (!UUID.test(targetId)) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      const [target] = await db.select({ role: users.role }).from(users).where(eq(users.id, targetId)).limit(1);
      if (!target) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      if (ADMIN_ROLES.includes(target.role)) {
        res.status(403).json({ error: "An administrator cannot be suspended" });
        return;
      }
      const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : "";
      await db.update(users).set({ suspendedAt: new Date(), suspendedReason: reason }).where(eq(users.id, targetId));
      // ponytail: the log line is the audit trail, as for set-password above.
      logger.info({ actorId: req.user!.id, targetId }, "admin suspended user");
      res.json({ ok: true });
    } catch (err) {
      logger.error({ err }, "admin suspend failed");
      res.status(500).json({ error: "Failed to suspend user" });
    }
  },
);

const autoTriedAt = new Map<string, number>();

/**
 * Today's number for each growth figure that has its settings (lib/autoMetrics.ts:
 * YouTube, Facebook, Instagram, Play downloads), fetched the first time an admin
 * opens the dashboard each day — no scheduler to run, and a day nobody looks is a
 * gap in a chart nobody saw. A number an admin already typed for today is kept,
 * and a figure that came back empty is not retried for 30 minutes, so a bad key
 * costs one wait, not one per page load. The figures are fetched side by side and
 * one failing does not hold up the others. Never throws: the dashboard loads
 * without them.
 *
 * An empty answer is logged by key (never the error or URL: either may quote a
 * token), because a feed that has quietly stopped looks exactly like a working
 * one with a stale date on its card.
 */
async function refreshAutoMetrics(): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  await Promise.all(
    configuredAutoMetrics().map(async (m) => {
      if (Date.now() - (autoTriedAt.get(m.key) ?? 0) < 30 * 60 * 1000) return;
      try {
        const [have] = await db
          .select({ id: manualMetrics.id })
          .from(manualMetrics)
          .where(and(eq(manualMetrics.key, m.key), eq(manualMetrics.recordedOn, today)))
          .limit(1);
        if (have) return;
        autoTriedAt.set(m.key, Date.now());
        const value = await m.fetch();
        if (value == null) {
          logger.warn({ key: m.key }, "growth metric auto-fill returned no number");
          return;
        }
        await db.insert(manualMetrics).values({ key: m.key, value, recordedOn: today }).onConflictDoNothing();
      } catch {
        logger.warn({ key: m.key }, "growth metric auto-fill failed");
      }
    }),
  );
}

/** GET /admin/metrics — every growth number, oldest first per key. The ones with settings fill themselves; the rest are typed in. */
router.get("/admin/metrics", authMiddleware, requireRole(...ADMIN_ROLES), async (_req, res) => {
  await refreshAutoMetrics();
  try {
    const rows = await db
      .select({ key: manualMetrics.key, value: manualMetrics.value, date: manualMetrics.recordedOn })
      .from(manualMetrics)
      .orderBy(asc(manualMetrics.key), asc(manualMetrics.recordedOn));
    res.json({ items: rows });
  } catch (err) {
    logger.error({ err }, "admin metrics read failed");
    res.status(500).json({ error: "Failed to read metrics" });
  }
});

/** POST /admin/metrics { key, value, date? } — one number per key per day; re-entering a day replaces it. */
router.post("/admin/metrics", authMiddleware, requireRole(...ADMIN_ROLES), async (req: AuthenticatedRequest, res) => {
  const parsed = parseMetricInput(req.body);
  if ("error" in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    await db
      .insert(manualMetrics)
      .values({ ...parsed, recordedBy: req.user!.id })
      .onConflictDoUpdate({
        target: [manualMetrics.key, manualMetrics.recordedOn],
        set: { value: parsed.value, recordedBy: req.user!.id },
      });
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "admin metric write failed");
    res.status(500).json({ error: "Failed to save metric" });
  }
});

/**
 * When an account with this signup's email registered in the app — the earliest
 * `users.created_at` for that address, null if there is none ("joined"). Matched
 * ignoring case, and only for a signup that has an email. It is a match on the
 * address typed into the site, so a teacher who registers with a different email
 * is not recognised.
 *
 * Raw SQL on purpose: drizzle renders a column inside a `sql` fragment of a
 * single-table select without its table name, which would make `email` here
 * resolve to `users.email` and match every row against itself.
 */
const JOINED_AT = sql<Date | null>`(select min(u.created_at) from users u where u.email is not null and site_signups.email <> '' and lower(u.email) = lower(site_signups.email))`.mapWith(
  (v) => (v == null ? null : new Date(v as string)),
);

/** `?status=` on the signups list: the waitlist-mail state, see siteSignups.invitedAt / unsubscribedAt. */
const SIGNUP_STATUS: Record<string, () => SQL> = {
  uninvited: () => isNull(siteSignups.invitedAt),
  invited: () => isNotNull(siteSignups.invitedAt),
  joined: () => sql`${JOINED_AT} is not null`,
  unsubscribed: () => isNotNull(siteSignups.unsubscribedAt),
};

/** GET /admin/signups?kind=waitlist|contact&status=uninvited|invited|joined|unsubscribed&offset= — or &format=csv for all of them. */
router.get("/admin/signups", authMiddleware, requireRole(...ADMIN_ROLES), async (req, res) => {
  try {
    const kind = req.query["kind"];
    const status = req.query["status"];
    const range = parseDateRange(req.query as Record<string, unknown>);
    if ("error" in range) {
      res.status(400).json({ error: range.error });
      return;
    }
    if (status !== undefined && status !== "" && !(typeof status === "string" && Object.hasOwn(SIGNUP_STATUS, status))) {
      res.status(400).json({ error: "status must be uninvited, invited, joined or unsubscribed" });
      return;
    }
    const where = and(
      kind === "waitlist" || kind === "contact" || kind === "idea" ? eq(siteSignups.kind, kind) : undefined,
      status ? SIGNUP_STATUS[status as string]!() : undefined,
      range.from ? gte(siteSignups.createdAt, range.from) : undefined,
      range.to ? lt(siteSignups.createdAt, range.to) : undefined,
    );
    const base = db.select({ ...getTableColumns(siteSignups), joinedAt: JOINED_AT.as("joined_at") }).from(siteSignups).where(where).orderBy(desc(siteSignups.createdAt));
    if (req.query["format"] === "csv") {
      const rows = await base;
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="iqraa-signups.csv"`);
      // BOM so Excel reads the Arabic as UTF-8.
      res.send("﻿" + toCsv(
        ["date", "kind", "email", "name", "message", "context", "invited_at", "last_messaged_at", "unsubscribed_at", "joined_at"],
        rows.map((r) => [r.createdAt, r.kind, r.email, r.name, r.message, r.context, r.invitedAt, r.lastMessagedAt, r.unsubscribedAt, r.joinedAt]),
      ));
      return;
    }
    const [items, [{ total }]] = await Promise.all([
      base.limit(PAGE).offset(offsetOf(req.query["offset"])),
      db.select({ total: sql<number>`count(*)::int` }).from(siteSignups).where(where),
    ]);
    res.json({ items, total });
  } catch (err) {
    logger.error({ err }, "admin signups list failed");
    res.status(500).json({ error: "Failed to list signups" });
  }
});

/**
 * POST /admin/invites {email} — mails the Android download link to someone who
 * asked for it. system_admin only, and rate-limited: this sends mail from the
 * app's own domain to an address the caller chose.
 */
const inviteLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 100, name: "admin-invites" });

router.post("/admin/invites", authMiddleware, requireRole("system_admin"), inviteLimiter, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
  if (!isValidEmailAddress(email)) {
    res.status(400).json({ error: "email" });
    return;
  }
  // Someone who unsubscribed asked for no more mail, and typing their address here doesn't change that —
  // whether they pressed the waitlist link or the one at the foot of any other mail (email_suppressions).
  try {
    const [optedOut] = await db
      .select({ id: siteSignups.id })
      .from(siteSignups)
      .where(and(sql`lower(${siteSignups.email}) = ${email.toLowerCase()}`, isNotNull(siteSignups.unsubscribedAt)))
      .limit(1);
    if (optedOut || (await suppressedAmong([email])).size > 0) {
      res.status(409).json({ error: "unsubscribed" });
      return;
    }
  } catch (err) {
    logger.error({ err }, "invite unsubscribe check failed");
    res.status(500).json({ error: "Failed to send" });
    return;
  }
  if (!(await sendAppInviteEmail(email))) {
    res.status(502).json({ error: "send" });
    return;
  }
  logger.info({ to: email }, "app invite sent");
  // The mail is already out, so a failure to remember it is logged, not a 500.
  await stampSent([email], "invite").catch((err) => logger.warn({ err }, "invite sent but not recorded"));
  res.json({ ok: true });
});

/**
 * Records a send on the waitlist rows for these addresses (matched ignoring case,
 * so every duplicate signup moves together). Only called with addresses Resend
 * accepted — a failed send must stay eligible for the next one.
 */
async function stampSent(emails: string[], purpose: "invite" | "launch" | "update"): Promise<void> {
  if (emails.length === 0) return;
  await db
    .update(siteSignups)
    .set({
      lastMessagedAt: sql`now()`,
      ...(purpose === "invite" ? { invitedAt: sql`coalesce(${siteSignups.invitedAt}, now())` } : {}),
    })
    .where(and(eq(siteSignups.kind, "waitlist"), inArray(sql<string>`lower(${siteSignups.email})`, emails.map((e) => e.toLowerCase()))));
}

/**
 * POST /admin/broadcasts {purpose, subject?, body?, dryRun?, testOnly?} — one
 * message to the iqrra.com waitlist. system_admin only.
 *
 *   dryRun   → {count, heldBack, updatesOpen}, sends nothing (what the confirm dialog shows)
 *   testOnly → one copy to the caller's own address, records nothing
 *   otherwise → sends, then records only the addresses Resend accepted
 *
 * Who may receive what is siteMail.pickRecipients; this route only moves data.
 * ponytail: the send is synchronous, which is fine into the low thousands (100
 * per batch, ~0.6 s apart, well inside Cloud Run's request timeout); past that
 * it wants a queue.
 */
const broadcastSendLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 20,
  name: "admin-broadcasts",
  key: (req) => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});
// A dry run sends nothing, and the screen runs one every time the admin changes the audience.
const broadcastLimiter = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  if (req.body?.dryRun === true) next();
  else await broadcastSendLimiter(req, res, next);
};

router.post("/admin/broadcasts", authMiddleware, requireRole("system_admin"), broadcastLimiter, async (req: AuthenticatedRequest, res) => {
  const parsed = parseBroadcast(req.body);
  if ("error" in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  const { purpose } = parsed;
  const subject = purpose === "invite" ? APP_INVITE_SUBJECT : parsed.subject;
  const html = purpose === "invite" ? appInviteBodyHtml(appInviteUrl()) : renderBroadcastBody(parsed.text);
  try {
    if (parsed.testOnly) {
      const me = req.user!;
      if (!me.email) {
        res.status(400).json({ error: "no-email" });
        return;
      }
      const test = await sendBroadcast([{ id: me.id, email: me.email }], `[تجريبي] ${subject}`, html, (r) => unsubscribeUrl(r.id));
      if (test.failed.length + test.unconfirmed.length > 0) {
        res.status(502).json({ error: "send" });
        return;
      }
      res.json({ ok: true, sentTo: me.email });
      return;
    }

    const updatesOpen = UPDATES_CONSENT_FROM !== null;
    if (purpose === "update" && !updatesOpen && !parsed.dryRun) {
      res.status(409).json({ error: "updates-closed" });
      return;
    }
    const rows = await db
      .select({
        id: siteSignups.id,
        kind: siteSignups.kind,
        email: siteSignups.email,
        createdAt: siteSignups.createdAt,
        invitedAt: siteSignups.invitedAt,
        lastMessagedAt: siteSignups.lastMessagedAt,
        unsubscribedAt: siteSignups.unsubscribedAt,
        joinedAt: JOINED_AT.as("joined_at"),
      })
      .from(siteSignups)
      .where(eq(siteSignups.kind, "waitlist"));
    const recipients = pickRecipients(rows, purpose);
    if (parsed.dryRun) {
      const eligible = pickRecipients(rows, purpose, { ignoreRecent: true }).length;
      res.json({ count: recipients.length, heldBack: eligible - recipients.length, updatesOpen });
      return;
    }

    const result = await sendBroadcast(recipients, subject, html, (r) => unsubscribeUrl(r.id));
    await stampSent(result.sent, purpose).catch((err) => logger.error({ err }, "broadcast sent but not recorded"));
    logger.info(
      { by: req.user!.id, purpose, sent: result.sent.length, failed: result.failed.length, skipped: result.skipped.length },
      "waitlist broadcast",
    );
    // The waitlist keeps its old contract: an unconfirmed batch is reported as failed (and, as
    // before, not stamped), so a re-send can reach it again.
    res.json({ sent: result.sent.length, failed: result.failed.length + result.unconfirmed.length, skipped: result.skipped.length });
  } catch (err) {
    logger.error({ err }, "admin broadcast failed");
    res.status(500).json({ error: "Failed to send" });
  }
});

/** `?platform=` on the AI pages: «mobile» is both app stores, «unknown» is rows with no marker. */
const PLATFORM_FILTERS: Record<string, (col: typeof aiGenerations.platform) => SQL> = {
  web: (col) => eq(col, "web"),
  mobile: (col) => inArray(col, ["android", "ios"]),
  unknown: (col) => isNull(col),
};

/**
 * GET /admin/ai-costs?from=&to=&platform= — the AI spend page. Defaults to the current
 * UTC month, which is the budget period. Every breakdown reads the same rows
 * with the same filter, so the tables agree with the totals.
 */
router.get("/admin/ai-costs", authMiddleware, requireRole(...ADMIN_ROLES), async (req, res) => {
  const range = parseDateRange(req.query as Record<string, unknown>);
  if ("error" in range) {
    res.status(400).json({ error: range.error });
    return;
  }
  const platform = req.query["platform"];
  if (platform !== undefined && platform !== "" && !(typeof platform === "string" && Object.hasOwn(PLATFORM_FILTERS, platform))) {
    res.status(400).json({ error: "platform must be mobile, web or unknown" });
    return;
  }
  const from = range.from ?? currentPeriodStart();
  // `byPlatform` reads `inRange`, not `where`: it is the comparison, so it
  // must keep showing every platform while one is picked.
  const inRange = and(gte(aiGenerations.createdAt, from), range.to ? lt(aiGenerations.createdAt, range.to) : undefined);
  const where = and(inRange, platform ? PLATFORM_FILTERS[platform as string]!(aiGenerations.platform) : undefined);
  const calls = sql<number>`count(*)::int`;
  const hits = sql<number>`count(*) filter (where ${aiGenerations.cacheStatus} = 'hit')::int`;
  const costUsd = sql<number>`coalesce(sum(${aiGenerations.costUsd}), 0)::float`;
  const promptTokens = sql<number>`coalesce(sum(${aiGenerations.promptTokens}), 0)::int`;
  const cachedPromptTokens = sql<number>`coalesce(sum(${aiGenerations.cachedPromptTokens}), 0)::int`;
  const completionTokens = sql<number>`coalesce(sum(${aiGenerations.completionTokens}), 0)::int`;
  try {
    const [[totals], byDay, byKind, byModel, byUser, byPlatform] = await Promise.all([
      db.select({ calls, hits, costUsd, promptTokens, cachedPromptTokens, completionTokens }).from(aiGenerations).where(where),
      db
        .select({ day: sql<string>`to_char(${aiGenerations.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`, calls, costUsd })
        .from(aiGenerations)
        .where(where)
        .groupBy(sql`1`)
        .orderBy(sql`1`),
      db
        .select({
          kind: aiGenerations.kind,
          calls,
          hits,
          costUsd,
          p50Ms: sql<number | null>`percentile_cont(0.5) within group (order by ${aiGenerations.durationMs})::int`,
          p95Ms: sql<number | null>`percentile_cont(0.95) within group (order by ${aiGenerations.durationMs})::int`,
        })
        .from(aiGenerations)
        .where(where)
        .groupBy(aiGenerations.kind)
        .orderBy(desc(sql`4`)),
      db
        .select({ model: aiGenerations.model, calls, costUsd, promptTokens, completionTokens, cachedPromptTokens })
        .from(aiGenerations)
        .where(where)
        .groupBy(aiGenerations.model)
        .orderBy(desc(sql`3`)),
      db
        .select({ userId: aiGenerations.userId, email: users.email, role: users.role, calls, costUsd })
        .from(aiGenerations)
        .innerJoin(users, eq(users.id, aiGenerations.userId))
        .where(where)
        .groupBy(aiGenerations.userId, users.email, users.role)
        .orderBy(desc(sql`5`))
        .limit(50),
      db
        .select({
          platform: sql<string>`coalesce(${aiGenerations.platform}, 'unknown')`,
          calls,
          hits,
          costUsd,
          p50Ms: sql<number | null>`percentile_cont(0.5) within group (order by ${aiGenerations.durationMs})::int`,
          p95Ms: sql<number | null>`percentile_cont(0.95) within group (order by ${aiGenerations.durationMs})::int`,
        })
        .from(aiGenerations)
        .where(inRange)
        .groupBy(sql`1`)
        .orderBy(desc(sql`4`)),
    ]);
    res.json({
      from: from.toISOString(),
      to: (range.to ?? new Date()).toISOString(),
      totals,
      byDay,
      byKind,
      byModel,
      byUser,
      byPlatform,
      budget: getBudgetStatus(),
    });
  } catch (err) {
    logger.error({ err }, "admin ai-costs failed");
    res.status(500).json({ error: "Failed to load AI costs" });
  }
});

/**
 * POST /site/signups — called server-to-server by iqrra.com's Vercel functions
 * (Site_Iqra/api/waitlist.mjs, feedback.mjs) with `x-site-key: SITE_INGEST_KEY`.
 * Not a browser endpoint: without the key it is 404, so it doesn't exist as far
 * as anyone probing is concerned. Resend stays the site's own path; this is a
 * copy the dashboard can count.
 */
const siteSignupLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60, name: "site-signups" });

// «اقترح ميزة» for visitors with no account. Unlike /site/signups there is no
// shared key to check — the browser posts here directly — so the limits are
// the defence: a person suggests a few ideas, not dozens, and the global cap
// bounds how fast even many IPs together can fill the table.
const publicIdeaIpLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 5, name: "site-ideas-ip" });
const publicIdeaGlobalLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 200,
  name: "site-ideas-all",
  key: () => "all",
});

router.post("/site/ideas", publicIdeaIpLimiter, publicIdeaGlobalLimiter, async (req, res) => {
  const parsed = parsePublicIdea(req.body);
  if ("spam" in parsed) {
    // Looks like success, so a bot has nothing to learn from the response.
    res.json({ ok: true });
    return;
  }
  if ("error" in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    await db.insert(siteSignups).values(parsed);
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "public idea insert failed");
    res.status(500).json({ error: "Failed to store idea" });
  }
});

router.post("/site/signups", siteSignupLimiter, async (req, res) => {
  if (!siteKeyMatches(process.env.SITE_INGEST_KEY, req.headers["x-site-key"])) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const parsed = parseSiteSignup(req.body);
  if ("error" in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    await db.insert(siteSignups).values(parsed);
    res.json({ ok: true });
    // After the answer, fire-and-forget: a push failure must not fail a signup
    // that is already stored. Contact messages are not pushed.
    if (parsed.kind === "waitlist") {
      void notifyAdminsOfWaitlistSignup({ email: parsed.email, context: parsed.context });
    }
  } catch (err) {
    logger.error({ err }, "site signup insert failed");
    res.status(500).json({ error: "Failed to store signup" });
  }
});

/**
 * GET|POST /site/unsubscribe?id=&t= — the link in every waitlist broadcast. No
 * session and no site key: the HMAC token (siteMail.signUnsubscribe) is the
 * credential, and an unsigned or altered link gets the same neutral page.
 *
 * GET only *asks* — a mail scanner that pre-fetches links would otherwise
 * unsubscribe everyone it scans. The button POSTs here, and so does a mail
 * client's own one-click "unsubscribe" (`List-Unsubscribe-Post`). Unsubscribing
 * is by address: every waitlist row with that email is stamped, so a second
 * signup can't put someone back on the list — and the address joins the list
 * every other mail honours (email_suppressions), because the page promises no
 * more mail, not just no more waitlist mail.
 */
const unsubscribeLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 120, name: "site-unsubscribe" });

router.get("/site/unsubscribe", unsubscribeLimiter, (req, res) => {
  const id = req.query["id"];
  const t = req.query["t"];
  if (!verifyUnsubscribe(id, t)) {
    res.status(400).type("html").send(unsubscribePage("<p>هذا الرابط غير صالح.</p><p dir=\"ltr\">This link is not valid.</p>"));
    return;
  }
  // `id` is a uuid and `t` the exact hex digest we just verified, so both are safe to place in the URL.
  res.type("html").send(
    unsubscribePage(
      "<p>هل تريد إيقاف رسائل إقرأ على بريدك؟</p><p dir=\"ltr\">Stop Iqrra emails to this address?</p>" +
        `<form method="post" action="/api/site/unsubscribe?id=${id}&amp;t=${t}"><button type="submit">إلغاء الاشتراك · Unsubscribe</button></form>`,
    ),
  );
});

router.post("/site/unsubscribe", unsubscribeLimiter, async (req, res) => {
  const id = req.query["id"];
  if (!verifyUnsubscribe(id, req.query["t"])) {
    res.status(400).type("html").send(unsubscribePage("<p>هذا الرابط غير صالح.</p><p dir=\"ltr\">This link is not valid.</p>"));
    return;
  }
  try {
    const [row] = await db.select({ email: siteSignups.email }).from(siteSignups).where(eq(siteSignups.id, id as string)).limit(1);
    // No row is not an error: the admin's test copy carries a user id, and the answer should not reveal which ids exist.
    if (row?.email) {
      await db
        .update(siteSignups)
        .set({ unsubscribedAt: sql`coalesce(${siteSignups.unsubscribedAt}, now())` })
        .where(sql`lower(${siteSignups.email}) = ${row.email.toLowerCase()}`);
      await suppressEmail(row.email, "waitlist");
    }
    res.type("html").send(
      unsubscribePage(
        "<p>تم إلغاء اشتراكك. لن تصلك رسائل أخرى، إلا رمزًا تطلبه أنت لإنشاء حساب أو لاستعادة كلمة المرور.</p>" +
          "<p dir=\"ltr\">You're unsubscribed. We won't email you again, except a code you ask for yourself to create an account or reset a password.</p>",
      ),
    );
  } catch (err) {
    logger.error({ err }, "unsubscribe failed");
    res.status(500).type("html").send(unsubscribePage("<p>تعذّر إتمام الطلب. حاول مرة أخرى لاحقًا.</p><p dir=\"ltr\">Something went wrong. Please try again later.</p>"));
  }
});

export default router;
