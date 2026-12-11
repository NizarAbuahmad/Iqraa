// e2e/screens.mjs
// Screenshots the corners and the library on the built web bundle, phone and
// desktop, light and dark, with a fake teacher session and every /api call
// stubbed. For looking at, not diffing: the point is a human eye on the hues
// on real screens before a PR. Run `node serve.mjs` first (port 8098), then
// `OUT=/tmp/shots node screens.mjs`.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { seedDemoSession, installDemoApi, launchChromium } from './fixtures/demoApi.mjs';

const OUT = process.env.OUT ?? './screens-out';
const BASE = process.env.BASE ?? 'http://localhost:8098';
mkdirSync(OUT, { recursive: true });

// A route is [name, path] or [name, path, { rich, setup }]: `rich` serves the data in fixtures/demoApi.mjs,
// `setup(page)` runs after the page settles and before the shot (a tab to open, a row to expand).
const clickText = (...texts) => async (page) => {
  for (const text of texts) {
    if (await page.getByText(text, { exact: true }).count()) {
      await page.getByText(text, { exact: true }).first().click({ timeout: 5000 }).catch(() => {});
      break;
    }
  }
  await page.waitForTimeout(500);
};
const RICH = { rich: true };
/** Brings what is below the fold into view (the page scrolls inside react-native-web's own scroller). */
const scrollToText = (text) => async (page) => {
  // A substring, not the whole line: maths inside a question is wrapped in bidi isolates that break an exact match.
  await page.getByText(text).first().scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
};
/** Picks three tiny photos through the web file chooser, so the class scan shows its review rows. */
const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const pickPhotos = async (page) => {
  const button = page.getByText('اختر الصور', { exact: true }).first();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), button.click({ timeout: 5000 })]).catch(() => [null]);
  if (chooser) await chooser.setFiles([1, 2, 3].map((i) => ({ name: `paper-${i}.png`, mimeType: 'image/png', buffer: PNG_1PX })));
  await page.waitForTimeout(2500);
};

const ROUTES = [
  ['library', '/curriculum/resources'],
  ['math-hub', '/curriculum/math'],
  ['math-grapher', '/curriculum/math/grapher'],
  ['lab-hub', '/curriculum/lab'],
  ['lab-item', '/curriculum/lab/lab-periodic-table'],
  ['quran-hub', '/curriculum/quran'],
  ['quran-surah', '/curriculum/quran/1'],
  ['english-hub', '/curriculum/english?grade=1'],
  ['english-lesson', '/curriculum/english/kbl-g1-eng-s1-nccd-u0_l1'],
  ['play-hub', '/play'],
  ['play-flags', '/play/flags'],
  ['profile', '/profile'],
  ['today', '/'],
  ['create', '/'], // the same page since 2026-12-08: the teacher's landing is the Create tab
  ['my-classes', '/my-classes'], // the Classes tab inside the bar (/classes is the stack screen)
  ['library-tab', '/curriculum'], // the Library tab
  ['tools', '/ai-tools'],
  ['plans', '/teaching-plans'],
  ['evaluations', '/evaluations', RICH],
  ['settings', '/settings'],
  ['classes', '/classes'],
  ['quiz-tool', '/ai-tools/quiz'],
  ['slides-tool', '/ai-tools/slides'],
  ['worksheet-tool', '/ai-tools/worksheet'],
  ['plan-tool', '/ai-tools/lesson-plan'],
  ['activity-tool', '/ai-tools/activity'],
  // Class and exam screens, with data (see the rich stubs above).
  ['class-detail', '/classes/c1', RICH],
  ['class-detail-roster', '/classes/c1', { ...RICH, setup: scrollToText('محمد عبد الرحمن الخطيب العلي') }],
  ['class-detail-skills', '/classes/c1?tab=skills', RICH],
  ['class-detail-materials', '/classes/c1', { ...RICH, setup: clickText('الملفات', 'Files') }],
  ['class-detail-exams', '/classes/c1', { ...RICH, setup: clickText('الامتحانات', 'Exams') }],
  ['class-detail-homework', '/classes/c1?tab=homework', RICH],
  ['class-student', '/classes/c1/student/s5', RICH],
  ['exam-new', '/evaluations/new', { ...RICH, setup: clickText('الرياضيات – الصف العاشر – الفصل الأول') }],
  ['exam-detail', '/evaluations/ev1', RICH],
  ['exam-detail-questions', '/evaluations/ev1', { ...RICH, setup: scrollToText('ثم اختر مجموعة الحل الصحيحة') }],
  ['exam-results', '/evaluations/ev1/results', { ...RICH, setup: clickText('تفاصيل الأخطاء', 'Where the answers went wrong') }],
  ['exam-results-rows', '/evaluations/ev1/results', { ...RICH, setup: scrollToText('سلمى هاني عيسى البطاينة') }],
  ['exam-answers-list', '/evaluations/ev1/answers', { ...RICH, setup: clickText('العاشر أ') }],
  ['exam-answers', '/evaluations/ev1/answers/s1?classId=c1', RICH],
  ['exam-answers-questions', '/evaluations/ev1/answers/s1?classId=c1', { ...RICH, setup: scrollToText('جد بُعدَي قاعدته') }],
  ['scan-class', '/evaluations/ev-paper/scan-class', RICH],
  ['scan-class-rows', '/evaluations/ev-paper/scan-class', { ...RICH, setup: pickPhotos }],
];
// ONLY=library,profile shoots a subset. REDUCED=1 emulates prefers-reduced-motion
// and shoots as soon as the splash is gone: with reduced motion nothing may still
// be on its way in, so a card caught half-faded there is a bug.
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const REDUCED = process.env.REDUCED === '1';
// SCROLL=900 wheels the page down that many px before the shot, for what sits below the fold.
const SCROLL = Number(process.env.SCROLL ?? 0);
// UI_LANG=en shoots the English (left-to-right) UI; the file names then carry `-en`.
const UI_LANG = process.env.UI_LANG === 'en' ? 'en' : 'ar';
// PHONE360=1 adds a 360-wide phone, the narrowest the bar has to fit in.
const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  ...(process.env.PHONE360 === '1' ? [{ name: 'phone360', width: 360, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }] : []),
  { name: 'desktop', width: 1366, height: 860, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
];

