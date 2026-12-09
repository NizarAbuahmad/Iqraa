// e2e/screens.mjs
// Screenshots the corners and the library on the built web bundle, phone and
// desktop, light and dark, with a fake teacher session and every /api call
// stubbed. For looking at, not diffing: the point is a human eye on the hues
// on real screens before a PR. Run `node serve.mjs` first (port 8098), then
// `OUT=/tmp/shots node screens.mjs`.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const OUT = process.env.OUT ?? './screens-out';
const BASE = process.env.BASE ?? 'http://localhost:8098';
mkdirSync(OUT, { recursive: true });

const teacher = {
  id: 'u-teacher', firstName: 'سارة', lastName: 'الخطيب', name: 'سارة الخطيب', email: 't@example.com',
  role: 'teacher', preferredLanguage: 'ar', avatarUrl: null, createdAt: '2026-01-01T00:00:00Z',
  gradeIds: ['grade-10'], subjectIds: ['mathematics'], rosterConsentAt: '2026-01-01T00:00:00Z',
};

// Two classes of different subjects, so the classes list shows its subject-coloured tiles.
const CLASSES = [
  { id: 'c1', name: 'Grade 10 A', nameAr: 'العاشر أ', gradeId: 'grade-10', subjectId: 'mathematics', subjectIds: ['mathematics'], academicYear: '2026', createdAt: '2026-01-01T00:00:00Z', studentCount: 24 },
  { id: 'c2', name: 'Grade 10 B', nameAr: 'العاشر ب', gradeId: 'grade-10', subjectId: 'chemistry', subjectIds: ['chemistry'], academicYear: '2026', createdAt: '2026-01-01T00:00:00Z', studentCount: 18 },
  { id: 'c3', name: 'Grade 9 A', nameAr: 'التاسع أ', gradeId: 'grade-9', subjectId: 'english', subjectIds: ['english'], academicYear: '2026', createdAt: '2026-01-01T00:00:00Z', studentCount: 21 },
];

