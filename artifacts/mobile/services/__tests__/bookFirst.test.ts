import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadBookLesson, packKey, type BookPackFile } from '@workspace/curriculum/book-lessons';
import { bookItemsForLesson, displayMath } from '@workspace/curriculum/bookItems';
import { getLessonById } from '../knowledgeBase.ts';
import { classifyVerifiableTopic } from '@workspace/math-verify';
import { figureAnswerAgrees, resolveFigure } from '@workspace/figure';
import {
  bookActivity, bookDeck, bookLessonFor, bookLessonPlan, bookQuiz, bookWorksheet, composeBookFirst, emptyQuiz, emptyWorksheet, EXTERNAL_NOTE, external,
} from '../ai/bookFirst.ts';
import { MockAIService } from '../ai/generators.ts';
import { buildLessonDeck } from '../lessonSlides.ts';
import type { ActivityOutput, AIRequest, ClassroomActivity, LessonPlanOutput, QuizOutput, WorksheetOutput } from '../ai/AIService.ts';

const LESSON = 'kbl-g1-math-s1-nccd-u1_l6';
const req: AIRequest = { grade: 'الصف الأول', subject: 'الرياضيات', topic: 'الأعداد الزوجية والفردية', lessonId: LESSON, numQuestions: 12 };
const pack = (await loadBookLesson(LESSON))!;
const EXTERNAL = /مصدر خارجي/;

/** Every authored pack in the folder, so a grade task's file is checked without editing this test. */
const DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../../lib/curriculum/src/data/book-lessons');
const files: [string, BookPackFile][] = await Promise.all(
  readdirSync(DIR).filter(f => f.endsWith('.ts')).map(async f => [f, (await import(pathToFileURL(join(DIR, f)).href)).default as BookPackFile]),
);

test('every pack: real lessons, drawable figures, keys that fit, every goal covered', async () => {
  assert.ok(files.length > 0);
  for (const [name, file] of files) {
    for (const lesson of file.lessons) {
      const at = `${name} ${lesson.lessonId}`;
      const kb = getLessonById(lesson.lessonId);
      assert.ok(kb, `${at}: no such lesson`);
      assert.ok(packKey(lesson.lessonId), at);
      assert.equal((await loadBookLesson(lesson.lessonId))?.lessonId, lesson.lessonId, `${at}: not in PACKS`);
      const goals = kb.objectives.length;
      // A science lesson can miss a goal: questions needing a picture or with a doubtful key are left out.
      if (/-math-/.test(lesson.lessonId)) for (let g = 0; g < goals; g++) assert.ok(lesson.questions.some(q => q.goals.includes(g)), `${at}: goal ${g} has no question`);
      const ids = lesson.questions.map(q => q.id);
      assert.equal(new Set(ids).size, ids.length, `${at}: duplicate ids`);
      for (const x of [...lesson.definitions, ...lesson.examples, ...lesson.questions]) {
        if (x.visual) assert.ok(resolveFigure(x.visual), `${at}: ${JSON.stringify(x.visual)} is refused by the figure gate`);
      }
      for (const q of lesson.questions) {
        assert.ok(q.stem && q.answer && q.page > 0, `${at} ${q.id}`);
        assert.ok(q.goals.every(g => g >= 0 && g < goals), `${at} ${q.id}: goal out of range`);
        if (q.options) assert.ok(q.options.includes(q.answer), `${at} ${q.id}: answer is not an option`);
        if (q.visual) assert.ok(figureAnswerAgrees(resolveFigure(q.visual)!, q.answer), `${at} ${q.id}: key does not fit its drawing`);
      }
    }
  }
});

const quiz: QuizOutput = {
  title: 'ق', duration: 10, totalPoints: 2, questions: [
    { id: 'x', type: 'multiple_choice', text: 'سؤال مولَّد', options: ['أ', 'ب'], correctAnswer: 'أ', points: 1, explanation: '' },
    { id: 'y', type: 'short_answer', text: 'سؤال آخر', correctAnswer: '٢', points: 1, explanation: '' },
  ],
};

