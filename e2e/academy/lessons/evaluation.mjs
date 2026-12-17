import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { CLASSES, EV1, plainQuestions, richStub } from '../../fixtures/demoApi.mjs';

const t = getT('ar');
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };

// The evaluation the form creates: a draft with the fixture paper's questions, published in scene 5.
const DRAFT = {
  ...EV1, objectiveIds: [], id: 'ev-new', status: 'draft', classGroupId: null, examDate: null, examTime: null, shareCode: null, shareCodeExpiresAt: null,
  markedCount: 0, audienceSize: 0, titleAr: 'تقييم جديد', title: 'New evaluation',
};
const PUBLISHED = { ...DRAFT, status: 'published', shareCode: 'H70L1X', shareCodeExpiresAt: new Date(Date.now() + 6 * 864e5).toISOString() };
const ATTACHED = { ...PUBLISHED, classGroupId: CLASSES[0].id };
// published: scene 5 pressed «انشر التقييم»; attached: scene 7 picked the class.
const state = { published: false, attached: false };
// The fixture paper's questions. The exam page lists the textbook figures of the lessons its questions measure,
// and those pictures load from a public bucket this recording cannot reach: they would be empty grey tiles. An
// objective the curriculum does not know has no figures, so the page shows none.
// Worded without equations (plainQuestions): no step image may show a scrambled maths line.
const questions = () => plainQuestions(richStub('/evaluations/ev1', 'GET').questions).map((q) => ({ ...q, objectiveId: 'o-demo-none' }));

const overrides = (p, method) => {
  if (p === '/evaluations' && method === 'POST') return { evaluation: DRAFT };
  if (p === '/evaluations/ev-new/generate') {
    return { questions: questions(), totalMarks: 50, requested: 5, produced: 5, unavailableTypes: [], rejected: [], warnings: [], warningsAr: [] };
  }
  if (p === '/evaluations/ev-new/publish') { state.published = true; return { evaluation: PUBLISHED }; }
  if (p === '/evaluations/ev-new' && method === 'PATCH') { state.attached = true; return { evaluation: ATTACHED }; }
  if (p === '/evaluations/ev-new') {
    const evaluation = state.attached ? ATTACHED : state.published ? PUBLISHED : DRAFT;
    return { evaluation, questions: questions(), audience: null };
  }
  if (p === '/evaluations/ev-new/attempts') return { attempts: [] };
  return undefined;
};

export default {
  id: 'evaluation',
  startPath: '/evaluations',
  overrides,
  scenes: [
    { caption: `في «${t('myEvaluations')}» اضغط الزر الدائري أسفل الشاشة لتبدأ «${t('newEvaluation')}»`, run: async (rec) => {
      state.published = false;
      state.attached = false;
      // On a phone the new-evaluation button is a round «+» with no label (an icon glyph, U+F103 in the icon font).
      await rec.tap(rec.page.getByText(String.fromCodePoint(0xf103), { exact: true }).first());
    } },
    { caption: `اختر «${t('evalModeGenerate')}»`, hold: 1200, run: async (rec) => {
      // The mode is on by default; pressing it shows the choice the teacher makes.
      await rec.tap(t('evalModeGenerate'));
      await park(rec);
    } },
    { caption: 'اختر الكتاب', hold: 1200, run: async (rec) => {
      // A little lower than the mode step, so this step's image is not a repeat of the last one.
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 140);
      await rec.wait(700);
      await park(rec);
      await rec.tap('الرياضيات – الصف العاشر – الفصل الأول');
      await rec.waitFor(t('evalWholeBook'), 10000);
      await park(rec);
    } },
    { caption: `اختر الدروس أو «${t('evalWholeBook')}»`, hold: 1800, run: async (rec) => {
      await rec.tap(t('evalWholeBook'));
    } },
    { caption: `حدّد «${t('assessmentTypesLabel')}» و«${t('questionCountLabel')}»`, hold: 2200, run: async (rec) => {
      // Plain clicks (no step of their own): the paper the fixture returns holds multiple choice, true/false and short
      // answer, five questions, so the form says the same before «أنشئ وولّد الأسئلة» is pressed.
      await rec.page.getByText(t('typeTrueFalse'), { exact: true }).first().click();
      await rec.wait(400);
      await rec.page.getByText(t('questionCountLabel'), { exact: true }).last().scrollIntoViewIfNeeded();
      await rec.wait(500);
      await rec.page.getByText('10', { exact: true }).last().click();
      await rec.wait(700);
      await rec.page.getByText('5', { exact: true }).last().click();
      await rec.wait(700);
      // The types and the count in one frame; the next step is the button at the very end of the page.
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, -260);
      await rec.wait(800);
      await park(rec);
      await rec.show();
    } },
    { caption: `اضغط «${t('generateAndCreateBtn')}»`, hold: 1500, run: async (rec) => {
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 1200);
      await rec.wait(800);
      await park(rec);
      await rec.tap(t('generateAndCreateBtn'));
      await rec.waitFor(t('publishEvaluationBtn'), 20000);
    } },
    { caption: 'يبقى التقييم مسودّة: راجع أسئلته وعدّلها قبل النشر', run: async (rec) => {
      await rec.wait(800);
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 380);
      await rec.wait(800);
      await rec.show();
    } },
    { caption: `اضغط «${t('publishEvaluationBtn')}»`, hold: 1500, run: async (rec) => {
      await rec.tap(t('publishEvaluationBtn'));
    } },
    { caption: `إن طلبت البطاقة شعبة اضغط «${t('shareExamAttachNow')}»`, hold: 1800, run: async (rec) => {
      // The confirm dialog repeats the button's label; its button is the last one on the page.
      await rec.page.getByText(t('publishEvaluationBtn'), { exact: true }).last().click();
      await rec.waitFor(t('shareExamTitle'), 10000);
      await rec.wait(900);
      await park(rec);
      await rec.tap(t('shareExamAttachNow'));
    } },
    { caption: 'اختر شعبتك، فيختار كل طالب اسمه من قائمتها', hold: 1500, run: async (rec) => {
      await rec.wait(500);
      await rec.tap(CLASSES[0].nameAr);
      await rec.waitFor(t('shareExamCopyLink'), 10000);
    } },
    { caption: `يظهر الرمز والرابط: اكتب الرمز على اللوح أو اضغط «${t('shareExamCopyLink')}»`, hold: 2500, run: async (rec) => {
      await rec.scrollTo(t('shareExamTitle'));
      await rec.wait(600);
      await park(rec);
      await rec.show();
    } },
  ],
};
