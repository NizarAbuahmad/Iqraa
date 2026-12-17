/**
 * Pushes a school's managers when a teacher asks to join with the school code
 * (routes/school.ts POST /school/join). Before this a request waited until a manager
 * happened to open «إدارة المدرسة».
 *
 * The caller pushes only for a NEW request (201): the same teacher entering the same
 * code again is not news. This decides the rest, as lib/joinRequestNotify.ts does for a
 * class: one push per school per JOIN_REQUEST_PUSH_WINDOW_MINUTES (a staff WhatsApp
 * group joining at once is one ring; the Today card counts the rest), silent at night
 * (joinRequestDelivery). Never throws; the caller awaits it with pushWithin before
 * answering (CLAUDE.md «Work after `res.json` may never run on Cloud Run»).
 */
// systemDb: the caller is the teacher asking to join, and the managers' device tokens are
// theirs — device_push_tokens is protected by row-level security, so `db` reads none of them.
import { systemDb as db, devicePushTokens, schoolJoinRequests, schools, users } from "@workspace/db";
import { and, eq, gt, inArray, lt, ne, or, sql } from "drizzle-orm";
import { deadTokensFrom, sendExpoPush } from "./pushNotifications.ts";
import { logger } from "./logger.ts";
import { managerIds } from "./schoolMembership.ts";
import { JOIN_REQUEST_PUSH_WINDOW_MINUTES, joinRequestDelivery, joinRequestPushes } from "../modules/notifications/joinRequestText.ts";
import { schoolJoinData, schoolJoinText } from "../modules/notifications/schoolJoinText.ts";
import { quietHoursEnabled } from "../modules/notifications/quietHours.ts";

export async function notifyManagersOfJoinRequest(input: { schoolId: string; teacherId: string; now?: Date }): Promise<void> {
  try {
    const [mine] = await db
      .select({ id: schoolJoinRequests.id, createdAt: schoolJoinRequests.createdAt })
      .from(schoolJoinRequests)
      .where(eq(schoolJoinRequests.teacherId, input.teacherId))
      .limit(1);
    if (!mine) return;
    // Only requests made BEFORE this one count (created_at, then id as the tiebreak): in a
    // simultaneous burst each request sees everyone else's row, and counting "others" both
    // ways would have every one of them stay quiet. This way exactly the earliest pushes.
    // Known hole, shared with lib/joinRequestNotify.ts and parked: the window is measured on
    // rows that still exist, so a teacher who withdraws and asks again (or a request after an
    // approval) can ring again inside it. Closing it needs a stored last-push time (migration).
    const [{ n: others } = { n: 0 }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schoolJoinRequests)
      .where(
        and(
          eq(schoolJoinRequests.schoolId, input.schoolId),
          // Always true today (teacher_id is unique, so the caller's only row is `mine`); kept as a guard.
          ne(schoolJoinRequests.teacherId, input.teacherId),
          or(
            lt(schoolJoinRequests.createdAt, mine.createdAt),
            and(eq(schoolJoinRequests.createdAt, mine.createdAt), lt(schoolJoinRequests.id, mine.id)),
          ),
          gt(schoolJoinRequests.createdAt, sql`now() - make_interval(mins => ${JOIN_REQUEST_PUSH_WINDOW_MINUTES})`),
        ),
      );
    if (!joinRequestPushes(others)) return;

    // systemDb passed explicitly (Q is typed on the plain connection): never fall back to RLS-scoped `db`.
    const managers = await managerIds(input.schoolId, db as unknown as Parameters<typeof managerIds>[1]);
    if (managers.length === 0) return;
    const [school] = await db.select({ name: schools.name }).from(schools).where(eq(schools.id, input.schoolId)).limit(1);
    const [teacher] = await db.select({ firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.id, input.teacherId)).limit(1);
    if (!school || !teacher) return;
    const tokens = await db
      .select({ expoPushToken: devicePushTokens.expoPushToken })
      .from(devicePushTokens)
      .where(inArray(devicePushTokens.userId, managers));
    if (tokens.length === 0) return;

    const text = schoolJoinText({ teacherName: `${teacher.firstName} ${teacher.lastName}`, schoolName: school.name });
    const delivery = joinRequestDelivery(input.now ?? new Date(), quietHoursEnabled());
    const results = await sendExpoPush(tokens.map(t => ({ to: t.expoPushToken, ...text, data: schoolJoinData(input.schoolId), ...delivery })));
    const dead = deadTokensFrom(results);
    if (dead.length > 0) await db.delete(devicePushTokens).where(inArray(devicePushTokens.expoPushToken, dead));
  } catch (err) {
    logger.error({ err, schoolId: input.schoolId }, "school join request push failed");
  }
}
