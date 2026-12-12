import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { CLASSES, richStub } from '../../fixtures/demoApi.mjs';

const t = getT('ar');
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };

const TITLE = 'تمارين الدرس: الأسس النسبية';
const INSTRUCTIONS = 'أنجزوا الأسئلة في دفتر الواجبات';
// The due date is a calendar day in Amman (what the screen and the API both use).
const ammanDay = (offset) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(new Date(Date.now() + offset * 864e5));
const NEW_HW = {
  id: 'hw-new', title: TITLE, instructions: INSTRUCTIONS, dueDate: ammanDay(1), evaluationId: null, examTitle: null, resources: [],
  doneCount: 0, studentCount: 8, trackableCount: 5, requiresSubmission: false, submittedCount: 0, requiresSubmissionLocked: false,
};

// «احفظ» (scene 5) adds the homework to the class's list; the list is asked for again when the form closes.
const state = { created: false };
const overrides = (p, method) => {
  if (p === '/homework' && method === 'POST') { state.created = true; return { homework: NEW_HW }; }
  if (p === '/classes/c1/homework' && method === 'GET' && state.created) {
    const base = richStub(p, method);
    return { ...base, homework: [NEW_HW, ...base.homework] };
  }
  if (p === '/homework/hw-new/share') return {};
  return undefined;
};

export default {
  id: 'homework',
  startPath: '/classes',
  overrides,
  scenes: [
    { caption: `في «${t('myClasses')}» اضغط الشعبة التي تريد`, run: async (rec) => {
      state.created = false;
      await park(rec);
      await rec.tap(CLASSES[0].nameAr);
    } },
    { caption: `افتح تبويب «${t('hwTeacherTab')}»`, hold: 1500, run: async (rec) => {
      await rec.waitFor(t('classCode'), 10000);
      await rec.wait(800);
      await park(rec);
      await rec.tap(t('hwTeacherTab'));
    } },
    { caption: `اضغط «${t('hwAdd')}»`, hold: 1800, run: async (rec) => {
      await rec.waitFor(t('hwAdd'), 10000);
      await rec.wait(600);
      await park(rec);
      await rec.tap(t('hwAdd'));
    } },
    { caption: `اكتب العنوان والتعليمات، ثم اضغط «${t('hwDueTomorrow')}» لتحدّد «${t('hwFieldDue')}»`, hold: 2000, run: async (rec) => {
      await rec.type(rec.page.getByPlaceholder(t('hwFieldTitle')), TITLE);
      await rec.type(rec.page.getByPlaceholder(t('hwFieldInstructions')), INSTRUCTIONS);
      await park(rec);
      await rec.tap(t('hwDueTomorrow'));
      await park(rec);
    } },
    { caption: `اضغط «${t('save')}» فيراه طلبة الشعبة وأولياء أمورهم`, hold: 2200, run: async (rec) => {
      // The form posts to the class chat on save while this box is ticked (it is, by default). Scene 6 shows the
      // separate share button, so the box is cleared here and the homework is posted once, there.
      const post = rec.page.getByRole('checkbox', { name: t('hwShareToChat') });
      if ((await post.getAttribute('aria-checked')) === 'true') await post.click();
      await rec.wait(300);
      await park(rec);
      await rec.tap(rec.page.getByRole('button', { name: t('save'), exact: true }).last());
      await rec.waitFor(TITLE, 10000);
    } },
    { caption: `افتح الواجب واضغط «${t('hwShareToChat')}» ليصل إلى المحادثة أيضًا`, hold: 2800, run: async (rec) => {
      await rec.wait(800);
      await rec.page.getByText(TITLE, { exact: true }).first().click();
      await rec.waitFor(t('hwShareToChat'), 10000);
      await rec.wait(900);
      await park(rec);
      await rec.tap(t('hwShareToChat'));
      await rec.waitFor(t('hwShared'), 10000);
      await park(rec);
    } },
  ],
};
