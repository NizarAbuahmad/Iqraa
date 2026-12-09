import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { CLASSES, DEMO_TEACHER, richStub } from '../../fixtures/demoApi.mjs';

const t = getT('ar');

// A teacher of two subjects, so the new-class form offers a subject choice (with one subject it
// hides the row, and the lesson's «choose its subjects» would have nothing to point at).
const TEACHER = { ...DEMO_TEACHER, subjectIds: ['mathematics', 'chemistry'] };
// The class the form creates. It opens empty, which is what «paste the names» starts from.
const NEW_CLASS = { ...CLASSES[0], id: 'c4', name: 'Grade 10 C', nameAr: 'العاشر ج', studentCount: 0, joinCode: null, joinCodeExpiresAt: null };
// One account waiting on the class-code claim. «عبد الله سليمان الحويطات» is the roster row demoApi.mjs
// leaves unlinked; the account was made from the code alone, so the card carries its warning.
const WAITING = { id: 'lr1', studentId: 's3', studentName: 'عبد الله سليمان الحويطات', userId: 'u-wait', firstName: 'عبد الله', lastName: 'الحويطات', requestedAt: new Date().toISOString(), codeSignup: true };

// The student claims their name only after the code is shared (scene 5), and the teacher answers it (scene 6).
const state = { waiting: false, approved: false };
const overrides = (p, method, url) => {
  if (p === '/auth/me') return TEACHER;
  if (p === '/classes' && method === 'POST') return { class: NEW_CLASS };
  if (p === '/classes/c4') return { class: NEW_CLASS, students: [] };
  // The new class is empty all the way down: the tabs must not borrow c1's files, exams and homework.
  if (p === '/classes/c4/mastery') return { evaluationCount: 0, studentCount: 0, mastery: { percent: 0, earnedMarks: 0, totalMarks: 0, objectiveScores: [], gaps: [], strengths: [] }, students: [] };
  if (p === '/classes/c4/support-groups') return { groups: [] };
  if (p === '/classes/c4/homework') return { studentCount: 0, trackableCount: 0, homework: [] };
  if (p === '/workspace/items' && method === 'GET' && url.searchParams.get('classId') === 'c4') return [];
  if (p === '/classes/c4/resources') return { resources: [] };
  if (p === '/classes/c4/link-requests') return { requests: [] };
  if (p === '/classes/c4/parent-contacts') return { contacts: [] };
  if (p === '/classes/c4/skill-ratings') return {};
  // The class screen asks for its exams with ?classId=; the shared fixture answers every class with both.
  if (p === '/evaluations' && method === 'GET' && url.searchParams.get('classId') === 'c4') return { evaluations: [] };
  if (p === '/classes/c1/link-requests') return { requests: state.waiting && !state.approved ? [WAITING] : [] };
  if (/^\/students\/s3\/link-requests\/lr1\/approve$/.test(p)) { state.approved = true; return {}; }
  return undefined;
};

export default {
  id: 'classes',
  startPath: '/classes',
  overrides,
  scenes: [
    { caption: `في «${t('myClasses')}» اضغط «${t('newClass')}»`, run: async (rec) => { state.waiting = false; state.approved = false; await rec.tap(t('newClass')); } },
    { caption: `اكتب اسم الشعبة واختر موادّها، ثم اضغط «${t('createClass')}»`, hold: 2200, run: async (rec) => {
      await rec.type(rec.page.getByPlaceholder(t('classNamePlaceholder')), 'العاشر ج');
      // No step image should show the browser's black focus ring on the field.
      await rec.page.evaluate(() => document.activeElement?.blur());
      await rec.tap(t('createClass'));
    } },
    { caption: `اضغط «${t('addStudents')}» والصق قائمة الأسماء دفعة واحدة`, hold: 2200, run: async (rec) => {
      await rec.tap(t('addStudents'));
      // Names from the fixture's own roster, one per line: the dialog takes a whole list at once.
      const box = rec.page.locator('textarea').first();
      await box.waitFor({ state: 'visible', timeout: 8000 });
      await box.click();
      await box.pressSequentially('فاطمة الزهراء محمود أبو عيشة\nليان خالد مصطفى الطراونة\nيوسف إبراهيم عبد القادر الزعبي', { delay: 25 });
      await rec.page.evaluate(() => document.activeElement?.blur());
    } },
    { caption: `افتح الشعبة واضغط «${t('classCode')}» أعلى صفحتها`, hold: 2000, run: async (rec) => {
      // Back out of the dialog and the new class, and open the first class: no step of their own.
      await rec.page.getByText(t('cancel'), { exact: true }).first().click();
      await rec.page.goBack();
      await rec.waitFor(t('myClasses'), 10000);
      await rec.page.getByText(CLASSES[0].nameAr, { exact: true }).first().click();
      await rec.waitFor(t('classCode'), 10000);
      await rec.wait(800);
      await rec.tap(t('classCode'));
    } },
    { caption: `اضغط «${t('joinCodeShare')}» وأرسل الرمز للطلبة وأولياء الأمور`, hold: 2200, run: async (rec) => { await rec.tap(t('joinCodeShare')); } },
    { caption: `يظهر طلب الطالب في «${t('linkRequestsTitle')}»: اضغط «${t('linkRequestApprove')}»`, hold: 2500, run: async (rec) => {
      await rec.page.getByText(t('cancel'), { exact: true }).first().click();
      // The banner asks again each time the Students tab opens; the student has claimed their name since.
      state.waiting = true;
      await rec.page.getByText(t('classTabMaterials')).first().click();
      await rec.wait(600);
      await rec.page.getByText(t('classTabStudents')).first().click();
      await rec.waitFor(t('linkRequestsTitle'), 10000);
      await rec.wait(2500); // the «code copied» toast from the last scene is gone by now
      await rec.page.mouse.move(195, 120);
      await rec.page.mouse.wheel(0, 200);
      await rec.wait(800);
      await rec.tap(t('linkRequestApprove'));
    } },
  ],
};
