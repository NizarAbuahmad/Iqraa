/**
 * Book first. Every output of the five tools (lesson plan, worksheet and
 * homework, quiz, slides, activity) passes through here: the lesson's book pack
 * goes in first, and whatever the generators wrote themselves is labelled as an
 * external resource. One place, used for the live and the offline path alike,
 * so the two cannot disagree. Pure apart from `bookLessonFor`.
 *
 * The labels are written into the text itself, so every surface that prints the
 * text (screen, PDF, Word, plain text, PPTX) carries them with no work of its own.
 */
import { bookCitation, bookItemsForLesson, bookPrompt, displayMath } from '@workspace/curriculum/bookItems';
import { loadBookLesson, type BookLesson, type BookQuestion, type BookVisual } from '@workspace/curriculum/book-lessons';
import { BOOK_ANSWER_DRAWINGS } from '@workspace/curriculum/bookAnswerDrawings';
import { resolveFigure, type Figure } from '@workspace/figure';

import { EXTERNAL_NOTE } from '../externalNote.ts';
import { getLessonById } from '../knowledgeBase.ts';
import { QUIZ_TYPE_ORDER } from '../quizPaper.ts';
import type {
  ActivityOutput, ActivitySlide, AIRequest, ClassroomActivity, LessonPlanOutput,
  QuizOutput, QuizQuestion, WorksheetOutput, WorksheetQuestion,
} from './AIService.ts';

export { EXTERNAL_NOTE };
const EXTERNAL_SHORT = { ar: 'مصدر خارجي', en: 'external resource' };

const arDigits = (n: number) => String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!);

/** The caption under a plan's n-th book drawing, and how its text points at it: one string so the two cannot drift. */
export const drawingLabel = (index: number, ar: boolean) => (ar ? `الرسم ${arDigits(index + 1)}` : `Drawing ${index + 1}`);
export const citePage = (page: number, ar: boolean, book?: 'exercise') =>
  book
    ? (ar ? `كتاب التمارين ص ${arDigits(page)}` : `Exercise book p. ${page}`)
    : (ar ? `كتاب الطالب ص ${arDigits(page)}` : `Student book p. ${page}`);
const cited = (text: string, page: number, ar: boolean, book?: 'exercise') => `${text} (${citePage(page, ar, book)})`;
const citation = (q: BookQuestion, ar: boolean) => q.cite?.[ar ? 'ar' : 'en'] ?? citePage(q.page, ar, q.book);
const citedQuestion = (q: BookQuestion, ar: boolean) => `${q.stem} (${citation(q, ar)})`;

/** Adds the external note once; a text that already carries it is returned as is. */
export function external(text: string, ar: boolean, short = false): string {
  const note = (short ? EXTERNAL_SHORT : EXTERNAL_NOTE)[ar ? 'ar' : 'en'];
  if (!text || text.includes((EXTERNAL_SHORT)[ar ? 'ar' : 'en']) || text.includes(EXTERNAL_NOTE[ar ? 'ar' : 'en'])) return text;
  // A block takes the note on top, so it marks where the book's part (above it) ends.
  return short ? `${text} (${note})` : `(${note})\n${text}`;
}

const isArabic = (req: Pick<AIRequest, 'language'>) => req.language !== 'english';

/** The goals the lesson's book prints (the catalog copies them); any other goal was written by the app or a model. */
function bookGoals(lessonId: string | undefined): Set<string> {
  return new Set((lessonId ? getLessonById(lessonId)?.objectives ?? [] : []).map(o => o.trim()));
}
const goalLabeller = (req: Pick<AIRequest, 'lessonId' | 'language'>) => {
  const printed = bookGoals(req.lessonId);
  const ar = isArabic(req);
  return (text: string) =>
    text && text.split('\n').every(line => printed.has(line.replace(/^[•\-\s]+/, '').trim())) ? text : external(text, ar, true);
};

/** A lesson can print thirty questions; a plan section quotes this many, spread over the goals. */
const PLAN_QUESTIONS = 8;

const figureOf = (visual: BookVisual | undefined): Figure | undefined => (visual ? resolveFigure(visual) ?? undefined : undefined);

/**
 * The pack for a lesson: an authored one, else (Grade 10) the book items the
 * repo already holds, as short answers. Null when the lesson has neither.
 */
