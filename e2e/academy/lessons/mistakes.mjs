import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { EV_TITLE_AR, INSIGHTS } from '../../fixtures/demoApi.mjs';

const t = getT('ar');
// A class big enough for a pattern: 8 marked papers (spec 2026-12-04-answer-diagnosis).
const BIG_CLASS = { ...INSIGHTS, distractors: { ...INSIGHTS.distractors, classPapers: 8, classBigEnough: true } };

export default {
  id: 'mistakes',
  startPath: '/evaluations',
  overrides: (p) => (/^\/evaluations\/[^/]+\/insights$/.test(p) ? BIG_CLASS : undefined),
  scenes: [
    { caption: 'افتح الاختبار الذي صحّحته من قائمة اختباراتك', run: async (rec) => { await rec.tap(rec.page.getByText(EV_TITLE_AR).first()); } },
    { caption: `اضغط «${t('resultsDashboardBtn')}»`, run: async (rec) => { await rec.tap(t('resultsDashboardBtn')); } },
    { caption: `تحت «${t('classGapsTitle')}» ترى الأهداف التي فاتت الشعبة`, run: async (rec) => { await rec.scrollTo(t('classGapsTitle')); await rec.show(); } },
    { caption: `اضغط «${t('diagTitle')}» لترى الخيار الخاطئ الذي اختاره أكثر الطلاب`, hold: 2500, run: async (rec) => { await rec.tap(t('diagTitle')); } },
    { caption: 'هذه الأعداد يحسبها التطبيق من إجابات طلابك، وليست تخمينًا من الذكاء الاصطناعي', run: async (rec) => { await rec.show(); } },
  ],
};