// ---------------------------------------------------------------------------
// Rich stubs for the class and exam screens (routes flagged `{ rich: true }`).
//
// Every other route keeps the bare `{}` / `[]` stubs below, so its shots do not
// move. The data here is chosen to overflow: long Arabic names, two-digit and
// decimal marks, a draft beside a published exam, one unsubmitted paper, one
// provisional result, a homework due today and one overdue. Shapes follow what
// the screens read (services/roster.ts, evaluations.ts, homework.ts), not the
// API's whole reply.
// ---------------------------------------------------------------------------
const ammanDay = (offset = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(new Date(Date.now() + offset * 864e5));
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString();

const PEOPLE = [
  ['محمد عبد الرحمن الخطيب العلي', 'male', true, '2010-0142'],
  ['فاطمة الزهراء محمود أبو عيشة', 'female', true, '2010-0143'],
  ['عبد الله سليمان الحويطات', 'male', false, null],
  ['ليان خالد مصطفى الطراونة', 'female', true, '2010-0145'],
  ['يوسف إبراهيم عبد القادر الزعبي', 'male', true, null],
  ['تالا ناصر الدين المجالي', 'female', false, '2010-0147'],
  ['أحمد زيد بن عبد العزيز الشرايري', 'male', true, null],
  ['سلمى هاني عيسى البطاينة', 'female', false, '2010-0149'],
];
const STUDENTS = PEOPLE.map(([name, gender, linked, ref], i) => ({
  id: `s${i + 1}`, displayName: name, displayNameAr: name, externalRef: ref, gradeId: 'grade-10',
  teacherNote: i === 0 ? 'يحتاج إلى متابعة في حل المعادلات الأسية' : '', gender, createdAt: '2026-09-05T08:00:00Z', linked,
  links: linked
    ? [{ userId: `u-s${i + 1}`, relation: 'self', firstName: name.split(' ')[0], lastName: name.split(' ').slice(-1)[0], linkedAt: '2026-10-23T08:00:00Z' }]
    : [],
}));
const CLASS_DETAIL = { ...CLASSES[0], studentCount: STUDENTS.length, joinCode: 'K7QM4X', joinCodeExpiresAt: inDays(6) };

const OBJ = [
  { id: 'o-nccd-s1-u1_l5-0', ar: 'حل معادلات يكون فيها أس المتغير عددًا صحيحًا موجبًا أكبر من 2 بإخراج العامل المشترك الأكبر ثم التحليل' },
  { id: 'o-nccd-s1-u1_l1-0', ar: 'حل نظام مكوَّن من معادلة خطية وأخرى تربيعية' },
  { id: 'o-nccd-s1-u1_l3-0', ar: 'تعرُّف الأسس النسبية وخصائصها' },
];
const EV_TITLE_AR = 'اختبار الوحدة الأولى: المعادلات والأنظمة التربيعية وحل المعادلات الأسية';
const EV1 = {
  id: 'ev1', classGroupId: 'c1', examDate: ammanDay(6), examTime: '09:30', markedCount: 7, audienceSize: 8, questionCount: 5,
  shareCode: 'H7K3QD', shareCodeExpiresAt: inDays(6), title: 'Unit 1 test: quadratic systems and exponential equations', titleAr: EV_TITLE_AR,
  gradeId: 'grade-10', subjectId: 'mathematics', bookId: 'book-math-10', objectiveIds: OBJ.map((o) => o.id), difficulty: 'standard',
  targetQuestionCount: 5, assessmentTypes: ['multiple_choice', 'true_false', 'short_answer'], status: 'published',
  releaseResultsToStudent: false, showSolutionsToStudent: false, instantFeedback: false, totalMarks: '50.00', createdAt: '2026-12-01T09:00:00Z',
};
const EV2 = {
  ...EV1, id: 'ev2', examDate: null, examTime: null, markedCount: 0, audienceSize: 0, questionCount: 0, shareCode: null, shareCodeExpiresAt: null,
  title: 'First-semester revision', titleAr: 'مراجعة الفصل الدراسي الأول – الرياضيات – الصف العاشر (النسخة الثانية)',
  bookId: 'book-math-10-s2', status: 'draft', totalMarks: '0.00', createdAt: '2026-12-06T09:00:00Z',
};
const q = (i, type, body, expectedAnswer, marks, competencyKey, extra = {}) => ({
  id: `q${i + 1}`, orderIndex: i, type, body, expectedAnswer, objectiveId: OBJ[i % 3].id, competencyKey, difficulty: 'standard', marks,
  gradingMode: type === 'short_answer' ? 'ai_rubric' : 'deterministic', source: 'ai', aiMetadata: null, verification: null, workedSteps: null, ...extra,
});
const MC_OPTS = (a, b, c, d) => [{ id: 'a', text: a }, { id: 'b', text: b }, { id: 'c', text: c }, { id: 'd', text: d }];
const QUESTIONS = [
  q(0, 'multiple_choice', { stem: 'حل المعادلة x³ − 4x = 0 ثم اختر مجموعة الحل الصحيحة', options: MC_OPTS('{0, 2}', '{−2, 0, 2}', '{0, 4}', '{−4, 0, 4}'), multiSelect: false }, { optionIds: ['b'] }, '10.00', 'knowledge'),
  q(1, 'multiple_choice', { stem: 'ما عدد حلول نظام مكوَّن من المعادلة الخطية y = 2x + 1 والمعادلة التربيعية y = x² − 3 ؟', options: MC_OPTS('لا يوجد حل', 'حل واحد', 'حلان', 'ثلاثة حلول'), multiSelect: false }, { optionIds: ['c'] }, '7.50', 'understanding'),
  q(2, 'true_false', { statement: 'مجموعة حل نظام مكوَّن من معادلة خطية وأخرى تربيعية قد تحتوي على حلين على الأكثر.' }, { value: true }, '5.00', 'knowledge'),
  q(3, 'short_answer', { prompt: 'اكتب العدد 2^(3/2) في أبسط صورة جذرية مع توضيح خطوات الحل.' }, { text: '2√2' }, '12.50', 'application'),
  q(4, 'short_answer', { prompt: 'صندوق على شكل متوازي مستطيلات حجمه 240 سم³ وطوله يزيد على عرضه بمقدار 2 سم وارتفاعه 6 سم. جد بُعدَي قاعدته، ووضّح خطوات الحل كاملة.' }, { text: '8 × 5' }, '15.00', 'critical_thinking'),
];
const PAPER_QUESTIONS = Array.from({ length: 5 }, (_, i) => ({
  ...q(i, 'short_answer', {}, {}, i === 4 ? '15.00' : '8.50', 'understanding'), gradingMode: 'manual',
}));
const EV_PAPER = { ...EV1, id: 'ev-paper', titleAr: 'اختبار ورقي: الوحدة الأولى (تُصحَّح يدويًّا)', totalMarks: '49.00', assessmentTypes: ['short_answer'], questionCount: 5 };

const zeroComp = { earned: 0, total: 0, percent: null, questionCount: 0, sufficient: false };
const RESULT_OF = (earned, provisional = false) => {
  const pct = Math.round((earned / 50) * 10000) / 100;
  const level = pct >= 90 ? 'advanced' : pct >= 75 ? 'proficient' : pct >= 50 ? 'developing' : 'beginner';
  return {
    attemptId: '', earnedMarks: earned.toFixed(2), totalMarks: '50.00', percent: String(pct), levelKey: level, isProvisional: provisional,
    competencyScores: {
      knowledge: { earned: Math.min(15, earned * 0.3), total: 15, percent: Math.min(100, Math.round(earned * 0.6 * 10) / 10), questionCount: 2, sufficient: true },
      understanding: { earned: Math.min(7.5, earned * 0.15), total: 7.5, percent: Math.min(100, Math.round(earned * 2 * 10) / 10), questionCount: 1, sufficient: true },
      application: { earned: Math.min(12.5, earned * 0.25), total: 12.5, percent: Math.min(100, Math.round(earned * 1.9 * 10) / 10), questionCount: 1, sufficient: true },
      critical_thinking: { earned: Math.min(15, earned * 0.3), total: 15, percent: Math.min(100, Math.round(earned * 1.4 * 10) / 10), questionCount: 1, sufficient: true },
    },
  };
};
// 8 sittings: six marked (one at 100, one under 50), one provisional, one not started.
const EARNED = [44.5, 50, 31.5, 38.75, 22, 47.25, 41, null];
const STATUS_OF = ['graded', 'graded', 'graded', 'graded', 'graded', 'needs_review', 'graded', 'not_started'];
const ATTEMPTS = STUDENTS.map((s, i) => ({
  id: `at-${s.id}`, studentId: s.id, studentName: s.displayName, status: STATUS_OF[i],
  startedAt: EARNED[i] == null ? null : '2026-12-04T08:00:00Z', submittedAt: EARNED[i] == null ? null : '2026-12-04T08:40:00Z',
  gradedAt: STATUS_OF[i] === 'graded' ? '2026-12-04T09:00:00Z' : null,
  result: EARNED[i] == null ? null : { ...RESULT_OF(EARNED[i], STATUS_OF[i] !== 'graded'), attemptId: `at-${s.id}` },
  masteryUnlock: i === 1 ? 'available' : i === 3 ? 'granted' : 'none',
}));
const OBJECTIVE_SCORES = [
  { objectiveId: OBJ[0].id, title: OBJ[0].ar, titleAr: OBJ[0].ar, earned: 41.5, total: 105, percent: 39.52, marksLost: 63.5, questionCount: 2, studentsBelowGap: 5, studentCount: 7, bloomsRank: 3 },
  { objectiveId: OBJ[1].id, title: OBJ[1].ar, titleAr: OBJ[1].ar, earned: 64, total: 87.5, percent: 73.14, marksLost: 23.5, questionCount: 2, studentsBelowGap: 2, studentCount: 7, bloomsRank: 2 },
  { objectiveId: OBJ[2].id, title: OBJ[2].ar, titleAr: OBJ[2].ar, earned: 79.5, total: 87.5, percent: 90.86, marksLost: 8, questionCount: 1, studentsBelowGap: 0, studentCount: 7, bloomsRank: 1 },
];
const TALLY = (i, type, stem, options, topId, sat) => ({
  questionId: `q${i + 1}`, objectiveId: OBJ[0].id, type, stem, sat, unanswered: 1,
  correct: options.find((o) => o.isKey).count, other: sat - options.find((o) => o.isKey).count, options,
  topDistractor: options.find((o) => o.id === topId) ?? null, candidate: true, pattern: true,
});
const INSIGHTS = {
  insights: { studentCount: 7, earnedMarks: 185, totalMarks: 280, percent: 66.07, objectiveScores: OBJECTIVE_SCORES },
  recommendations: [{
    id: 'rec1', kind: 'review', objectiveId: OBJ[0].id, generatedBy: 'rule',
    payload: { objectiveTitle: OBJ[0].ar, objectiveTitleAr: OBJ[0].ar, percent: 39.52, marksLost: 63.5, questionCount: 2 },
  }],
  scope: { gradeId: 'grade-10', subjectId: 'mathematics', bookId: 'book-math-10' },
  distractors: {
    classPapers: 7, classBigEnough: false, aiAvailable: false,
    byObjective: {
      [OBJ[0].id]: [TALLY(0, 'multiple_choice', QUESTIONS[0].body.stem, [
        { id: 'a', text: '{0, 2}', count: 3, isKey: false }, { id: 'b', text: '{−2, 0, 2}', count: 2, isKey: true },
        { id: 'c', text: '{0, 4}', count: 1, isKey: false }, { id: 'd', text: '{−4, 0, 4}', count: 1, isKey: false },
      ], 'a', 7)],
    },
  },
};
const ANSWER_PAGE = (studentId) => {
  const i = Math.max(0, STUDENTS.findIndex((s) => s.id === studentId));
  const earned = EARNED[i] ?? 44.5;
  const attemptId = `at-${studentId}`;
  return {
    attempt: {
      id: attemptId, evaluationId: 'ev1', studentId, status: 'graded', teacherComment: 'أداء جيد جدًّا في الجبر؛ يحتاج إلى مزيد من التدرّب على خطوات إخراج العامل المشترك الأكبر قبل التحليل.',
      questionSnapshot: QUESTIONS, startedAt: '2026-12-04T08:00:00Z', submittedAt: '2026-12-04T08:40:00Z', gradedAt: '2026-12-04T09:00:00Z',
    },
    evaluation: { id: 'ev1', title: EV1.title, titleAr: EV1.titleAr, gradeId: 'grade-10', subjectId: 'mathematics', bookId: 'book-math-10' },
    student: { id: studentId, displayName: STUDENTS[i].displayName },
    questions: QUESTIONS,
    answers: [
      { id: 'an1', attemptId, questionId: 'q1', response: { optionIds: ['b'] } },
      { id: 'an2', attemptId, questionId: 'q2', response: { optionIds: ['b'] } },
      { id: 'an3', attemptId, questionId: 'q3', response: { value: true } },
      { id: 'an4', attemptId, questionId: 'q4', response: { text: '2^(3/2) = 2 × 2^(1/2) = 2√2' } },
      { id: 'an5', attemptId, questionId: 'q5', response: { text: 'نفرض العرض س فيكون الطول س + 2 ثم 6 س (س + 2) = 240، أي س² + 2س − 40 = 0، ومنها س = 5.' } },
    ],
    grades: [
      { questionId: 'q1', awardedMarks: '10.00', maxMarks: '10.00', verdict: 'correct', grader: 'deterministic' },
      { questionId: 'q2', awardedMarks: '0.00', maxMarks: '7.50', verdict: 'incorrect', grader: 'deterministic' },
      { questionId: 'q3', awardedMarks: '5.00', maxMarks: '5.00', verdict: 'correct', grader: 'deterministic' },
      { questionId: 'q4', awardedMarks: '12.50', maxMarks: '12.50', verdict: 'correct', grader: 'ai', rationaleAr: 'خطوات سليمة.' },
      { questionId: 'q5', awardedMarks: '11.25', maxMarks: '15.00', verdict: 'partial', grader: 'teacher', rationaleAr: 'الفكرة صحيحة، لكن نسي كتابة البُعد الثاني.' },
    ],
    result: { ...RESULT_OF(earned), attemptId },
    recommendations: INSIGHTS.recommendations,
  };
};

const HOMEWORK = {
  studentCount: 8, trackableCount: 5,
  homework: [
    { id: 'hw1', title: 'حل تمارين الدرس الأول: أنظمة المعادلات الخطية والتربيعية (الصفحات 12 – 15)', instructions: 'أنجزوا الأسئلة من 1 إلى 8 في دفتر الواجبات.', dueDate: ammanDay(0), evaluationId: null, examTitle: null,
      resources: [{ kind: 'library', source: 'premade-sheet', nativeId: 'sheet-1', title: 'ورقة عمل: حل معادلات بإخراج العامل المشترك', mediaKind: 'worksheet', url: null, thumbnailUrl: null }],
      doneCount: 3, studentCount: 8, trackableCount: 5, requiresSubmission: false, submittedCount: 0, requiresSubmissionLocked: false },
    { id: 'hw2', title: 'مشروع قصير: نمذجة مسألة حياتية بنظام معادلات', instructions: 'صوّروا الحل المكتوب بخط اليد وسلّموه.', dueDate: ammanDay(-2), evaluationId: 'ev1', examTitle: EV_TITLE_AR,
      resources: [], doneCount: 2, studentCount: 8, trackableCount: 5, requiresSubmission: true, submittedCount: 2, requiresSubmissionLocked: true },
    { id: 'hw3', title: 'مراجعة الأسس النسبية', instructions: '', dueDate: ammanDay(5), evaluationId: null, examTitle: null,
      resources: [], doneCount: 0, studentCount: 8, trackableCount: 5, requiresSubmission: false, submittedCount: 0, requiresSubmissionLocked: false },
  ],
};
const CLASS_RESOURCES = [{
  id: 'cr1', kind: 'library', source: 'premade-sheet', nativeId: 'sheet-1', title: 'ورقة عمل: حل معادلات بإخراج العامل المشترك الأكبر ثم التحليل',
  mediaKind: 'worksheet', url: null, thumbnailUrl: null, createdAt: '2026-11-20T08:00:00Z', unavailable: false,
}];
const WORKSPACE_ITEMS = [
  { id: 'w1', type: 'worksheet', title: 'ورقة عمل: أنظمة المعادلات الخطية والتربيعية', subject: 'Mathematics', grade: 'Grade 10', topic: 'أنظمة المعادلات', language: 'ar', content: '{}', formState: {}, isFavorite: false, savedAt: '2026-11-18T08:00:00Z', classGroupId: 'c1', shareCode: null },
  { id: 'w2', type: 'quiz', title: 'اختبار قصير: الأسس النسبية وخصائصها', subject: 'Mathematics', grade: 'Grade 10', topic: 'الأسس النسبية', language: 'ar', content: '{}', formState: {}, isFavorite: true, savedAt: '2026-11-25T08:00:00Z', classGroupId: 'c1', shareCode: null },
];
const MASTERY = {
  evaluationCount: 2, studentCount: 8,
  mastery: { percent: 66.07, earnedMarks: 185, totalMarks: 280, objectiveScores: OBJECTIVE_SCORES, gaps: OBJECTIVE_SCORES.slice(0, 1), strengths: OBJECTIVE_SCORES.slice(2) },
  students: [],
};
const SUPPORT_GROUPS = [{
  objectiveId: OBJ[0].id, titleAr: OBJ[0].ar, lessonId: null, lessonTitleAr: 'حل المعادلات بالتحليل إلى العوامل', classPercent: 39.5,
  members: [
    { studentId: 's5', displayName: STUDENTS[4].displayName, percent: 31.5 }, { studentId: 's3', displayName: STUDENTS[2].displayName, percent: 44 },
    { studentId: 's4', displayName: STUDENTS[3].displayName, percent: 52.25 },
  ],
  latestCheck: { evaluationId: 'ev1', title: EV_TITLE_AR, status: 'published', createdAt: '2026-12-02T08:00:00Z', outcomes: [
    { studentId: 's5', displayName: STUDENTS[4].displayName, outcome: 'still_weak', percent: 44.5 }, { studentId: 's3', displayName: STUDENTS[2].displayName, outcome: 'passed', percent: 78 },
    { studentId: 's4', displayName: STUDENTS[3].displayName, outcome: 'not_yet', percent: null },
  ] },
}];
const STUDENT_RECORD = {
  student: { id: 's5', displayName: STUDENTS[4].displayName, teacherNote: 'يحتاج إلى متابعة في حل المعادلات الأسية', gender: 'male' },
  className: 'العاشر أ',
  exams: [
    { evaluationId: 'ev1', title: EV_TITLE_AR, createdAt: '2026-12-01T09:00:00Z', status: 'marked', attemptId: 'at-s5', earned: 22, total: 50, percent: 44, provisional: false, teacherComment: 'يحتاج إلى مزيد من التدرّب على التحليل.', submittedAt: '2026-12-04T08:40:00Z' },
    { evaluationId: 'ev2', title: 'مراجعة الفصل الدراسي الأول', createdAt: '2026-12-06T09:00:00Z', status: 'not_sat', attemptId: null, earned: null, total: null, percent: null, provisional: false, teacherComment: null, submittedAt: null },
  ],
  objectives: OBJECTIVE_SCORES.map((o, i) => ({ objectiveId: o.objectiveId, titleAr: o.titleAr, lessonId: null, lessonTitleAr: 'حل المعادلات بالتحليل إلى العوامل', earned: [6.5, 9, 14][i], total: [20, 15, 15][i], percent: [32.5, 60, 93.33][i], marksLost: [13.5, 6, 1][i], sittings: 2, lastSeenAt: '2026-12-04T09:00:00Z' })),
  provisionalCount: 0, parent: { linked: true, lastContact: { kind: 'progress', channel: 'in_app', at: '2026-12-03T08:00:00Z' } },
};
const REPORT_LESSON = (titleAr, levelKey, percent, objs) => ({
  lessonId: null, titleAr, state: 'level', levelKey, computedLevelKey: levelKey, percent, questionCount: 4, lastAt: '2026-12-04T09:00:00Z',
  objectives: objs.map(([ar, earned, total], i) => ({ objectiveId: `o${i}`, titleAr: ar, earned, total, percent: Math.round((earned / total) * 1000) / 10, questionCount: 2 })),
  supporting: { practiceAttempts: 3, gameAttempts: 1 },
});
const STUDENT_REPORT = {
  student: { id: 's5', displayName: STUDENTS[4].displayName }, className: 'العاشر أ', semester: 1,
  marks: {
    exams: [{ evaluationId: 'ev1', title: EV_TITLE_AR, submittedAt: '2026-12-04T08:40:00Z', earned: 22, total: 50, percent: 44 }],
    earned: 22, total: 50, percent: 44, levelKey: 'beginner', heldBackProvisional: 0,
    competencies: [
      { key: 'knowledge', percent: 26.7, questionCount: 2, sufficient: true }, { key: 'understanding', percent: 61.5, questionCount: 1, sufficient: true },
      { key: 'application', percent: 48.8, questionCount: 1, sufficient: true }, { key: 'critical_thinking', percent: 35.25, questionCount: 1, sufficient: true },
    ],
  },
  understanding: { lessons: [
    REPORT_LESSON('حل المعادلات بالتحليل إلى العوامل', 'beginner', 32.5, [[OBJ[0].ar, 6.5, 20]]),
    REPORT_LESSON('أنظمة المعادلات الخطية والتربيعية', 'proficient', 93.33, [[OBJ[1].ar, 14, 15]]),
  ] },
  skills: { ratings: { communication: 3, teamwork: 4, responsibility: 2 }, responsibility: { trackable: true, due: 12, onTime: 8, late: 3, missing: 1 } },
  note: 'طالب مجتهد، يتحسّن أداؤه في الأنظمة ويحتاج إلى متابعة في التحليل.',
};
const SKILL_GRID = {
  semester: 1,
  students: STUDENTS.map((s, i) => ({
    studentId: s.id, displayName: s.displayName,
    ratings: i % 3 === 0 ? { communication: 3, teamwork: 4 } : i % 3 === 1 ? { communication: 2, leadership: 3, responsibility: 4 } : {},
    responsibility: { trackable: s.linked, due: 12, onTime: 8 + (i % 3), late: i % 2, missing: 12 - 8 - (i % 3) - (i % 2) },
  })),
};
// Three photographed papers for the class scan: one matched, one to confirm, one with no name and an unreadable cell.
const SCAN_PROPOSALS = [[8.5, '8.5'], [7, '7'], [8.5, '8.5'], [6.25, '6.25'], [15, '15']].map(([awardedMarks, readAs], i) => ({ questionId: `q${i + 1}`, number: i + 1, awardedMarks, readAs }));
const SCAN_REPLIES = [
  { nameRead: STUDENTS[1].displayName, match: { status: 'confident', studentId: 's2', candidates: [{ studentId: 's2', displayName: STUDENTS[1].displayName, score: 1, hasAttempt: false }] },
    proposals: SCAN_PROPOSALS, skipped: [], writtenTotal: 45.25, model: 'stub', saved: false },
  { nameRead: 'تالا ناصر المجالي', match: { status: 'confirm', studentId: null, candidates: [
    { studentId: 's6', displayName: STUDENTS[5].displayName, score: 0.82, hasAttempt: false }, { studentId: 's5', displayName: STUDENTS[4].displayName, score: 0.61, hasAttempt: false }] },
    proposals: SCAN_PROPOSALS, skipped: [], writtenTotal: 38, model: 'stub', saved: false },
  { nameRead: null, match: { status: 'none', studentId: null, candidates: [] },
    proposals: SCAN_PROPOSALS.slice(0, 3), skipped: [{ number: 4, reason: 'unreadable' }, { number: 5, reason: 'unreadable' }], writtenTotal: null, model: 'stub', saved: false },
];
let scanCalls = 0;
const EVALUABLE = {
  books: [
    { bookId: 'book-math-10', titleAr: 'الرياضيات – الصف العاشر – الفصل الأول', objectiveCount: 64, evaluable: true },
    { bookId: 'book-math-10-s2', titleAr: 'الرياضيات – الصف العاشر – الفصل الثاني', objectiveCount: 61, evaluable: true },
    { bookId: 'book-chem-10', titleAr: 'الكيمياء – الصف العاشر – الفصل الأول', objectiveCount: 15, evaluable: true },
    { bookId: 'book-chem-10-s2', titleAr: 'الكيمياء – الصف العاشر – الفصل الثاني', objectiveCount: 20, evaluable: true },
  ],
  types: ['multiple_choice', 'true_false', 'matching', 'fill_blank', 'short_answer', 'open_ended', 'problem_solving', 'practical_task', 'read_aloud', 'dictation'],
  difficulties: ['basic', 'standard', 'advanced'],
};

/** The rich reply for a path, or undefined to fall through to the bare stubs. */
function richStub(p, method) {
  let m;
  if (p === '/healthz/features') return { studentAccounts: true };
  if (p === '/evaluations') return { evaluations: [EV1, EV2] };
  if (p === '/evaluations/meta/evaluable') return EVALUABLE;
  if ((m = p.match(/^\/evaluations\/([^/]+)$/)) && m[1] !== 'new') {
    return m[1] === 'ev-paper'
      ? { evaluation: EV_PAPER, questions: PAPER_QUESTIONS, audience: null }
      : { evaluation: m[1] === 'ev2' ? EV2 : EV1, questions: m[1] === 'ev2' ? [] : QUESTIONS, audience: null };
  }
  if ((m = p.match(/^\/evaluations\/([^/]+)\/attempts$/))) {
    return method === 'POST' ? { attempt: { id: 'at-s1', evaluationId: m[1], studentId: 's1', status: 'graded' }, created: false } : { attempts: m[1] === 'ev-paper' ? [] : ATTEMPTS };
  }
  if (/^\/evaluations\/[^/]+\/insights$/.test(p)) return INSIGHTS;
  if (/^\/evaluations\/[^/]+\/scan-class-paper$/.test(p)) return SCAN_REPLIES[scanCalls++ % SCAN_REPLIES.length];
  if ((m = p.match(/^\/attempts\/at-(s\d+)$/))) return ANSWER_PAGE(m[1]);
  if (p === '/classes/c1') return { class: CLASS_DETAIL, students: STUDENTS };
  if (p === '/classes/c1/mastery') return MASTERY;
  if (p === '/classes/c1/support-groups') return { groups: SUPPORT_GROUPS };
  if (p === '/classes/c1/homework') return HOMEWORK;
  if (p === '/classes/c1/resources') return { resources: CLASS_RESOURCES };
  if (p === '/classes/c1/link-requests') return { requests: [] };
  if (p === '/classes/c1/parent-contacts') return { contacts: [{ studentId: 's1', kind: 'progress', channel: 'in_app', createdAt: '2026-12-03T08:00:00Z', read: true }] };
  if ((m = p.match(/^\/classes\/c1\/students\/(s\d+)\/record$/))) return STUDENT_RECORD;
  if (/^\/classes\/c1\/students\/s\d+\/report$/.test(p)) return STUDENT_REPORT;
  if (p === '/classes/c1/skill-ratings') return SKILL_GRID;
  if (p === '/workspace/items') return WORKSPACE_ITEMS;
  if (p === '/exam-calendar') return { school: null, exams: [] }; // the exam page's date card asks what else sits on its day
  return undefined;
}

// A route is [name, path] or [name, path, { rich, setup }]: `rich` serves the data above,
// `setup(page)` runs after the page settles and before the shot (a tab to open, a row to expand).
const clickText = (...texts) => async (page) => {
  for (const text of texts) {
    if (await page.getByText(text, { exact: true }).count()) {
      await page.getByText(text, { exact: true }).first().click({ timeout: 5000 }).catch(() => {});
      break;
    }
  }
  await page.waitForTimeout(500);
};
const RICH = { rich: true };
/** Brings what is below the fold into view (the page scrolls inside react-native-web's own scroller). */
const scrollToText = (text) => async (page) => {
  // A substring, not the whole line: maths inside a question is wrapped in bidi isolates that break an exact match.
  await page.getByText(text).first().scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
};
/** Picks three tiny photos through the web file chooser, so the class scan shows its review rows. */
const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const pickPhotos = async (page) => {
  const button = page.getByText('اختر الصور', { exact: true }).first();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), button.click({ timeout: 5000 })]).catch(() => [null]);
  if (chooser) await chooser.setFiles([1, 2, 3].map((i) => ({ name: `paper-${i}.png`, mimeType: 'image/png', buffer: PNG_1PX })));
  await page.waitForTimeout(2500);
};