export async function bookLessonFor(lessonId: string | null | undefined): Promise<BookLesson | null> {
  const pack = await loadBookLesson(lessonId);
  if (pack) return pack;
  // A choice item needs its key among its options.
  const items = bookItemsForLesson(lessonId).filter(i => i.kind !== 'unit-test-mcq' || (i.options ?? []).includes(i.computedAnswer));
  if (!lessonId || items.length === 0) return null;
  return {
    lessonId,
    definitions: [],
    examples: [],
    activities: [],
    questions: items.map(i => ({
      id: i.id,
      // The server fills live Grade 10 papers from these items (`lib/bookPractice.ts`): the stem is written the same
      // way here, so one it already placed is recognised, not repeated or labelled external.
      ...(i.kind === 'unit-test-mcq'
        ? { type: 'multiple_choice' as const, options: i.options!.map(displayMath) }
        : { type: 'short_answer' as const }),
      stem: displayMath(bookPrompt(i)),
      // Never `printedAnswer`: that is the PDF text layer, which flattens exponents and fractions.
      answer: displayMath(i.computedAnswer),
      cite: { ar: bookCitation(i, 'ar'), en: bookCitation(i, 'en') },
      ...(i.visual ? { visual: i.visual } : {}),
      goals: [],
      page: i.source.bookPage,
      part: 'practice' as const,
    })),
  };
}

/** One question per goal in turn, so a short paper still covers every goal. */
export function byGoal(questions: readonly BookQuestion[]): BookQuestion[] {
  const left = [...questions];
  const out: BookQuestion[] = [];
  const goals = [...new Set(questions.flatMap(q => q.goals))].sort((a, b) => a - b);
  while (left.length > 0) {
    const before = out.length;
    for (const goal of goals) {
      const i = left.findIndex(q => q.goals.includes(goal));
      if (i >= 0) out.push(...left.splice(i, 1));
    }
    if (out.length === before) out.push(...left.splice(0));
  }
  return out;
}

const stemKey = (s: string) => s.replace(/[ً-ْٰ\s()؟?.،:]/g, '');

function wanted(pack: BookLesson | null, req: Pick<AIRequest, 'questionTypes' | 'regenerate'>): BookQuestion[] {
  if (!pack) return [];
  const types = req.questionTypes ?? [];
  const all = byGoal(pack.questions.filter(q => types.length === 0 || (types as readonly string[]).includes(q.type)));
  if (!req.regenerate || all.length < 2) return all;
  const start = 1 + Math.floor(Math.random() * (all.length - 1));
  return [...all.slice(start), ...all.slice(0, start)];
}

/**
 * `generate`, then `compose`. The offline generators refuse a lesson they hold no question bank for
 * (every Grade 10 science lesson's quiz and worksheet, offline); with a pack the paper is the book alone,
 * built on `empty`. A pack that holds none of the asked kinds leaves the refusal standing.
 */
export async function composeBookFirst<T>(
  req: AIRequest,
  pack: BookLesson | null,
  compose: (out: T, pack: BookLesson | null, req: AIRequest) => T,
  generate: () => Promise<T>,
  empty?: (req: AIRequest) => T,
): Promise<T> {
  let out: T;
  try {
    out = await generate();
  } catch (e) {
    const noBank = (e as { code?: unknown } | null)?.code === 'no_question_bank';
    if (!noBank || !empty || wanted(pack, req).length === 0) throw e;
    const sized = { ...req, numQuestions: req.numQuestions ?? 10 };
    return compose(empty(sized), pack, sized);
  }
  return compose(out, pack, req);
}

export const emptyQuiz = (req: AIRequest): QuizOutput =>
  ({ title: req.topic, duration: req.duration ?? 15, totalPoints: 0, questions: [] });
export const emptyWorksheet = (req: AIRequest): WorksheetOutput =>
  ({ title: req.topic, instructions: '', sections: [], answerKey: [] });

