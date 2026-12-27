/**
 * The offline generators' simulated network latency.
 *
 * `MockAIService` waits 1–2 s before each generation so the app's loading
 * states look as they do against the live API. Tests have no use for the wait:
 * the mobile suite makes hundreds of offline generations, and on 2026-12-26 two
 * files spent 8 and 4½ minutes asleep in it, which pushed CI's required job
 * past its timeout. A test preload (`scripts/preloadNoMockLatency.mjs`) turns
 * it off for every test file, as 22 files already did by stubbing `delay`.
 *
 * A leaf module on purpose: the preload imports it in every test process, so
 * it must not pull in the generators (or anything else) to do it.
 */

let enabled = true;

/** Turn the simulated latency on or off. Tests turn it off. */
export function setMockLatency(on: boolean): void {
  enabled = on;
}

/** How long the next offline generation should wait, in milliseconds. */
export function mockLatencyMs(): number {
  return enabled ? 1000 + Math.random() * 1000 : 0;
}