const ROUTES = [
  ['library', '/curriculum/resources'],
  ['math-hub', '/curriculum/math'],
  ['math-grapher', '/curriculum/math/grapher'],
  ['lab-hub', '/curriculum/lab'],
  ['lab-item', '/curriculum/lab/lab-periodic-table'],
  ['quran-hub', '/curriculum/quran'],
  ['quran-surah', '/curriculum/quran/1'],
  ['english-hub', '/curriculum/english?grade=1'],
  ['english-lesson', '/curriculum/english/kbl-g1-eng-s1-nccd-u0_l1'],
  ['play-hub', '/play'],
  ['play-flags', '/play/flags'],
  ['profile', '/profile'],
  ['today', '/'],
  ['create', '/'], // the same page since 2026-12-08: the teacher's landing is the Create tab
  ['my-classes', '/my-classes'], // the Classes tab inside the bar (/classes is the stack screen)
  ['library-tab', '/curriculum'], // the Library tab
  ['tools', '/ai-tools'],
  ['plans', '/teaching-plans'],
  ['evaluations', '/evaluations', RICH],
  ['settings', '/settings'],
  ['classes', '/classes'],
  ['quiz-tool', '/ai-tools/quiz'],
  ['slides-tool', '/ai-tools/slides'],
  ['worksheet-tool', '/ai-tools/worksheet'],
  ['plan-tool', '/ai-tools/lesson-plan'],
  ['activity-tool', '/ai-tools/activity'],
  // Class and exam screens, with data (see the rich stubs above).
  ['class-detail', '/classes/c1', RICH],
  ['class-detail-roster', '/classes/c1', { ...RICH, setup: scrollToText('محمد عبد الرحمن الخطيب العلي') }],
  ['class-detail-skills', '/classes/c1?tab=skills', RICH],
  ['class-detail-materials', '/classes/c1', { ...RICH, setup: clickText('الملفات', 'Files') }],
  ['class-detail-exams', '/classes/c1', { ...RICH, setup: clickText('الامتحانات', 'Exams') }],
  ['class-detail-homework', '/classes/c1?tab=homework', RICH],
  ['class-student', '/classes/c1/student/s5', RICH],
  ['exam-new', '/evaluations/new', { ...RICH, setup: clickText('الرياضيات – الصف العاشر – الفصل الأول') }],
  ['exam-detail', '/evaluations/ev1', RICH],
  ['exam-detail-questions', '/evaluations/ev1', { ...RICH, setup: scrollToText('ثم اختر مجموعة الحل الصحيحة') }],
  ['exam-results', '/evaluations/ev1/results', { ...RICH, setup: clickText('تفاصيل الأخطاء', 'Where the answers went wrong') }],
  ['exam-results-rows', '/evaluations/ev1/results', { ...RICH, setup: scrollToText('سلمى هاني عيسى البطاينة') }],
  ['exam-answers-list', '/evaluations/ev1/answers', { ...RICH, setup: clickText('العاشر أ') }],
  ['exam-answers', '/evaluations/ev1/answers/s1?classId=c1', RICH],
  ['exam-answers-questions', '/evaluations/ev1/answers/s1?classId=c1', { ...RICH, setup: scrollToText('جد بُعدَي قاعدته') }],
  ['scan-class', '/evaluations/ev-paper/scan-class', RICH],
  ['scan-class-rows', '/evaluations/ev-paper/scan-class', { ...RICH, setup: pickPhotos }],
];
// ONLY=library,profile shoots a subset. REDUCED=1 emulates prefers-reduced-motion
// and shoots as soon as the splash is gone: with reduced motion nothing may still
// be on its way in, so a card caught half-faded there is a bug.
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const REDUCED = process.env.REDUCED === '1';
// SCROLL=900 wheels the page down that many px before the shot, for what sits below the fold.
const SCROLL = Number(process.env.SCROLL ?? 0);
// UI_LANG=en shoots the English (left-to-right) UI; the file names then carry `-en`.
const UI_LANG = process.env.UI_LANG === 'en' ? 'en' : 'ar';
// PHONE360=1 adds a 360-wide phone, the narrowest the bar has to fit in.
const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  ...(process.env.PHONE360 === '1' ? [{ name: 'phone360', width: 360, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }] : []),
  { name: 'desktop', width: 1366, height: 860, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
];

