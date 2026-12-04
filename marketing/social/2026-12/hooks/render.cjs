// Renders the hook reels in hooks.html to MP4 (1080x1920, 30 fps, silent).
//   node render.cjs            # all three -> out/hook-1.mp4 … hook-3.mp4 + posters
//   node render.cjs 2          # one reel
//   node render.cjs 2 --at 6.5 # one still at t=6.5 s -> out/still-2.png (for checking)
// Every frame is a Chrome screenshot of render(t): Arabic is shaped by the browser,
// never by ffmpeg. Needs the pre-installed Playwright and ffmpeg on PATH.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const W = 1080, H = 1920, FPS = 30;
const OUT = path.join(__dirname, 'out');
// the poster is the hook at full strength (all words in)
const POSTER_AT = { 1: 2.6, 2: 2.7, 3: 2.6 };

async function open(browser, v) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'hooks.html') + '?v=' + v);
  const dur = await page.evaluate(() => window.ready);
  await page.waitForTimeout(300);
  return { page, dur };
}

async function still(browser, v, t, file) {
  const { page } = await open(browser, v);
  await page.evaluate(x => window.render(x), t);
  await page.screenshot({ path: file });
  await page.close();
}

async function reel(browser, v) {
  const { page, dur } = await open(browser, v);
  const file = path.join(OUT, `hook-${v}.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', c => (c ? rej(new Error('ffmpeg ' + c)) : res())));
  const n = Math.round(dur * FPS);
  for (let f = 0; f < n; f++) {
    await page.evaluate(x => window.render(x), f / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 94 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % 150 === 0) console.log(`  reel ${v}: ${f}/${n}`);
  }
  ff.stdin.end();
  await done;
  await page.close();
  await still(browser, v, POSTER_AT[v], path.join(OUT, `hook-${v}-poster.png`));
  console.log(`wrote ${path.relative(process.cwd(), file)} (${dur.toFixed(1)} s)`);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const args = process.argv.slice(2);
  const at = args.indexOf('--at');
  const which = args.filter((a, i) => /^[123]$/.test(a) && !(at >= 0 && i === at + 1));
  const browser = await chromium.launch();
  if (at >= 0) {
    const v = which[0] || '1', t = +args[at + 1];
    await still(browser, v, t, path.join(OUT, `still-${v}.png`));
    console.log(`still ${v} @ ${t}s`);
  } else {
    for (const v of which.length ? which : ['1', '2', '3']) await reel(browser, v);
  }
  await browser.close();
})();
