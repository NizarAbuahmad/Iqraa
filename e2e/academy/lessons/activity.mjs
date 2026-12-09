import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { resolveLessonPrepContext, toolParamsFor } from '../../../artifacts/mobile/services/lessonPrep.ts';

const t = getT('ar');
const LESSON = 'kbl-math-s1-nccd-u1_l1';
const ctx = resolveLessonPrepContext(LESSON, 'ar');
const q = new URLSearchParams(toolParamsFor({ topic: ctx.topic, lessonId: LESSON }, 'ar'));
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };

export default {
  id: 'activity',
  startPath: `/ai-tools/activity?${q}`,
  scenes: [
    { caption: `في «${t('activityTypeLabel')}» اختر ما يناسب حصتك، مثل «${t('activityTypeFishbowl')}»`, hold: 1800, run: async (rec) => {
      await rec.tap(t('activityTypeFishbowl'));
    } },
    { caption: `ثم اضغط «${t('generateActivityBtn')}»`, hold: 1500, run: async (rec) => {
      await park(rec);
      await rec.tap(t('generateActivityBtn'));
      // The next scene describes the result, so it starts only once the activity is there.
      await rec.waitFor(t('activityReady'), 30000);
    } },
    { caption: 'يأتيك النشاط بخطواته وأدوار الطلبة، على بنية النوع الذي اخترته', run: async (rec) => {
      await rec.scrollTo(t('activityReady'));
      await rec.page.mouse.move(195, 500);
      // Past the one-line summary under the title, which the app clips at the screen's edge.
      await rec.page.mouse.wheel(0, 560);
      await rec.wait(800);
      await rec.show();
    } },
    { caption: `احفظه في «${t('myWorkspace')}» أو صدّره`, hold: 2200, run: async (rec) => {
      await rec.page.mouse.wheel(0, 3000);
      await rec.wait(800);
      await park(rec);
      await rec.tap(t('saveToWorkspace'));
    } },
  ],
};
