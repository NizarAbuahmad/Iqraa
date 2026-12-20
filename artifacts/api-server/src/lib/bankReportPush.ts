// artifacts/api-server/src/lib/bankReportPush.ts
// Pure (no db import): what the admin push for a reported question-bank question says, and who triggers it.

/** The deep link target the admin app maps to the reports tab of the question-bank screen. */
export const BANK_REPORT_PUSH_SCREEN = "question-bank-reports";

/**
 * A push leaves through Expo/FCM and shows on a lock screen, so it carries the lesson label only: never the
 * teacher's own words (those go in the email), the question text, its key or who reported it.
 */
export function bankReportPush(args: { lessonLabel: string }): {
  title: string;
  body: string;
  data: { screen: string };
} {
  return {
    title: "بلاغ جديد عن سؤال",
    body: ["بلاغ عن سؤال في بنك الأسئلة", args.lessonLabel].filter(Boolean).join(" — "),
    data: { screen: BANK_REPORT_PUSH_SCREEN },
  };
}

/** A new report tells the admins, unless an admin filed it themselves (they know). */
export function shouldNotifyAdminsOfBankReport(args: { created: boolean; role: string | undefined }): boolean {
  return args.created && args.role !== "system_admin";
}
