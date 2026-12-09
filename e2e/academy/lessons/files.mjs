import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { resolveLessonPrepContext, toolParamsFor } from '../../../artifacts/mobile/services/lessonPrep.ts';
import { richStub } from '../../fixtures/demoApi.mjs';

const t = getT('ar');
const LESSON = 'kbl-math-s1-nccd-u1_l1';
const ctx = resolveLessonPrepContext(LESSON, 'ar');
const q = new URLSearchParams(toolParamsFor({ topic: ctx.topic, lessonId: LESSON }, 'ar'));

// The first saved file belongs to no class yet, so its menu offers «اختر الشعبة» (a file already in a
// class offers «انقل الملف إلى شعبة أخرى» instead, which is not what the lesson teaches).
const overrides = (p, method, url) => {
  if (p === '/workspace/items' && method === 'GET') {
    const items = richStub(p, method).map((it, i) => (i === 0 ? { ...it, classGroupId: null } : it));
    // The search box asks the API; answer it the way the API would, by title.
    const query = url.searchParams.get('query')?.trim();
    return query ? items.filter((it) => it.title.includes(query)) : items;
  }
  return undefined;
};
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };
// The ⋯ on a file card is an icon glyph with no label (U+F2CE in the icon font).
const MORE = (rec) => rec.page.getByText('').first();

export default {
  id: 'files',
  startPath: `/ai-tools/quiz?${q}`,
  overrides,
  scenes: [
    { caption: `تحت أي نتيجة اضغط «${t('saveToWorkspace')}»`, hold: 2200, run: async (rec) => {
      await rec.page.getByText(t('generateQuizBtn'), { exact: true }).first().click();
      await rec.waitFor(t('showAnswers'), 30000);
      await rec.scrollTo(t('saveToWorkspace'));
      await rec.tap(t('saveToWorkspace'));
    } },
    { caption: `للطباعة اضغط «${t('exportBtn')}» ثم «${t('exportPDF')}»`, hold: 3200, run: async (rec) => { await rec.tap(t('exportBtn')); } },
    { caption: `تجد ما حفظته في «${t('tabProfile')}» ← «${t('myWorkspace')}»`, hold: 2200, run: async (rec) => {
      await rec.page.getByText(t('cancel'), { exact: true }).first().click();
      await rec.wait(600);
      await rec.page.getByRole('button', { name: t('back') }).first().click();
      await rec.page.getByText(t('tabProfile'), { exact: true }).last().click();
      await rec.waitFor(t('myWorkspace'), 10000);
      await rec.wait(800);
      await rec.tap(t('myWorkspace'));
    } },
    { caption: `اكتب جزءًا من العنوان في خانة البحث أعلى الصفحة، فتبقى الملفات المطابقة`, run: async (rec) => {
      await rec.type(rec.page.getByPlaceholder(t('searchWorkspace')), 'اختبار');
      await rec.wait(900);
      await park(rec);
      await rec.wait(300);
      await rec.show();
    } },
    { caption: 'لتربط ملفًا بشعبة اضغط ⋯ على بطاقته', hold: 1500, run: async (rec) => {
      await rec.page.getByPlaceholder(t('searchWorkspace')).fill('');
      await rec.wait(900);
      await park(rec);
      await rec.wait(300);
      await rec.tap(MORE(rec));
    } },
    { caption: `ثم اضغط «${t('pickClassFirst')}» واختر شعبتك`, hold: 3000, run: async (rec) => { await rec.tap(t('pickClassFirst')); } },
  ],
};
