/**
 * «دليل مدير المدرسة» — the one-to-two-page guide (spec 2026-12-04-school-manager-design.md §5).
 * Pure content, so it can be tested and drawn by app/manager-guide.tsx, a public page a
 * principal can be sent before the school starts. GUIDE_LABELS ties the guide to the
 * screens: a renamed button fails managerGuide.test.ts instead of leaving the guide wrong.
 */
export type GuideSection = { id: string; title: { ar: string; en: string }; body: { ar: string[]; en: string[] } };

export const MANAGER_GUIDE_TITLE = { ar: 'دليل مدير المدرسة', en: 'School manager’s guide' };

export const MANAGER_GUIDE_INTRO = {
  ar: 'يتيح لك «إقرأ» أن تتابع ما يصل إلى طلبة مدرستك، وأن تراجع ما يرسله إليك معلموك. لا يرى المدير مسودات المعلمين ولا بيانات الطلبة ولا علاماتهم. ولا يرتّب التطبيق المعلمين ولا يقارن بينهم.',
  en: 'Iqrra lets you follow what reaches your school’s students and review what your teachers send you. A manager never sees teachers’ drafts, or students’ details or marks, and nothing ranks one teacher against another.',
};

export const MANAGER_GUIDE: GuideSection[] = [
  {
    id: 'code',
    title: { ar: 'رمز المدرسة والمعلمون', en: 'The school code and your teachers' },
    body: {
      ar: [
        'لكل مدرسة رمز انضمام. افتح «الرمز والمديرون والمعلمون» وأرسل الرمز إلى معلميك.',
        'يدخل المعلم الرمز في «مدرستي» من ملفه الشخصي، فيصلك طلب انضمام في «طلبات الانضمام». لا ينضم أحد قبل موافقتك.',
        'يمكنك تبديل الرمز في أي وقت بالضغط على «رمز جديد» ثم التأكيد، فلا يقبل الرمز القديم. ومن الصفحة نفسها تعيّن معلمًا في مدرستك مديرًا آخر، وتزيل معلمًا من المدرسة.',
      ],
      en: [
        'Every school has a join code. Open “Code, managers and teachers” and send the code to your teachers.',
        'A teacher enters the code under “My school” in their profile, and you get a request under “Requests to join”. Nobody joins before you approve.',
        'You can change the code at any time with “New code”, then confirm, and the old one stops working. From the same page you make a teacher in your school another manager, and remove a teacher from the school.',
      ],
    },
  },
  {
    id: 'seeing',
    title: { ar: 'ماذا ترى وماذا لا ترى', en: 'What you can and cannot see' },
    body: {
      ar: [
        'ترى لكل معلم، في أسبوع أو شهر أو فصل، أعداد ما وصل إلى طلبته: امتحانات نُشرت، وواجبات أُرسلت، ومواد شاركها، إضافة إلى عدد خطط التدريس التي أعدّها ودقائق استخدامه التطبيق.',
        'ترى كذلك قائمة بما وصل إلى الطلبة، وتفتح أي عمل منشور لتقرأ نسخة منه.',
        'لا ترى مسودات المعلم ولا موادّه الخاصة، ولا تظهر لك خطط التدريس إلا ما أرسله إليك، ولا أي بيانات عن الطلبة أو علاماتهم.',
      ],
      en: [
        'For each teacher, over a week, a month or a semester, you see counts of the exams published, homework sent and materials shared that reached their students, as well as the number of teaching plans they prepared and the minutes they used the app.',
        'You also see a list of what reached students, and you can open any published work to read a copy of it.',
        'You never see a teacher’s drafts or private materials, and no teaching plan unless the teacher sent it to you, and you never see any student data or marks.',
      ],
    },
  },
  {
    id: 'reviewing',
    title: { ar: 'المراجعة والاعتماد', en: 'Reviewing and approving' },
    body: {
      ar: [
        'حين يضغط المعلم «أرسل للمدير» على مادة أو امتحان أو خطة، تجدها في «بانتظار المراجعة» ويصلك إشعار.',
        'تقرأ نسخة ثابتة من العمل، وتكتب ملاحظاتك، وتصل كل ملاحظة إلى المعلم. وحين ترضى عنه اضغط «اعتماد» فيظهر عند المعلم أنه «معتمد».',
        'إن عدّل المعلم العمل بعد الاعتماد يُكتب «اعتُمدت نسخة سابقة». ولا يمكنك اعتماد عملك أنت؛ يعتمده مدير آخر.',
      ],
      en: [
        'When a teacher taps “Send to the manager” on a material, an exam or a plan, you find it under “Waiting for review” and get a notification.',
        'You read a fixed copy of the work and write your notes; each note reaches the teacher. When you are satisfied, tap “Approve” and the teacher sees it as “Approved”.',
        'If the teacher changes the work after you approved it, the review says “An earlier version was approved”. You cannot approve your own work; another manager does.',
      ],
    },
  },
  {
    id: 'appraising',
    title: { ar: 'تقييم المعلم', en: 'Appraising a teacher' },
    body: {
      ar: [
        'من صفحة المعلم اضغط «تقييم جديد» لتبدأ مسودة. تقيّم ستة معايير بمقياس من 1 إلى 4، ويمكنك أن تكتب ملاحظة قصيرة لكل معيار وتعليقًا عامًا.',
        'احفظ المسودة متى شئت ولا يراها المعلم. وحين تضغط «اعتماد التقييم» لا يعود قابلًا للتعديل ويظهر للمعلم في «ملاحظات المدير» ثم «تقييم المدير لي». وإن وقع خطأ فاكتب «كتابة تقييم بديل» ليحلّ محله.',
        'هذا تقييم داخلي للمدرسة وليس تقييمًا رسميًا. المتوسط للاطلاع فقط، وأرقام النشاط الظاهرة بجانب النموذج لا تدخل في أي تقدير.',
      ],
      en: [
        'From the teacher’s page tap “New appraisal” to start a draft. You rate six criteria from 1 to 4, and can add a short note to each and an overall comment.',
        'Save the draft whenever you like; the teacher cannot see it. When you tap “Finalise appraisal” it can no longer be edited and the teacher sees it under “Manager notes”, then “Appraisals of me”. If you made a mistake, tap “Write a replacement” and it takes its place.',
        'This is an internal school appraisal, not an official one. The average is for reference only, and the activity figures beside the form feed no rating.',
      ],
    },
  },
  {
    id: 'leaving',
    title: { ar: 'حين يغادر معلم', en: 'When a teacher leaves' },
    body: {
      ar: [
        'حين يغادر المعلم المدرسة أو تزيله، تتوقف رؤيتك لعمله الحالي.',
        'تبقى المراجعات التي أرسلها والتقييمات التي كتبتها له لدى المدرسة للقراءة فقط، ويُكتب عليها «معلم سابق»، ولا تقبل ملاحظات جديدة ولا اعتمادًا.',
      ],
      en: [
        'When a teacher leaves the school, or you remove them, you stop seeing their current work.',
        'The reviews they sent and the appraisals you wrote about them stay with the school, read-only, marked “Former teacher”. They take no new notes and cannot be approved.',
      ],
    },
  },
];

