/**
 * The pop-up that asks a teacher «هل أعجبتك النتيجة؟» after a generated result.
 *
 * Pure on purpose (no react-native, no AsyncStorage import) so `node --test` can
 * load it; the component is `components/ui/FeedbackWidget.tsx` and the real
 * store is AsyncStorage, which satisfies `KeyValueStore`.
 *
 * It posts to the existing `POST /feedback`, so nothing here needs a schema
 * change: happy / not happy are the API's `up` / `down`, and the quick-pick
 * reasons ride in front of the comment as `[reasons: a, b] text`.
 *
 * «Don't show this again» is per account on this device — the same shape as the
 * tour's done flag (`tourDoneKey`) — and fails CLOSED: a store that cannot be
 * read means "off", so a device that cannot remember never nags.
 */
import type { KeyValueStore } from './publicGames/kvStore.ts';

/** How long after a result appears before the pop-up opens, so it never lands on the first look. */
export const PROMPT_DELAY_MS = 3000;

/** Mirrors the API's `MAX_COMMENT` (`api-server/src/lib/feedbackInput.ts`). */
export const FEEDBACK_COMMENT_MAX = 2000;

/** The quick-pick reasons shown after «not happy». Ids are the wire value; labels are `feedbackReason_<id>` in i18n. */
export const FEEDBACK_REASONS = ['wrong_answers', 'too_easy', 'too_hard', 'off_lesson', 'other'] as const;
export type FeedbackReason = (typeof FEEDBACK_REASONS)[number];

export type FeedbackRating = 'up' | 'down';

/** Per account, on this device. */
export function feedbackPromptOffKey(userId: string): string {
  return `@iqra_feedback_prompt_off_v1:${userId}`;
}

/** No account, no pop-up; an account that turned it off, no pop-up. */
export function shouldPrompt({ userId, off }: { userId: string | null | undefined; off: boolean }): boolean {
  return !!userId && !off;
}

export async function isPromptOff(store: KeyValueStore, userId: string): Promise<boolean> {
  try {
    return (await store.getItem(feedbackPromptOffKey(userId))) === '1';
  } catch {
    return true;
  }
}

/** Best-effort: a failed write only means the pop-up may come back once more. */
export async function setPromptOff(store: KeyValueStore, userId: string, off: boolean): Promise<void> {
  try {
    await store.setItem(feedbackPromptOffKey(userId), off ? '1' : '0');
  } catch {
    // see above
  }
}

export type FeedbackBody = { materialType: string; toolId: string; rating: FeedbackRating; comment: string };

export function buildFeedbackBody(args: {
  materialType: string;
  toolId: string;
  rating: FeedbackRating;
  reasons: readonly FeedbackReason[];
  comment: string;
}): FeedbackBody {
  const { materialType, toolId, rating } = args;
  // Reasons only mean something next to «not happy»; keep known ones, once, in the list's order.
  const picked = rating === 'down' ? FEEDBACK_REASONS.filter(r => args.reasons.includes(r)) : [];
  const prefix = picked.length ? `[reasons: ${picked.join(', ')}]` : '';
  const text = args.comment.trim();
  const comment = [prefix, text].filter(Boolean).join(' ').slice(0, FEEDBACK_COMMENT_MAX);
  return { materialType, toolId, rating, comment };
}
