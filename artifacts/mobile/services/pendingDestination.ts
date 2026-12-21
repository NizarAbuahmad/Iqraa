/**
 * "Try it for real" on www.iqrra.com/academy links to
 * `app.iqrra.com/register?next=<path>`. This decides which `next` the app accepts
 * and when it opens it. Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §4.
 *
 * An allowlist, never a pattern: `next` must equal one Academy lesson's own try
 * path, so the link cannot become an open redirect or a door into another role's
 * screens. Pure, so `node --test` loads it (services/__tests__/pendingDestination.test.ts);
 * the AsyncStorage side is pendingDestinationStore.ts.
 */
import { ACADEMY_LESSONS, type AcademyLesson } from './academy.ts';
import { AFTER_CLASS, BEFORE_CLASS, DURING_CLASS } from './toolCatalog.ts';
import { isHomePath } from './tabVisibility.ts';
import { needsGradeSetup, needsGuardianApproval, needsRosterClaim, needsTeacherSetup } from './routeGating.ts';
import type { TourUserLike } from './tour.ts';

/** The path «جرّبها الآن» opens, without route groups: `/(tabs)` is `/`. Same lookup as `academyTryHref`. */
export function academyTryPath(lesson: AcademyLesson): string {
  let route = lesson.route ?? '/';
  if (lesson.toolId) {
    const tool = [...BEFORE_CLASS, ...DURING_CLASS, ...AFTER_CLASS].find(t => t.id === lesson.toolId);
    if (tool?.route) route = tool.route;
  }
  const bare = route.replace(/\/\([^/)]+\)/g, '');
  return bare === '' ? '/' : bare;
}

/** Home is left out: a teacher lands there anyway. */
export const ACADEMY_TRY_PATHS: ReadonlySet<string> = new Set(
  ACADEMY_LESSONS.map(academyTryPath).filter(p => p !== '/'),
);

export function acceptNext(raw: unknown): string | null {
  return typeof raw === 'string' && ACADEMY_TRY_PATHS.has(raw) ? raw : null;
}

const ENTRY_PATHS = new Set(['/register', '/login']);

/** `next` from the address the app was opened on, read only on the sign-up and sign-in screens. */
export function nextFromUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!ENTRY_PATHS.has(url.pathname)) return null;
  return acceptNext(url.searchParams.get('next'));
}

export const PENDING_DEST_KEY = '@iqra_pending_dest_v1';
/** A visitor who abandons sign-up and comes back next week is not teleported into a tool. */
export const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 60 * 1000;

export function encodePending(path: string, now: number): string {
  return JSON.stringify({ path, at: now });
}

/** Re-checks the path against today's allowlist: a stored value is never trusted on its own. */
export function decodePending(raw: string | null, now: number): string | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { path?: unknown; at?: unknown };
    if (typeof v.at !== 'number') return null;
    if (now - v.at > PENDING_MAX_AGE_MS || v.at - now > CLOCK_SKEW_MS) return null;
    return acceptNext(v.path);
  } catch {
    return null;
  }
}

export type PendingAction =
  | { kind: 'none' }
  | { kind: 'wait' }
  | { kind: 'discard' }
  | { kind: 'go'; path: string };

export type PendingInput = {
  user: TourUserLike | null | undefined;
  pathname: string;
  isLoading: boolean;
  gradeSetupSkipped: boolean | null;
  /** `undefined` until the store has been read; `null` when nothing is pending. */
  pending: string | null | undefined;
};

/**
 * Go only once the teacher has reached Today with every gate behind them (email
 * verified, subjects set, profile done), the same gates `tourBlocker` waits on.
 * Any other role discards it: the tools are teacher screens.
 */
export function pendingAction(input: PendingInput): PendingAction {
  const { user, pending } = input;
  if (pending === undefined || input.isLoading) return { kind: 'wait' };
  if (pending === null) return { kind: 'none' };
  if (!user) return { kind: 'wait' };
  if (user.role !== 'teacher') return { kind: 'discard' };
  if (
    needsGuardianApproval(user) ||
    needsRosterClaim(user) ||
    needsTeacherSetup(user) ||
    needsGradeSetup(user, input.gradeSetupSkipped ?? false)
  ) {
    return { kind: 'wait' };
  }
  if (!isHomePath(input.pathname)) return { kind: 'wait' };
  return { kind: 'go', path: pending };
}
