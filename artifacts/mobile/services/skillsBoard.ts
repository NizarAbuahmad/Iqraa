/**
 * The Skills Corner board's rules, pure so `node --test` can load them: what a
 * tapped step means, how the show of hands adds up, how a sort is scored, and
 * the clock. The screens in components/skills/ only draw what these return.
 */

/**
 * What tapping a step of the practice solution means:
 *  - `found`: this is the planted mistake
 *  - `sound`: a right step, before the mistake
 *  - `after`: a step past the mistake. It may look wrong too, but only because it
 *    builds on the mistake, so the class is sent back, never told it is right.
 */
export type StepVerdict = 'found' | 'sound' | 'after';

export function stepVerdict(tapped: number, wrongStep: number): StepVerdict {
  if (tapped === wrongStep) return 'found';
  return tapped < wrongStep ? 'sound' : 'after';
}

/** One option's count moved by `by`, never below zero. */
export function bumpCount(counts: readonly number[], at: number, by: 1 | -1): number[] {
  return counts.map((c, i) => (i === at ? Math.max(0, c + by) : c));
}

/** Each option's share of the hands raised, 0–1. All zero before anyone votes. */
export function voteShares(counts: readonly number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  return counts.map(c => (total === 0 ? 0 : c / total));
}

/** How many placed items sit in the right box. An item not placed yet counts as neither. */
export function sortScore(placed: ReadonlyArray<number | null>, items: ReadonlyArray<{ bin: number }>): number {
  return items.filter((it, i) => placed[i] === it.bin).length;
}

/**
 * Seconds left on a running clock, from the moment it ends. Read from the wall
 * clock rather than counted down, because a browser slows the timers of a tab
 * that is not in front.
 */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** `m:ss`, in Western digits. */
export function clockText(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}
