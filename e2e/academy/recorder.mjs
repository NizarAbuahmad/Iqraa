// e2e/academy/recorder.mjs — drives the demo-mode web build for one Academy lesson.
// One tap() is one walkthrough step AND a ringed tap in the video, so the two never disagree.
// Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §1.
import { chromium } from '@playwright/test';
import { runTool } from './tool.mjs';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { installDemoApi, launchChromium, seedDemoSession } from '../fixtures/demoApi.mjs';
import { SCALE, VIEWPORT } from './dims.mjs';
import { isFullFrame, lessonInitScript } from './frames.mjs';
import { loadVoice, VOICE_PAD_MS } from './voice.mjs';

export { SCALE, VIEWPORT };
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
      // A ring lives 1400 ms; the previous tap's may still be drawn. It belongs in the video, not in a step image.
      await page.evaluate(() => document.querySelectorAll('[data-academy-ring]').forEach((el) => el.remove())).catch(() => {});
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
  // ffmpeg resolves the concat list's paths against the list file's folder, and timeline.raw
  // must work from any cwd, so the folder is absolute from here on.
  outDir = resolve(outDir);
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
  // Optional, per lesson: a function run in every page before the app loads. A lesson whose generator picks
  // its questions at random seeds Math.random here, so the recording shows the same paper every time.
  const initScript = lessonInitScript(lesson);
  if (initScript) await ctx.addInitScript(initScript);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  let frameError = null;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    try {
      // The screencast starts before the first navigation, and Chrome may then send a frame at a partial size
      // (780x301). It is acknowledged below like any other, but never written: libx264 rejects its odd height.
      const jpg = Buffer.from(data, 'base64');
      if (isFullFrame(jpg)) {
        const file = `${outDir}/raw/f${String(frames.length).padStart(5, '0')}.jpg`;
        writeFileSync(file, jpg);
        frames.push({ file, t: metadata.timestamp });
      }
    } catch (err) {
      frameError ??= err; // surfaced after the lesson; a listener cannot throw into the run
    } finally {
      // Always ack, or Chrome stops sending frames and the video silently freezes.
      await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    }
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: VIEWPORT.width * SCALE, maxHeight: VIEWPORT.height * SCALE });
  const steps = [];
  const marks = []; // absolute wall-clock ms; made relative to the first video frame at the end
  try {
    await page.goto(base + lesson.startPath, { waitUntil: 'networkidle', timeout: 30000 });
    await waitForSplash(page);
    if (!frames.length) throw new Error(`[${lesson.id}] the screencast produced no frames`);
    // Optional, per lesson: set-up the first scene starts from. It runs before the clock starts, so the video (which
    // is cut from startMs) and the walkthrough begin after it, with nothing of it on screen.
    if (lesson.prepare) await lesson.prepare(page);
    const startAbs = Date.now();
    const rec = makeRec(page, lesson.id, outDir, steps);
    const voice = loadVoice(lesson);
    for (const [i, scene] of lesson.scenes.entries()) {
      rec.caption = scene.caption;
      const sceneStart = Date.now();
      marks.push({ caption: scene.caption, at: sceneStart });
      await scene.run(rec);
      // With a voice the scene lasts at least as long as its lines (+ a pause), so the next scene never talks over them.
      const spoken = voice ? (voice.cuts[i][1] - voice.cuts[i][0]) * 1000 + VOICE_PAD_MS - (Date.now() - sceneStart) : 0;
      await page.waitForTimeout(Math.max(scene.hold ?? 1800, spoken));
    }
    const endAbs = Date.now();
    await cdp.send('Page.stopScreencast');
    await page.waitForTimeout(150); // let in-flight frames land
    if (frameError) throw new Error(`[${lesson.id}] could not write a screencast frame: ${frameError.message}`);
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
    runTool('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${outDir}/raw/frames.txt`, '-vf', 'fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '12', raw]);
    // If the browser ignored --force-device-scale-factor the frames are 390x844 and ffmpeg would
    // encode them without complaint; Task 7 would then upscale soft video. Fail here instead.
    const size = runTool('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', raw]).toString().trim();
    const want = `${VIEWPORT.width * SCALE},${VIEWPORT.height * SCALE}`;
    if (size !== want) {
      throw new Error(`[${lesson.id}] the video is ${size.replace(',', 'x')}, expected ${want.replace(',', 'x')}: the browser did not render at ${SCALE}x (--force-device-scale-factor ignored?)`);
    }
    await ctx.close();
    const timeline = marks.map((m) => ({ caption: m.caption, at: Math.round(m.at - t0) }));
    writeFileSync(`${outDir}/timeline.json`, JSON.stringify({ raw, startMs: Math.round(startAbs - t0), endMs: Math.round(endAbs - t0), scenes: timeline }, null, 2));
    writeFileSync(`${outDir}/steps.json`, JSON.stringify(steps, null, 2));
  } finally {
    await browser.close();
  }
}
