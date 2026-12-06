/**
 * The random source and the two integer helpers every generator shares.
 *
 * A leaf on purpose: it imports nothing. These lived in `elementary.ts`, and
 * `topicKit.ts` re-exported them from there, which closed the cycle
 * `elementary.ts → earlyDifficulty.ts → topicKit.ts → elementary.ts`. The Expo
 * web dev bundle reads a module's exports as soon as it finishes (React
 * Refresh), so `topicKit.ts`'s `gcd` was read while `elementary.ts` was still
 * running and the app crashed at load (`__tests__/devLoadOrder.test.ts`).
 */
export type Rng = () => number;
export const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
