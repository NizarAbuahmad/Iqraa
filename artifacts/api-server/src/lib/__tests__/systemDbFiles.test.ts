import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * `systemDb` is the connection row-level security does not apply to. Every file that
 * reaches for it is a hole in the wall, so the list is pinned here with the reason for
 * each — adding one means editing this test, which is where a reviewer asks "why?".
 *
 * Keep the list short. A file belongs on it only if it must act without a user
 * (login, a link-based exam, a notification fan-out) or read another user's rows to
 * decide something (a block, a push token). A route a signed-in user calls, over data
 * they are entitled to, belongs on `db` — the policies cover it.
 */
const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const ALLOWED: Record<string, string> = {
  "middlewares/auth.ts": "looks the caller up before any identity exists (and skips three round trips per request)",
  "routes/auth.ts": "sign-in, sign-up, refresh, password reset and claim run before — or without — a user identity; they own the token tables",
  "routes/admin.ts": "admin-only routes that read and revoke across every user, plus public site-signup ingestion",
  "routes/adminInsights.ts": "system-admin-only usage insights: counts and ranks every user's activity, time spent and profile answers",
  "routes/moderation.ts": "admin-only: reads the reported thread's messages, which the admin is not a participant of; and the question-bank approval queue and its report queue read and move the shared catalog's AI rows, which a teacher's identity can neither see (a draft) nor write",
  "routes/studentAttempt.ts": "a student takes an exam from a share link with no login, so no identity",
  "routes/messaging.ts": "a recipient's blocks and push tokens belong to the recipient, and a phone handed to another account re-registers a token that still belongs to the last one",
  "routes/roster.ts": "reissuing a login code revokes that account's refresh tokens, and a rename re-derives a linked account's name — both write another user's row, which the app role cannot",
  "routes/studentClassGoals.ts": "a student's class-goal percentage is made of the OTHER students' homework completions, which a student's identity cannot read (row-level security would return fewer rows, not an error); the class ids come only from the account's own self links, and only percentages leave the file",
  "lib/evaluationAudience.ts": "read for link-based exams (no identity); an empty read means 'everyone', so it must not be filtered",
  "lib/inboxSummary.ts": "unreadTotals counts each recipient's whole inbox and honours their blocks for the push badge, run under the sender's identity, who cannot see either",
  "lib/classThread.ts": "reconciles who is in a class thread (a student claiming cannot see the thread or the other members' links) and, after an unlink, removes the unlinked account from the teacher's direct chat and groups, which are the account's own participant rows",
  "lib/rosterLinkState.ts": "the auth middleware asks whether a student has a teacher link before any identity is set, to decide if a parent must approve",
  "lib/guardianRequests.ts": "the parent's approval link has no user, and sign-up and verification queue and mail the request before one exists; the table has no app-role grant",
  "lib/rosterClaim.ts": "resolves a claim code before any roster link for the claimer exists",
  "lib/resultsReleaseNotify.ts": "notifies every linked student and parent, none of whom is the teacher whose request triggered it",
  "lib/familyAccess.ts": "accountsLinkedTo / liveClassStudentIds find the accounts and children a teacher's action is about — other people's roster links and settings, which that teacher cannot see",
  "lib/familyPush.ts": "reads the recipients' device tokens (each belongs to the recipient) and prunes the dead ones; the caller is a teacher",
  "lib/homeworkMaterial.ts": "a student or parent opens the teacher's saved material attached to a homework — the teacher's row, read only after the homework, class and membership checks pass as the caller",
  "lib/sharedMaterial.ts": "a material's share link is opened by anyone, signed in or not — the owner's row, found by its share code, sent without answers unless the caller is a teacher; never the form state or the owner",
  "lib/homeworkReminders.ts": "the day-before reminder is run by Cloud Scheduler with no user, over every teacher's homework and every family's ticks",
  "lib/homeworkSubmission.ts": "archiving a homework purges every photo and row of it, drafts included — a draft is invisible to the teacher's own identity (row-level security) but its photos are in the bucket all the same; a student deleting their account deletes the submissions it authored, a DELETE the app role has no policy for; and the account linked to a record now takes over another account's draft there, which changes the row's author — exactly what the app role's policies refuse — so it runs in one locked transaction that re-checks the caller's self link; and a teacher clearing one student's project deletes that row (a draft is invisible to the teacher, and there is no DELETE policy) and that record's completion, after the route proved the homework is the teacher's; and the teacher's project switch locks once any completion exists or any submission holds a photo or a note (homeworkIdsWithWork), a draft included, which the teacher's identity cannot see, so the existence check reads only whether a row holds work and returns homework ids, never a row's content",
  "lib/homeworkSubmissionSweep.ts": "the scheduled orphan sweep has no user and reads every submission row and every archived homework — rows a teacher's identity cannot see (drafts) and homework of other teachers",
  "lib/joinRequestNotify.ts": "the joining student's request pushes the class's teacher — the class row and the device tokens are the teacher's, which the student cannot see",
  "lib/schoolOversight.ts": "a school manager reads the counts, classes and published work of the teachers of the school they manage now — other teachers' rows (evaluations, class_groups are protected); every export checks membership first",
  "lib/schoolJoinNotify.ts": "the teacher asking to join a school pushes that school's managers — the managers' device tokens are theirs, which the teacher cannot see",
  "lib/schoolReviewNotify.ts": "a teacher sending work to the school's manager pushes the managers, and a manager's note pushes the teacher — the recipients' device tokens are theirs, which the sender cannot see",
  "lib/reviewSources.ts": "a school review copies a teacher's own exam, homework, material, resource or plan, and checks if it changed — the originals are other users' rows, which row-level security hides; callers decide membership first",
  "lib/adminNotify.ts": "notifies every system admin from a public, unauthenticated request",
  "lib/emailSuppression.ts": "the unsubscribe link has no user, and a mail is checked against the list on behalf of whoever caused it (a child's sign-up mails their parent); the table has no app-role grant",
  "modules/assessment/attemptGrading.ts": "server-side grading writes the grade tables, which only a teacher's identity may write directly",
  "modules/questionBank/aiBatchStore.ts": "writes AI-batch drafts into the shared catalog (owner NULL), which the app role's row-level security refuses; runs from a script with no user",
  "modules/questionBank/seedBook.ts": "seeds the shared question catalog, which has no owner: the app role's row-level security policies refuse every catalog write, so only the owner connection can; runs from a script with no user",
};

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "__tests__" || name === "node_modules" ? [] : sources(full);
    return full.endsWith(".ts") ? [full] : [];
  });
}

