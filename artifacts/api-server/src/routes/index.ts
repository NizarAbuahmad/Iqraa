import { Router, type IRouter, type Request } from "express";
import { authMiddleware, requireRole, TEACHER_ROLES } from "../middlewares/auth.js";
import { createRateLimiter } from "../lib/rateLimit.js";
import healthRouter from "./health";
import internalRouter from "./internal";
import chatRouter from "./chat";
import generateRouter from "./generate";
import authRouter from "./auth";
import workspaceRouter from "./workspace";
import verifiedMathRouter from "./verifiedMath";
import curriculumRouter from "./curriculum";
import bankRouter from "./bank";
import siteAskRouter from "./siteAsk";
import rosterRouter from "./roster";
import studentReportRouter from "./studentReport";
import homeworkRouter from "./homework";
import teachingPlansRouter from "./teachingPlans";
import scheduleRouter from "./schedule";
import examCalendarRouter from "./examCalendar";
import schoolRouter from "./school";
import evaluationsRouter from "./evaluations";
import readinessRouter from "./readiness";
import questionBankRouter from "./questionBank";
import attemptsRouter from "./attempts";
import guardianConsentRouter from "./guardianConsent";
import emailPreferencesRouter from "./emailPreferences";
import studentAttemptRouter from "./studentAttempt";
import sharedMaterialsRouter from "./sharedMaterials";
import studentExamsRouter from "./studentExams";
import liveRouter from "./live";
import liveHostRouter from "./liveHost";
import familyScheduleRouter from "./familySchedule";
import familyHomeworkRouter from "./familyHomework";
import homeworkSubmissionsRouter from "./homeworkSubmissions";
import mathPracticeRouter from "./mathPractice";
import classGoalRouter from "./classGoal";
import studentClassGoalsRouter from "./studentClassGoals";
import studentLessonExplanationRouter from "./studentLessonExplanation";
import mediaRouter from "./media";
import practiceRouter from "./practice";
import lessonMediaRouter from "./lessonMedia";
import libraryRouter from "./library";
import feedbackRouter from "./feedback";
import adminRouter from "./admin";
import messagingRouter from "./messaging";
import moderationRouter from "./moderation";
import usageRouter from "./usage";
import adminInsightsRouter from "./adminInsights";

const router: IRouter = Router();

/*
 * Burst ceilings on the two model-backed surfaces, keyed per user.
 *
 * These are the DoS half of the AI cost controls, and the half that works with
 * no configuration: `assertUserQuotaAvailable` is a no-op unless
 * AI_USER_BUDGET_USD is set (`getUserBudgetLimitUsd` returns 0 otherwise).
 * deploy.yml sets it for production; on any deployment that has not, these
 * limiters are the only thing standing between one account and the whole
 * shared monthly budget. Exam generation and scan-marking carry their own,
 * in evaluations.ts and attempts.ts.
 *
 * Keyed by user id rather than IP on purpose — see rateLimit.ts: a school is
 * one NAT address, so an IP-keyed limit here would let one busy classroom
 * throttle the whole building. The IP fallback applies only if authMiddleware
 * let an unauthenticated request through, which would itself be a bug.
 *
 * The numbers are burst protection, not workload shaping: a teacher chatting
 * briskly sends a handful of turns a minute, and a generation takes seconds to
 * come back, so neither ceiling is reachable by hand.
 */
const perUser = (req: Request): string =>
  (req as { user?: { id?: string } }).user?.id ?? req.ip ?? "unknown";

const chatLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  name: "ai-chat",
  key: perUser,
});
const generateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 15,
  name: "ai-generate",
  key: perUser,
});

/**
 * Mount order note: several routers below are mounted without a path prefix,
 * so they all see every /api request. Any middleware they install must be
 * path-scoped inside the router — an unscoped `router.use(mw)` here becomes a
 * middleware for the whole API and shadows everything mounted after it.
 *
 * Guards are therefore declared here, at the mount site, where the ordering is
 * visible. chat and generate call OpenAI on every request; leaving them
 * unauthenticated is an open-wallet endpoint the day DEMO_MODE is turned off.
 */
