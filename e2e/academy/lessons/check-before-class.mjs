import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { resolveLessonPrepContext, toolParamsFor } from '../../../artifacts/mobile/services/lessonPrep.ts';

const t = getT('ar');
const LESSON = 'kbl-math-s1-nccd-u1_l1';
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
// seeded (mulberry32) and the page shows the same questions on every recording.
const seedRandom = () => {
  let a = 7;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
// The question whose text is read and edited in scene 3: Arabic words with plain numbers and units, which render correctly.
const PLOT = (rec) => rec.page.getByText('قطعة أرض مستطيلة').first();

export default {
  id: 'check-before-class',
  initScript: seedRandom,
  startPath: `/ai-tools/worksheet?${q}`,
  scenes: [
    { caption: `اقرأ شارة المصدر في رأس الأداة: «${t('demoModeBadge')}» تعني محتوى تجريبيًا`, hold: 2600, run: async (rec) => {
      // The badge says how the material was made, so it is read after a paper exists (no step for making it).
      await rec.page.getByText(t('createWorksheetBtn'), { exact: true }).first().click();
      await rec.waitFor(t('showAnswers'), 30000);
      // The page scrolls itself down to the new paper; wait for that, then go back up to the header.
      await rec.wait(1500);
      for (let i = 0; i < 4; i++) {
        await rec.page.mouse.move(195, 400);
        await rec.page.mouse.wheel(0, -4000);
        await rec.wait(600);
      }
      await park(rec);
      await rec.show();
    } },
    { caption: `اضغط «${t('showAnswers')}» واقرأ كل إجابة في المفتاح`, hold: 2200, run: async (rec) => {
      await placeAt(rec, t('showAnswers'), SHOW_Y);
      await park(rec);
      await rec.tap(t('showAnswers'));
      // The questions are read from the land-plot one on: the lines above and below it are plain Arabic with plain numbers.
      await placeAt(rec, PLOT(rec), 90);
    } },
    { caption: 'إن وجدت خطأً فاضغط النص وصحّحه مكانه', hold: 2200, run: async (rec) => {
      await park(rec);
      await park(rec);
      await rec.tap(PLOT(rec));
      await rec.wait(900);
      await park(rec);
    } },
    { caption: `أو اضغط «${t('regenerateBtn')}» لتحصل على نسخة جديدة`, hold: 2400, run: async (rec) => {
      await placeAt(rec, t('regenerateBtn'), 150);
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
  ],
};
