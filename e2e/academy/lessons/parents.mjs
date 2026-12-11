import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { kindLabel } from '../../../artifacts/mobile/services/parentMessage.ts';
import { CLASSES } from '../../fixtures/demoApi.mjs';

const t = getT('ar');

// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };

const STUDENT = 'فاطمة الزهراء محمود أبو عيشة'; // the fixture roster's own name
// Parent accounts linked to roster students (named from the fixture's own family names): the in-app send only
// reaches a parent whose account is linked, so without one «أرسل عبر إقرأ» stays disabled, and the group-message
// picker would list nobody.
const IN_CLASS = [{ id: 'c1', name: 'Grade 10 A', nameAr: CLASSES[0].nameAr }];
const parent = (id, firstName, lastName) => ({ userId: id, firstName, lastName, role: 'parent' });
const CONTACTS = {
  students: [
    { studentId: 's1', studentName: 'محمد عبد الرحمن الخطيب العلي', classes: IN_CLASS, contacts: [parent('u-p1', 'عبد الرحمن', 'الخطيب')] },
    { studentId: 's2', studentName: STUDENT, classes: IN_CLASS, contacts: [parent('u-p2', 'محمود', 'أبو عيشة')] },
    { studentId: 's3', studentName: 'عبد الله سليمان الحويطات', classes: IN_CLASS, contacts: [parent('u-p3', 'سليمان', 'الحويطات')] },
    { studentId: 's4', studentName: 'ليان خالد مصطفى الطراونة', classes: IN_CLASS, contacts: [parent('u-p4', 'خالد', 'الطراونة')] },
  ],
};

// Sending in the app starts a conversation with the parent and posts the letter into it, so the conversations list the
// teacher opens afterwards (scene 6) holds it. Reset at the start of the lesson.
const state = { sent: false };
const SENT_AT = () => new Date().toISOString();
const THREAD = () => ({
  id: 'th1', type: 'direct', title: 'Parent', titleAr: 'محمود أبو عيشة', createdBy: 'u-teacher',
  otherParticipant: { userId: 'u-p2', firstName: 'محمود', lastName: 'أبو عيشة', role: 'parent', aboutStudents: [STUDENT] },
  lastMessage: { id: 'm1', threadId: 'th1', senderId: 'u-teacher', senderName: null, body: 'السلام عليكم ورحمة الله وبركاته،', attachmentKind: null, attachmentMime: null, attachmentUrl: null, createdAt: SENT_AT() },
  unreadCount: 0, updatedAt: SENT_AT(),
});
const overrides = (p, method) => {
  if (p === '/messaging/contacts') return CONTACTS;
  if (p === '/messaging/threads' && method === 'GET') return { threads: state.sent ? [THREAD()] : [] };
  if (p === '/messaging/threads' && method === 'POST') return { thread: { id: 'th1' } };
  if (p === '/messaging/threads/th1/messages' && method === 'POST') {
    state.sent = true;
    return { message: { id: 'm1', threadId: 'th1', senderId: 'u-teacher', body: 'x', createdAt: SENT_AT() } };
  }
  return undefined;
};

export default {
  id: 'parents',
  startPath: '/ai-tools',
  overrides,
  scenes: [
    { caption: `في «${t('tabTools')}» افتح «${t('toolParentMsgTitle')}»`, run: async (rec) => {
      state.sent = false;
      await park(rec);
      await rec.tap(t('toolParentMsgTitle'));
    } },
    { caption: `اضغط «${t('pickFromMyClasses')}» واختر الشعبة ثم الطالب`, hold: 1800, run: async (rec) => {
      await rec.waitFor(t('pickFromMyClasses'), 10000);
      await rec.wait(600);
      await park(rec);
      await rec.tap(t('pickFromMyClasses'));
      await rec.page.getByText(CLASSES[0].nameAr, { exact: true }).first().click();
      await rec.page.getByText(STUDENT, { exact: true }).first().click();
      await rec.wait(900);
      await park(rec);
    } },
    { caption: `اختر موضوع الرسالة ونبرتها وتوقيعك، فتظهر «${t('parentMsgPreview')}»`, hold: 2000, run: async (rec) => {
      // The signature reads «الأستاذة» only when «معلّمة» is picked (the default is «معلّم»); a plain click, no step.
      await rec.page.getByText(t('parentMsgTeacherFemale'), { exact: true }).first().click();
      await rec.wait(400);
      await rec.tap(kindLabel('progress', true));
      await rec.page.getByText(t('parentMsgWarm'), { exact: true }).first().click();
      await rec.wait(600);
      await park(rec);
    } },
    { caption: `عدّل نص «${t('parentMsgPreview')}» كما تشاء قبل الإرسال`, hold: 2200, run: async (rec) => {
      await rec.scrollTo(t('parentMsgPreview'));
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 200);
      await rec.wait(600);
      const box = rec.page.locator('textarea').last();
      await box.click();
      // The thanks go before the sign-off («مع خالص مودّتي وتقديري»), not after the signature.
      await box.evaluate((el) => { const i = el.value.indexOf('مع خالص'); el.setSelectionRange(i, i); });
      await box.pressSequentially('شكرًا لتعاونكم الدائم.\n\n', { delay: 40 });
      await park(rec);
      await rec.wait(400);
      await rec.show();
    } },
    { caption: `اضغط «${t('parentMsgSendInApp')}» لتصل وليّ الأمر المرتبط بالطالب`, hold: 1200, run: async (rec) => {
      // Scrolled to the end, so the send button's step shows «مشاركة» and «نسخ» under it and differs from the edit step.
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 600);
      await rec.wait(700);
      await park(rec);
      await rec.tap(t('parentMsgSendInApp'));
      await rec.waitFor(t('parentMsgConfirmSendLetter'), 10000);
      await rec.wait(900);
      await park(rec);
      await rec.page.getByText(t('parentMsgConfirmSendLetter'), { exact: true }).last().click();
      await rec.waitFor(t('parentMsgSentInApp'), 10000);
      await park(rec);
    } },
    { caption: `افتح «${t('tabAlerts')}» واضغط «${t('messagingBroadcastTitle')}» لرسالة تصل إلى كثيرين`, hold: 1800, run: async (rec) => {
      await rec.wait(1800);
      await rec.page.goBack();
      await rec.page.getByText(t('tabAlerts'), { exact: true }).last().click();
      await rec.waitFor(t('messagingBroadcastTitle'), 10000);
      await rec.wait(800);
      await park(rec);
      await rec.tap(t('messagingBroadcastTitle'));
    } },
    { caption: `اضغط «${t('messagingPickMembers')}» لتختار المستلمين`, hold: 2200, run: async (rec) => {
      await rec.waitFor(t('messagingPickMembers'), 10000);
      await rec.wait(700);
      await park(rec);
      await rec.tap(t('messagingPickMembers'));
    } },
  ],
};
