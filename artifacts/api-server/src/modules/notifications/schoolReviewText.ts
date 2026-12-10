/**
 * What the school-review pushes say, and where they land (lib/schoolReviewNotify.ts sends
 * them). Arabic only, like every push here. The sentences carry no verb that agrees with a
 * person's gender: «وصلت للمراجعة …» and «اعتُمدت …».
 */
import { TITLE_MAX, clip, type PushText } from "./familyPushText.ts";

/** `data.screen` for a manager: the app opens /manage-school/reviews (services/notificationDeepLink.ts). */
export const SCHOOL_REVIEW_SCREEN = "school-reviews";
/** `data.screen` for a teacher: the app opens /manager-notes. */
export const SCHOOL_FEEDBACK_SCREEN = "manager-notes";

export function reviewSentText(i: { teacherName: string; title: string }): PushText {
  const name = clip(i.teacherName.trim(), 30);
  const title = clip(i.title.trim(), 60);
  return {
    title: clip("مادة بانتظار مراجعتك", TITLE_MAX),
    body: name ? `وصلت للمراجعة: «${title}» من «${name}».` : `وصلت للمراجعة: «${title}».`,
  };
}

export function reviewFeedbackText(i: { kind: "comment" | "approved"; title: string }): PushText {
  const title = clip(i.title.trim(), 60);
  return i.kind === "approved"
    ? { title: clip("اعتماد من مدير المدرسة", TITLE_MAX), body: `اعتُمدت «${title}» من مدير المدرسة.` }
    : { title: clip("ملاحظة من مدير المدرسة", TITLE_MAX), body: `ملاحظة جديدة على «${title}».` };
}

export function reviewPushData(screen: string, reviewId: string, schoolId: string): { screen: string; reviewId: string; schoolId: string } {
  return { screen, reviewId, schoolId };
}
