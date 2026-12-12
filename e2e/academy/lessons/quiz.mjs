import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { resolveLessonPrepContext, toolParamsFor } from '../../../artifacts/mobile/services/lessonPrep.ts';

const t = getT('ar');
const LESSON = 'kbl-math-s1-nccd-u1_l1';
const ctx = resolveLessonPrepContext(LESSON, 'ar');
const q = new URLSearchParams(toolParamsFor({ topic: ctx.topic, lessonId: LESSON }, 'ar'));

export default {
  id: 'quiz',
  startPath: `/ai-tools/quiz?${q}`,
  scenes: [
    { caption: 'يفتح الاختبار على درسك، ويمكنك تغيير الصف والمادة والدرس من البطاقة', run: async (rec) => { await rec.show(); } },
    { caption: `اختر عدد الأسئلة وأنواعها، ثم اضغط «${t('generateQuizBtn')}»`, hold: 1500, run: async (rec) => {
      await rec.tap(t('generateQuizBtn'));
      // The next scene's caption describes the result, so it starts only once the result is there.
      await rec.waitFor(t('showAnswers'), 30000);
    } },
    { caption: 'يصلك اختبار جاهز للطباعة، وأسئلته مرتّبة حسب نوعها', run: async (rec) => {
      await rec.scrollTo(t('showAnswers'));
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 260);
      await rec.wait(800);
      await rec.show();
    } },
    { caption: `اضغط «${t('showAnswers')}» لتراجع مفتاح كل سؤال قبل أن تطبعه أو تشاركه`, hold: 2500, run: async (rec) => {
      await rec.tap(t('showAnswers'));
      await rec.page.mouse.wheel(0, 380);
    } },
  ],
};
