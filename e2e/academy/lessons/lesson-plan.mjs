import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { resolveLessonPrepContext, toolParamsFor } from '../../../artifacts/mobile/services/lessonPrep.ts';

const t = getT('ar');
const LESSON = 'kbl-math-s1-nccd-u1_l1';
const ctx = resolveLessonPrepContext(LESSON, 'ar');
const q = new URLSearchParams(toolParamsFor({ topic: ctx.topic, lessonId: LESSON }, 'ar'));

export default {
  id: 'lesson-plan',
  startPath: `/ai-tools/lesson-plan?${q}`,
  scenes: [
    { caption: 'تفتح خطة الدرس على درسك، ومعها مدة الحصة وأسلوب التدريس', run: async (rec) => { await rec.show(); } },
    { caption: `اضغط «${t('generateLessonPlanBtn')}»`, hold: 1500, run: async (rec) => {
      await rec.tap(t('generateLessonPlanBtn'));
      // The next scene's caption describes the result, so it starts only once the result is there.
      await rec.waitFor(t('lessonPlanReady'), 30000);
    } },
    { caption: 'تأتيك الخطة بمراحلها، من التمهيد إلى التقويم والختام', run: async (rec) => {
      await rec.scrollTo(t('lessonPlanReady'));
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 260);
      await rec.wait(800);
      await rec.show();
    } },
    { caption: 'عدّل ما تريد فيها، ثم احفظها أو صدّرها', run: async (rec) => {
      await rec.page.mouse.wheel(0, 1600);
      await rec.wait(800);
      await rec.show();
    } },
  ],
};