let browser;
try { browser = await chromium.launch(); }
catch { browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); }

for (const colorScheme of ['light', 'dark']) {
  for (const vp of VIEWPORTS) {
    for (const [name, path, opts = {}] of ROUTES) {
      if (ONLY && !ONLY.has(name)) continue;
      const { name: _vpName, width, height, ...device } = vp;
      const ctx = await browser.newContext({
        ...device, viewport: { width, height }, locale: UI_LANG === 'en' ? 'en-US' : 'ar-JO', colorScheme,
        reducedMotion: REDUCED ? 'reduce' : 'no-preference',
      });
      await ctx.addInitScript(([who, lang]) => {
        localStorage.setItem('@iqra_language', lang);
        localStorage.setItem('@iqra_intro_seen_v1', '1');
        localStorage.setItem('@iqra_tour_off_v1', '1'); // the first-run tour would dim every screenshot
        localStorage.setItem('iqra_access_token', 'fake');
        localStorage.setItem('iqra_refresh_token', 'fake');
        localStorage.setItem('@iqra_user_snapshot_v1', JSON.stringify(who));
      }, [teacher, UI_LANG]);
      await ctx.route('**/api/**', (route) => {
        const p = new URL(route.request().url()).pathname.replace(/^\/api/, '');
        const rich = opts.rich ? richStub(p, route.request().method()) : undefined;
        if (rich !== undefined) {
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rich) });
        }
        // /library is a list too (resources.tsx maps it) though its path does not end in s
        // A few endpoints wrap their list; the rest are bare lists (/…s, /library) or objects.
        const SHAPED = { '/auth/me': teacher, '/schedule': { periods: [], slots: [] }, '/classes': { classes: CLASSES }, '/evaluations': { evaluations: [] }, '/teaching-plans': { plans: [] } };
        const body = p in SHAPED ? SHAPED[p] : (/s$/.test(p) || p === '/library') ? [] : {};
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      });
      const page = await ctx.newPage();
      // DEBUG=1 prints uncaught page errors: a stub with the wrong shape shows as «Something went wrong».
      if (process.env.DEBUG === '1') {
        page.on('pageerror', (e) => console.log(`  pageerror ${name}: ${String(e.message).slice(0, 200)}`));
        page.on('console', (m) => { if (m.type() === 'error') console.log(`  console ${name}: ${m.text().slice(0, 300)}`); });
      }
      try {
        await page.goto(BASE + path, { waitUntil: 'networkidle', timeout: 30000 });
        // AppSplash stays >= MIN_VISIBLE_MS (800), fades FADE_OUT_MS (280), then unmounts
        const splash = page.locator('[role="progressbar"][aria-label="Iqrra"]');
        await splash.waitFor({ state: 'attached', timeout: 3000 }).catch(() => {});
        await splash.waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
        // Entrance staggers up to 6 × 40ms + 220ms; 500ms covers it. Reduced motion gets no wait.
        if (!REDUCED) await page.waitForTimeout(500);
        const stuck = (await splash.count()) > 0;
        if (opts.setup) await opts.setup(page);
        if (SCROLL) {
          await page.mouse.move(width / 2, height / 2);
          await page.mouse.wheel(0, SCROLL);
          await page.waitForTimeout(400);
        }
        await page.screenshot({ path: `${OUT}/${REDUCED ? 'reduced-' : ''}${colorScheme}-${vp.name}-${name}${SCROLL ? '-scrolled' : ''}${UI_LANG === 'en' ? '-en' : ''}.png` });
        console.log(`${colorScheme} ${vp.name} ${name}${UI_LANG === 'en' ? ' en' : ''}${stuck ? ' SPLASH' : ''}`);
      } catch (e) {
        console.log(`${colorScheme} ${vp.name} ${name} FAILED ${String(e.message).slice(0, 80)}`);
      }
      await ctx.close();
    }
  }
}
await browser.close();
