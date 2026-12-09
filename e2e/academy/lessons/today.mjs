import { getT } from '../../../artifacts/mobile/services/i18n.ts';

const t = getT('ar');
// A hovered row is tinted on web; the pointer is parked in the corner so no step image shows it.
const park = (rec) => rec.page.mouse.move(2, 2);

export default {
  id: 'today',
  startPath: '/',
  scenes: [
    { caption: `في أعلى «${t('tabToday')}» بطاقة الدرس. إن لم يكن درسك اضغط «${t('changeLesson')}»`, hold: 2600, run: async (rec) => {
      await rec.tap(t('changeLesson'));
      // The picker is the next screen; the video shows it, then the next scene closes it with no step of its own.
      await rec.waitFor(t('setTeachingContext'), 10000);
      await rec.wait(1200);
    } },
    { caption: `ما لم يُجهَّز تحت «${t('homePrepTitle')}» بجانبه «${t('homePrepCreate')}»، وما لا يحتاجه الدرس اضغط «${t('homePrepSkipShort')}»`, hold: 1800, run: async (rec) => {
      await rec.page.getByText(t('cancel'), { exact: true }).first().click();
      await rec.waitFor(t('homePrepTitle'), 10000);
      await rec.scrollTo(t('homePrepTitle'));
      await rec.page.mouse.move(195, 110);
      await rec.page.mouse.wheel(0, 320);
      await rec.wait(800);
      await rec.tap(rec.page.getByText(t('homePrepSkipShort'), { exact: true }).nth(1));
    } },
    { caption: `يصير سطره «${t('homePrepSkipped')}»، ويمكنك إرجاعه بـ«${t('homePrepRestore')}»`, run: async (rec) => { await park(rec); await rec.wait(500); await rec.show(); } },
    { caption: `في الحصة اضغط «${t('startClass')}» لتعرض الدرس على شاشة الصف`, hold: 3500, run: async (rec) => {
      await rec.page.mouse.move(195, 110);
      await rec.page.mouse.wheel(0, -2000);
      await rec.wait(800);
      await rec.tap(t('startClass'));
    } },
  ],
};