export function bookQuiz(out: QuizOutput, pack: BookLesson | null, req: AIRequest): QuizOutput {
  const ar = isArabic(req);
  const n = req.numQuestions ?? out.questions.length;
  const book: QuizQuestion[] = wanted(pack, req).slice(0, n).map(q => {
    const visual = figureOf(q.visual);
    return {
      id: q.id,
      type: q.type,
      text: citedQuestion(q, ar),
      ...(q.options ? { options: q.options } : {}),
      correctAnswer: q.answer,
      points: out.questions.find(o => o.type === q.type)?.points ?? 1,
      explanation: citation(q, ar),
      ...(visual ? { visual } : {}),
    };
  });
  const used = new Set((pack?.questions ?? []).map(q => stemKey(q.stem)));
  const extra = out.questions
    .filter(q => !used.has(stemKey(q.text)))
    .slice(0, Math.max(0, n - book.length))
    .map(q => ({ ...q, text: external(q.text, ar, true) }));
  const order = (q: QuizQuestion) => QUIZ_TYPE_ORDER.indexOf(q.type);
  const questions = [...book, ...extra].sort((a, b) => order(a) - order(b));
  const { shortfall, ...rest } = out;
  return {
    ...rest,
    questions,
    totalPoints: questions.reduce((sum, q) => sum + q.points, 0),
    ...(questions.length < n ? { shortfall: { requested: n, produced: questions.length } } : {}),
  };
}

const isReview = (s: WorksheetOutput['sections'][number]) => /مراجعة سابقة|Prior knowledge/i.test(s.title);
const FORMAT_TYPES: readonly string[] = ['match', 'order', 'spot_error', 'graph'];

export function bookWorksheet(out: WorksheetOutput, pack: BookLesson | null, req: AIRequest): WorksheetOutput {
  const ar = isArabic(req);
  const count = (list: WorksheetOutput['sections']) => list.reduce((s, x) => s + x.questions.length, 0);
  const formatCount = count(out.sections.filter(s => FORMAT_TYPES.includes(s.type)));
  // The worked example counts inside the number the teacher picked; the review is on top of it.
  const total = req.numQuestions ?? count(out.sections.filter(s => !isReview(s))) + (out.workedExample ? 1 : 0);
  const example = pack?.examples[0];
  const exampleVisual = figureOf(example?.visual);
  const workedExample = example
    ? { problem: cited(example.problem, example.page, ar), steps: example.steps, answer: example.answer, ...(exampleVisual ? { visual: exampleVisual } : {}) }
    : out.workedExample && { ...out.workedExample, problem: external(out.workedExample.problem, ar) };
  const room = Math.max(0, total - (workedExample ? 1 : 0));

  const book: WorksheetQuestion[] = wanted(pack, req).slice(0, Math.max(0, room - formatCount)).map(q => {
    const visual = figureOf(q.visual);
    return {
      text: citedQuestion(q, ar),
      ...(q.options ? { options: q.options } : {}),
      answer: q.answer,
      points: 1,
      ...(visual ? { visual } : {}),
    };
  });

  const used = new Set((pack?.questions ?? []).map(q => stemKey(q.stem)));
  let left = Math.max(0, room - book.length - formatCount);
  let oldNum = 0;
  const review: WorksheetOutput['sections'] = [];
  const reviewKey: WorksheetOutput['answerKey'] = [];
  const rest: WorksheetOutput['sections'] = [];
  const restKey: WorksheetOutput['answerKey'] = [];
  for (const section of out.sections) {
    const whole = isReview(section) || FORMAT_TYPES.includes(section.type);
    const questions: WorksheetQuestion[] = [];
    for (const q of section.questions) {
      oldNum += 1;
      if (!whole) {
        if (left <= 0 || used.has(stemKey(q.text))) continue;
        left -= 1;
      }
      questions.push(q);
      const entry = out.answerKey.find(k => k.num === oldNum);
      (isReview(section) ? reviewKey : restKey).push(entry ?? { num: 0, answer: q.answer ?? '' });
    }
    if (questions.length) (isReview(section) ? review : rest).push({ ...section, title: external(section.title, ar, true), questions });
  }
  const sections: WorksheetOutput['sections'] = [
    ...review,
    ...(book.length ? [{ type: 'mixed' as const, title: ar ? 'من الكتاب' : 'From the book', questions: book }] : []),
    ...rest,
  ];
  // Every consumer resolves a key by the question's flat position.
  const answerKey = [...reviewKey, ...book.map(q => ({ num: 0, answer: q.answer! })), ...restKey]
    .map((k, i) => ({ ...k, num: i + 1 }));
  const produced = count(sections) - count(review) + (workedExample ? 1 : 0);
  const { shortfall, workedExample: _old, ...base } = out;
  return {
    ...base,
    ...(workedExample ? { workedExample } : {}),
    sections,
    answerKey,
    ...(produced < total ? { shortfall: { requested: total, produced } } : {}),
  };
}