/** Every label the Arabic guide names, and the file that must still print it (relative to artifacts/mobile). */
export const GUIDE_LABELS: { label: string; en: string; file: string }[] = [
  { label: 'الرمز والمديرون والمعلمون', en: 'Code, managers and teachers', file: 'app/manage-school/index.tsx' },
  { label: 'رمز جديد', en: 'New code', file: 'app/school-settings.tsx' },
  { label: 'طلبات الانضمام', en: 'Requests to join', file: 'app/manage-school/index.tsx' },
  { label: 'بانتظار المراجعة', en: 'Waiting for review', file: 'app/manage-school/index.tsx' },
  { label: 'أرسل للمدير', en: 'Send to the manager', file: 'components/school/SendToManager.tsx' },
  { label: 'اعتماد', en: 'Approve', file: 'components/school/ReviewThread.tsx' },
  { label: 'معتمد', en: 'Approved', file: 'components/school/ReviewBadge.tsx' },
  { label: 'اعتُمدت نسخة سابقة', en: 'An earlier version was approved', file: 'services/schoolReviewView.ts' },
  { label: 'معلم سابق', en: 'Former teacher', file: 'components/school/ReviewThread.tsx' },
  { label: 'مدرستي', en: 'My school', file: 'app/my-school.tsx' },
  { label: 'تقييم جديد', en: 'New appraisal', file: 'components/school/AppraisalSection.tsx' },
  { label: 'اعتماد التقييم', en: 'Finalise appraisal', file: 'app/manage-school/appraisal/[id].tsx' },
  { label: 'كتابة تقييم بديل', en: 'Write a replacement', file: 'app/manage-school/appraisal/[id].tsx' },
  { label: 'تقييم المدير لي', en: 'Appraisals of me', file: 'components/school/MyAppraisals.tsx' },
];
