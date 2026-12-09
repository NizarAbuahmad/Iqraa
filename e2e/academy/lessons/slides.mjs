import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { resolveLessonPrepContext, toolParamsFor } from '../../../artifacts/mobile/services/lessonPrep.ts';
import { DECK_THEMES } from '../../../artifacts/mobile/services/deckTheme.ts';

const t = getT('ar');
const LESSON = 'kbl-math-s1-nccd-u1_l1';
const ctx = resolveLessonPrepContext(LESSON, 'ar');
const q = new URLSearchParams(toolParamsFor({ topic: ctx.topic, lessonId: LESSON }, 'ar'));
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };

export default {
  id: 'slides',
  startPath: `/ai-tools/slides?${q}`,
  scenes: [
    { caption: `تفتح «${t('slidesTitle')}» على درسك: اضغط «${t('slidesBuild')}»`, hold: 1500, run: async (rec) => {
      await rec.tap(t('slidesBuild'));
      // The next scene describes the result, so it starts only once the deck is there.
      await rec.waitFor(t('presentOnScreen'), 30000);
    } },
    { caption: 'اضغط أي شريحة لتعدّل نصّها وصورتها، وسلّة المهملات لحذفها', hold: 2200, run: async (rec) => {
      await rec.page.getByLabel(new RegExp(`^${t('editSlide')}`)).first().scrollIntoViewIfNeeded();
      await rec.wait(500);
      await park(rec);
      await rec.tap(rec.page.getByLabel(new RegExp(`^${t('editSlide')}`)).nth(3));
      // The editor opens with its title field focused: drop the black focus ring from the video.
      await rec.wait(700);
      await rec.page.evaluate(() => document.activeElement?.blur());
    } },
    { caption: `ولتغيير الشكل اختر من «${t('deckThemeLabel')}»`, hold: 2000, run: async (rec) => {
      await rec.page.getByText(t('cancel'), { exact: true }).first().click();
      await rec.wait(600);
      await rec.scrollTo(t('deckThemeLabel'));
      // Lift the picker into the middle of the screen, so this step does not look like the last two.
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, -420);
      await rec.wait(700);
      await park(rec);
      await rec.tap(rec.page.getByLabel(DECK_THEMES.forest.nameAr, { exact: true }));
    } },
    { caption: `في الحصة اضغط «${t('presentOnScreen')}»`, hold: 2200, run: async (rec) => {
      await park(rec);
      await rec.tap(t('presentOnScreen'));
      await rec.waitFor(t('nextSlide'), 10000);
    } },
    { caption: `تنتقل بين الشرائح بـ«${t('nextSlide')}» أو بالأسهم`, hold: 2200, run: async (rec) => {
      await rec.wait(800);
      await rec.tap(t('nextSlide'));
    } },
    { caption: `احفظها في «${t('myWorkspace')}»، أو نزّلها PDF أو PPTX`, hold: 2500, run: async (rec) => {
      await rec.page.goBack();
      await rec.waitFor(t('presentOnScreen'), 10000);
      // The page ends at the share row, as it did when the deck was presented: lift the deck 120 CSS px so this
      // step's frame (the save, PDF and PPTX row lower on the screen, the theme picker above) differs from scene 4's.
      await rec.page.mouse.move(195, 300);
      await rec.page.mouse.wheel(0, -120);
      await rec.wait(800);
      await park(rec);
      await rec.tap(t('save'));
    } },
  ],
};
