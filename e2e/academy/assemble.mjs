// e2e/academy/assemble.mjs — burns Chrome-rendered Arabic captions under the recording.
// ffmpeg never draws Arabic (drawtext does no shaping or bidi: marketing/tutorial/README.md).
// The caption band sits BELOW the app frame, so it never covers a button.
import { chromium } from '@playwright/test';
import { runTool } from './tool.mjs';
import { readFileSync, statSync, writeFileSync, unlinkSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { launchChromium } from '../fixtures/demoApi.mjs';
import { BAND, CONTROLS_GUTTER, SCALE, VIEWPORT } from './dims.mjs';
import { loadVoice } from './voice.mjs';

const W = VIEWPORT.width * SCALE;   // 780
const H = VIEWPORT.height * SCALE;  // 1688
const NAVY = '0B1B33';
const FAMILY = 'IBM Plex Sans Arabic';

// The caption font comes from the package the app itself ships (artifacts/mobile), embedded as a data URI:
// no network, same glyphs on every machine. Resolved from node, never from a hard-coded path.
const mobileRequire = createRequire(new URL('../../artifacts/mobile/package.json', import.meta.url));
const FONT_URL = `data:font/ttf;base64,${readFileSync(
  mobileRequire.resolve('@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold/IBMPlexSansArabic_600SemiBold.ttf'),
).toString('base64')}`;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const captionHtml = (text) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<style>@font-face{font-family:'${FAMILY}';font-weight:600;src:url(${FONT_URL}) format('truetype')}
html,body{margin:0;width:${W}px;height:${BAND}px;background:#${NAVY}}
body{display:flex;align-items:center;justify-content:center;padding:0 40px;box-sizing:border-box}
p{margin:0;color:#E8F4F2;font:600 34px/1.6 '${FAMILY}',sans-serif;text-align:center}</style>
</head><body><p>${esc(text)}</p></body></html>`;

const FIT_MARGIN = 16; // the caption block must leave this much of the band free

export async function renderCaptions(outDir, scenes) {
  const browser = await launchChromium(chromium);
  const files = [];
  try {
    const page = await browser.newPage({ viewport: { width: W, height: BAND } });
    for (const [i, s] of scenes.entries()) {
      await page.setContent(captionHtml(s.caption));
      // ready alone resolves with nothing loaded; ask for the face by name and fail rather than ship a fallback.
      const { loaded, height } = await page.evaluate(async (family) => {
        await document.fonts.load(`600 34px '${family}'`);
        await document.fonts.ready;
        return {
          loaded: [...document.fonts].some((f) => f.family.replace(/['"]/g, '') === family && f.status === 'loaded'),
          height: document.querySelector('p').getBoundingClientRect().height,
        };
      }, FAMILY);
      if (!loaded) throw new Error(`caption ${i + 1}: ${FAMILY} did not load, the caption would be in a fallback font`);
      // A fixed-size screenshot clips what does not fit, silently: measure the wrapped text and refuse.
      if (height > BAND - FIT_MARGIN) {
        throw new Error(`caption ${i + 1} is too long: ${s.caption.length} characters wrap to ${Math.round(height)}px, `
          + `the band is ${BAND}px (max ${BAND - FIT_MARGIN}px, about four lines). Shorten it.`);
      }
      const file = `${outDir}/cap-${i + 1}.png`;
      await page.screenshot({ path: file });
      files.push(file);
    }
    return files;
  } catch (e) {
    for (const f of files) unlinkSync(f); // no half-rendered set left behind
    throw e;
  } finally {
    await browser.close();
  }
}

// The poster is step 1's own screenshot (taken before any tap ring is drawn) over the first caption and
// the same navy gutter as the video, so it is exactly the video's size. A frame cut from the video would
// catch a ring; it did (the class-mistakes poster showed a big one).
export function makePoster(outDir, capFile = `${outDir}/cap-1.png`) {
  runTool('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', `${outDir}/step-1.png`, '-i', capFile,
    '-filter_complex', `[0:v]scale=${W}:${H}[a];[a][1:v]vstack,pad=${W}:${H + BAND + CONTROLS_GUTTER}:0:0:color=0x${NAVY}`,
    '-frames:v', '1', '-q:v', '4', `${outDir}/poster.jpg`]);
}

const iso = (sec) => `PT${Math.round(sec)}S`;

export async function assemble(outDir, lesson) {
  const tl = JSON.parse(readFileSync(`${outDir}/timeline.json`, 'utf8'));
  const steps = JSON.parse(readFileSync(`${outDir}/steps.json`, 'utf8'));
  const caps = await renderCaptions(outDir, tl.scenes);
  const start = tl.startMs / 1000;
  const dur = (tl.endMs - tl.startMs) / 1000;
  const at = (ms) => Math.max(0, (ms - tl.startMs) / 1000);

  const inputs = ['-ss', start.toFixed(2), '-t', dur.toFixed(2), '-i', tl.raw];
  for (const c of caps) inputs.push('-loop', '1', '-i', c);
  let graph = `[0:v]scale=${W}:${H},pad=${W}:${H + BAND + CONTROLS_GUTTER}:0:0:color=0x${NAVY}[v0]`;
  tl.scenes.forEach((s, i) => {
    const a = at(s.at).toFixed(2);
    const b = (i + 1 < tl.scenes.length ? at(tl.scenes[i + 1].at) : dur).toFixed(2);
    graph += `;[v${i}][${i + 1}:v]overlay=0:${H}:enable='between(t,${a},${b})'[v${i + 1}]`;
  });
  // The narration: each scene's lines are cut out of the lesson's one recording and placed where its scene starts.
  const voice = lesson ? loadVoice(lesson) : null;
  let audioArgs = ['-an'];
  if (voice) {
    inputs.push('-i', voice.mp3);
    const vi = caps.length + 1;
    const parts = voice.cuts.map(([a, b], i) =>
      `[${vi}:a]atrim=${a}:${b},asetpts=PTS-STARTPTS,adelay=${Math.round(at(tl.scenes[i].at) * 1000)}:all=1[s${i}]`);
    graph += `;${parts.join(';')};${voice.cuts.map((_, i) => `[s${i}]`).join('')}amix=inputs=${voice.cuts.length}:normalize=0,apad[a]`;
    audioArgs = ['-map', '[a]', '-c:a', 'aac', '-b:a', '56k', '-ac', '1', '-ar', '44100'];
  }
  runTool('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...inputs,
    '-filter_complex', graph, '-map', `[v${tl.scenes.length}]`, ...(voice ? audioArgs.slice(0, 2) : []), '-t', dur.toFixed(2),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    ...(voice ? audioArgs.slice(2) : audioArgs),
    `${outDir}/video.mp4`]);
  makePoster(outDir, caps[0]);
  for (const s of steps) {
    const png = `${outDir}/${s.image.replace(/\.webp$/, '.png')}`;
    runTool('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '80', `${outDir}/${s.image}`]);
  }
  for (const f of readdirSync(outDir)) if (/^cap-\d+\.png$/.test(f)) unlinkSync(`${outDir}/${f}`);
  const meta = {
    duration: iso(dur), steps: steps.length, bytes: statSync(`${outDir}/video.mp4`).size,
    recordedAt: new Date().toISOString().slice(0, 10),
  };
  writeFileSync(`${outDir}/meta.json`, JSON.stringify(meta, null, 2));
  return meta;
}
