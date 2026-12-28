/**
 * What the push to a teacher whose «اقترح ميزة» idea was answered says, where tapping it
 * lands, and when it is silent. Pure — lib/ideaReplyNotify.ts finds the devices and sends.
 *
 * Arabic only, like every push here (familyPushText.ts): it goes out from an admin's
 * request with no locale of the author in hand. The status line is fixed wording; the
 * admin's own reply follows it, cut to fit.
 */
import { PUSH_CHANNEL } from "../../lib/pushNotifications.ts";
import type { IdeaStatus } from "../../lib/feedbackReply.ts";
import { TITLE_MAX, clip, type PushText } from "./familyPushText.ts";
import { isQuietHour } from "./quietHours.ts";

/** `data.screen` for this push — the app maps it to /my-suggestions (notificationDeepLink.ts). */
export const IDEA_REPLY_SCREEN = "my-suggestions";

const BODY_MAX = 160;

const STATUS_LINE: Record<IdeaStatus, string> = {
  received: "وصلنا اقتراحك.",
  planned: "اقتراحك ضمن خطتنا.",
  built: "نفّذنا اقتراحك.",
  not_now: "لا يمكننا تنفيذ اقتراحك الآن.",
};

export function ideaReplyText(i: { status: IdeaStatus; reply: string }): PushText {
  const line = STATUS_LINE[i.status];
  const reply = i.reply.trim();
  return {
    title: clip("ردّ فريق إقرأ على اقتراحك", TITLE_MAX),
    body: clip(reply ? `${line} ${reply}` : line, BODY_MAX),
  };
}

/** Silent between 22:00 and 07:00 Amman, as the other teacher pushes are (quietHours.ts). */
export function ideaReplyDelivery(now: Date, quietOn: boolean): {
  channelId: typeof PUSH_CHANNEL.messages | typeof PUSH_CHANNEL.quiet;
  sound: "default" | null;
} {
  return quietOn && isQuietHour(now)
    ? { channelId: PUSH_CHANNEL.quiet, sound: null }
    : { channelId: PUSH_CHANNEL.messages, sound: "default" };
}

export function ideaReplyData(): { screen: string } {
  return { screen: IDEA_REPLY_SCREEN };
}
