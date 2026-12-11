// An init script (a string, for Playwright's addInitScript) that replaces Math.random with a seeded generator (mulberry32).
// Some generators draw their questions at random; a lesson that holds still frames of the result seeds it, so the
// recording shows the same questions every time. Used through `initScript` on a lesson (recorder.mjs).
export const seedRandom = (seed) => `(() => {
  let a = ${Number(seed) | 0};
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();`;
