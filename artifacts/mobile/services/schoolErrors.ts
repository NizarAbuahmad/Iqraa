/**
 * User copy for the school endpoints' refusals. The API answers in English
 * (routes/school.ts, lib/schoolMembership.ts `SchoolRuleError`), and the app's
 * `ApiError` carries the HTTP status and that message. An Arabic UI must not
 * print the English text, so each known (status, message) pair maps to Arabic;
 * English shows the server's own message.
 *
 * Duck-typed on purpose: `ApiError` lives in apiClient, which reaches
 * react-native, and this file must load under bare `node --test`.
 */

const KNOWN_AR: Record<string, string> = {
  '403|Only a teacher can join a school': 'الانضمام إلى مدرسة للمعلمين فقط.',
  '400|That is not a school code': 'هذا ليس رمز مدرسة.',
  '404|No school has this code': 'لا توجد مدرسة بهذا الرمز.',
  '409|You are already in this school': 'أنت عضو في هذه المدرسة.',
  '409|Leave your school before joining another': 'غادر مدرستك قبل الانضمام إلى مدرسة أخرى.',
  '409|Cancel your request to the other school first': 'ألغِ طلبك إلى المدرسة الأخرى أولًا.',
  '409|You are not in a school': 'أنت لست عضوًا في مدرسة.',
  '409|Name another manager before you leave': 'عيّن مديرًا آخر قبل أن تغادر.',
  '404|Not found': 'لم يُعثر على المطلوب.',
  '409|This account can no longer join': 'لم يعد بإمكان هذا الحساب الانضمام.',
  '400|To leave the school, use leave': 'للمغادرة استخدم «مغادرة المدرسة».',
  '409|A school needs at least one manager': 'لا يمكن أن تبقى المدرسة بلا مدير. عيّن مديرًا آخر أولًا.',
  '400|userId is required': 'تعذّر تحديد المعلم.',
  '400|period must be week, month or semester': 'تعذّر قراءة الفترة المختارة.',
  '400|kind and sourceId are required': 'تعذّر تحديد المادة المطلوب إرسالها.',
  '400|Write a comment of up to 2000 characters': 'اكتب ملاحظة من حرف إلى 2000 حرف.',
  '400|Write a note of up to 1000 characters': 'اكتب ملاحظة لا تتجاوز 1000 حرف.',
  '400|status must be pending, commented or approved': 'تعذّر قراءة التبويب المختار.',
  '403|You cannot appraise yourself': 'لا يمكنك تقييم نفسك.',
  '400|supersedesId must name a final appraisal of this teacher': 'تعذّر تحديد التقييم المراد استبداله.',
  '409|This appraisal was already replaced': 'حلّ محلّ هذا التقييم تقييم آخر.',
  '400|ratings must be a list of criterion, rating and note': 'تعذّر قراءة التقديرات المرسلة.',
  '400|Ratings must be whole numbers from 1 to 4': 'التقدير عدد صحيح من 1 إلى 4.',
  '400|Write a note of up to 500 characters': 'اكتب ملاحظة لا تتجاوز 500 حرف.',
  '400|Rate every criterion before finalising': 'قيّم المعايير الستة كلها قبل الاعتماد.',
  '409|This appraisal is final': 'هذا التقييم معتمد ولا يمكن تعديله.',
  '409|This teacher has left the school': 'غادر هذا المعلم المدرسة.',
  '422|This item is too large to send': 'هذه المادة كبيرة جدًا للإرسال.',
  '409|This review is closed': 'أُغلقت هذه المراجعة: لم يعد المعلم في المدرسة.',
  '403|You cannot approve your own work': 'لا يمكنك اعتماد عملك بنفسك.',
  '500|Something went wrong': 'تعذّر إتمام العملية. حاول مرة أخرى.',
};

export const SCHOOL_ERROR_GENERIC_AR = 'تعذّر إتمام العملية. حاول مرة أخرى.';
export const SCHOOL_ERROR_GENERIC_EN = 'Something went wrong. Try again.';

/** Every server message this module knows, for the test. */
export const KNOWN_SCHOOL_ERRORS: ReadonlyArray<{ status: number; message: string }> = Object.keys(KNOWN_AR).map(k => {
  const i = k.indexOf('|');
  return { status: Number(k.slice(0, i)), message: k.slice(i + 1) };
});

export function schoolErrorMessage(err: unknown, lang: 'ar' | 'en'): string {
  const generic = lang === 'ar' ? SCHOOL_ERROR_GENERIC_AR : SCHOOL_ERROR_GENERIC_EN;
  if (!err || typeof err !== 'object') return generic;
  const { status, message } = err as { status?: unknown; message?: unknown };
  // No status: the request never got an answer (offline, timeout) — not the server's words.
  if (typeof status !== 'number' || typeof message !== 'string' || !message) return generic;
  if (lang === 'ar') return KNOWN_AR[`${status}|${message}`] ?? generic;
  return message;
}
