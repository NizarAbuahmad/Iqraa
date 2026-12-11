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
const SHOW_Y = 650;
const SEND_Y = SHOW_Y - 63;
// The practice questions start under this heading, after the half-solved one, whose lines are scrambled too.
const PRACTICE = (rec) => rec.page.getByText('تمارين تمهيدية').first();

export default {
  id: 'worksheet',
  startPath: `/ai-tools/worksheet?${q}`,
  scenes: [
    { caption: `اختر «${t('difficultyLabel')}» و«${t('numQuestionsLabel')}» من أعلى الصفحة`, hold: 1800, run: async (rec) => {
      await park(rec);
      await rec.tap(t('difficultyHigh'));
      // The click leaves focus on the chip, and the next step's image is taken right after: drop the focus ring.
      await park(rec);
    } },
    { caption: `ثم اضغط «${t('createWorksheetBtn')}»`, hold: 1500, run: async (rec) => {
      await rec.tap(t('createWorksheetBtn'));
      // The next scene describes the result, so it starts only once the paper is there.
      await rec.waitFor(t('showAnswers'), 30000);
    } },
    { caption: `اضغط «${t('showAnswers')}» لتراجع مفتاح الإجابات`, hold: 2200, run: async (rec) => {
      await placeAt(rec, t('showAnswers'), SHOW_Y);
      await park(rec);
      await rec.tap(t('showAnswers'));
      await placeAt(rec, PRACTICE(rec), 120);
    } },
    { caption: 'اضغط أي نص في الورقة لتعدّله مكانه، أو سلّة المهملات لحذف سؤال', hold: 2200, run: async (rec) => {
      await park(rec);
      await rec.tap(rec.page.getByText('كم حلًّا للنظام الآتي').first());
      // The text turns into a field; show it, then drop the black focus ring before the next scene.
      await rec.wait(900);
      await park(rec);
    } },
    { caption: `وإن أردتها واجبًا رقميًا اضغط «${t('sendToClass')}»`, hold: 2800, run: async (rec) => {
      await placeAt(rec, t('sendToClass'), SEND_Y);
      await park(rec);
      await rec.tap(t('sendToClass'));
    } },
  ],
};