const browser = await launchChromium(chromium);

for (const colorScheme of ['light', 'dark']) {
  for (const vp of VIEWPORTS) {
    for (const [name, path, opts = {}] of ROUTES) {
      if (ONLY && !ONLY.has(name)) continue;
      const { name: _vpName, width, height, ...device } = vp;
      const ctx = await browser.newContext({
        ...device, viewport: { width, height }, locale: UI_LANG === 'en' ? 'en-US' : 'ar-JO', colorScheme,
        reducedMotion: REDUCED ? 'reduce' : 'no-preference',
      });
      await seedDemoSession(ctx, UI_LANG);
      await installDemoApi(ctx, { rich: !!opts.rich });
      const page = await ctx.newPage();
      // DEBUG=1 prints uncaught page errors: a stub with the wrong shape shows as «Something went wrong».
      if (process.env.DEBUG === '1') {
        page.on('pageerror', (e) => console.log(`  pageerror ${name}: ${String(e.message).slice(0, 200)}`));
        page.on('console', (m) => { if (m.type() === 'error') console.log(`  console ${name}: ${m.text().slice(0, 300)}`); });
      }
      try {
        await page.goto(BASE + path, { waitUntil: 'networkidle', timeout: 30000 });
        // AppSplash stays >= MIN_VISIBLE_MS (800), fades FADE_OUT_MS (280), then unmounts
        const splash = page.locator('[role="progressbar"][aria-label="Iqrra"]');
        await splash.waitFor({ state: 'attached', timeout: 3000 }).catch(() => {});
        await splash.waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
        // Entrance staggers up to 6 × 40ms + 220ms; 500ms covers it. Reduced motion gets no wait.
        if (!REDUCED) await page.waitForTimeout(500);
        const stuck = (await splash.count()) > 0;
        if (opts.setup) await opts.setup(page);
        if (SCROLL) {
          await page.mouse.move(width / 2, height / 2);
          await page.mouse.wheel(0, SCROLL);
          await page.waitForTimeout(400);
        }
        await page.screenshot({ path: `${OUT}/${REDUCED ? 'reduced-' : ''}${colorScheme}-${vp.name}-${name}${SCROLL ? '-scrolled' : ''}${UI_LANG === 'en' ? '-en' : ''}.png` });
        console.log(`${colorScheme} ${vp.name} ${name}${UI_LANG === 'en' ? ' en' : ''}${stuck ? ' SPLASH' : ''}`);
      } catch (e) {
        console.log(`${colorScheme} ${vp.name} ${name} FAILED ${String(e.message).slice(0, 80)}`);
      }
      await ctx.close();
    }
  }
}
await browser.close();