test('quiz: book questions first with their page, the rest labelled', () => {
  const out = bookQuiz(quiz, pack, req);
  const book = out.questions.filter(q => /كتاب/.test(q.text) && !EXTERNAL.test(q.text));
  assert.equal(book.length, pack.questions.length);
  assert.ok(book.some(q => q.visual));
  assert.ok(out.questions.filter(q => !book.includes(q)).every(q => EXTERNAL.test(q.text)));
  assert.equal(out.totalPoints, out.questions.length);
  // Fewer asked than the book holds: book only.
  const short = bookQuiz(quiz, pack, { ...req, numQuestions: 3 });
  assert.equal(short.questions.length, 3);
  assert.ok(short.questions.every(q => !EXTERNAL.test(q.text)));
  // A lesson with no pack: everything is labelled.
  assert.ok(bookQuiz(quiz, null, req).questions.every(q => EXTERNAL.test(q.text)));
});

const sheet: WorksheetOutput = {
  title: 'و', instructions: '', sections: [{ type: 'short_answer', title: 'تمارين', questions: [{ text: 'مولَّد', answer: '١', points: 1 }] }],
  answerKey: [{ num: 1, answer: '١' }],
};

test('worksheet: the book example and section, then the external section, key in step', () => {
  const out = bookWorksheet(sheet, pack, { ...req, numQuestions: 14 });
  assert.ok(out.workedExample?.visual);
  assert.equal(out.sections[0]!.title, 'من الكتاب');
  assert.match(out.sections.at(-1)!.title, EXTERNAL);
  const all = out.sections.flatMap(s => s.questions);
  assert.equal(out.answerKey.length, all.length);
  assert.deepEqual(out.answerKey.map(k => k.num), all.map((_, i) => i + 1));
  assert.equal(out.answerKey.at(-1)!.answer, '١');
});

test('lesson plan and activity carry book text and drawings, and label their own prose', () => {
  const plan = bookLessonPlan({
    title: '', grade: '', subject: '', duration: 40, objectives: [], materials: [], introduction: 'مقدمة', mainActivity: 'عرض',
    guidedPractice: 'تدريب', independentPractice: 'مستقل', closure: 'ختام', assessment: 'تقويم', differentiation: 'تمايز', homework: 'واجب',
  } satisfies LessonPlanOutput, pack, req);
  assert.match(plan.introduction, EXTERNAL);
  assert.match(plan.mainActivity, /من الكتاب/);
  assert.match(plan.mainActivity, EXTERNAL);
  assert.ok((plan.bookVisuals?.length ?? 0) > 0);
  const activity = bookActivity({
    title: '', activityType: 'game', totalDuration: 10, objective: '', groupSize: '', materials: [],
    steps: [{ stepNumber: 1, title: 'ابدأ', description: 'د', durationMin: 5 }], teacherTips: ['ن'], differentiation: 'ت', assessment: 'ق',
  } satisfies ActivityOutput, pack, req);
  assert.equal(activity.steps.length, pack.activities[0]!.steps.length + 1);
  assert.match(activity.steps.at(-1)!.title, EXTERNAL);
  assert.ok(activity.bookVisuals?.length);
});

test('deck: book slides after the cover and outcomes, generated slides labelled', () => {
  const deck = {
    slides: [
      { slideNumber: 1, type: 'intro', title: 'غلاف', content: '', durationSeconds: 0 },
      { slideNumber: 2, type: 'intro', title: 'النتاجات', content: '', durationSeconds: 0, fromBook: true },
      { slideNumber: 3, type: 'summary', title: 'ملخص', content: '', durationSeconds: 0 },
    ],
  } as unknown as ClassroomActivity;
  const out = bookDeck(deck, pack, req);
  assert.equal(out.slides[2]!.fromBook, true);
  assert.ok(out.slides.some(s => s.visual?.kind === 'figure'));
  assert.match(out.slides.at(-1)!.title, EXTERNAL);
  assert.deepEqual(out.slides.map(s => s.slideNumber), out.slides.map((_, i) => i + 1));
});