describe("which files may use the connection that bypasses row-level security", () => {
  const using = sources(src)
    .filter(f => /\bsystemDb\b/.test(readFileSync(f, "utf8")))
    .map(f => path.relative(src, f).split(path.sep).join("/"))
    .sort();

  test("exactly the pinned files", () => {
    assert.deepEqual(using, Object.keys(ALLOWED).sort());
  });

  // The sweep must read EVERY submission row with no user. Under RLS_ENFORCE the app `db` would return none, and
  // every photo in the bucket would look unreferenced and be deleted — so for this file, "mentions systemDb" is not
  // enough: it must import systemDb and must not import the app `db` at all.
  test("the submission sweep imports systemDb and never the app db", () => {
    const text = readFileSync(path.join(src, "lib/homeworkSubmissionSweep.ts"), "utf8");
    // "@workspace/db" itself or any subpath of it ("@workspace/db/…").
    const DB_MODULE = String.raw`["']@workspace\/db(?:\/[^"']*)?["']`;
    const imports = [...text.matchAll(new RegExp(String.raw`import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*${DB_MODULE}`, "g"))];
    assert.ok(imports.length > 0, "it imports from @workspace/db");
    const imported = imports.flatMap(m => m[1]!.split(",").map(s => s.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]!.trim()).filter(Boolean));
    assert.ok(imported.includes("systemDb"), `imports systemDb (got ${imported.join(", ")})`);
    assert.ok(!imported.includes("db"), "must not import the app db, which reads no submission row without a user under RLS");
    assert.doesNotMatch(text, new RegExp(String.raw`import\s+\*\s+as\s+\w+\s+from\s*${DB_MODULE}`), "no namespace import that would reach db");
    assert.doesNotMatch(text, new RegExp(String.raw`import\s+\w+\s*(?:,\s*\{[^}]*\})?\s*from\s*${DB_MODULE}`), "no default import that would reach db");
    assert.doesNotMatch(text, new RegExp(String.raw`import\s*\(\s*${DB_MODULE}\s*\)`), "no dynamic import() of it, which no named-import check can see into");
    assert.doesNotMatch(text, new RegExp(String.raw`require\s*\(\s*${DB_MODULE}\s*\)`), "no require() of it");
  });

  test("the auth token tables are only ever touched from a file that may use it", () => {
    const tokenTables = /\b(refreshTokens|passwordResetTokens|emailVerificationTokens)\b/;
    const offenders = sources(src)
      .filter(f => tokenTables.test(readFileSync(f, "utf8")))
      .map(f => path.relative(src, f).split(path.sep).join("/"))
      .filter(f => !(f in ALLOWED));
    assert.deepEqual(offenders, [], "these touch the token tables but are not on the systemDb list — the app role has no access to them");
  });
});
