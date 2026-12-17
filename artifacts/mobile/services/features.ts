/**
 * Feature switches for capabilities that are built but deliberately not offered.
 *
 * These are not dead code. Everything behind them works and is kept compiling
 * and tested, so turning one on is a one-line change rather than an excavation.
 */

/**
 * Teacher document upload in the Iqrra chat (PDF / Word / PowerPoint / images).
 *
 * Off since 2026-08-09. The reasoning is about cost, not capability: the whole
 * Jordanian curriculum is already in the app, so a teacher photographing a
 * textbook page pays to send the app content it already holds — and once real
 * generation is on, every one of those pages is tokens on every request that
 * references it.
 *
 * What upload is genuinely for is material the app does NOT have: last year's
 * exam, the department's own worksheet, a school lesson-plan template. Those
 * are planned as a proper library rather than an ad-hoc attachment, which is
 * why this is paused instead of deleted.
 *
 * Left intact behind the flag: `services/documents/*` (extraction, quick
 * actions), `DocumentAttachmentBar`, session-document state, and the
 * `attachments` field on chat messages. Flip this to `true` to restore.
 */
export const DOCUMENT_UPLOAD_ENABLED = false;

/**
 * The AI assistant chat «اسأل إقرأ» (`app/(tabs)/iqra.tsx`).
 *
 * Off since 2026-11-22: it was not working well enough to offer. With it off,
 * nothing in the app leads to the chat — the desktop sidebar tab, Today's ask
 * card and the workspace's assistant panel, ⌘K «اسأل إقرأ», the FAQ button, the
 * lesson page's and the shelf's «اسأل إقرأ», the tour's ask step and the chat's
 * «ما الجديد» entries are all hidden. The `/iqra` route stays registered: it
 * still hosts the app-wide change-lesson picker (the lesson bar, Today, ⌘K open
 * it there), and anything else that lands on it is sent home.
 *
 * The chat itself, its API route and its tests are untouched. Flip this to
 * `true` to restore every entry point.
 */
export const IQRA_CHAT_ENABLED = false;

// ─── Served by the server, not baked into the build ──────────────────────────
//
// Everything above is a constant compiled into the bundle. Everything below is
// asked of the API at runtime, and the difference is deliberate:
// DOCUMENT_UPLOAD_ENABLED is a product decision that ships with a build, while
// student accounts are refused by the *server* — so a build-time copy could
// disagree with the thing actually enforcing it, and the register screen needs
// the answer before anyone has signed in.

import { useEffect, useState } from 'react';

export type Features = { studentAccounts: boolean; /** The teacher question bank; off unless the server says exactly `true`. */ questionBank: boolean; /** True only for the fail-closed answer: the server was never reached. */ failed?: true };

/** Fails closed. Offering a signup door that answers 403 is worse than hiding one that works. */
const CLOSED: Features = { studentAccounts: false, questionBank: false, failed: true };

/**
 * Failing closed has a cost: the role picker on /register and /setup-subjects
 * disappears and the account is created as a teacher. So a failure is retried
 * before it is believed — a cold Cloud Run start or one dropped request on a
 * phone should not decide someone's account type.
 */
const RETRY_DELAYS_MS = [1000, 3000];

let cached: Features | null = null;

// Imported lazily so the retry logic below loads under bare `node --test`
// (apiClient pulls in expo-secure-store).
const loadFromApi = async (): Promise<Partial<Features>> =>
  (await import('./apiClient')).apiJson<Partial<Features>>('/healthz/features');

export async function fetchFeatures(
  load: () => Promise<Partial<Features>> = loadFromApi,
  delaysMs: readonly number[] = RETRY_DELAYS_MS,
): Promise<Features> {
  if (cached) return cached;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await load();
      // Only a success is cached: caching a network blip would hide the feature
      // for the rest of the session with no way back short of a restart.
      cached = { studentAccounts: res.studentAccounts === true, questionBank: res.questionBank === true };
      return cached;
    } catch {
      if (attempt >= delaysMs.length) return CLOSED;
      await new Promise(r => setTimeout(r, delaysMs[attempt]));
    }
  }
}

/** Test seam, and the way a sign-out clears state that belonged to a session. */
export function resetFeatureCache(): void {
  cached = null;
}

/**
 * Starts closed and opens if the server says so, rather than the reverse: a
 * frame of "signup available" that then disappears is a worse thing to render
 * than a frame without it.
 *
 * `loading` is true only until the first answer arrives (success or failure —
 * fetchFeatures never rejects). A screen that lets the user submit before
 * this settles can silently register someone as the closed-state default
 * (teacher, no code) even though they meant to pick parent/student.
 */
export function useStudentAccountsStatus(): { enabled: boolean; loading: boolean; failed: boolean; retry: () => void } {
  const [state, setState] = useState<{ enabled: boolean; loading: boolean; failed: boolean }>(() =>
    cached ? { enabled: cached.studentAccounts, loading: false, failed: false } : { enabled: false, loading: true, failed: false },
  );
  const [attempt, setAttempt] = useState(0);

  // Always ask, even if `cached` is set by now: another screen can fill the
  // cache between this one's first render and this effect (a full load of
  // /register bounces through the entry gate first), and returning early here
  // left `loading` true forever — no role picker, no Google button.
  // fetchFeatures answers from the cache without a request in that case.
  useEffect(() => {
    let live = true;
    fetchFeatures().then(f => {
      if (live) setState({ enabled: f.studentAccounts, loading: false, failed: f.failed === true });
    });
    return () => {
      live = false;
    };
  }, [attempt]);

  const retry = () => {
    setState({ enabled: false, loading: true, failed: false });
    setAttempt(n => n + 1);
  };

  return { ...state, retry };
}

export function useStudentAccountsEnabled(): boolean {
  return useStudentAccountsStatus().enabled;
}

/**
 * The server's `questionBank` answer, false until it arrives and on any
 * failure (fails closed, like the signup door). The role check lives in
 * `hooks/useQuestionBankEnabled.ts`: this file must load under bare node.
 */
export function useQuestionBankFeature(): boolean {
  return useQuestionBankFeatureStatus().on;
}

/** The same answer with «still asking» told apart from «asked, and off»: a deep link must not flash «not available» while the request is in flight. */
export function useQuestionBankFeatureStatus(): { on: boolean; loading: boolean; failed: boolean; retry: () => void } {
  const [state, setState] = useState<{ on: boolean; loading: boolean; failed: boolean }>(() =>
    cached ? { on: cached.questionBank === true, loading: false, failed: false } : { on: false, loading: true, failed: false },
  );
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    fetchFeatures().then(f => {
      if (live) setState({ on: f.questionBank, loading: false, failed: f.failed === true });
    });
    return () => {
      live = false;
    };
  }, [attempt]);
  const retry = () => {
    setState({ on: false, loading: true, failed: false });
    setAttempt(n => n + 1);
  };
  return { ...state, retry };
}
