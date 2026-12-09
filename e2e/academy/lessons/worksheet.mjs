import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { resolveLessonPrepContext, toolParamsFor } from '../../../artifacts/mobile/services/lessonPrep.ts';

const t = getT('ar');
const LESSON = 'kbl-math-s1-nccd-u1_l1';
const ctx = resolveLessonPrepContext(LESSON, 'ar');
const q = new URLSearchParams(toolParamsFor({ topic: ctx.topic, lessonId: LESSON }, 'ar'));
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };

export default {
  id: 'worksheet',
  startPath: `/ai-tools/worksheet?${q}`,
  scenes: [
    { caption: `اختر «${t('difficultyLabel')}» و«${t('numQuestionsLabel')}» من أعلى الصفحة`, hold: 1800, run: async (rec) => {
      await rec.tap(t('difficultyHigh'));
    } },
    { caption: `ثم اضغط «${t('createWorksheetBtn')}»`, hold: 1500, run: async (rec) => {
      await rec.tap(t('createWorksheetBtn'));
      // The next scene describes the result, so it starts only once the paper is there.
      await rec.waitFor(t('showAnswers'), 30000);
    } },
    { caption: `اضغط «${t('showAnswers')}» لتراجع مفتاح الإجابات`, hold: 2200, run: async (rec) => {
      await rec.scrollTo(t('showAnswers'));
      await park(rec);
      await rec.tap(t('showAnswers'));
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 1700);
      await rec.wait(800);
    } },
    { caption: 'اضغط أي نص في الورقة لتعدّله مكانه، أو سلّة المهملات لحذف سؤال', hold: 2200, run: async (rec) => {
      await park(rec);
      await rec.tap(rec.page.getByText('كم حلًّا للنظام الآتي').first());
      // The text turns into a field; show it, then drop the black focus ring before the next scene.
      await rec.wait(900);
      await park(rec);
    } },
    { caption: `وإن أردتها واجبًا رقميًا اضغط «${t('sendToClass')}»`, hold: 2800, run: async (rec) => {
      await park(rec);
      await rec.tap(t('sendToClass'));
    } },
  ],
};
