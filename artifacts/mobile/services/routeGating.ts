/**
 * Which routes exist to get a teacher *into* the app.
 *
 * Split out of `_layout.tsx` so it can be unit-tested — that file imports
 * `expo-router` and `react-native` at module scope, which `node:test` cannot
 * load. Same reason `docxOutline.ts` and `deckSlidesHtml.ts` were split out.
 *
 * The boot effect used to send every signed-in cold boot to the tabs. On web
 * a reload *is* a cold boot, so no link into the app survived arriving at it:
 * opening `/admin/dashboard`, refreshing a worksheet, or sharing an
 * evaluation link all dumped the teacher on the home tab. Only an entry route
 * — or a fresh sign-in — should hand them over to the tabs.
 */

import type { GuardianUserLike } from './guardianApproval.ts';

/**
 * Routes that belong to someone who is not a teacher and never will be.
 *
 * A student opening an exam link has no account and cannot make one — the link
 * is the identity. Without this the boot effect sends them to a teacher login
 * screen, which is not a smaller problem than a broken link: it is a locked
 * door with someone else's name on it.
 *
 * Kept as a prefix list rather than a regex so adding one is unmistakable, and
 * so a route can never become public by accident of pattern.
 */
/**
 * `/legal` is here for a different reason than `/take`: not because its
 * visitor has no account, but because a store reviewer opens the privacy
 * policy URL cold, in a browser with no session, and both listings require
 * that to work. Bouncing them to a login screen fails the review.
 *
 * `/play` is the free, no-account mini-games hub — a top-of-funnel link
 * meant to be shared and opened cold, same reasoning as `/take`.
 *
 * `/curriculum/english` is the English corner, linked from `/play` for the same
 * reason. It calls no API: the words ship in the bundle, the audio is in the
 * public bucket, and progress stays on the device. Only this subtree is public;
 * the rest of `/curriculum` still needs an account.
 *
 * `/suggest-feature` («اقترح ميزة») is linked from the login and register
 * screens, so a visitor without an account can tell us what would make them
 * sign up. Signed out it posts to the public, rate-limited `POST /site/ideas`;
 * signed in, to `/feedback` as before.
 *
 * `/live` is a student joining the teacher's live game with a code and a typed
 * name — no account, like `/take`. Only the player screens live under it; the
 * teacher's host screen is `/ai-tools/classroom/live-host`, which stays private.
 */
// `/guardian`: a parent opens the approval link from an email on a device where nobody is signed in.
// `/m` is a teacher's material opened from its share link (app/m/[code].tsx): no account needed.
// `/manager-guide` is sent to a principal before their school starts, so it is opened cold like `/legal`:
// it calls no API and holds nothing private (pure content from services/managerGuide.ts).
const PUBLIC_ROUTES = ['/take', '/legal', '/play', '/curriculum/english', '/suggest-feature', '/live', '/guardian', '/m', '/manager-guide'];

export function isPublicRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return PUBLIC_ROUTES.some(p => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Where a signed-in parent or student is allowed to go.
 *
 * An allowlist, not a list of teacher routes, because the two churn at very
 * different rates: teacher screens are added constantly, non-teacher ones
 * almost never. Naming the small stable set means a screen added tomorrow is
 * teacher-only by default — which is the right default — and the cost of
 * getting it wrong is a parent bounced to Messages, never a teacher route
 * left standing open.
 *
 * This is not the enforcement. Every generation and roster route already
 * rejects these roles server-side (middlewares/auth.ts); the tab bar already
 * hides the tabs (see app/(tabs)/_layout.tsx). This is for arriving *without*
 * the tab bar — a bookmark, a typed URL, a shared link — so the app stops
 * rendering a screen whose every call is going to come back 403.
 */
/**
 * `/settings`, `/faq` and `/delete-account` are here because the profile tab
 * links every role to them, and the bounce in app/_layout.tsx runs on every
 * path change — not only at boot. Without them a parent tapping «الإعدادات»
 * landed back in Messages, and account deletion was unreachable for anyone
 * who was not a teacher. `routeGating.test.ts` pins each one.
 */
const NON_TEACHER_ROUTES = [
  '/notifications',
  '/messaging',
  '/curriculum',
  '/profile',
  '/join-class',
  '/claim-required',
  '/settings',
  // The class picker, reached from first sign-in and from settings.
  '/setup-grade',
  '/faq',
  // «اقترح ميزة» is linked from the profile tab for every role, like /faq.
  '/suggest-feature',
  // «ما الجديد», linked from the profile tab for every role (services/whatsNew.ts).
  '/whats-new',
  '/delete-account',
  // A student held for a parent's approval waits here (see `guardianRedirect`).
  '/guardian-waiting',
  // Adding an email to an account made from a teacher's code — only a parent or
  // student can be one, so it belongs here and nowhere on the teacher side.
  '/add-email',
  // «اختباراتي» for a student, «نتائج أبنائي» for a parent — one screen,
  // reading /student/exams or /parent/exams by role.
  '/my-exams',
  // «راجع إجاباتك», opened from a row of «اختباراتي» — the student's own paper.
  '/exam-review',
  // «مسارك», opened from the card on «المدرسة» (a Grade 5–10 student's lesson path).
  '/student-path',
  // «المدرسة» — the parent/student tab: the weekly timetable (and, later,
  // homework). One screen, reading /student/schedule or /parent/schedule by role.
  '/school',
  // A homework's project hand-in (photos / a note), opened from a row of «المدرسة».
  '/homework-project',
  // Exactly the viewer, nothing else under /workspace: «المدرسة» opens a saved
  // material the teacher attached to a homework there, read-only
  // (`?hw=…&material=…`). Its other sources fail closed for these roles — the
  // server serves /workspace/items only to their owner.
  '/workspace/view',
];

/**
 * Teacher-only despite sitting under an allowed prefix: `/messaging/claim`
 * mints a student's claim code and reads and writes the roster;
 * `/messaging/new-group` creates a group, which the server refuses for a
 * non-teacher — and its picker loads a teacher-shaped contact list, so the
 * screen died with a "no connection" message instead of the refusal.
 */
const NON_TEACHER_EXCEPTIONS = ['/messaging/claim', '/messaging/new-group'];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(p => pathname === p || pathname.startsWith(`${p}/`));
}