test('the note is added once', () => {
  assert.equal(external(external('س', true), true), `(${EXTERNAL_NOTE.ar})\nس`);
});

test('grade 10 lessons get their committed book items', async () => {
  const found = await bookLessonFor('kbl-math-s2-nccd-u6_l1');
  assert.ok(found && found.questions.length > 0);
});

test('a grade 10 question the server already filled from the book is neither repeated nor labelled external', async () => {
  const id = 'kbl-math-s2-nccd-u6_l1';
  const pack = await bookLessonFor(id);
  const item = bookItemsForLesson(id)[0]!;
  // As `api-server/src/lib/bookPractice.ts` writes it.
  const text = displayMath(`${item.instruction}\n${item.stem}`);
  const out: QuizOutput = { title: 't', duration: 10, totalPoints: 1, questions: [{ id: 'q', type: 'short_answer', text, correctAnswer: 'x', points: 1, explanation: '' }] };
  const got = bookQuiz(out, pack, { ...req, lessonId: id, numQuestions: 20 });
  assert.equal(got.questions.filter(q => q.text.includes(text)).length, 1);
  assert.ok(!got.questions.some(q => q.text.includes(EXTERNAL_NOTE.ar) || q.text.includes('مصدر خارجي')));
});

test('end to end: the five offline tools on a Grade 1 lesson carry the book and label the rest', async () => {
  const lesson = getLessonById('kbl-g1-math-s1-nccd-u1_l6')!;
  const pack = (await bookLessonFor(lesson.id))!;
  const ai = new MockAIService();
  const req = {
    topic: lesson.titleAr, subject: 'الرياضيات', grade: 'الصف الأول', language: 'arabic' as const,
    lessonId: lesson.id, numQuestions: 8, duration: 45,
  };
  const printed = JSON.stringify([
    bookQuiz(await ai.generateQuiz(req), pack, req),
    bookWorksheet(await ai.generateWorksheet(req), pack, req),
    bookLessonPlan(await ai.generateLessonPlan(req), pack, req),
    bookActivity(await ai.generateActivity(req), pack, req),
    bookDeck(buildLessonDeck(lesson.titleAr, true, { lesson, subject: 'الرياضيات', grade: 'الصف الأول' }), pack, req),
  ].map(out => {
    const text = JSON.stringify(out);
    assert.match(text, /كتاب الطالب ص ٣٨|كتاب الطالب ص ٣٩/);
    assert.match(text, /"(visual|bookVisuals)"/);
    return out;
  }));
  assert.match(printed, EXTERNAL);
});

test('a source note never reaches the symbolic parser', () => {
  const plain = 'أوجد مشتقة f(x) = x² + 3x';
  for (const note of ['(مصدر خارجي)', '(كتاب الطالب ص ٦٨)', '(Student book p. 68)']) {
    assert.deepEqual(classifyVerifiableTopic(`${plain} ${note}`), classifyVerifiableTopic(plain));
  }
});

test('grade 10 book keys are the computed ones, cited from their own book', async () => {
  const pack = (await bookLessonFor('kbl-math-s2-nccd-u6_l2'))!;
  assert.ok(!pack.questions.some(q => /27x8/.test(q.answer)), 'a flattened exponent reached a key');
  assert.ok(pack.questions.every(q => q.cite?.ar));
});

test('the prior-knowledge review is on top of the picked count', () => {
  const q = (text: string) => ({ text, answer: 'أ', points: 1 });
  const out = bookWorksheet({
    title: 't', sections: [
      { type: 'short_answer', title: 'مراجعة سابقة', questions: [q('r1'), q('r2')] },
      { type: 'short_answer', title: 'أ', questions: [q('a'), q('b'), q('c')] },
    ],
    answerKey: [1, 2, 3, 4, 5].map(num => ({ num, answer: 'أ' })),
  } as never, null, { topic: 't', subject: 'الرياضيات', grade: 'g', language: 'arabic', numQuestions: 3 } as never);
  assert.equal(out.sections.reduce((n, s) => n + s.questions.length, 0), 5);
  assert.deepEqual(out.answerKey.map(k => k.num), [1, 2, 3, 4, 5]);
});

