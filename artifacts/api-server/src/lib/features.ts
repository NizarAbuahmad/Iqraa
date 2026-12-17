/**
 * Flags that decide what exists in a given deployment.
 *
 * Read at call time, not at module load: an env var captured into a const at
 * import time cannot be changed without a restart, and every test that wants
 * the other branch has to reach into the module registry to get it.
 */

/**
 * Whether parents and students may hold accounts at all.
 *
 * **Off unless explicitly enabled**, and that default is the decision, not a
 * placeholder. A student account is an account for a minor, and the consent
 * story around one is a legal posture rather than a feature: it needs a
 * lawyer's read of Jordan's Personal Data Protection Law and a store
 * declaration that matches. Version 1 ships teacher-only so the first
 * submission does not have to answer any of that.
 *
 * Turning it on is one environment variable, `STUDENT_ACCOUNTS=true`, because
 * the code is written and tested — see `routes/messaging.ts`, the claim flow
 * in `lib/rosterClaim.ts`, and the moderation queue that exists for exactly
 * the user-to-user content this gate currently prevents.
 *
 * What "hold an account" covers when it is on (since 2026-10-23): a parent
 * through a teacher's code, and a student through a teacher's code **or an
 * email with no code**, having confirmed they are an adult or have a
 * guardian's agreement (`lib/ageConfirmation.ts`). So not every student account
 * is made inside a class; the store declaration and `constants/legal.ts` (§5 of
 * the privacy policy, §1 of the terms) must say so, and a lawyer's read is
 * still owed.
 *
 * Note what switching it off also switches off: with no parent or student
 * accounts, no chat thread can be created at all — `createDirectThread`
 * requires a teacher on one side and a parent or student on the other, and a
 * class group needs members. Messaging is inert in v1 rather than merely
 * hidden, which is the honest thing to be able to tell App Review when asked
 * whether the app carries user-generated content.
 */
export function studentAccountsEnabled(): boolean {
  return process.env.STUDENT_ACCOUNTS === "true";
}

/**
 * Whether passing a lesson's quiz unlocks the next lesson for a student.
 *
 * Off unless `MASTERY_GATE=true`: a lock is the one feature here that can stop
 * a child doing something, so it ships dark and is switched on for a pilot
 * class rather than for everyone. Off, `/student/progress` reports
 * `enabled: false` and no client should lock anything.
 */
export function masteryGateEnabled(): boolean {
  return process.env.MASTERY_GATE === "true";
}

/**
 * Whether an email student is held until a parent approves by email.
 *
 * Off unless `GUARDIAN_APPROVAL=true`, and that default is the point: turning it on locks every existing
 * email student until a parent acts, so it is switched on only once the app that shows the waiting screen has
 * reached users and the parent-consent wording has been read by a lawyer. Off, sign-up and role switches keep
 * asking for the age tick (`lib/ageConfirmation.ts`) and nothing else changes. Spec:
 * `docs/superpowers/specs/2026-10-24-guardian-approval-design.md`.
 */
export function guardianApprovalEnabled(): boolean {
  return process.env.GUARDIAN_APPROVAL === "true";
}

/** The question bank (`/question-bank/*`). Off unless QUESTION_BANK_ENABLED=true; read per call so a deploy can flip it. */
export function questionBankEnabled(): boolean {
  return process.env.QUESTION_BANK_ENABLED === "true";
}
