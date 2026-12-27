/**
 * Pushes a teacher when an admin answers their «اقترح ميزة» idea (routes/feedback.ts,
 * `PATCH /feedback/:id`). The caller decides that something changed; this finds the
 * author's devices and sends. Never throws — the answer is already committed, and a
 * push that fails must not turn it into an error. The caller awaits it through
 * `pushWithin`, before answering, because Cloud Run throttles the CPU once a response
 * is sent (CLAUDE.md, «Work after `res.json` may never run on Cloud Run»).
 */
// systemDb: the caller is an admin, and the author's device tokens are the author's —
// under row-level security `db` would read none of them.
import { systemDb as db, devicePushTokens } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { deadTokensFrom, sendExpoPush } from "./pushNotifications.ts";
import { logger } from "./logger.ts";
import type { IdeaStatus } from "./feedbackReply.ts";
import { ideaReplyData, ideaReplyDelivery, ideaReplyText } from "../modules/notifications/ideaReplyText.ts";
import { quietHoursEnabled } from "../modules/notifications/quietHours.ts";

export async function notifyAuthorOfIdeaReply(input: {
  userId: string;
  status: IdeaStatus;
  reply: string;
  now?: Date;
}): Promise<void> {
  try {
    const tokens = await db
      .select({ expoPushToken: devicePushTokens.expoPushToken })
      .from(devicePushTokens)
      .where(eq(devicePushTokens.userId, input.userId));
    if (tokens.length === 0) return;

    const text = ideaReplyText({ status: input.status, reply: input.reply });
    const delivery = ideaReplyDelivery(input.now ?? new Date(), quietHoursEnabled());
    const results = await sendExpoPush(
      tokens.map(t => ({ to: t.expoPushToken, ...text, data: ideaReplyData(), ...delivery })),
    );
    const dead = deadTokensFrom(results);
    if (dead.length > 0) await db.delete(devicePushTokens).where(inArray(devicePushTokens.expoPushToken, dead));
  } catch (err) {
    logger.error({ err, userId: input.userId }, "idea reply push failed");
  }
}