const PLAN_PROSE = ['priorReview', 'introduction', 'mainActivity', 'guidedPractice', 'independentPractice', 'closure', 'assessment', 'differentiation', 'homework'] as const;

/** Every drawing the pack's blocks refer to, once each, in page order. */
function packVisuals(pack: BookLesson): Figure[] {
  const all = [...pack.definitions, ...pack.examples, ...pack.questions]
    .map(x => figureOf(x.visual))
    .filter((f): f is Figure => !!f);
  return [...new Map(all.map(f => [JSON.stringify(f), f])).values()].slice(0, 8);
}

export function bookLessonPlan(out: LessonPlanOutput, pack: BookLesson | null, req: AIRequest): LessonPlanOutput {
  const ar = isArabic(req);
  const plan: LessonPlanOutput = { ...out };
  if (plan.objectives) plan.objectives = plan.objectives.map(goalLabeller(req));
  for (const key of PLAN_PROSE) {
    if (plan[key]) plan[key] = external(plan[key]!, ar);
  }
  if (plan.ministryRoles) {
    plan.ministryRoles = plan.ministryRoles.map(r => ({ teacher: external(r.teacher, ar, true), learner: external(r.learner, ar, true) }));
  }
  if (!pack) return plan;

  const visuals = packVisuals(pack);
  const shown = visuals.map(f => JSON.stringify(f));
  // Several items can share one stem («أحوّط أزواجًا…»): the number says which drawing is whose.
  const drawingOf = (visual: BookVisual | undefined) => {
    const figure = figureOf(visual);
    const at = figure ? shown.indexOf(JSON.stringify(figure)) : -1;
    return at < 0 ? '' : ` — ${drawingLabel(at, ar)}`;
  };
  const questions = (part: BookQuestion['part']) =>
    byGoal(pack.questions.filter(q => q.part === part)).slice(0, PLAN_QUESTIONS).map(q => `• ${citedQuestion(q, ar)}${drawingOf(q.visual)}`).join('\n');
  const put = (key: (typeof PLAN_PROSE)[number], heading: string, body: string) => {
    if (body) plan[key] = [`${heading}\n${body}`, plan[key]].filter(Boolean).join('\n\n');
  };
  put('mainActivity', ar ? 'من الكتاب:' : 'From the book:', [
    ...pack.definitions.map(d => `• ${d.term}: ${cited(d.text, d.page, ar)}`),
    ...pack.examples.map(e => `• ${ar ? 'مثال' : 'Example'}: ${cited(e.problem, e.page, ar)}\n${[...e.steps, e.answer].join('\n')}`),
    ...pack.activities.map(a => `• ${cited(a.title, a.page, ar)}\n${a.steps.join('\n')}`),
  ].join('\n'));
  put('guidedPractice', ar ? 'من الكتاب — أتحقق من فهمي:' : 'From the book — check:', questions('check'));
  put('independentPractice', ar ? 'من الكتاب — أحل المسألة:' : 'From the book — solve:', [questions('solve'), questions('practice')].filter(Boolean).join('\n').split('\n• ').slice(0, PLAN_QUESTIONS).join('\n• '));
  put('homework', ar ? 'من الكتاب — نشاط منزلي:' : 'From the book — at home:', questions('home'));
  if (visuals.length) plan.bookVisuals = visuals;
  const materials = pack.activities.flatMap(a => a.materials);
  plan.materials = [...new Set([...materials, ...plan.materials])];
  return plan;
}

