/**
 * Pushes for school reviews (routes/school.ts awaits each with pushWithin before answering).
 *  - notifyManagersOfReview: a teacher sent something. One push per school per
 *    JOIN_REQUEST_PUSH_WINDOW_MINUTES (the same earlier-rows tie-break as lib/schoolJoinNotify.ts,
 *    so a burst rings once), silent at night, never to the sender.
 *  - notifyTeacherOfFeedback: a manager commented or approved. Every time, silent at night.
 * Never throws.
 */
// systemDb: device_push_tokens are other users' rows, protected by row-level security — `db` would read none.
import { systemDb as db, devicePushTokens, materialReviews, users } from "@workspace/db";
import { and, eq, gt, inArray, lt, ne, or, sql } from "drizzle-orm";
import { deadTokensFrom, sendExpoPush } from "./pushNotifications.ts";
import { logger } from "./logger.ts";
import { managerIds } from "./schoolMembership.ts";
import { JOIN_REQUEST_PUSH_WINDOW_MINUTES, joinRequestDelivery, joinRequestPushes } from "../modules/notifications/joinRequestText.ts";
import { SCHOOL_FEEDBACK_SCREEN, SCHOOL_REVIEW_SCREEN, reviewFeedbackText, reviewPushData, reviewSentText } from "../modules/notifications/schoolReviewText.ts";
import { quietHoursEnabled } from "../modules/notifications/quietHours.ts";

async function pushTo(userIds: string[], text: { title: string; body: string }, data: Record<string, unknown>, now: Date | undefined): Promise<void> {
  if (userIds.length === 0) return;
  const tokens = await db.select({ expoPushToken: devicePushTokens.expoPushToken }).from(devicePushTokens).where(inArray(devicePushTokens.userId, userIds));
  if (tokens.length === 0) return;
  const delivery = joinRequestDelivery(now ?? new Date(), quietHoursEnabled());
  const results = await sendExpoPush(tokens.map(t => ({ to: t.expoPushToken, ...text, data, ...delivery })));
  const dead = deadTokensFrom(results);
  if (dead.length > 0) await db.delete(devicePushTokens).where(inArray(devicePushTokens.expoPushToken, dead));
}

export async function notifyManagersOfReview(input: { reviewId: string; now?: Date }): Promise<void> {
  try {
    const [mine] = await db.select().from(materialReviews).where(eq(materialReviews.id, input.reviewId)).limit(1);
    if (!mine || mine.origin !== "teacher_sent") return;
    // Only reviews made BEFORE this one count (created_at, then id as the tiebreak): in a burst each
    // sees the others and counting both ways would silence every one of them. Same hole as
    // lib/schoolJoinNotify.ts, parked there: the window is measured on rows that exist.
    const [{ n: others } = { n: 0 }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(materialReviews)
      .where(and(
        eq(materialReviews.schoolId, mine.schoolId),
        eq(materialReviews.origin, "teacher_sent"),
        ne(materialReviews.id, mine.id),
        or(lt(materialReviews.createdAt, mine.createdAt), and(eq(materialReviews.createdAt, mine.createdAt), lt(materialReviews.id, mine.id))),
        gt(materialReviews.createdAt, sql`now() - make_interval(mins => ${JOIN_REQUEST_PUSH_WINDOW_MINUTES})`),
      ));
    if (!joinRequestPushes(others)) return;
    // systemDb passed explicitly (Q is typed on the plain connection): never fall back to RLS-scoped `db`.
    const managers = (await managerIds(mine.schoolId, db as unknown as Parameters<typeof managerIds>[1])).filter(id => id !== mine.teacherId);
    const [teacher] = mine.teacherId ? await db.select({ f: users.firstName, l: users.lastName }).from(users).where(eq(users.id, mine.teacherId)).limit(1) : [];
    await pushTo(managers, reviewSentText({ teacherName: teacher ? `${teacher.f} ${teacher.l}` : "", title: mine.title }), reviewPushData(SCHOOL_REVIEW_SCREEN, mine.id, mine.schoolId), input.now);
  } catch (err) {
    logger.error({ err, reviewId: input.reviewId }, "school review push to managers failed");
  }
}

export async function notifyTeacherOfFeedback(input: { reviewId: string; kind: "comment" | "approved"; now?: Date }): Promise<void> {
  try {
    const [r] = await db.select().from(materialReviews).where(eq(materialReviews.id, input.reviewId)).limit(1);
    if (!r?.teacherId) return;
    await pushTo([r.teacherId], reviewFeedbackText({ kind: input.kind, title: r.title }), reviewPushData(SCHOOL_FEEDBACK_SCREEN, r.id, r.schoolId), input.now);
  } catch (err) {
    logger.error({ err, reviewId: input.reviewId }, "school review push to teacher failed");
  }
}
