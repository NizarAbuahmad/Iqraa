// e2e/academy/recorder.mjs — drives the demo-mode web build for one Academy lesson.
// One tap() is one walkthrough step AND a ringed tap in the video, so the two never disagree.
// Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §1.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { installDemoApi, launchChromium, seedDemoSession } from '../fixtures/demoApi.mjs';

export const VIEWPORT = { width: 390, height: 844 };
export const SCALE = 2;
const FIND_MS = 8000;

const round1 = (n) => Math.round(n * 10) / 10;
const pct = (box) => ({
  x: round1((box.x / VIEWPORT.width) * 100),
  y: round1((box.y / VIEWPORT.height) * 100),
  w: round1((box.width / VIEWPORT.width) * 100),
  h: round1((box.height / VIEWPORT.height) * 100),
});

async function waitForSplash(page) {
  // AppSplash: >= 800ms visible, 280ms fade (see screens.mjs).
  const splash = page.locator('[role="progressbar"][aria-label="Iqrra"]');
  await splash.waitFor({ state: 'attached', timeout: 3000 }).catch(() => {});
  await splash.waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600);
}

async function showRing(page, box) {
  await page.evaluate(({ x, y }) => {
    const ring = document.createElement('div');
    ring.setAttribute('data-academy-ring', '');
    Object.assign(ring.style, {
      position: 'fixed', left: `${x - 28}px`, top: `${y - 28}px`, width: '56px', height: '56px',
      borderRadius: '50%', border: '4px solid #34D6C6', boxShadow: '0 0 0 6px rgba(52,214,198,0.25)',
      pointerEvents: 'none', zIndex: '2147483647', transition: 'transform 450ms ease, opacity 450ms ease',
      transform: 'scale(1.6)', opacity: '0',
    });
    document.body.appendChild(ring);
    requestAnimationFrame(() => { ring.style.transform = 'scale(1)'; ring.style.opacity = '1'; });
    setTimeout(() => ring.remove(), 1400);
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await page.waitForTimeout(650);
}

function makeRec(page, lessonId, outDir, steps) {
  const rec = {
    page,
    caption: '',
    find(target) {
      return typeof target === 'string' ? page.getByText(target, { exact: true }).first() : target;
    },
    async visible(target) {
      const loc = rec.find(target);
      try {
        await loc.waitFor({ state: 'visible', timeout: FIND_MS });
      } catch {
        throw new Error(`[${lessonId}] not on screen: ${String(target)} (scene: «${rec.caption}»)`);
      }
      await loc.scrollIntoViewIfNeeded();
      return loc;
    },
    async snap(hotspot) {
      const n = steps.length + 1;
      await page.screenshot({ path: `${outDir}/step-${n}.png` });
      steps.push({ image: `step-${n}.webp`, caption: rec.caption, hotspot });
    },
    async tap(target) {
      const loc = await rec.visible(target);
      const box = await loc.boundingBox();
      if (!box) throw new Error(`[${lessonId}] no box for ${String(target)}`);
      await rec.snap(pct(box));
      await showRing(page, box);
      await loc.click();
      await page.waitForTimeout(500);
    },
    async show() {
      await rec.snap(null);
    },
    async type(target, text) {
      const loc = await rec.visible(target);
      await loc.click();
      await loc.pressSequentially(text, { delay: 60 });
    },
    async scrollTo(text) {
      await rec.visible(page.getByText(text).first());
      await page.waitForTimeout(600);
    },
    async waitFor(text, timeout = 15000) {
      try {
        await page.getByText(text).first().waitFor({ state: 'visible', timeout });
      } catch {
        throw new Error(`[${lessonId}] never appeared: ${text} (scene: «${rec.caption}»)`);
      }
    },
    wait: (ms) => page.waitForTimeout(ms),
  };
  return rec;
}

export async function recordLesson(lesson, { base, outDir }) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(`${outDir}/raw`, { recursive: true });
  // The flag makes the SCREEN 2x, which is what makes the DevTools screencast deliver 780x1688
  // frames: with only the context's deviceScaleFactor (an emulation) every screencast frame is
  // 390x844, i.e. 1x, whatever maxWidth says. Spike evidence in the Task 6 report.
  const browser = await launchChromium(chromium, { args: [`--force-device-scale-factor=${SCALE}`] });
  const ctx = await browser.newContext({
    viewport: VIEWPORT, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true,
    locale: 'ar-JO', colorScheme: 'light',
    // No recordVideo: Playwright's recorder ignores deviceScaleFactor, so the app lands in the
    // top-left quarter of a grey 780x1688 frame at 1x. The DevTools screencast below is real 2x.
  });
  await seedDemoSession(ctx, 'ar');
  await installDemoApi(ctx, { rich: true, overrides: lesson.overrides });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const file = `${outDir}/raw/f${String(frames.length).padStart(5, '0')}.jpg`;
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, t: metadata.timestamp });
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: VIEWPORT.width * SCALE, maxHeight: VIEWPORT.height * SCALE });
  const steps = [];
  const marks = []; // absolute wall-clock ms; made relative to the first video frame at the end
  try {
    await page.goto(base + lesson.startPath, { waitUntil: 'networkidle', timeout: 30000 });
    await waitForSplash(page);
    if (!frames.length) throw new Error(`[${lesson.id}] the screencast produced no frames`);
    const startAbs = Date.now();
    const rec = makeRec(page, lesson.id, outDir, steps);
    for (const scene of lesson.scenes) {
      rec.caption = scene.caption;
      marks.push({ caption: scene.caption, at: Date.now() });
      await scene.run(rec);
      await page.waitForTimeout(scene.hold ?? 1800);
    }
    const endAbs = Date.now();
    await cdp.send('Page.stopScreencast');
    await page.waitForTimeout(150); // let in-flight frames land
    // Screencast timestamps are wall-clock seconds; t0 is the first frame, so every time in
    // timeline.json is relative to the first frame of the video.
    const t0 = frames[0].t * 1000;
    // The screencast only sends a frame when the page changes, so the last frame stays on
    // screen until the recording ended, not for one tick.
    const lastEnd = Math.max(endAbs / 1000, frames.at(-1).t + 0.04);
    const lines = frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1]?.t ?? lastEnd) - f.t).toFixed(3)}`);
    writeFileSync(`${outDir}/raw/frames.txt`, lines.join('\n') + `\nfile '${frames.at(-1).file}'\n`);
    const raw = `${outDir}/raw/screencast.mp4`;
    // `-vf fps=30` and not `-vsync cfr -r 30`: measured here, the latter ends ~0.7 s too long
    // (8.1 s for 7.4 s of frames), which would put endMs out of step with the file.
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${outDir}/raw/frames.txt`, '-vf', 'fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '12', raw]);
    await ctx.close();
    const timeline = marks.map((m) => ({ caption: m.caption, at: Math.round(m.at - t0) }));
    writeFileSync(`${outDir}/timeline.json`, JSON.stringify({ raw, startMs: Math.round(startAbs - t0), endMs: Math.round(endAbs - t0), scenes: timeline }, null, 2));
    writeFileSync(`${outDir}/steps.json`, JSON.stringify(steps, null, 2));
  } finally {
    await browser.close();
  }
}