test('science: the five offline tools carry the printed questions with their page and label the rest', async () => {
  for (const [id, subject] of [
    ['kbl-biology-s1-nccd-u1_l1', 'العلوم الحياتية'],
    ['kbl-chem-s1-nccd-u1_l1', 'الكيمياء'],
    ['kbl-earth-science-s1-nccd-u1_l1', 'علوم الأرض والبيئة'],
    ['kbl-phys-s1-nccd-u1_l1', 'الفيزياء'],
  ] as const) {
    const lesson = getLessonById(id)!;
    const pack = (await bookLessonFor(id))!;
    const ai = new MockAIService();
    const req = { topic: lesson.titleAr, subject, grade: 'الصف العاشر', language: 'arabic' as const, lessonId: id, numQuestions: 8, duration: 45 };
    const stems = pack.questions.map(q => q.stem);
    for (const out of [
      await composeBookFirst(req, pack, bookQuiz, () => ai.generateQuiz(req), emptyQuiz),
      await composeBookFirst(req, pack, bookWorksheet, () => ai.generateWorksheet(req), emptyWorksheet),
      await composeBookFirst(req, pack, bookWorksheet, () => ai.generateHomework(req), emptyWorksheet),
      bookLessonPlan(await ai.generateLessonPlan(req), pack, req),
      bookActivity(await ai.generateActivity(req), pack, req),
      bookDeck(buildLessonDeck(lesson.titleAr, true, { lesson, subject, grade: 'الصف العاشر' }), pack, req),
    ]) {
      const text = JSON.stringify(out);
      assert.ok(stems.some(s => text.includes(JSON.stringify(s).slice(1, -1))), `${id}: no printed question`);
      assert.match(text, /كتاب الطالب ص/);
      assert.ok(!text.includes('f(x)'), `${id}: maths content`);
    }
    assert.match(JSON.stringify(bookActivity(await ai.generateActivity(req), pack, req)), EXTERNAL);
  }
});

test('a goal from the catalog is the book’s; one the app or a model wrote is labelled', () => {
  const lesson = getLessonById('kbl-chem-s1-nccd-u1_l1')!;
  const own = { ...req, subject: 'الكيمياء', lessonId: lesson.id };
  const bookGoal = lesson.objectives[0]!;
  const plan = bookLessonPlan({ objectives: [bookGoal, 'نتاج مخترع'], materials: [] } as unknown as LessonPlanOutput, null, own);
  assert.equal(plan.objectives[0], bookGoal);
  assert.match(plan.objectives[1]!, EXTERNAL);
  const activity = (objective: string) =>
    bookActivity({ objective, steps: [], teacherTips: [], materials: [], differentiation: '', assessment: '' } as unknown as ActivityOutput, null, own).objective;
  assert.equal(activity(bookGoal), bookGoal);
  assert.match(activity('هدف آخر'), EXTERNAL);
  // No lesson in the catalog: nothing can be the book's.
  assert.match(bookLessonPlan({ objectives: [bookGoal], materials: [] } as unknown as LessonPlanOutput, null, { ...own, lessonId: undefined }).objectives[0]!, EXTERNAL);
});

test('a lesson with many questions does not pour them all into the plan', async () => {
  const id = 'kbl-phys-s1-nccd-u1_l1';
  const pack = (await bookLessonFor(id))!;
  const plan = bookLessonPlan({ objectives: [], materials: [] } as unknown as LessonPlanOutput, pack, { ...req, subject: 'الفيزياء', lessonId: id });
  for (const block of [plan.guidedPractice, plan.independentPractice, plan.homework]) {
    assert.ok((block ?? '').split('\n• ').length <= 9, 'more than eight questions in one section');
  }
});
