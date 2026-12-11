import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { EV1, EV_TITLE_AR, plainQuestions, richStub } from '../../fixtures/demoApi.mjs';

const t = getT('ar');
// The student whose paper still waits for the teacher's marks (the fixture's «بانتظار المراجعة» row).
const PENDING_STUDENT = 'تالا ناصر الدين المجالي';
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };

// Scene 4 presses «أعلن النتائج للطلبة»: the exam then reads as released, so its button turns into the hide one.
const state = { released: false };
const overrides = (p, method) => {
  if (p === '/evaluations/ev1/results-release') { state.released = true; return { evaluation: { ...EV1, releaseResultsToStudent: true } }; }
  // The exam page lists its questions; they are worded without equations (plainQuestions) so no step shows a scrambled line.
  if (p === '/evaluations/ev1' && method === 'GET') {
    const base = richStub(p, method);
    return { ...base, questions: plainQuestions(base.questions), ...(state.released ? { evaluation: { ...EV1, releaseResultsToStudent: true } } : {}) };
  }
  // The student's paper (scene 4) opens on the same questions; same wording, same reason.
  if (/^\/attempts\/at-s\d+$/.test(p)) {
    const base = richStub(p, method);
    return { ...base, questions: plainQuestions(base.questions), attempt: { ...base.attempt, questionSnapshot: plainQuestions(base.attempt.questionSnapshot) } };
  }
  return undefined;
};

export default {
  id: 'results',
  startPath: '/evaluations',
  overrides,
  scenes: [
    { caption: `افتح التقييم الذي صحّحته من قائمة «${t('myEvaluations')}»`, run: async (rec) => {
      state.released = false;
      await rec.tap(rec.page.getByText(EV_TITLE_AR).first());
    } },
    { caption: `اضغط «${t('resultsDashboardBtn')}»`, run: async (rec) => { await rec.tap(t('resultsDashboardBtn')); } },
    { caption: `تجد «${t('classAverageLabel')}» وتوزيع المستويات، ثم ورقة كل طالب ونسبته`, hold: 2200, run: async (rec) => {
      await rec.waitFor(t('levelDistributionLabel'), 10000);
      await rec.wait(600);
      await rec.show();
    } },
    { caption: 'اضغط اسم الطالب لتضع علامة كل سؤال مفتوح', hold: 2800, run: async (rec) => {
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 1500);
      await rec.wait(700);
      await park(rec);
      await rec.tap(PENDING_STUDENT);
    } },
    { caption: `حين تنتهي اضغط «${t('releaseResultsBtn')}»`, hold: 2200, run: async (rec) => {
      // Back to the exam page, which is where the release button lives.
      await rec.page.goBack();
      await rec.wait(600);
      await rec.page.goBack();
      await rec.waitFor(t('resultsDashboardBtn'), 10000);
      await rec.wait(600);
      await park(rec);
      await rec.tap(t('releaseResultsBtn'));
    } },
    { caption: `وتخفيها متى شئت بـ«${t('hideResultsBtn')}»`, hold: 2000, run: async (rec) => {
      // The confirm dialog repeats the button's label; its button is the last one on the page.
      await rec.page.getByText(t('releaseResultsBtn'), { exact: true }).last().click();
      await rec.waitFor(t('hideResultsBtn'), 10000);
      await rec.wait(900);
      await park(rec);
      await rec.show();
    } },
    { caption: `تحت «${t('classGapsTitle')}» اضغط «${t('classGapWorksheet')}» لتعالج ما فاتها`, hold: 2500, run: async (rec) => {
      await rec.page.getByText(t('resultsDashboardBtn'), { exact: true }).first().click();
      await rec.waitFor(t('classGapWorksheet'), 10000);
      // Scroll the dashboard so this step's frame is the gaps card, not a repeat of the top view in scene 3.
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 200);
      await rec.wait(700);
      await park(rec);
      await rec.tap(t('classGapWorksheet'));
    } },
  ],
};