export function isNonTeacherRoute(pathname: string | null | undefined): boolean {
  // Fails closed, like isPublicRoute: an unknown path is not somewhere a
  // non-teacher may be, so they get sent back to Messages.
  if (!pathname) return false;
  return matchesPrefix(pathname, NON_TEACHER_ROUTES) && !matchesPrefix(pathname, NON_TEACHER_EXCEPTIONS);
}

/** Routes whose whole purpose is to lead somewhere else once you're signed in. */
// `/verify-email` too: it is reached signed-out (register answers with no
// tokens), so a reload there used to bounce to login and drop the `email`
// param the code screen needs.
// `/login-code` is a sign-in screen like `/login`: once it works, the person is
// signed in and should be handed to the tabs rather than left on it.
const ENTRY_ROUTES = ['/login', '/register', '/onboarding', '/forgot-password', '/verify-email', '/login-code'];

export function isEntryRoute(pathname: string | null | undefined): boolean {
  // No path yet (first paint) is treated as an entry: there is no destination
  // to preserve, and failing the other way would strand the teacher nowhere.
  if (!pathname || pathname === '/') return true;
  return ENTRY_ROUTES.some(p => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Entry screens a signed-out cold boot must not replace. On web every reload
 * is a cold boot, and the boot used to send every signed-out visitor to
 * /login (or the intro), so refreshing sign-up mid-form, or opening a link to
 * it, threw the form away. `/login` and `/onboarding` keep the old rule:
 * a new device still sees the intro once.
 */
const SIGNED_OUT_KEEP = ['/register', '/forgot-password', '/login-code', '/verify-email'];

/**
 * Where a signed-out cold boot sends the visitor, or null to leave them on the
 * screen they opened.
 */
export function signedOutBootRedirect(
  pathname: string | null | undefined,
  seenIntro: boolean,
): '/(auth)/login' | '/onboarding' | null {
  if (pathname && SIGNED_OUT_KEEP.some(p => pathname === p || pathname.startsWith(`${p}/`))) return null;
  return seenIntro ? '/(auth)/login' : '/onboarding';
}

/** The one screen a signed-in parent/student with no roster link may reach. */
export const CLAIM_REQUIRED_ROUTE = '/claim-required';

/**
 * A parent account with zero roster links has nothing to do in the app yet —
 * every data-serving endpoint scopes by rosterLinks.userId, so an unlinked
 * parent sees empty everywhere. This is the client-side gate that routes them
 * to the mandatory claim screen before that empty app renders, on first
 * signup, on every login, and on every app boot.
 *
 * **Not a student (since 2026-10-23).** A student may sign up with an email
 * and no teacher's code, and use what needs no class: the library, the
 * corners, the games, lesson explanations. The code is only for joining a
 * class, from `/join-class`. Every `/student/*` route answers empty for an
 * account with no link, and nothing hard-errors. A code-only student's link
 * can be held until the teacher approves it, so they may have none either: they
 * go to the grade picker, then the tabs, and meet the waiting card from
 * `/join-class`. This gate is for parents only and changes nothing for them.
 */
export function needsRosterClaim(
  user: { role: string; hasRosterLink?: boolean } | null | undefined,
): boolean {
  if (!user) return false;
  // `=== false`, not falsy: `undefined` means "not applicable" (a teacher) or
  // "not yet answered" (an older cached shape) — either must not trigger the
  // gate. Only an explicit false, from a server that has actually checked, does.
  return user.role === 'parent' && user.hasRosterLink === false;
}

/** Where a parent or student picks their class — first sign-in, and from settings. */
export const GRADE_SETUP_ROUTE = '/setup-grade';

/**
 * A parent or student who has not said which class they are in sees the whole
 * catalog, grades 1–10 — the screen the class picker exists to narrow.
 *
 * A parent waits behind `needsRosterClaim`: an unlinked parent has to enter
 * their claim code first, and the boot effect checks that gate before this
 * one. A student does not wait — nothing stands in front of them, and a student
 * with no class has `/student/grades` empty, so skipping the picker would
 * leave them on the whole catalog. `=== false` on the link for the same reason
 * `needsRosterClaim` uses it — `undefined` is "not answered yet", and must not
 * strand the account on a second screen.
 * Teachers and admins are never gated; they pick on `/setup-subjects`.
 *
 * `skipped` is whether this account chose «تخطي» on the picker, kept on the
 * device (see `gradeSetupSkipKey`). `null` means the flag has not been read
 * from storage yet: no gate until it is, or an account that already skipped
 * would be bounced back to the picker on every cold boot before the read lands.
 */
export function needsGradeSetup(
  user: { role: string; gradeIds?: string[]; hasRosterLink?: boolean } | null | undefined,
  skipped: boolean | null = false,
): boolean {
  if (!user || (user.role !== 'parent' && user.role !== 'student')) return false;
  if (user.role === 'parent' && user.hasRosterLink === false) return false;
  if (skipped !== false) return false;
  return (user.gradeIds?.length ?? 0) === 0;
}

/**
 * Storage key for "this account skipped the class picker". Per account, not
 * per device: a second account signing in on the same phone has not been
 * asked yet. Kept here, not beside the AsyncStorage calls, because this file
 * is the one `node --test` can load.
 */
export function gradeSetupSkipKey(userId: string): string {
  return `@iqra_grade_setup_skipped_v1:${userId}`;
}

/** The mandatory screen a brand-new teacher picks their grades/subjects on. */
export const TEACHER_SETUP_ROUTE = '/setup-subjects';

/**
 * A teacher account with no grades or subjects picked yet has never chosen
 * what the curriculum browser should default to — see `getVisibleGrades`/
 * `getSubjectsForGrade` callers in `app/curriculum/browse.tsx`, which fall
 * back to the full catalog until this is set. Scoped to `role === 'teacher'`
 * only: a school/system admin is not teaching a grade, so there is nothing
 * for them to pick.
 *
 * Both arrays empty is the "never set up" signal, same shape as a fresh
 * account straight out of `/auth/register` or `/auth/verify-email` — a
 * teacher who deliberately clears every selection from the edit screen would
 * re-trigger this gate, which is the same trade-off `needsRosterClaim` makes
 * with an unlinked account.
 */
export function needsTeacherSetup(
  user: { role: string; gradeIds?: string[]; subjectIds?: string[] } | null | undefined,
): boolean {
  if (!user || user.role !== 'teacher') return false;
  return (user.gradeIds?.length ?? 0) === 0 && (user.subjectIds?.length ?? 0) === 0;
}

// ─── Held for a parent's approval ────────────────────────────────────────────

export const GUARDIAN_WAITING_ROUTE = '/guardian-waiting';

/** A student the server is holding until a parent approves (status needed, waiting or declined). */
export function needsGuardianApproval(user: GuardianUserLike | null | undefined): boolean {
  if (!user || user.role !== 'student') return false;
  return user.guardianStatus === 'needed' || user.guardianStatus === 'waiting' || user.guardianStatus === 'declined';
}

/** The only places a held student may be: the waiting screen, joining a class with a teacher's code (which lifts
 *  the hold), and deleting the account. Everything else answers 403 from the server anyway. */
const HELD_MAY_OPEN = [GUARDIAN_WAITING_ROUTE, '/join-class', '/delete-account'];

function isHeldMayOpen(pathname: string): boolean {
  return HELD_MAY_OPEN.some(p => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Where the root layout should send a signed-in user for the parent-approval rule, or null to leave them be:
 * a held student goes to the waiting screen from anywhere else; a user who is not (or no longer) held is moved
 * off the waiting screen to the tabs.
 */
export function guardianRedirect(user: GuardianUserLike | null | undefined, pathname: string): string | null {
  if (needsGuardianApproval(user)) return isHeldMayOpen(pathname) ? null : GUARDIAN_WAITING_ROUTE;
  if (user && pathname === GUARDIAN_WAITING_ROUTE) return '/(tabs)';
  return null;
}

/**
 * What the root layout does with the parent-approval rule: where to send the user (`redirect`) and whether the
 * later gates (roster claim, teacher setup, grade setup, non-teacher bounce, entry-route handling) must be skipped
 * on this pass (`stop`). A held student on one of the open screens is not redirected but IS stopped: left to the
 * grade-setup gate, an email student with no grades would be sent to /setup-grade and straight back, forever.
 */
export function guardianGate(
  user: GuardianUserLike | null | undefined,
  pathname: string,
): { redirect: string | null; stop: boolean } {
  const redirect = guardianRedirect(user, pathname);
  return { redirect, stop: redirect !== null || needsGuardianApproval(user) };
}
