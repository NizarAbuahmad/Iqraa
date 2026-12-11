import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { EV1, EV_TITLE_AR, plainQuestions, richStub } from '../../fixtures/demoApi.mjs';

const t = getT('ar');
// The student whose paper still waits for the teacher's marks (the fixture's «بانتظار المراجعة» row).
const PENDING_STUDENT = 'تالا ناصر الدين المجالي';
const PENDING_ID = 's6';
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };

// Scene 4 presses «أعلن النتائج للطلبة»: the exam then reads as released, so its button turns into the hide one.
const state = { released: false };
const overrides = (p, method, _url, request) => {
  if (p === '/evaluations/ev1/results-release') { state.released = true; return { evaluation: { ...EV1, releaseResultsToStudent: true } }; }
  // Opening a student's paper first starts (or finds) that student's sitting. The shared stub always answers with the
  // first student's, so the screen opened on the wrong child: it answers for the student the app asked about.
  if (/^\/evaluations\/ev1\/attempts$/.test(p) && method === 'POST') {
    let studentId = 's1';
    try { studentId = JSON.parse(request?.postData() ?? '{}').studentId ?? 's1'; } catch { /* keep the first student */ }
    return { attempt: { id: `at-${studentId}`, evaluationId: 'ev1', studentId, status: studentId === PENDING_ID ? 'needs_review' : 'graded' }, created: false };
  }
  // The exam page lists its questions; they are worded without equations (plainQuestions) so no step shows a scrambled line.
  if (p === '/evaluations/ev1' && method === 'GET') {
    const base = richStub(p, method);
    return { ...base, questions: plainQuestions(base.questions), ...(state.released ? { evaluation: { ...EV1, releaseResultsToStudent: true } } : {}) };
  }
  // The student's paper (scene 4) opens on the same questions; same wording, same reason.
  if (/^\/attempts\/at-s\d+$/.test(p)) {
    const base = richStub(p, method);
    const page = {
      ...base,
      questions: plainQuestions(base.questions),
      attempt: { ...base.attempt, questionSnapshot: plainQuestions(base.attempt.questionSnapshot) },
      // The written answer in words: a line of Arabic with an equation in it prints scrambled on web.
      answers: base.answers.map((a) => (a.questionId === 'q5'
        ? { ...a, response: { text: 'أفرض أن العرض س ثم أكتب معادلة الحجم وأحلّها، فيكون العرض خمسة سنتيمترات والطول ثمانية.' } }
        : a)),
    };
    if (p !== `/attempts/at-${PENDING_ID}`) return page;
    // The paper that still waits for the teacher: the machine marked what it can, the last written question is open.
    return {
      ...page,
      attempt: { ...page.attempt, status: 'needs_review', gradedAt: null, teacherComment: '' },
      grades: page.grades.filter((g) => g.questionId !== 'q5'),
      result: { ...page.result, isProvisional: true },
    };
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
    { caption: `راجع «${t('classAverageLabel')}» و«${t('levelDistributionLabel')}»`, hold: 2200, run: async (rec) => {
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
      // The paper opens on this student's answers; bring the open question's empty mark box into view and hold on it.
      await rec.waitFor(t('markLabel'), 15000);
      await rec.wait(1200);
      await rec.page.getByText(t('markLabel'), { exact: true }).last().scrollIntoViewIfNeeded();
      await rec.wait(700);
      await park(rec);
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
    { caption: `لإخفائها لاحقًا اضغط «${t('hideResultsBtn')}»`, hold: 2000, run: async (rec) => {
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
