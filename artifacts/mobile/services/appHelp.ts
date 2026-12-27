/**
 * "Where do I find X?" — answered from the app's own map, not the model.
 *
 * Those questions used to enter the teaching pipeline and come back as a
 * curriculum answer about whatever lesson was on the card. They are answered
 * here, locally: no AI cost, works in demo mode, and it cannot name a screen
 * that does not exist, because every place below is a real route.
 *
 * Tools come from the shared catalog, so a tool added there is findable here
 * without an edit. The screens that live under Profile are listed by hand —
 * nothing else enumerates them.
 *
 * Pure TypeScript (the catalog's only runtime import is data), so `node --test`
 * can run it.
 */
import { WORKFLOW } from './toolCatalog.ts';
import { normalize } from './commandPalette.ts';
import { AR_INTENT } from './appHelpShared.ts';

export type AppPlace = {
  id: string;
  route: string;
  /** i18n key of the place's own name. */
  labelKey: string;
  /** i18n keys of where it sits, outermost first: tab, then section. */
  pathKeys: string[];
  /** True for generators — opening one should carry the current lesson. */
  isTool: boolean;
  /** Normalised words that point at this place. */
  keywords: string[];
  routeParams?: Record<string, string>;
  /** i18n key of the steps to give when the question is "how do I…", not "where is…". */
  howKey?: string;
};

/**
 * A tool id that is also an everyday word is not a keyword: «how do i create a
 * positive classroom» opened the interactive-class tool (found 2026-10-18).
 */
const ID_IS_A_WORD = new Set(['classroom']);

/** Extra words per catalog tool id; the tool's id is a keyword too, unless it is in `ID_IS_A_WORD`. */
const TOOL_KEYWORDS: Record<string, string[]> = {
  slides: ['عرض', 'شرائح', 'بوربوينت', 'باوربوينت', 'بريزنتيشن', 'slides', 'presentation', 'deck'],
  'lesson-plan': ['خطه درس', 'تحضير', 'تحضير درس', 'lesson plan'],
  // «طريقة تدريس» is how a teacher says it; «استراتيجية» is the word the Ministry uses. The plural
  // «استراتيجيات التدريس» is the library's own name («دليل استراتيجيات التدريس»), so it goes there.
  'teaching-methods': ['طريقه تدريس', 'طرق تدريس', 'طرق التدريس', 'طريقه التدريس', 'استراتيجيه تدريس', 'استراتيجيه التدريس', 'اقترح طريقه', 'teaching method', 'teaching methods', 'teaching strategy'],
  'teaching-strategies': ['دليل استراتيجيات التدريس', 'استراتيجيات التدريس', 'استراتيجيات تدريس', 'دليل التدريس', 'تطوير التدريس', 'teaching strategies', 'strategies guide'],
  worksheet: ['ورقه عمل', 'اوراق عمل', 'worksheet'],
  classroom: ['تحدي', 'تحديات', 'غرفه الهروب', 'بنغو', 'الحصه التفاعليه', 'escape', 'bingo', 'interactive class'],
  game: ['لعبه', 'مسابقه', 'مسابقات', 'game', 'quiz game'],
  activity: ['نشاط', 'انشطه', 'activity'],
  games: ['العاب', 'ألعاب', 'games', 'play'],
  // Bare «اختبار» too: «كيف أسوي اختبار» found no place. The plural stays the exams'.
  quiz: ['اختبار قصير', 'اختبار', 'كويز', 'quiz'],
  evaluations: ['اختبارات', 'امتحان', 'امتحانات', 'تقييم', 'تقييمات', 'علامات', 'نتائج', 'exam', 'exams', 'test', 'tests', 'grades', 'results'],
  'parent-msg': ['رساله ولي امر', 'رساله للاهل', 'parent message'],
};

/** Steps for "how do I make one" — the generators the chat can also make itself. */
const TOOL_HOW: Record<string, string> = {
  'lesson-plan': 'howMakeLessonPlan',
  worksheet: 'howMakeWorksheet',
  quiz: 'howMakeQuiz',
  activity: 'howMakeActivity',
  game: 'howMakeGame',
};