export function bookActivity(out: ActivityOutput, pack: BookLesson | null, req: AIRequest): ActivityOutput {
  const ar = isArabic(req);
  const steps = out.steps.map(s => ({ ...s, title: external(s.title, ar, true) }));
  const prose = {
    objective: out.objective && goalLabeller(req)(out.objective),
    teacherTips: out.teacherTips.map(t => external(t, ar, true)),
    differentiation: external(out.differentiation, ar),
    assessment: external(out.assessment, ar),
  };
  if (!pack || req.activityVariant === 'warmup') return { ...out, ...prose, steps };

  const own = pack.activities[0];
  const bookSteps = own
    ? own.steps.map((description, i) => ({ title: cited(`${own.title} (${i + 1})`, own.page, ar), description }))
    : byGoal(pack.questions).slice(0, 3).map(q => ({ title: citation(q, ar), description: q.stem }));
  const visuals = packVisuals(pack);
  return {
    ...out,
    ...prose,
    materials: [...new Set([...(own?.materials ?? []), ...out.materials])],
    steps: [...bookSteps.map(s => ({ ...s, durationMin: 0 })), ...steps].map((s, i) => ({ ...s, stepNumber: i + 1 })),
    ...(visuals.length ? { bookVisuals: visuals } : {}),
  };
}

/**
 * Every slide that is not the book's takes the note — also the ones a screen adds after `bookDeck`
 * (lab sheets, attached resources, a searched video). Safe to run twice. The cover carries no content
 * to source; a divider only names a section.
 */
export function labelExternalSlides(slides: ActivitySlide[], ar: boolean): ActivitySlide[] {
  return slides.map((s, i) =>
    i === 0 || s.fromBook || s.type === 'divider' ? s : { ...s, title: external(s.title, ar, true) });
}

const answerDrawing = (questionId: string): { answerFigure?: Figure } => {
  const answerFigure = figureOf(BOOK_ANSWER_DRAWINGS[questionId]);
  return answerFigure ? { answerFigure } : {};
};

export function bookDeck(deck: ClassroomActivity, pack: BookLesson | null, req: Pick<AIRequest, 'language'>): ClassroomActivity {
  const ar = isArabic(req);
  const slide = (s: Omit<ActivitySlide, 'slideNumber' | 'durationSeconds' | 'fromBook'>, visual?: BookVisual): ActivitySlide => {
    const figure = figureOf(visual);
    return { ...s, slideNumber: 0, durationSeconds: 0, fromBook: true, ...(figure ? { visual: { kind: 'figure', figure } } : {}) };
  };
  const bookSlides = !pack ? [] : [
    ...pack.definitions.map(d => slide({ type: 'intro', title: d.term, content: cited(d.text, d.page, ar) }, d.visual)),
    ...pack.examples.map(e => slide({ type: 'intro', title: ar ? 'مثال من الكتاب' : 'Example from the book', content: `${cited(e.problem, e.page, ar)}\n\n${[...e.steps, e.answer].join('\n')}` }, e.visual)),
    ...byGoal(pack.questions).slice(0, 6).map(q => slide({
      type: 'question',
      title: ar ? 'من الكتاب' : 'From the book',
      content: citedQuestion(q, ar),
      answer: q.answer,
      ...(q.options ? { options: q.options, correctIndex: q.options.indexOf(q.answer) } : {}),
      // A drawing that IS the answer comes up with it, never with the question.
      ...answerDrawing(q.id),
    }, q.visual)),
  ];
  const labelled = labelExternalSlides(deck.slides, ar);
  // After the cover and the outcomes, before anything generated.
  let at = 1;
  while (at < labelled.length && labelled[at]!.fromBook) at += 1;
  return {
    ...deck,
    slides: [...labelled.slice(0, at), ...bookSlides, ...labelled.slice(at)].map((s, i) => ({ ...s, slideNumber: i + 1 })),
  };
}

/** What the live model is told about the pack, so it neither repeats nor contradicts it. */
export function bookContext(pack: BookLesson, ar: boolean): string {
  return [
    ar ? 'من كتاب الطالب لهذا الدرس (التزم بطريقته ورموزه، ولا تكرر هذه الأسئلة لأنها ستُضاف كما هي):'
      : "From this lesson's student book (follow its method and notation; do not repeat these questions, they are added as printed):",
    ...pack.definitions.map(d => `${d.term}: ${d.text}`),
    ...pack.examples.map(e => `${e.problem} → ${e.answer}`),
    ...pack.questions.map(q => `- ${q.stem}`),
  ].join('\n').slice(0, 2500);
}
