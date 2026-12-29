/**
 * The two decisions behind «تسليم» on `/take/CODE`, pure so
 * `handIn.test.ts` can pin them (the screen itself cannot be loaded by the
 * test runner).
 *
 * A student whose clock ran out offline used to be stuck: the forced hand-in
 * failed on the network and was never tried again, every save then came back
 * «time up» so the save queue could never empty, and the button refused for
 * ever with «answers not saved yet». Only a reload got them out.
 */
import { isRetryableSaveError } from './answerSaveQueue.ts';

/**
 * `saved`: the save queue emptied. `sittingOver`: the server refused a save
 * because time is up or the exam closed, or the student's clock reached zero —
 * no save can land any more, so what reached the server is what is handed in.
 */
export function handInPlan(input: { saved: boolean; sittingOver: boolean; force?: boolean }): 'submit' | 'refuse' {
  if (input.saved || input.force || input.sittingOver) return 'submit';
  return 'refuse';
}

/** A forced hand-in that failed for want of a network is tried again; a refusal the server gave is not. */
export function retryForcedHandIn(err: unknown): boolean {
  return isRetryableSaveError(err);
}

/**
 * Whether the clock effect should hand the paper in itself now. Not while a
 * hand-in is running (`busy`): that call would return at once and the one
 * automatic try would be spent on nothing — when the exam closes mid-press,
 * the effect runs again as soon as the press ends.
 */
export function autoHandInNow(input: { timeUp: boolean; inPaper: boolean; alreadyTried: boolean; busy: boolean }): boolean {
  return input.timeUp && input.inPaper && !input.alreadyTried && !input.busy;
}