/** Screens reached from Profile or a tab, which no catalog lists. */
const SCREENS: AppPlace[] = [
  {
    id: 'classes', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false,
    // «clases» is the typo that actually got typed.
    keywords: ['شعب', 'شعبه', 'شعبي', 'شعبتي', 'طلابي', 'طلبتي', 'classes', 'clases', 'my class', 'add class', 'add a class', 'new class', 'another class', 'extra class', 'students'],
    howKey: 'howAddClass',
  },
  {
    // Students are added inside a class that already exists, not by making one,
    // so this has its own steps. No keywords: «add a student» is reached only
    // through `ADD_STUDENT`, which is anchored (see there).
    id: 'add-student', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false,
    keywords: [],
    howKey: 'howAddStudent',
  },
  // The four below are reached through `RULE_PLACES` (anchored, see there), or
  // through their keywords. Each has its own steps because the screen alone
  // does not say how: archiving is a bin icon on the list, the link code a
  // button on the class page, sign-out the last row of Profile, and there is
  // no change-password screen at all.
  {
    id: 'archive-class', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false,
    keywords: [],
    howKey: 'howArchiveClass',
  },
  {
    id: 'link-code', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false,
    keywords: ['رمز الربط', 'رمز الانضمام', 'link code', 'join code'],
    howKey: 'howShareLinkCode',
  },
  {
    id: 'sign-out', route: '/profile', labelKey: 'tabProfile', pathKeys: [], isTool: false,
    keywords: ['تسجيل الخروج', 'sign out', 'log out'],
    howKey: 'howSignOut',
  },
  {
    id: 'password', route: '/profile', labelKey: 'tabProfile', pathKeys: [], isTool: false,
    keywords: [],
    howKey: 'howChangePassword',
  },
  // Reached through `RULE_PLACES` (2026-10-17's second live pass); steps taken
  // from the screens they name. Three say plainly that something is not in the
  // app: a dark-mode switch (the scheme follows the device, read at start-up),
  // a name editor (only sign-up sets it), and a report button on a result that
  // was not shared (`GeneratorResultActions` shows it only with a variant id).
  { id: 'homework', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howAddHomework' },
  { id: 'exam-date', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamDate' },
  { id: 'class-scan', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howClassScan' },
  { id: 'class-chat', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howClassChat' },
  { id: 'block', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howBlock' },
  { id: 'change-name', route: '/profile', labelKey: 'tabProfile', pathKeys: [], isTool: false, keywords: [], howKey: 'howChangeName' },
  { id: 'delete-account', route: '/settings', labelKey: 'settings', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howDeleteAccount' },
  { id: 'suggest-feature', route: '/suggest-feature', labelKey: 'suggestFeature', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howSuggestFeature' },
  { id: 'report-problem', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howReportProblem' },
  { id: 'regenerate', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howRegenerate' },
  { id: 'save-material', route: '/workspace', labelKey: 'myWorkspace', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howSaveMaterial' },
  {
    id: 'dark-mode', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false,
    keywords: ['الوضع الليلي', 'الوضع الداكن', 'الوضع المظلم', 'dark mode', 'dark theme', 'night mode'],
    howKey: 'howDarkMode',
  },
  // Reached through `RULE_PLACES` (2026-10-18's live pass). Six answer that the
  // app does not do it, from the code: document upload is switched off
  // (`DOCUMENT_UPLOAD_ENABLED`), nothing exports marks or copies an exam (an
  // evaluation holds one class), there is no teacher invite, no support channel
  // but «اقترح ميزة», and no store listing yet.
  { id: 'share-exam', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howShareExam' },
  { id: 'exam-submissions', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamSubmissions' },
  { id: 'copy-exam', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howCopyExam' },
  { id: 'export-marks', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExportMarks' },
  { id: 'send-worksheet', route: '/ai-tools/worksheet', labelKey: 'toolWorksheetTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: true, keywords: [], howKey: 'howSendWorksheet' },
  { id: 'question-image', route: '/ai-tools/worksheet', labelKey: 'toolWorksheetTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: true, keywords: [], howKey: 'howQuestionImage' },
  { id: 'notification-settings', route: '/settings', labelKey: 'settings', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howNotifications' },
  { id: 'contact-support', route: '/suggest-feature', labelKey: 'suggestFeature', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howContactSupport' },
  { id: 'upload-file', route: '/curriculum/browse', labelKey: 'tabCurriculum', pathKeys: [], isTool: false, keywords: [], howKey: 'howUploadFile' },
  { id: 'invite-teacher', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howInviteTeacher' },
  { id: 'install-app', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howInstallApp' },
  { id: 'pricing', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howPricing' },
  // The fifth pass (2026-10-18). An exam's questions change only while it is a
  // draft, and an exam in «التقييمات» has no export at all: printing one points
  // at the short quiz, whose export does print.
  { id: 'edit-exam-questions', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howEditExamQuestions' },
  { id: 'close-exam', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howCloseExam' },
  { id: 'edit-mark', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howEditMark' },
  { id: 'release-results', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howReleaseResults' },
  // Not the quiz tool as the button: a tool place answers a print question with
  // the generic export steps (see `answerAppHelp`).
  { id: 'print-exam', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howPrintExam' },
  { id: 'print-student-copy', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howPrintStudentCopy' },
  { id: 'homework-due-date', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howHomeworkDueDate' },
  { id: 'homework-done', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howHomeworkDone' },
  { id: 'message-one', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howMessageOne' },
  // The sixth pass (2026-10-18). Support groups are found by name too.
  { id: 'rename-class', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howRenameClass' },
  { id: 'remove-student', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howRemoveStudent' },
  { id: 'edit-student', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howEditStudent' },
  // The thirty-third live pass: questions about the app itself, not a screen of it.
  { id: 'about-curriculum', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howAboutCurriculum' },
  { id: 'about-who-for', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howAboutWhoFor' },
  { id: 'about-maker', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howAboutMaker' },
  { id: 'allowance-renew', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howAllowanceRenew' },
  { id: 'student-solutions', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howStudentSolutions' },
  { id: 'try-no-account', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howTryNoAccount' },
  // The thirty-fourth live pass: more questions about the app itself.
  { id: 'jordan-only', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howJordanOnly' },
  { id: 'exam-cheat', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamCheat' },
  { id: 'exam-schedule', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamSchedule' },
  { id: 'student-password', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howStudentPassword' },
  { id: 'class-size', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howClassSize' },
  { id: 'one-teacher-class', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howOneTeacherClass' },
  { id: 'student-app', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howStudentApp' },
  { id: 'student-message', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howStudentMessage' },
  { id: 'account-types', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howAccountTypes' },
  { id: 'ai-accuracy', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howAiAccuracy' },
  { id: 'grade-coverage', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howGradeCoverage' },
  { id: 'parent-exam', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howParentExam' },
  { id: 'message-delete', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howMessageDelete' },
  { id: 'timetable-week', route: '/schedule', labelKey: 'myWeeklySchedule', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howTimetableWeek' },
  { id: 'live-game-end', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howLiveGameEnd' },
  { id: 'class-count', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howClassCount' },
  { id: 'class-order', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howClassOrder' },
  { id: 'rename-file', route: '/workspace', labelKey: 'myWorkspace', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howRenameFile' },
  { id: 'delete-exam', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howDeleteExam' },
  { id: 'app-version', route: '/settings', labelKey: 'settings', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howAppVersion' },
  { id: 'exam-rename', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howRenameExam' },
  { id: 'exam-add-typed', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamAddTyped' },
  { id: 'who-joined', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howWhoJoined' },
  { id: 'media-link', route: '/ai-tools/slides', labelKey: 'toolSlidesTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsBeforeClass'], isTool: false, keywords: [], howKey: 'howMediaLink' },
  { id: 'exam-no-back', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamNoBack' },
  { id: 'voice-note', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howVoiceNote' },
  { id: 'move-student', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howMoveStudent' },
  { id: 'link-parent', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howLinkParent' },
  { id: 'reissue-login', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howReissueLoginCode' },
  { id: 'student-sign-in', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howStudentSignIn' },
  {
    id: 'support-groups', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false,
    keywords: ['مجموعات الدعم', 'مجموعه دعم', 'مجموعه الدعم', 'support groups', 'support group'],
    howKey: 'howSupportGroups',
  },
  { id: 'broadcast', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howBroadcast' },
  { id: 'read-messages', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howReadMessages' },
  { id: 'create-exam', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howCreateExam' },
  { id: 'delete-saved', route: '/workspace', labelKey: 'myWorkspace', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howDeleteSaved' },
  { id: 'edit-worksheet', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howEditWorksheet' },
  { id: 'ministry-plan', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howMinistryPlan' },
  // The seventh pass (2026-10-18).
  { id: 'plan-lessons', route: '/teaching-plans', labelKey: 'myTeachingPlans', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howPlanLessons' },
  { id: 'timetable', route: '/schedule', labelKey: 'myWeeklySchedule', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howTimetable' },
  { id: 'student-record', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howStudentRecord' },
  { id: 'student-note', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howStudentNote' },
  { id: 'share-material', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howShareMaterial' },
  { id: 'save-slides', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howSaveSlides' },
  { id: 'present', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howPresent' },
  { id: 'share-game', route: '/play', labelKey: 'toolGamesTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howShareGame' },
  { id: 'chat-history', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howChatHistory' },
  { id: 'library-to-class', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howLibraryToClass' },
  // The eighth live pass (2026-10-19). Each was a feature (or a feature the app
  // lacks) that went to the model, which invented a menu or refused.
  { id: 'parent-message', route: '/ai-tools/parent-message', labelKey: 'toolParentMsgTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howParentMessage' },
  { id: 'join-class', route: '/profile', labelKey: 'tabProfile', pathKeys: [], isTool: false, keywords: [], howKey: 'howJoinClass' },
  { id: 'import-students', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howImportStudents' },
  { id: 'attendance', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howAttendance' },
  { id: 'offline', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howOffline' },
  { id: 'question-bank', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howQuestionBank' },
  { id: 'exam-reminder', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamReminder' },
  // The tenth live pass (2026-10-20). The lab, the math corner and the Quran corner
  // are tiles on the Library tab, found by anchored rules only: «chemistry lab» alone
  // is also a lab report, and «القرآن» a lesson.
  { id: 'lab', route: '/curriculum/lab', labelKey: 'labEntryTitle', pathKeys: ['resourcesTitle'], isTool: false, keywords: [] },
  { id: 'math-corner', route: '/curriculum/math', labelKey: 'mathEntryTitle', pathKeys: ['resourcesTitle'], isTool: false, keywords: [] },
  { id: 'quran-corner', route: '/curriculum/quran', labelKey: 'quranTitle', pathKeys: ['resourcesTitle'], isTool: false, keywords: [] },
  { id: 'whiteboard', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howWhiteboard' },
  { id: 'parent-group', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howParentGroup' },
  { id: 'open-class', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howOpenClass' },
  { id: 'school-tab', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howSchoolTab' },
  { id: 'backup', route: '/workspace', labelKey: 'myWorkspace', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howBackup' },
  { id: 'privacy', route: '/legal/privacy', labelKey: 'privacyPolicy', pathKeys: ['tabProfile', 'settings'], isTool: false, keywords: ['سياسه الخصوصيه', 'privacy policy'], howKey: 'howPrivacy' },
  { id: 'update-app', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howUpdateApp' },
  { id: 'lesson-progress', route: '/teaching-plans', labelKey: 'myTeachingPlans', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howLessonProgress' },
  { id: 'library-videos', route: '/curriculum', labelKey: 'resourcesTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howLibraryVideos' },
  { id: 'search-lesson', route: '/curriculum', labelKey: 'resourcesTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howSearchLesson' },
  // The eleventh live pass (2026-10-20): exams and classes. Where the app has no such
  // thing the answer says so, with what it does have.
  { id: 'exam-ranking', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamRanking' },
  { id: 'exam-analysis', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamAnalysis' },
  { id: 'exam-time', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamTime' },
  { id: 'exam-shuffle', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamShuffle' },
  { id: 'question-marks', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howQuestionMarks' },
  { id: 'archived-classes', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howArchivedClasses' },
  { id: 'class-grade', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howClassGrade' },
  // The twelfth live pass (2026-10-21): slides, worksheets, verification, the books.
  { id: 'slide-edit', route: '/ai-tools/slides', labelKey: 'toolSlidesTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsBeforeClass'], isTool: false, keywords: [], howKey: 'howSlideEdit' },
  { id: 'slide-add-reorder', route: '/ai-tools/slides', labelKey: 'toolSlidesTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsBeforeClass'], isTool: false, keywords: [], howKey: 'howSlideAddReorder' },
  { id: 'slide-notes', route: '/ai-tools/slides', labelKey: 'toolSlidesTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsBeforeClass'], isTool: false, keywords: [], howKey: 'howSlideNotes' },
  { id: 'edit-plan', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'faqA5' },
  { id: 'worksheet-answers', route: '/ai-tools/worksheet', labelKey: 'toolWorksheetTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howWorksheetAnswers' },
  { id: 'worksheet-header', route: '/ai-tools/worksheet', labelKey: 'toolWorksheetTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howWorksheetHeader' },
  { id: 'difficulty', route: '/ai-tools/quiz', labelKey: 'toolQuizTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howDifficulty' },
  { id: 'verified-meaning', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howVerified' },
  { id: 'remedial-worksheet', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howRemedial' },
  { id: 'book-download', route: '/curriculum', labelKey: 'resourcesTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howBookDownload' },
  // The thirteenth live pass (2026-10-21). Each was answered by the model: a refusal
  // («خارج مجال عملي») or generic advice, for something the app does or plainly lacks.
  { id: 'change-photo', route: '/profile', labelKey: 'tabProfile', pathKeys: [], isTool: false, keywords: [], howKey: 'howChangePhoto' },
  { id: 'change-phone', route: '/profile', labelKey: 'tabProfile', pathKeys: [], isTool: false, keywords: [], howKey: 'howChangePhone' },
  { id: 'homework-grade', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howHomeworkGrade' },
  { id: 'exam-qr', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamQr' },
  { id: 'exam-parents', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamParents' },
  { id: 'quiz-vs-evaluation', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howQuizVsEvaluation' },
  { id: 'duplicate-class', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howDuplicateClass' },
  { id: 'games-list', route: '/play', labelKey: 'toolGamesTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howGamesList' },
  { id: 'english-corner', route: '/curriculum/english', labelKey: 'hubTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass', 'toolGamesTitle'], isTool: false, keywords: [], howKey: 'howEnglishCorner' },
  // The fourteenth live pass (2026-10-22).
  { id: 'login-code-lost', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howLoginCodeLost' },
  { id: 'family-view', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howFamilyView' },
  { id: 'parent-link', route: '/profile', labelKey: 'tabProfile', pathKeys: [], isTool: false, keywords: [], howKey: 'howParentLink' },
  { id: 'plan-options', route: '/ai-tools/lesson-plan', labelKey: 'toolLessonPlanTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsBeforeClass'], isTool: false, keywords: [], howKey: 'howPlanOptions' },
  { id: 'plan-language', route: '/settings', labelKey: 'settings', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howPlanLanguage' },
  { id: 'email-material', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howEmailMaterial' },
  { id: 'timetable-remove', route: '/schedule', labelKey: 'myWeeklySchedule', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howTimetableRemove' },
  { id: 'change-email', route: '/profile', labelKey: 'tabProfile', pathKeys: [], isTool: false, keywords: [], howKey: 'howChangeEmail' },
  { id: 'verify-email', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howVerifyEmail' },
  // The fifteenth live pass (2026-10-22).
  { id: 'chat-voice', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howChatVoice' },
  { id: 'font-size', route: '/settings', labelKey: 'settings', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howFontSize' },
  { id: 'ai-usage', route: '/settings', labelKey: 'settings', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howAiUsage' },
  { id: 'homework-edit', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howHomeworkEdit' },
  { id: 'homework-one', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howHomeworkOne' },
  { id: 'class-average', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howClassAverage' },
  { id: 'remedial-plan', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: ['خطه علاج', 'خطه علاجيه', 'علاج', 'ضعف الصف', 'remedial plan'], howKey: 'howRemedialPlan' },
  { id: 'idea-replies', route: '/my-suggestions', labelKey: 'ideaRepliesTitle', pathKeys: ['tabProfile', 'suggestFeature'], isTool: false, keywords: ['اقتراحاتي', 'رد على اقتراح', 'ردود الاقتراحات', 'my suggestions'], howKey: 'howIdeaReplies' },
  { id: 'exam-retake', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamRetake' },
  { id: 'open-grading', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howOpenGrading' },
  { id: 'plan-edit', route: '/teaching-plans', labelKey: 'myTeachingPlans', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howEditTeachingPlan' },
  { id: 'google-sign-in', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howGoogleSignIn' },
  { id: 'languages', route: '/settings', labelKey: 'settings', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howLanguages' },
  // The sixteenth live pass (2026-10-22).
  { id: 'today-screen', route: '/(tabs)', labelKey: 'tabCreate', pathKeys: [], isTool: false, keywords: [], howKey: 'howTodayScreen' },
  { id: 'lesson-prep', route: '/(tabs)', labelKey: 'tabCreate', pathKeys: [], isTool: false, keywords: [], howKey: 'howLessonPrep' },
  { id: 'lesson-games', route: '/curriculum', labelKey: 'resourcesTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howLessonGames' },
  { id: 'pin-lesson', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'faqA2' },
  { id: 'unpin-lesson', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howUnpinLesson' },
  { id: 'files-find', route: '/workspace', labelKey: 'myWorkspace', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howFilesFind' },
  { id: 'files-restore', route: '/workspace', labelKey: 'myWorkspace', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howFilesRestore' },
  { id: 'files-to-class', route: '/workspace', labelKey: 'myWorkspace', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howFilesToClass' },
  { id: 'student-work', route: '/classes', labelKey: 'myClasses', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howStudentWork' },
  { id: 'mastery-gate', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howMasteryGate' },
  { id: 'exam-date-who', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howExamDateWho' },
  { id: 'school-add', route: '/schedule', labelKey: 'myWeeklySchedule', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howAddSchool' },
  // The seventeenth live pass (2026-10-22).
  { id: 'switch-account', route: '/settings', labelKey: 'settings', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'howSwitchAccount' },
  { id: 'logout-all', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howLogoutAll' },
  { id: 'intro-replay', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howIntroReplay' },
  { id: 'mark-all-read', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howMarkAllRead' },
  { id: 'mute-chat', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howMuteChat' },
  { id: 'read-receipts', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howReadReceipts' },
  { id: 'search-messages', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howSearchMessages' },
  { id: 'send-file-message', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false, keywords: [], howKey: 'howSendFileMessage' },
  { id: 'eval-setup', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howEvalSetup' },
  { id: 'eval-pass-mark', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howEvalPassMark' },
  { id: 'eval-figures', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howEvalFigures' },
  { id: 'lab-about', route: '/curriculum/lab', labelKey: 'labEntryTitle', pathKeys: ['resourcesTitle'], isTool: false, keywords: [], howKey: 'howLabAbout' },
  { id: 'quran-about', route: '/curriculum/quran', labelKey: 'quranTitle', pathKeys: ['resourcesTitle'], isTool: false, keywords: [], howKey: 'howQuranAbout' },
  { id: 'math-tools', route: '/curriculum/math', labelKey: 'mathEntryTitle', pathKeys: ['resourcesTitle'], isTool: false, keywords: [], howKey: 'howMathTools' },
  { id: 'terms', route: '/legal/terms', labelKey: 'termsOfService', pathKeys: ['tabProfile', 'settings'], isTool: false, keywords: ['شروط الخدمه', 'شروط الاستخدام', 'terms of service', 'terms of use'], howKey: 'howTerms' },
  { id: 'subject-average', route: '/evaluations', labelKey: 'evaluations', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howSubjectAverage' },
  { id: 'live-game-start', route: '/ai-tools/classroom', labelKey: 'toolClassroomTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howLiveGameStart' },
  { id: 'live-game-join', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howLiveGameJoin' },
  { id: 'live-game-limit', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howLiveGameLimit' },
  { id: 'live-game-results', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false, keywords: [], howKey: 'howLiveGameResults' },
  { id: 'classroom-about', route: '/ai-tools/classroom', labelKey: 'toolClassroomTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howClassroomAbout' },
  { id: 'interactive-deck', route: '/ai-tools/slides', labelKey: 'toolSlidesTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsBeforeClass'], isTool: false, keywords: [], howKey: 'howInteractiveDeck' },
  { id: 'slides-own-text', route: '/ai-tools/slides', labelKey: 'toolSlidesTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsBeforeClass'], isTool: false, keywords: [], howKey: 'howSlidesOwnText' },
  { id: 'slide-theme', route: '/ai-tools/slides', labelKey: 'toolSlidesTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsBeforeClass'], isTool: false, keywords: [], howKey: 'howSlideTheme' },
  { id: 'activity-types', route: '/ai-tools/activity', labelKey: 'toolActivityTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howActivityTypes' },
  { id: 'activity-group-size', route: '/ai-tools/activity', labelKey: 'toolActivityTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howActivityGroupSize' },
  { id: 'quiz-types', route: '/ai-tools/quiz', labelKey: 'toolQuizTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsAfterClass'], isTool: false, keywords: [], howKey: 'howQuizTypes' },
  { id: 'worksheet-levels', route: '/ai-tools/worksheet', labelKey: 'toolWorksheetTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howWorksheetLevels' },
  { id: 'worksheet-example', route: '/ai-tools/worksheet', labelKey: 'toolWorksheetTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howWorksheetExample' },
  { id: 'worksheet-count', route: '/ai-tools/worksheet', labelKey: 'toolWorksheetTitle', pathKeys: ['tabCreate', 'tabTools', 'toolsDuringClass'], isTool: false, keywords: [], howKey: 'howWorksheetCount' },
  {
    // The bottom tab: its route file is still «curriculum» (see `app/(tabs)/_layout.tsx`).
    id: 'library', route: '/curriculum', labelKey: 'resourcesTitle', pathKeys: [], isTool: false,
    keywords: ['المكتبه', 'مكتبه', 'مكتبتي', 'library', 'resource library'],
  },
  { id: 'language', route: '/settings', labelKey: 'settings', pathKeys: ['tabProfile'], isTool: false, keywords: [], howKey: 'faqA16' },
  {
    id: 'subjects', route: '/setup-subjects', routeParams: { mode: 'edit' }, labelKey: 'mySubjects', pathKeys: ['tabProfile'], isTool: false,
    // No bare «grade» / «صف»: they sit inside every «grade 10 quiz» and «للصف العاشر».
    keywords: ['الصفوف', 'صفوفي', 'مواد ادرسها', 'المواد التي ادرسها', 'اضافه صف', 'اضيف صف', 'صف جديد', 'add grade', 'add a grade', 'new grade', 'another grade', 'add subject', 'add a subject', 'another subject', 'subjects i teach', 'اضافه ماده', 'اضيف ماده'],
    howKey: 'howAddGrade',
  },
  // The FAQ's own answers, reachable from the chat. They have no screen of
  // their own, so the button opens the FAQ.
  {
    id: 'start-class', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false,
    keywords: ['ابدا الحصه', 'بدء الحصه', 'شاشه العرض', 'start class', 'start the class', 'projector'],
    howKey: 'faqA7',
  },
  {
    id: 'change-lesson', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false,
    keywords: ['تغيير الدرس', 'تغير الدرس', 'اغير الدرس', 'change lesson', 'change the lesson', 'switch lesson'],
    howKey: 'faqA2',
  },
  {
    id: 'export', route: '/faq', labelKey: 'faqTitle', pathKeys: [], isTool: false,
    keywords: ['تصدير', 'اصدر', 'pdf', 'export'],
    howKey: 'faqA4',
  },
  {
    id: 'teaching-plans', route: '/teaching-plans', labelKey: 'myTeachingPlans', pathKeys: ['tabProfile'], isTool: false,
    keywords: ['خطط التدريس', 'خطه فصليه', 'الخطه الفصليه', 'خطه تدريس', 'teaching plan', 'term plan', 'pacing'],
    howKey: 'howTeachingPlan',
  },
  {
    id: 'schedule', route: '/schedule', labelKey: 'myWeeklySchedule', pathKeys: ['tabProfile'], isTool: false,
    keywords: ['جدول', 'الجدول', 'جدول الحصص', 'schedule', 'timetable'],
    howKey: 'howTimetable',
  },
  {
    id: 'calendar', route: '/calendar', labelKey: 'myCalendar', pathKeys: ['tabProfile'], isTool: false,
    keywords: ['تقويم', 'التقويم', 'calendar'],
    howKey: 'howCalendar',
  },
  {
    id: 'workspace', route: '/workspace', labelKey: 'myWorkspace', pathKeys: ['tabProfile'], isTool: false,
    keywords: ['محفوظ', 'المحفوظه', 'المحفوظات', 'موادي', 'ملفاتي', 'مساحه العمل', 'saved', 'workspace', 'my materials', 'saved materials', 'saved material', 'مواد محفوظه', 'ملفات محفوظه'],
  },
  {
    id: 'settings', route: '/settings', labelKey: 'settings', pathKeys: ['tabProfile'], isTool: false,
    keywords: ['اعدادات', 'الاعدادات', 'اللغه', 'settings', 'language'],
  },
  {
    id: 'faq', route: '/faq', labelKey: 'faqTitle', pathKeys: ['tabProfile'], isTool: false,
    keywords: ['مساعده', 'الاسئله الشائعه', 'اسئله شائعه', 'help', 'faq'],
  },
  {
    id: 'profile', route: '/profile', labelKey: 'tabProfile', pathKeys: [], isTool: false,
    // No bare «الحساب»: it is also arithmetic («كيف أحذف الحساب من المعادلة»).
    keywords: ['حسابي', 'الملف الشخصي', 'account', 'profile'],
  },
  {
    id: 'curriculum', route: '/curriculum/browse', labelKey: 'tabCurriculum', pathKeys: ['resourcesTitle'], isTool: false,
    keywords: ['المنهاج', 'المنهج', 'الكتب', 'الكتاب المدرسي', 'الدروس', 'curriculum', 'textbook', 'books'],
  },
  {
    id: 'notifications', route: '/notifications', labelKey: 'tabAlerts', pathKeys: [], isTool: false,
    keywords: ['رسائل', 'الرسائل', 'تنبيهات', 'اشعارات', 'الاشعارات', 'اولياء الامور', 'messages', 'notifications', 'inbox'],
  },
  {
    id: 'tools', route: '/ai-tools', labelKey: 'tabTools', pathKeys: ['tabCreate'], isTool: false,
    keywords: ['الادوات', 'ادوات', 'tools'],
  },
];

function toolPlaces(): AppPlace[] {
  const out: AppPlace[] = [];
  for (const section of WORKFLOW) {
    for (const tool of section.tools) {
      if (!tool.route) continue;
      out.push({
        id: `tool:${tool.id}`,
        route: tool.route,
        routeParams: tool.routeParams,
        labelKey: tool.titleKey,
        pathKeys: ['tabCreate', 'tabTools', section.titleKey],
        isTool: true,
        keywords: [...(ID_IS_A_WORD.has(tool.id) ? [] : [tool.id]), ...(TOOL_KEYWORDS[tool.id] ?? [])],
        howKey: TOOL_HOW[tool.id],
      });
    }
  }
  return out;
}

/**
 * Normalised, punctuation-free, and with «ال» dropped from every word, on both
 * sides of the match — so «ورقة العمل» finds «ورقه عمل» and «الاختبار القصير»
 * finds «اختبار قصير» without listing each article-bearing spelling.
 */
function matchForm(s: string): string {
  return foldColloquial(normalize(foldAccusative(s.replace(/[؟?!.,،]/g, ' ')))).replace(/(^|\s)ال(?=\S{2,})/g, '$1');
}

/**
 * Jordanian speech puts «ب» in front of the present tense: «شلون بضيف طالب؟»,
 * «كيف بسكر الامتحان؟», «وين بقترح ميزة؟». Every rule here is written for the
 * written «أضيف / أسكّر / أقترح», so a 30-question colloquial pass on
 * app.iqrra.com (2026-10-25) got a correct answer to 8 and a wrong one to 4
 * («كيف بسكر الامتحان» answered with how to BUILD an exam). Only the verb
 * stems listed, and only straight after a question word, lose the «ب» —
 * «كيف بنى» and «كيف بعد» keep theirs. Runs on `normalize()`d text.
 * «شو يعني X» is «ما هو X».
 */
const COLLOQUIAL_ASK = '(كيف|كيفيه|شلون|ازاي|وين|اين|فين)';
/**
 * Greetings and run-ups in front of the question: «لو سمحت كيف أضيف واجب», «ممكن تشرح
 * كيف أرسل واجب», «عندي مشكلة كيف أغلق الامتحان». Left in, the anchored rules saw no
 * question and the chat asked «أيّ مادة تقصد؟» (found on app.iqrra.com, 2026-10-25).
 * Only dropped when a question word follows.
 */
const COLLOQUIAL_OPENER_RE = new RegExp(
  '^(?:(?:مرحبا|اهلا|اهلين|هلا|سلام|السلام عليكم|صباح الخير|مساء الخير|لو سمحت|اذا سمحت|من فضلك|عفوا|تحيه طيبه|يعطيك العافيه|الله يعطيك العافيه|ممكن تشرح(?: لي)?|ممكن توضح(?: لي)?|ممكن تساعدني|عندي مشكله|عندي سوال|عندي سؤال|عندي استفسار|بدي اسال|اريد ان اسال)\\s+)+(?=(?:كيف|شلون|ازاي|وين|اين|فين|هل|ما|شو|ايش|وش|بدي|اريد|ممكن)\\s)',
);
/** «شو الطريقة لحفظ الشرائح» / «وش طريقة تغيير كلمة المرور» / «ما هي طريقة نشر النتائج». */
const COLLOQUIAL_WAY_RE = /^(?:شو|وش|ايش|ما هي|ما هو|ما)\s+(?:هي\s+)?(?:ال)?(?:طريقه|خطوات)\s+/;
const COLLOQUIAL_WAY_NOUN_RE = /^طريقه\s+[لب](?=(حفظ|حذف|نشر|تغيير|ارسال|اضافه|تصدير|طباعه|انشاء|تسجيل|اغلاق|فتح|استعاده|تعديل|ربط|تحميل|تنزيل|رفع)\s)/;
const COLLOQUIAL_STEMS =
  'ضيف|حذف|نزل|سجل|عمل|صحح|سكر|لغي|نشر|عرف|فتح|غير|قترح|شوف|لاقي|لقي|طبع|حفظ|صدر|جهز|حضر|رتب|وزع|مسح|بدل|عدل|فرز|خلط|كتم|شغل|خلي|عين|حدد|حمل|رفع|دور|وصل|جيب|ضبط|ظبط|فعل|وقف|نسخ|اضغط';
const COLLOQUIAL_ALIF_STEMS =
  'ارسل|ابعت|اشارك|اطلع|استخدم|استعمل|اشغل|ارفع|احمل|انهي|اوقف|اضيف|احذف|اعمل|اسجل|اصحح|افتح|اغير|اعرف|الغي|احفظ|اطبع|انزل|اسكر|اقترح|اشوف|انشر|ابحث';
const COLLOQUIAL_RE = new RegExp(`(^|\\s)${COLLOQUIAL_ASK}\\s+ب(${COLLOQUIAL_STEMS})(?=\\s|$)`, 'g');
const COLLOQUIAL_ALIF_RE = new RegExp(`(^|\\s)${COLLOQUIAL_ASK}\\s+ب(${COLLOQUIAL_ALIF_STEMS})(?=\\s|$)`, 'g');
function foldColloquial(s: string): string {
  return s
    .replace(COLLOQUIAL_OPENER_RE, '')
    .replace(COLLOQUIAL_WAY_RE, 'طريقه ')
    .replace(COLLOQUIAL_WAY_NOUN_RE, 'طريقه ')
    .replace(/(^|\s)(كيف|شلون|ازاي)\s+(?:اقدر|بقدر|استطيع|يمكنني|ممكن)\s+/g, '$1$2 ')
    .replace(/^(?:هل\s+)?(?:بقدر|اقدر|استطيع|يمكنني)\s+/, 'كيف ')
    .replace(/^(.{6,}?)\s+(شلون|كيف|ازاي)$/, '$2 $1')
    .replace(/(^|\s)(كيف|شلون|ازاي)\s+بدي\s+/g, '$1$2 ')
    .replace(COLLOQUIAL_RE, '$1$2 ا$3')
    .replace(COLLOQUIAL_ALIF_RE, '$1$2 $3')
    .replace(/(^|\s)شو\s+(?:يعني|معني)\s+/g, '$1ما هو ');
}

/**
 * «كيف أضيف صفاً جديداً؟» is «كيف أضيف صف جديد» in its correct written form, and
 * came back as «أيّ مادة تقصد؟» (found on app.iqrra.com, 2026-10-16): `normalize`
 * drops the tanween but not the alif it sits on, so «صفا جديدا» matched nothing.
 * The marked ending (اً or ًا) is dropped from any word. Typed without the mark it
 * is only dropped from the words a grade is added with — «صفا», «جديدا» and the
 * ordinals — since an alif ending is otherwise part of the word.
 */
function foldAccusative(s: string): string {
  return s
    .replace(/(\S)(?:اً|ًا)(?=\s|$)/g, '$1')
    .replace(/(^|\s)((?:ال)?(?:صف|جديد|اضافي|إضافي|ثاني|ثالث|رابع|خامس|سادس|سابع|ثامن|تاسع|عاشر))ا(?=\s|$)/g, '$1$2');
}

export const APP_PLACES: AppPlace[] = [
  ...toolPlaces(),
  ...SCREENS,
].map(p => ({ ...p, keywords: p.keywords.map(matchForm) }));

const WHERE_PATTERN =
  /(^|\s)(وين|وينه|وينها|اين|فين|من وين)(\s|$)|كيف\s*(ا|ن)?(لاقي|لقي|جد|وصل|فتح|روح)|where\s+(?:is|are|can|do|to|(?:i|we)\s+(?:can|could|should|do|would)|should\s+(?:i|we))\b|how\s+(do|can)\s+i\s+(find|open|get\s+to|reach|access)/i;

/**
 * "How do I add / export / start…" — written against `normalize()` output (hamza
 * folded, ة → ه), so «أضيف» is «اضيف». Like WHERE_PATTERN it claims nothing alone:
 * «كيف أجمع الكسور» and «how to add fractions» name no place and stay teaching.
 *
 * «can I add …», «is there a way to add …» and «ممكن اضيف …» are the yes/no
 * forms of the same question, so only the first person and only the verbs that
 * act on the account («create» and «make» are left out, and so is «انشئ», which
 * reads the same as the imperative: «can we create a quiz on fractions» and
 * «ممكن انشئ اختبار» ask the assistant to make one).
 */
const HOW_ACCOUNT =
  /(كيفيه|كيف|اشلون|شلون|ازاي|طريقه|خطوات)\s*(يمكنني\s*|ممكن\s*)?((ا|ن)?(ضيف|ضف|ضافه|نشي|نشئ|نشاء|عمل|غير|عدل|حذف|صدر|طبع|حفظ|بدا|شارك|ربط|دعو|ستخدم|فعل|شغل|ري(?=\s)|شوف(?=\s))|تغيير|تعديل|تصدير|طباعه|تفعيل|تشغيل|بدء)|\bhow\s+(?:(?:do|can|should)\s+(?:i|we)\s+)?(?:to\s+)?(?:add|create|make|change|edit|delete|remove|export|print|save|share|start|use|link|invite|enable|turn\s+on|switch\s+to)\b|\bcan\s+i\s+(?:add|change|edit|delete|remove|export|print|save|share|link|invite)\b|\b(?:is\s+there\s+(?:a|any|some)\s+way|is\s+it\s+possible|any\s+way)\s+to\s+(?:add|change|edit|delete|remove|export|save|share|link|invite)\b|(?:^|\s)(?:هل\s+)?(?:يمكنني|يمكن|اقدر|استطيع|ممكن)\s+(?:ان\s+)?(?:اضيف|اضافه|اغير|اعدل|احذف|اصدر|احفظ|اشارك|اربط|ادعو)(?:\s|$)/i;

/**
 * «how to generate worksheet», «كيف أجهّز ورقة عمل» — how a material is made.
 * These verbs said nothing to the pattern above, so the question fell through
 * to the generator: it made a worksheet titled «how» (found on app.iqrra.com,
 * 2026-10-17). They count only right before a material's name, because «how
 * do I prepare students for the exam» and «كيف أحضّر طلابي» are teaching
 * questions that happen to name a place.
 */
const HOW_MAKE =
  /\bhow\s+(?:(?:do|can|could|should)\s+(?:i|we)\s+)?(?:to\s+)?(?:generate|prepare|build|write|design|produce|get)\s+(?:(?:a|an|the|my|some|new)\s+)?(?:worksheets?|quiz(?:zes)?|(?:lesson\s+)?plans?|activit(?:y|ies)|homework|exams?|tests?|slides|presentations?)\b|(كيفيه|كيف|اشلون|شلون|ازاي|طريقه|خطوات)\s*(يمكنني\s*|ممكن\s*)?(ا|ن)?(جهز|حضر|سوي|ولد|كتب)\s+(ال)?(ورقه|اوراق|خطه|اختبار|امتحان|نشاط|واجب|عرض)/i;

const HOW_PATTERN = new RegExp(`${HOW_ACCOUNT.source}|${HOW_MAKE.source}`, 'i');

/**
 * A plain statement that adds to the account's own lists: «add more classes to
 * my account», «i want to add another class», «بدي اضيف شعبة». It names no
 * where/how word, so unlike the patterns above it is trusted alone, which is why
 * it is this narrow: classes, and grades or subjects, only with a determiner
 * that makes the object a new one («add a grade» alone could be a mark), and
 * only when the object ends the message (bar «to my account» and «please»).
 * «add a class of compounds to the table» and «add a class activity on
 * fractions» fail the anchor and stay teaching. Written against `normalize()`
 * output, as the patterns above are.
 */
const EN_INTENT = String.raw`(?:(?:please|pls|plz)\s+)?(?:(?:i|we)\s+(?:want|need|wanna)\s+to|(?:i|we)(?:'d|\s+would)\s+like\s+to|let\s+me|help\s+me(?:\s+to)?)\s+`;
const EN_LEAD = String.raw`^(?:(?:please|pls|plz)\s+)?(?:(?:(?:i|we)\s+(?:want|need|wanna)\s+to|(?:i|we)(?:'d|\s+would)\s+like\s+to|let\s+me|help\s+me(?:\s+to)?)\s+)?`;
/** What may follow the object: a grade, a name or a count for the new class, then «to my account», then «please». */
const EN_QUAL = String.raw`(?:\s+(?:for|in)\s+(?:my\s+)?(?:grade|class|section|year)\s+\d{1,2}[a-z]?|\s+(?:called|named)\s+[a-z0-9]+(?:\s+[a-z0-9]+)?|\s+with\s+\d{1,3}\s+students)?`;
const EN_TAIL = EN_QUAL + String.raw`(?:\s+(?:to|in|into|on)\s+(?:my|the)\s+(?:account|profile|app|list))?(?:\s+(?:please|pls|plz|too|now|here|as\s+well))*$`;
const EN_ADD_TO_ACCOUNT = new RegExp(
  `${EN_LEAD}(?:add|register|set\\s*up)\\s+(?:` +
    String.raw`(?:(?:an?|another|one\s+more|more|new|extra|my|some)\s+)*class(?:es)?(?:\s+\d{1,2}[a-z]?)?` +
    String.raw`|(?:another|more|new|extra|one\s+more)\s+(?:grades?|subjects?)` +
    String.raw`|grades?\s+\d{1,2}` +
  `)${EN_TAIL}`,
);
/**
 * A bare «grade» or «subject» is ambiguous («add a grade» may be a mark), so it
 * needs first-person intent, or «to my account / profile», to be an account add.
 */
const EN_ADD_BARE_GRADE = new RegExp(
  `^${EN_INTENT}(?:add|register|set\\s*up)\\s+(?:(?:an?|another|more|new)\\s+)?(?:grades?|subjects?)${EN_TAIL}`,
);
const EN_ADD_GRADE_TO_MY = new RegExp(
  String.raw`^(?:(?:please|pls|plz)\s+)?add\s+(?:(?:an?|another|more|new)\s+)?(?:grades?|subjects?)\s+(?:to|in|into)\s+my\s+(?:account|profile|list|teaching|grades|subjects|classes)(?:\s+(?:please|pls|plz|too|now))*$`,
);
const AR_QUAL = String.raw`(?:جديده|جديد|اخري|اخر|اضافيه|اضافي|ثاني|ثانيه|ثالث|رابع|خامس|سادس|سابع|ثامن|تاسع|عاشر|\d{1,2})`;
const AR_TAIL =
  String.raw`(?:\s+(?:للصف|لصف|في\s+الصف)\s+\S+)?(?:\s+(?:باسم|اسمها|اسمه)\s+\S+(?:\s+\S+)?)?` +
  String.raw`(?:\s+(?:لي|من\s+فضلك|لو\s+سمحت|الي\s+حسابي|الي\s+التطبيق|في\s+حسابي|في\s+التطبيق))*$`;
const AR_ADD_VERB = String.raw`(?:اضيف|اضافه|اضف|اسجل|تسجيل|سجل)\s+`;
const AR_ADD_TO_ACCOUNT = new RegExp(
  `^(?:${AR_INTENT})?${AR_ADD_VERB}` +
    String.raw`(?:(?:شعبه|شعب)(?:\s+${AR_QUAL})*|(?:صف|صفوف)(?:\s+${AR_QUAL})+)` +
    AR_TAIL,
);
/** «صف» and «مادة» bare are ambiguous too («اضف صفا» is a row): first-person intent required. */
const AR_ADD_BARE_GRADE = new RegExp(
  `^${AR_INTENT}${AR_ADD_VERB}(?:صف|صفوف|ماده|مواد)(?:\\s+${AR_QUAL})*${AR_TAIL}`,
);
/**
 * «i want to change the grade», «اريد ان اغير الصف» and «i need to add lesson»
 * say what the teacher wants without naming the screen that does it: the grades
 * they teach live under «المواد التي أُدرّسها», and a lesson is picked from the bar
 * above the chat, not added. Each maps to the place that answers it. As with the
 * bare «add a grade» they need first-person intent and must end the message —
 * «change the grade of the quiz», «i want to add a lesson plan» and «اريد اضافة
 * درس عن الكسور» stay teaching — and «grade» here can still mean a mark, a guess
 * kept for the same reason as the bare add.
 */
const STATEMENT_PLACES: { re: RegExp; id: string }[] = [
  {
    id: 'subjects',
    re: new RegExp(
      `^${EN_INTENT}(?:change|switch|edit|update|swap)\\s+(?:(?:my|the)\\s+)?(?:grades?|year)(?:\\s+(?:please|pls|plz|now|here))*$`,
    ),
  },
  {
    id: 'subjects',
    re: new RegExp(
      `^${AR_INTENT}(?:اغير|تغيير|اعدل|تعديل|ابدل|تبديل)\\s+(?:ال)?(?:صف|صفي|صفوف|صفوفي)(?:\\s+(?:لي|من\\s+فضلك|لو\\s+سمحت|هنا|الان))*$`,
    ),
  },
  {
    id: 'change-lesson',
    re: new RegExp(
      `^${EN_INTENT}(?:add|pick|choose|select)\\s+(?:(?:an?|another|one\\s+more|new|a\\s+new|the)\\s+)?lessons?(?:\\s+(?:please|pls|plz|now|here))*$`,
    ),
  },
  {
    id: 'change-lesson',
    re: new RegExp(
      `^${AR_INTENT}(?:اضيف|اضافه|اضف|اختار|اختيار|اخير)\\s+(?:ال)?درس(?:\\s+(?:جديد|اخر|ثاني))?(?:\\s+(?:لي|من\\s+فضلك|لو\\s+سمحت|هنا|الان))*$`,
    ),
  },
];
/**
 * «كيف أضيف طالباً جديداً؟», «how do i add a student», «بدي اضيف طلاب للشعبة».
 * Found on app.iqrra.com (2026-10-17): with live AI on, the first went to the
 * model, which said it was a question about the app and gave no steps — no
 * keyword names a student being added, and the bare «students» keyword alone
 * claims nothing. The how-word or intent is optional, but the student must end
 * the message, bar a new / another, and «to my class / الى الشعبة»: «كيف أضيف
 * طالباً إلى مجموعة النقاش» and «add a student to the group work» stay teaching.
 * Written against `plain()` output (hamza and ة folded, accusative dropped).
 */

type RuleList = { id: string; res: RegExp[] }[];
let rulePlaces: RuleList | null = null;
let rulesLoading: Promise<void> | null = null;

/**
 * The anchored rules are ~230 KB of regexes, so they live in `appHelpRules.ts`
 * and are fetched with `import()` (its own chunk on web, bundled on native) to
 * keep the web entry bundle under Cloudflare's 25 MiB file limit. The matchers
 * below are sync, so a caller that routes a chat message must
 * `await loadAppHelp()` first. Before it resolves the rules are simply absent —
 * the keyword search and the patterns in this file still work — which is why it
 * is called before `classifyChatIntent`, never after.
 */
export function loadAppHelp(): Promise<void> {
  if (rulePlaces) return Promise.resolve();
  rulesLoading ??= import('./appHelpRules.ts').then(
    mod => {
      rulePlaces = mod.RULE_PLACES;
    },
    err => {
      // A failed chunk fetch must not poison every later try.
      rulesLoading = null;
      throw err;
    },
  );
  return rulesLoading;
}

/** True once `loadAppHelp()` has resolved. */
export const appHelpLoaded = (): boolean => rulePlaces !== null;

/**
 * «وين ألاقي خطة الدرس اللي حفظتها؟» opened the lesson-plan generator: the tool's
 * name was the only keyword. Something the teacher saved is in «ملفاتي», whatever
 * kind it is, so a where / how question that says it was saved goes there.
 */
const DARK_MODE = /(?:^|\s)(?:ال)?وضع\s+(?:ال)?(?:ليلي|داكن|مظلم)(?:\s|$)|\b(?:dark|night)\s+(?:mode|theme)\b/;
const SAVED_WORD = /(?:^|\s)(?:حفظتها|حفظته|حفظتهم|حفظت|المحفوظه|المحفوظات|محفوظه|محفوظ)(?:\s|$)|\bsaved\b/;

/**
 * «كيف أشارك رمز الربط مع أولياء الأمور؟» opened Messages: «أولياء الأمور» is a
 * longer keyword than «رمز الربط», and the longest keyword wins. The link code is
 * the app's own word, so wherever it is named in a how / where question, it is
 * what the question is about.
 */
const LINK_CODE = /(?:^|\s)(?:رمز\s+(?:ال)?(?:ربط|انضمام)|link\s+code|join\s+code|class\s+code)(?:\s|$)/;
const AR_INTENT_START = new RegExp(`^${AR_INTENT}`);
const EN_INTENT_START = new RegExp(`^${EN_INTENT}`);

const statementPlaceId = (plainQuery: string): string | undefined => {
  const rule = (rulePlaces ?? []).find(r => r.res.some(re => re.test(plainQuery)));
  if (rule) return rule.id;
  if (
    LINK_CODE.test(plainQuery) &&
    (HOW_PATTERN.test(plainQuery) || WHERE_PATTERN.test(plainQuery) || AR_INTENT_START.test(plainQuery) || EN_INTENT_START.test(plainQuery))
  ) {
    return 'link-code';
  }
  if (SAVED_WORD.test(plainQuery) && (WHERE_PATTERN.test(plainQuery) || HOW_PATTERN.test(plainQuery))) return 'workspace';
  // There is no switch to point at, so «وين الوضع الليلي» gets the explanation,
  // not a path to a screen that does not have one.
  if (
    DARK_MODE.test(plainQuery) &&
    (HOW_PATTERN.test(plainQuery) || WHERE_PATTERN.test(plainQuery) || AR_INTENT_START.test(plainQuery) || EN_INTENT_START.test(plainQuery))
  ) {
    return 'dark-mode';
  }
  return STATEMENT_PLACES.find(s => s.re.test(plainQuery))?.id;
};
const isAddToAccount = (plainQuery: string) =>
  EN_ADD_TO_ACCOUNT.test(plainQuery) || EN_ADD_BARE_GRADE.test(plainQuery) || EN_ADD_GRADE_TO_MY.test(plainQuery) ||
  AR_ADD_TO_ACCOUNT.test(plainQuery) || AR_ADD_BARE_GRADE.test(plainQuery);

/**
 * «i want to change the language», «بدي افتح الاعدادات»: first-person intent, a
 * verb, an optional «my / the», then exactly the name of a screen and nothing
 * else — so «i want to change the lesson to be shorter» and «i want to find the
 * best game for students» stay teaching. Built from the places' own keywords so
 * a screen added there is covered here. A generator's name counts only after
 * «export / تصدير», which is a question about the app whatever it exports.
 * Written against `matchForm()` output, which also drops «ال».
 */
type ScreenPatterns = { en: RegExp; ar: RegExp; enProblem: RegExp[]; arProblem: RegExp };
let screenPatterns: ScreenPatterns | null = null;
function buildScreenPatterns(): ScreenPatterns {
  if (screenPatterns) return screenPatterns;
  const esc = (kw: string) => kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const alt = (list: string[]) => [...new Set(list)].sort((a, b) => b.length - a.length).map(esc).join('|');
  const latin = (kw: string) => /^[\x00-\x7F]+$/.test(kw);
  const screens = APP_PLACES.filter(p => !p.isTool).flatMap(p => p.keywords);
  const tools = APP_PLACES.filter(p => p.isTool).flatMap(p => p.keywords);
  const enScreens = alt(screens.filter(latin));
  const arScreens = alt(screens.filter(k => !latin(k)));
  const verbBearing = /^(?:change|start|switch|تغيير|تغير|اغير|بدء|ابدا)(?:\s|$)/;
  const tail = String.raw`(?:\s+(?:please|pls|plz|now|today))*$`;
  const enDet = String.raw`(?:(?:my|the|a|an|our|your|all|some)\s+)?`;
  const enVerb = String.raw`(?:change|edit|open|see|view|find|go\s+to|delete|remove|link|invite|switch|start)`;
  const arVerb = String.raw`(?:اغير|اعدل|افتح|اشوف|اشاهد|اري|الاقي|احذف|اربط|ادعو|ابدا)`;
  const en = new RegExp(
    `^${EN_INTENT}(?:` +
      `${enVerb}\\s+${enDet}(?:${enScreens})` +
      `|(?:${alt(screens.filter(k => latin(k) && verbBearing.test(k)))})` +
      `|export\\s+${enDet}(?:${alt([...screens, ...tools].filter(latin))})` +
    `)${tail}`,
  );
  const ar = new RegExp(
    `^${AR_INTENT}(?:` +
      `${arVerb}\\s+(?:${arScreens})` +
      `|(?:${alt(screens.filter(k => !latin(k) && verbBearing.test(k)))})` +
      `|(?:تصدير|اصدر)\\s+(?:${alt([...screens, ...tools].filter(k => !latin(k)))})` +
    `)${tail}`,
  );
  // Problems: the same anchor, so «i can't find the settings of the equation» is
  // not «i can't find settings». Screens only: a generator's name never counts.
  const enNeg = String.raw`(?:i|we)\s+(?:am\s+|are\s+)?(?:can['’]?t|cannot|can\s+not|couldn['’]?t|could\s+not|unable\s+to|not\s+able\s+to|don['’]?t|do\s+not|didn['’]?t|did\s+not)\s+(?:seem\s+to\s+)?`;
  const enSubject = String.raw`(?:(?:my|the|all\s+my|all\s+the)\s+)?`;
  const enProblem = [
    // «i can't find my classes», «i can't add a class» (the keyword carries its own «add»)
    new RegExp(`^${enNeg}(?:(?:find|see|open|reach|access|get\\s+to|locate)\\s+${enDet})?(?:${enScreens})(?:\\s+(?:anymore|anywhere|now|again))*$`),
    // «my classes are missing», «my class list is empty»
    new RegExp(`^${enSubject}(?:${enScreens})(?:\\s+list)?\\s+(?:is|are)\\s+(?:missing|gone|empty|not\\s+(?:showing|there|appearing|visible)|disappeared)(?:\\s+(?:now|again|too))*$`),
    // «where did my classes go»
    new RegExp(`^where\\s+(?:did|has|have)\\s+${enSubject}(?:${enScreens})\\s+(?:go|gone|went|disappear(?:ed)?)$`),
  ];
  const arProblem = new RegExp(
    String.raw`^(?:(?:ما|مو|مش|لم|لن)\s*(?:ب)?(?:لقيت|لاقي|الاقي|اجد|شفت|اشوف|اري)\s+(?:${arScreens})(?:\s+(?:بعد|الان|ابدا))*` +
      String.raw`|(?:اختفت|اختفي|ضاعت|راحت)\s+(?:${arScreens})` +
      String.raw`|(?:${arScreens})\s+(?:اختفت|ضاعت|راحت|مفقوده|فاضيه|فارغه))$`,
  );
  screenPatterns = { en, ar, enProblem, arProblem };
  return screenPatterns;
}
const isScreenStatement = (query: string) => {
  const q = matchForm(query);
  const { en, ar } = buildScreenPatterns();
  return en.test(q) || ar.test(q);
};
/** A problem with adding gets the add steps, not the path to the screen. */
const PROBLEM_ADDING = /\b(?:add|create)\b|(?:^|\s)(?:اضيف|اضافه|انشي)(?:\s|$)/;
const isProblemWithScreen = (query: string) => {
  const q = matchForm(query);
  const { enProblem, arProblem } = buildScreenPatterns();
  return enProblem.some(re => re.test(q)) || arProblem.test(q);
};

/**
 * «class of compounds», «class activity», «class quiz» say «class» in the other
 * sense. Dropped before the keywords are matched, so «where can i find classes of
 * compounds» no longer finds My classes — the word after it still counts, so «the
 * class activity» still finds the activity generator.
 */
const NOT_A_SCHOOL_CLASS = /\bclass(?:es)?(?=\s+(?:of|activity|activities|quiz|quizzes|test|exam|worksheet)\b)/g;

/** «جدول الضرب» and «الجدول الدوري» are the times table and the periodic table, not the timetable. */
const NOT_A_TIMETABLE = /(?:^|\s)جدول(?=\s+(?:ضرب|دوري)(?:\s|$))/g;

/**
 * «كيف أضيف صفاً إلى المصفوفة» is a matrix row, not a grade: dropped before the
 * keywords are matched, so «اضيف صف» no longer finds the grade steps. Only when
 * the matrix follows («صف جديد للمصفوفة», «صفوف في المصفوفة»).
 */
const NOT_A_GRADE = /(?:^|\s)(?:صف|صفوف)(?=(?:\s+(?:جديد|اخر|ثاني|اضافي))?\s+(?:(?:الي|في|من)\s+)?(?:لل|ل)?مصفوف)/g;

/**
 * «how do i make students listen» and «كيف أشارك طلابي في النقاش» got the
 * add-a-class steps (found 2026-10-18): a how-verb plus «students» was all the
 * matcher saw. The students are in nearly every teaching question, so alone they
 * point at My classes only when asked where («وين طلابي»); adding one is
 * `ADD_STUDENT`'s, which is anchored.
 */
const STUDENT_WORDS = new Set(['students', 'طلابي', 'طلبتي']);

/** A word that says the question is about the app, even when no place matched. */
const APP_NOUN = /تطبيق|البرنامج|صفحه|قسم|تبويب|زر|قائمه|\bapp\b|\bpage\b|\bscreen\b|\btab\b|\bbutton\b|\bmenu\b/i;

/**
 * Places the question names, best first, at most `limit`. A keyword counts
 * only as whole words — «جدول» must not claim «الجدول الدوري» on a chemistry
 * question, so multi-word keywords win over their single-word prefixes.
 */
export function findAppPlaces(query: string, limit = 3): AppPlace[] {
  const pq = plain(query);
  const statementId = statementPlaceId(pq);
  if (statementId) return APP_PLACES.filter(p => p.id === statementId);
  const q = ` ${matchForm(query).replace(NOT_A_SCHOOL_CLASS, ' ').replace(NOT_A_TIMETABLE, ' ').replace(NOT_A_GRADE, ' ')} `;
  const howOnly = HOW_PATTERN.test(pq) && !WHERE_PATTERN.test(pq);
  const scored: { place: AppPlace; score: number }[] = [];
  for (const place of APP_PLACES) {
    let best = 0;
    for (const kw of place.keywords) {
      if (howOnly && STUDENT_WORDS.has(kw)) continue;
      if (q.includes(` ${kw} `)) best = Math.max(best, kw.length);
    }
    if (best > 0) scored.push({ place, score: best });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(s => s.place);
}

const plain = (query: string) => foldColloquial(normalize(foldAccusative(query.replace(/[؟?!.,،]/g, ' '))));

/** "How do I…" rather than "where is…" — the answer is steps, not a path. */
export function isHowQuery(query: string): boolean {
  const q = plain(query);
  // «add more classes to my account» is a «how do I» in disguise: it gets the steps.
  // So is «i can't add a class», and a statement about a screen gets that screen's
  // steps when it has any (answerAppHelp falls back to the path when it has none).
  return HOW_PATTERN.test(q) || isAddToAccount(q) || Boolean(statementPlaceId(q)) || (isProblemWithScreen(q) && PROBLEM_ADDING.test(q)) || isScreenStatement(query);
}

/**
 * «كيف أعدّل ورقة العمل لتناسب الطلاب الضعاف؟», «كيف أستخدم النشاط لتعزيز
 * التعاون؟», "how do i make my slides more engaging": a how-question that names a
 * material and then what it is for asks about teaching, and got the make-a-worksheet
 * steps (found 2026-10-18). Anchored rules and statements are decided before this,
 * so «كيف أطبع ورقة العمل بدون إجابات» keeps its steps.
 */
const PURPOSE =
  /(?:^|\s)(?:لتناسب|ليناسب|يناسب|تناسب|لتعزيز|ليعزز|لتنميه|لتحسين|ليحسن|لزياده|لجعل|ليكون|لتكون|لتشجيع|ليشجع|لمراعاه|يراعي|بحيث|بطريقه|بشكل|حتي|لكي|كي)(?:\s|$)|(?:^|\s)(?:اقل|اكثر)\s+(?:مللا?|تشويقا?|متعه|جاذبيه|تفاعلا?|تعقيدا?|صعوبه)(?:\s|$)|\b(?:(?:more|less)\s+(?:engaging|interesting|fun|interactive|challenging|difficult|effective|attractive|exciting|creative|accessible|boring|dull|tedious|stressful|repetitive|monotonous|confusing|overwhelming)|so\s+that|for\s+(?:weak|struggling|gifted|advanced|slow|fast|mixed)|to\s+(?:help|engage|support|improve|motivate|encourage|suit|fit|differentiate))\b/;

/**
 * A how-question that says what the material is for. It is advice, not a request
 * to make or change anything — so the chat must neither build the tool
 * («how do i make my slides more engaging» opened the slides builder) nor treat
 * it as an edit of the open paper («كيف أعدّل ورقة العمل لتناسب الطلاب الضعاف؟»
 * asked «أيّ مادة تقصد؟»), both found 2026-10-19.
 */
export function isPurposeQuestion(query: string): boolean {
  const q = plain(query);
  return !WHERE_PATTERN.test(q) && HOW_PATTERN.test(q) && PURPOSE.test(q);
}

/**
 * True when the teacher is asking where something is in the app, or how to do
 * something in it. Needs both a "where / how do I" phrase and something
 * app-shaped — «أين تقع البتراء؟» is a geography question and must stay one.
 */
export function isAppHelpQuery(query: string): boolean {
  const q = plain(query);
  if (isAddToAccount(q) || statementPlaceId(q) || isProblemWithScreen(q) || isScreenStatement(query)) return true;
  if (!WHERE_PATTERN.test(q) && !HOW_PATTERN.test(q)) return false;
  if (!WHERE_PATTERN.test(q) && PURPOSE.test(q)) return false;
  return findAppPlaces(q, 1).length > 0 || APP_NOUN.test(q);
}

export type AppHelpAnswer = { text: string; places: AppPlace[] };

const PRINT_VERB = /(?:^|\s)(?:اطبع|نطبع|طباعه)(?:\s|$)|\bprint/;
const REMOVE_VERB = /(?:^|\s)(?:احذف|حذف|امسح|مسح|ازيل|ازاله|ارشف|ارشفه|الغي|الغاء)(?:\s|$)|\b(?:delete|remove|archive|erase)\b/;
/**
 * «كيف أغير اسم الشعبة؟» got «اضغط شعبة جديدة» (found 2026-10-18): a teacher who
 * follows it ends up with two classes. Steps that make a new class or student
 * never answer a question about changing one. Not the grade steps: «اريد تغيير
 * الصف» is answered with them on purpose (see `STATEMENT_PLACES`).
 */
const CHANGE_VERB = /(?:^|\s)(?:اغير|تغيير|اعدل|تعديل|ابدل|تبديل|تسميه)(?:\s|$)|\b(?:change|edit|rename|update)\b/;
/**
 * A generator's make-steps answer only a question about making one: «كيف أشارك
 * ورقة العمل على واتساب؟» got «اختر ورقة عمل… جهّز ورقة العمل» (found 2026-10-18).
 */
const MAKE_HOWS = new Set(Object.values(TOOL_HOW));
const MAKE_VERB = /(?:^|\s)(?:ا|ن)?(?:عمل|نشئ|نشي|نشاء|سوي|جهز|حضر|ولد|كتب|صنع)(?:\s|$)|(?:^|\s)(?:انشاء|اعداد|تحضير|تجهيز|توليد|عمل)(?:\s|$)|\b(?:make|create|generate|prepare|build|write|design|produce|get)\b/;
const NEW_ITEM_HOWS = new Set(['howAddClass', 'howAddStudent']);
/** Steps that add something, which must not answer a question about removing it. */
const ADD_HOWS = new Set(['howAddClass', 'howAddGrade', 'howAddStudent']);

/** The reply text and the places to offer as buttons. */
export function answerAppHelp(
  query: string,
  lang: 'ar' | 'en',
  t: (key: string) => string,
): AppHelpAnswer {
  const isAr = lang === 'ar';
  const places = findAppPlaces(query);
  if (!places.length) {
    const faq = APP_PLACES.find(p => p.id === 'faq')!;
    return {
      text: isAr
        ? 'لم أعرف أي قسم تقصد. تجد شرحًا لأقسام التطبيق في «الأسئلة الشائعة» داخل الملف الشخصي، أو اكتب لي اسم ما تبحث عنه.'
        : "I couldn't tell which part you mean. The FAQ under Profile explains each part of the app, or tell me the name of what you're looking for.",
      places: [faq],
    };
  }
  // A how-to gets the steps of the best match when it has them, with the
  // button to open it; otherwise it falls through to the path listing.
  // «how do I export my lesson plan» names a generator first and the export
  // screen second: the steps asked for are the export's, so it is the one place
  // allowed to answer from behind another.
  // Printing is exporting: «كيف أطبع ورقة العمل» gets the export steps, which
  // end in a PDF or Word file ready to print. And steps for adding never answer
  // a question about removing: «كيف أحذف صفاً» gets the path to the grades, not
  // «اضغط إضافة صف» (the class version has its own steps, `archive-class`).
  const q = plain(query);
  const exportHow = places.find(p => p.id === 'export')?.howKey
    ?? (PRINT_VERB.test(q) ? APP_PLACES.find(p => p.id === 'export')?.howKey : undefined);
  const firstHow = places[0]!.howKey && !(ADD_HOWS.has(places[0]!.howKey) && REMOVE_VERB.test(q)) && !(NEW_ITEM_HOWS.has(places[0]!.howKey) && CHANGE_VERB.test(q))
    && !(MAKE_HOWS.has(places[0]!.howKey) && !MAKE_VERB.test(q))
    ? places[0]!.howKey
    : undefined;
  // A generator's own steps say how to make one, so «how do I export my
  // worksheet» still gets the export's.
  const how = isHowQuery(query)
    ? places[0]!.isTool ? exportHow ?? firstHow : firstHow ?? exportHow
    : undefined;
  if (how) return { text: t(how), places: [places[0]!] };
  const sep = isAr ? ' ← ' : ' → ';
  const lines = places.map(p => {
    // A top-level place has no path to add: «المكتبة: المكتبة» said nothing twice.
    if (p.pathKeys.length === 0) return `• **${t(p.labelKey)}**`;
    const where = [...p.pathKeys, p.labelKey].map(t).join(sep);
    return `• **${t(p.labelKey)}**: ${where}`;
  });
  return {
    text: [isAr ? 'تجده هنا:' : "Here's where to find it:", ...lines, '', isAr ? 'أو اضغط الزر لأفتحه لك:' : 'Or tap the button to open it:'].join('\n'),
    places,
  };
}
