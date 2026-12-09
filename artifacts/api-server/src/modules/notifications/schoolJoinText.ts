/**
 * What a school manager's «طلب انضمام» push says, and where it lands
 * (lib/schoolJoinNotify.ts sends it). Arabic only, like every push here. The teacher
 * is named — a manager approves an adult colleague by name (the request row shows
 * the same) — and the sentence needs no verb agreeing with them.
 */
import { TITLE_MAX, clip, type PushText } from "./familyPushText.ts";

/** `data.screen` — the app maps it to /manage-school (services/notificationDeepLink.ts). */
export const SCHOOL_JOIN_SCREEN = "school-join-requests";

export function schoolJoinText(i: { teacherName: string; schoolName: string }): PushText {
  const name = clip(i.teacherName.trim(), 30);
  const school = clip(i.schoolName.trim(), 30);
  return {
    title: clip("طلب انضمام إلى المدرسة", TITLE_MAX),
    body: name ? `طلب من «${name}» للانضمام إلى ${school} — بانتظار موافقتك.` : `طلب انضمام جديد إلى ${school} — بانتظار موافقتك.`,
  };
}

export function schoolJoinData(schoolId: string): { screen: string; schoolId: string } {
  return { screen: SCHOOL_JOIN_SCREEN, schoolId };
}
