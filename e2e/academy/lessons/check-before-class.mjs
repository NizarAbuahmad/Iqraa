import { seedRandom } from '../seed.mjs';
import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { resolveLessonPrepContext, toolParamsFor } from '../../../artifacts/mobile/services/lessonPrep.ts';

const t = getT('ar');
// A lesson with no book figures: the others show a book-figure tile above the paper, and the figure images do not load
// from the recorder's sandbox (they read as a broken image).
const LESSON = 'kbl-math-s1-nccd-u1_l3';
const ctx = resolveLessonPrepContext(LESSON, 'ar');
const q = new URLSearchParams(toolParamsFor({ topic: ctx.topic, lessonId: LESSON }, 'ar'));
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };

// Put a button at a chosen height on the screen. The worked example sits right under «إظهار الإجابات», and the app
// draws its lines with the Arabic text and the maths scrambled together, so the frames keep that box below the fold.
const placeAt = async (rec, target, y) => {
  // No scrollIntoView here: it would centre the element for a moment, and the worked example sits right under it.
  const loc = rec.find(target);
  await loc.waitFor({ state: 'visible', timeout: 15000 });
  // One wheel does not always land where it is asked to (the page may still be settling), so measure again.
  for (let i = 0; i < 4; i++) {
    const box = await loc.boundingBox();
    const off = box.y + box.height / 2 - y;
    if (Math.abs(off) < 4) break;
    await rec.page.mouse.move(195, 500);
    await rec.page.mouse.wheel(0, off);
    await rec.wait(700);
  }
};
// CSS pixels (the viewport is 390x844). The answers toggle sits 63px under the send button, so these two heights
// put the worked example under the bottom dock (its top is at about 772).
const SHOW_Y = 685;

// The worksheet generator draws its questions at random. This lesson holds still frames of the paper, so Math.random is
// seeded and the page shows the same questions on every recording.
// The frames are cut to questions 6 to 9 (two multiple-choice ones with the answer ticked, two written), whose lines are
// plain. The worked example, the half-solved question, question 5 and the key mix Arabic and maths in one line, which the
// web prints scrambled, so they stay out of frame: the page is placed so the first of these frames starts under the top
// edge and ends above the key.
const FIRST = (rec) => rec.page.getByText(/^احسب قيمة/).nth(1);
const WRITTEN = (rec) => rec.page.getByText('بالصورة الأسية').first();

export default {
  id: 'check-before-class',
  initScript: seedRandom(7),
  startPath: `/ai-tools/worksheet?${q}`,
  // The lesson starts from a paper that has just been made, so making it is not part of the recording.
  prepare: async (page) => {
    await page.getByText(t('createWorksheetBtn'), { exact: true }).first().click();
    await page.getByText(t('showAnswers'), { exact: true }).first().waitFor({ state: 'visible', timeout: 30000 });
    // The page scrolls itself down to the new paper; wait for that, then go back up to the header.
    await page.waitForTimeout(2000);
    for (let i = 0; i < 4; i++) {
      await page.mouse.move(195, 400);
      await page.mouse.wheel(0, -4000);
      await page.waitForTimeout(600);
    }
    await page.mouse.move(2, 2);
    await page.evaluate(() => document.activeElement?.blur());
  },
  scenes: [
    { caption: `اقرَأ شارة المصدر في رأس الأداة: «${t('demoModeBadge')}»`, hold: 2600, run: async (rec) => {
      await rec.show();
    } },
    { caption: `اضغط «${t('showAnswers')}» لتظهر إجابة المفتاح في كل سؤال`, hold: 2200, run: async (rec) => {
      await placeAt(rec, t('showAnswers'), SHOW_Y);
      await park(rec);
      await rec.tap(t('showAnswers'));
      // Bring the later questions up, where the ticked answers show.
      await placeAt(rec, FIRST(rec), 60);
      await park(rec);
    } },
    { caption: 'اضغط نص السؤال لتفتح محرّره وتصحّح فيه', hold: 2200, run: async (rec) => {
      await rec.tap(WRITTEN(rec));
      await rec.wait(900);
      // The editor stays open for the hold (blurring it would close it): only the pointer is moved away.
      await rec.page.mouse.move(2, 2);
    } },
    { caption: `اضغط «${t('regenerateBtn')}» لتحصل على نسخة جديدة`, hold: 2400, run: async (rec) => {
      await placeAt(rec, t('regenerateBtn'), 170);
      await park(rec);
      await rec.tap(t('regenerateBtn'));
      // The new paper replaces the old one; end on its header (the badge again), not on the loading card.
      await rec.wait(800);
      // The answers toggle keeps its state, so the new paper's button may read either way.
      await rec.page.getByText(new RegExp(`^(${t('showAnswers')}|${t('hideAnswers')})$`)).first().waitFor({ state: 'visible', timeout: 30000 });
      await rec.wait(1500);
      for (let i = 0; i < 4; i++) {
        await rec.page.mouse.move(195, 400);
        await rec.page.mouse.wheel(0, -4000);
        await rec.wait(600);
      }
      await park(rec);
    } },
    // Not filmed: the report button sits under the paper, which the frames above keep out of view. Says so, once, on a clean
    // frame of the form (not the paper's lines).
    { caption: `لم يُصوَّر هنا: «${t('reportArtifactBtn')}». اقرَأ الخطوة 4 أدناه.`, hold: 3200, run: async (rec) => {
      // A little lower than the header, so this step's image is not a copy of step 1. The bottom dock (its top is at about
      // 772) must fall in the gap between two cards, or it cuts a line of the paper's text in half: the worksheet card ends
      // at about 765 and the next card starts at about 778 when the card's centre is at 740.
      await placeAt(rec, rec.page.getByText(/^ورقة عمل صفية/).first(), 740);
      await park(rec);
      await rec.show();
    } },
  ],
};