router.use(healthRouter);
// Cloud Scheduler's endpoints, guarded by a shared key inside each handler
// (404 without it) — never a session, so mounted before any guarded router.
router.use("/internal", internalRouter);
router.use("/auth", authRouter);
router.use("/workspace", workspaceRouter);
// Published national curriculum data — deliberately public, see curriculum.ts.
router.use(curriculumRouter);
// A catalog of document titles and provenance, on the same reasoning. It does
// not serve the documents; there is nothing here to serve.
router.use(bankRouter);
// The visitor-facing bot on iqrra.com: public, rate-limited and spend-capped
// inside the router. Path-prefixed, never bare — it is a public router.
router.use("/site/ask", siteAskRouter);
router.use(rosterRouter);
// The whole-student report: path-scoped routes under /classes, each with its own guards.
router.use(studentReportRouter);
// Teacher homework: /homework is guarded inside the router (path-scoped); the class read
// carries its own guards on the route.
router.use(homeworkRouter);
router.use(teachingPlansRouter);
router.use(scheduleRouter);
router.use(examCalendarRouter);
router.use(schoolRouter);
router.use(evaluationsRouter);
// The readiness check (/readiness/*): guarded inside, path-scoped.
router.use(readinessRouter);
// The question bank (/question-bank/*): guarded inside, path-scoped, off by default.
router.use(questionBankRouter);
router.use(attemptsRouter);
// The student exam link — deliberately public, and the only unauthenticated
// write surface in the API. It carries its own rate limiter and its own
// token check, both path-scoped inside the router. Mounted *after* the
// teacher routers so it cannot shadow them, and asserted in mountOrder.test.ts
// both ways: reachable without a token, and not having made anything else so.
// The parent's approval page: public (the parent has no account), every path under /guardian-consent, rate limited.
router.use(guardianConsentRouter);
// A teacher's saved material opened from its share link (/m/CODE in the app):
// `GET /shared/:code` is public like /take — the paper without its answers —
// and `/full` and `/save` carry their own teacher guard on the route. Prefixed,
// so its rate limiter cannot reach any other path; mountOrder.test.ts asserts it.
router.use("/shared", sharedMaterialsRouter);
// The unsubscribe link in every email: public (the recipient may have no account), every path under /email/, rate
// limited, the encrypted token is the credential. Importing it also registers the unsubscribe list with the senders.
router.use(emailPreferencesRouter);
router.use(studentAttemptRouter);
// Live (Kahoot-style) games. /live/* is the players' side — public like /take,
// token-authenticated and rate-limited inside the router, with every limiter
// attached to its own route. /live-host/* is the teacher's side and carries a
// path-scoped authMiddleware + requireRole guard inside liveHost.ts. "/live"
// does not match "/live-host" (Express matches whole path segments), and
// mountOrder.test.ts asserts both.
router.use(liveRouter);
router.use(liveHostRouter);
// «اختباراتي» — authenticated, student-only, and path-scoped to /student.
router.use(studentExamsRouter);
// «جدول الحصص» for students and parents — read-only, path-scoped to
// /student/schedule and /parent/schedule.
router.use(familyScheduleRouter);
// «الواجبات» for students and parents — path-scoped to /student/homework and
// /parent/homework; students may tick off, parents only read.
router.use(familyHomeworkRouter);
// A student's project for a homework that asks for one; teacher and parent reads are added to
// the same router. Path-scoped guards inside (/student/homework, /parent/homework, /homework).
router.use(homeworkSubmissionsRouter);
// Math Corner practice — path-scoped to /student/math-practice (students save
// their best score) and /classes/:id/math-practice (the teacher reads it).
router.use(mathPracticeRouter);
// «هدف الصف», teacher side — path-scoped inside the router (guards on the routes).
router.use(classGoalRouter);
// «هدف الصف», student side — path-scoped inside the router; the one reader of this feature on the owner connection.
router.use(studentClassGoalsRouter);
// «اشرح لي الدرس» — authenticated, student-only, path-scoped to
// /student/lesson-explanation. Read-only over the pool; makes no model call.
router.use(studentLessonExplanationRouter);
// Path-scoped, not `router.use(authMiddleware, chatRouter)` — that form mounts
// the middleware at "/" and reproduces the original bug, answering 401 for
// paths no router owns. The prefixes below cover every route these four
// declare: /chat, /generate/*, /verify/*, and /media/*.
router.use("/chat", authMiddleware, chatLimiter);
// /generate produces teacher materials from a teacher's own class/roster
// context, so — unlike /chat — it also requires the teacher role, not just
// any authenticated user.
router.use("/generate", authMiddleware, requireRole(...TEACHER_ROLES), generateLimiter);
router.use("/verify", authMiddleware);
// Unsplash lookup shares one server-side access key across every teacher —
// unauthenticated callers could otherwise exhaust the whole app's rate limit.
router.use("/media", authMiddleware);
// Read-aloud practice spends money on transcription for whoever is signed in,
// so it needs an identity to bill and to cap. Any role may practise — a teacher
// trying the exercise before setting it is a legitimate use.
router.use("/practice", authMiddleware);
router.use(chatRouter);
router.use(generateRouter);
router.use(verifiedMathRouter);
router.use(mediaRouter);
/*
 * Lesson attachments: teacher-only, and metered.
 *
 * `/media` above is guarded by `authMiddleware` alone, which is right for the
 * Unsplash and YouTube lookups mediaRouter owns — any signed-in caller may
 * search for a photo. It was wrong for this router, which *writes*: an 8MB
 * data URL straight into R2, per call, with no role check and no ceiling. A
 * student or parent account could use it as free file hosting and run up the
 * storage bill doing it, on a router whose own header calls it
 * "teacher-uploaded lesson media".
 *
 * The limiter is per user, not per IP, for the reason every other limiter in
 * this file is (see rateLimit.ts): a school is one NAT address. Twenty an hour
 * is far above a teacher attaching material to a lesson and far below anything
 * worth doing with a bucket.
 */
const lessonMediaWriteLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 20,
  name: "lesson-media",
  key: perUser,
});
router.use("/media/lesson", requireRole(...TEACHER_ROLES), (req, res, next) => {
  // Writes only. The limiter used to count every GET as well, so a teacher
  // who opened ~20 lessons in an hour (the slides builder lists attachments
  // on each lesson change) saw their attachments silently vanish — the
  // client reads a failed list as empty — and then got 429 on the upload
  // the limiter exists for.
  if (req.method === "GET" || req.method === "HEAD") {
    next();
    return;
  }
  lessonMediaWriteLimiter(req, res, next);
});
router.use("/media", lessonMediaRouter);
router.use(practiceRouter);
// The resources library: any signed-in user reads, system_admin writes
// (library.ts guards its write routes itself).
router.use("/library", authMiddleware);
router.use(libraryRouter);
// feedback.ts and admin.ts declare authMiddleware/requireRole per-route
// themselves (a mix of any-signed-in-user and admin-only routes lives in the
// same file), so no blanket guard is needed at this mount site.
router.use(feedbackRouter);
router.use(adminRouter);
// /admin/insights* — system_admin only, guarded per route inside the router like admin.ts.
router.use(adminInsightsRouter);
// messaging.ts self-guards too (see its own note) — deliberately signed-in-only,
// not teacher-only, since parents and students must reach it.
router.use(messagingRouter);
// moderation.ts is the read side of messaging's reports. Same self-guarding
// arrangement, admin-only on every route.
router.use(moderationRouter);
// The time-spent heartbeat (POST /usage/heartbeat): any signed-in role, guarded on its one
// route inside usage.ts — no blanket middleware at this mount.
router.use(usageRouter);

export default router;
