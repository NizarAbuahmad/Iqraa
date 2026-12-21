/**
 * Scoring a student's taps against a rhythm. Times are milliseconds from the
 * moment playback was requested — never from an audio-position callback, whose
 * latency differs by phone and output. `calibrationOffset` measures that
 * latency once, in the same frame, so it can be subtracted.
 */
export type TapScore = {
  total: number;
  hits: number;
  misses: number;
  extras: number;
  /** Mean |tap − onset| over the hits; 0 when nothing hit. */
  meanAbsErrorMs: number;
};

/** 0.45 x the shortest gap between expected onsets, never more than 150 ms: two windows never overlap. */
export function toleranceFor(expectedMs: readonly number[]): number {
  const sorted = [...expectedMs].sort((a, b) => a - b);
  let gap = Infinity;
  for (let i = 1; i < sorted.length; i++) gap = Math.min(gap, sorted[i]! - sorted[i - 1]!);
  return Math.min(150, Number.isFinite(gap) ? Math.floor(gap * 0.45) : 150);
}

export function scoreTaps(expectedMs: readonly number[], tapsMs: readonly number[], toleranceMs: number): TapScore {
  const taps = [...tapsMs].sort((a, b) => a - b);
  const used = new Array<boolean>(taps.length).fill(false);
  let hits = 0;
  let errSum = 0;
  for (const e of [...expectedMs].sort((a, b) => a - b)) {
    let best = -1;
    let bestErr = Infinity;
    for (let i = 0; i < taps.length; i++) {
      if (used[i]) continue;
      const err = Math.abs(taps[i]! - e);
      if (err <= toleranceMs && err < bestErr) { best = i; bestErr = err; }
    }
    if (best >= 0) { used[best] = true; hits++; errSum += bestErr; }
  }
  return {
    total: expectedMs.length,
    hits,
    misses: expectedMs.length - hits,
    extras: taps.length - hits,
    meanAbsErrorMs: hits === 0 ? 0 : errSum / hits,
  };
}

export type Stars = 0 | 1 | 2 | 3;

/** Stars from accuracy alone (extras count against it) and, for three, how tight the hits were. */
export function starsFor(score: TapScore, toleranceMs: number): Stars {
  if (score.total === 0) return 0;
  const accuracy = score.hits / (score.total + score.extras);
  if (accuracy >= 0.9 && score.meanAbsErrorMs <= toleranceMs * 0.5) return 3;
  if (accuracy >= 0.75) return 2;
  if (accuracy >= 0.5) return 1;
  return 0;
}

/** First try 3 stars, second 2, any later 1: a listen-and-choose question has no timing. */
export const starsForAttempts = (attempts: number): Stars => (attempts <= 1 ? 3 : attempts === 2 ? 2 : 1);

/** Taps this long before the first expected onset are the child tapping along with the count-in, not answering. */
export const COUNT_IN_SLACK_MS = 200;

/**
 * Score an echo attempt. `tapsMs` are measured from the moment the count-in's
 * playback was requested; `onsetsMs` are the phrase's own onsets (0 = its first
 * note), which start `countInMs` later. A positive `latencyMs` means this phone's
 * taps arrive late, so it is subtracted. Taps before the answer (minus slack) are dropped.
 */
export function scoreEcho(a: { onsetsMs: readonly number[]; countInMs: number; tapsMs: readonly number[]; latencyMs: number }): { score: TapScore; stars: Stars; toleranceMs: number } {
  const expected = a.onsetsMs.map(o => a.countInMs + o);
  const toleranceMs = toleranceFor(expected);
  const adjusted = a.tapsMs.map(x => x - a.latencyMs).filter(x => x >= a.countInMs - COUNT_IN_SLACK_MS);
  const score = scoreTaps(expected, adjusted, toleranceMs);
  return { score, stars: starsFor(score, toleranceMs), toleranceMs };
}

/**
 * The median of (tap − click) over a calibration: how late this phone and this
 * person tap against audio requested at the same instant. Null when too few
 * taps landed near a click to say.
 */
export function calibrationOffset(clicksMs: readonly number[], tapsMs: readonly number[]): number | null {
  const diffs: number[] = [];
  const free = [...tapsMs].sort((a, b) => a - b);
  for (const c of clicksMs) {
    let best = -1;
    let bestErr = Infinity;
    free.forEach((t, i) => { const err = Math.abs(t - c); if (err < bestErr) { best = i; bestErr = err; } });
    if (best >= 0 && bestErr <= 400) { diffs.push(free[best]! - c); free.splice(best, 1); }
  }
  if (diffs.length < 3) return null;
  diffs.sort((a, b) => a - b);
  const mid = Math.floor(diffs.length / 2);
  return diffs.length % 2 ? diffs[mid]! : (diffs[mid - 1]! + diffs[mid]!) / 2;
}
