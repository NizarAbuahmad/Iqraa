// e2e/academy/dims.mjs — the one place the recorded video's size is decided.
// Kept free of imports so check.mjs can use it without loading Playwright.
export const VIEWPORT = { width: 390, height: 844 };
export const SCALE = 2;
export const BAND = 240; // caption band under the app frame, px (assemble.mjs)
export const VIDEO_SIZE = {
  width: VIEWPORT.width * SCALE,
  height: VIEWPORT.height * SCALE + BAND,
};
