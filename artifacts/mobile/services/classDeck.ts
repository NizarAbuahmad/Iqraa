/**
 * Class Mode — turns prepared material into a projectable deck.
 *
 * Phase-1 classroom model: student phones are banned in Jordanian schools,
 * so the projector IS the interactive surface. Every question slide is
 * answered from the seat (hands raised, or mini whiteboards),
 * and the teacher reveals on the screen.
 *
 * Reuses the existing ActivitySlide contract so the presentation screen
 * renders these decks with no changes: 'question' slides already carry
 * options / correctIndex / verified.
 */
import { arCountPhrase } from './arCount.ts';
import type {
  ActivitySlide,
  ClassroomActivity,
  QuizOutput,
  WorksheetOutput,
  WorksheetQuestionFormat,
} from './ai/AIService.ts';
import type { KBLesson } from './knowledgeBase.ts';
import type { BookFigure } from './bookFigures.ts';
import { BOOK_FIGURE_MAX, bookFigureSlides, numberedBookTitles } from './lessonSlides.ts';
import type { FigureNoteReader } from './bookFigureNotes.ts';
import { toArabicDigits } from './labFormat.ts';
import { optionLetter } from './optionLabels.ts';
import { samplePlot } from './deckVisuals.ts';
import { isSlideFigureKind } from '@workspace/figure';
import { exprsMissingFromStem, normalizePlotExpr } from './ai/worksheetFormats.ts';
import { keyWorkingNote } from './worksheetWorking.ts';
import { withVisualAlt } from './visualAlt.ts';

const THINK_SECONDS = 45;

/** Class Challenge gives less thinking time — the timer is part of the game. */
const GAME_THINK_SECONDS = 30;

/** Questions between scoreboard breaks. Every question kills the pace; only at
 *  the end removes the comeback tension that makes the format work. */
const SCOREBOARD_EVERY = 3;

/**
 * Turn one question's verification outcome into slide fields.
 *
 * A missing outcome is not "unverified pending" — it is unverified, full stop,
 * and gets no badge. The projector's badge is the only thing standing between a
 * teacher and asserting to a room that a wrong answer was checked.
 */
function outcomeFields(
  outcome: { verifiedBy: 'symbolic' | 'bank'; computedAnswer?: string } | undefined,
): Pick<ActivitySlide, 'verified' | 'verifiedBy' | 'computedAnswer'> {
  if (!outcome) return { verified: false };
  return {
    verified: true,
    verifiedBy: outcome.verifiedBy,
    ...(outcome.computedAnswer ? { computedAnswer: outcome.computedAnswer } : {}),
  };
}

/**
 * An option letter the model baked into option or key text — «أ) », «B. ».
 * Letters only: a leading digit is often part of the answer («1.5»), and
 * stripping it made a wrong key «2.5» match an option «1.5».
 */
const LETTER_MARKER = /^\s*(?:هـ|[A-Za-z]|[أابجدهوزحطي])\s*[).\-–—:]\s*/;

/** A key that is nothing but an option's letter — «ب», «ب)», «C.». */
const BARE_LETTER = /^\s*(هـ|[A-Za-z]|[أابجدهوزحطي])\s*[).\-–—:]?\s*$/;

const LETTER_POSITION: Record<string, number> = {
  'أ': 0, 'ا': 0, 'ب': 1, 'ج': 2, 'د': 3, 'هـ': 4, 'ه': 4, 'و': 5, 'ز': 6, 'ح': 7, 'ط': 8, 'ي': 9,
};

/**
 * Which option the answer key names, or -1 when it names none.
 *
 * It used to fall back to `Math.max(0, findIndex(...))`, so a key that matched
 * no option became «option A is correct» and a class was shown the wrong
 * answer ticked green. Live AI makes that likely — options come back as
 * «أ) 3 / ب) 4» and the key as «ب) 4», «4» or just «ب». Resolved in order:
 * exact text, whitespace-insensitive text, text with option letters ignored on
 * either side, then a bare option letter by position. A bare NUMBER is not read
 * as a position: «2» that matches no option is a wrong key.
 */
export function indexOfAnswer(options: string[], answer: string | null | undefined): number {
  if (typeof answer !== 'string' || !answer.trim()) return -1;
  const exact = options.indexOf(answer);
  if (exact >= 0) return exact;
  const norm = (t: string) => t.trim().replace(/\s+/g, ' ');
  const spaced = options.findIndex(o => norm(o) === norm(answer));
  if (spaced >= 0) return spaced;
  const bare = (t: string) => norm(t.replace(LETTER_MARKER, ''));
  const unlettered = options.findIndex(o => bare(o) === bare(answer));
  if (unlettered >= 0) return unlettered;
  const letter = BARE_LETTER.exec(answer)?.[1];
  if (letter) {
    const pos = LETTER_POSITION[letter] ?? letter.toUpperCase().charCodeAt(0) - 65;
    if (pos >= 0 && pos < options.length) return pos;
  }
  return -1;
}

/**
 * The two rules every projected class-mode format shares: the question
 * appears and the timer starts, then everyone thinks silently before
 * answering. `introSlide` and `buildGameDeckFromQuiz`'s intro each add their
 * own answering mechanic on top of these (raise a hand vs. a team card), so
 * these two lines are the only ones that were ever duplicated between them.
 */
function sharedThinkingRules(isAr: boolean): string {
  return isAr
    ? '• يظهر السؤال ويبدأ المؤقت\n• الجميع يفكر بصمت'
    : '• The question appears and the timer starts\n• Everyone thinks silently';
}

function introSlide(titleAr: string, lessonTitle: string, isAr: boolean): ActivitySlide {
  return {
    slideNumber: 1,
    type: 'intro',
    title: isAr ? `📚 ${titleAr}` : `📚 ${titleAr}`,
    content: isAr
      ? `${lessonTitle}\n\nالقواعد:\n${sharedThinkingRules(true)}\n• عند انتهاء الوقت: ارفع يدك للإجابة\n• ثم نكشف الإجابة ونناقش`
      : `${lessonTitle}\n\nRules:\n${sharedThinkingRules(false)}\n• When time ends: raise your hand to answer\n• Then we reveal and discuss`,
    durationSeconds: 0,
  };
}

function summarySlide(n: number, lessonTitle: string, isAr: boolean): ActivitySlide {
  return {
    slideNumber: n,
    type: 'summary',
    title: isAr ? '🎉 أحسنتم!' : '🎉 Well done!',
    content: isAr
      ? `أنهينا مراجعة «${lessonTitle}».\n\nناقش مع زميلك:\n• أي سؤال كان الأصعب؟\n• ما الخطأ الذي فهمته الآن؟`
      : `We finished reviewing “${lessonTitle}”.\n\nDiscuss with a partner:\n• Which question was hardest?\n• Which mistake do you now understand?`,
    durationSeconds: 0,
  };
}

/** Objectives slide from the real curriculum book (النتاجات), when available. */
export function objectivesSlide(
  lesson: KBLesson | null,
  lessonTitle: string,
  isAr: boolean,
  slideNumber = 2,
): ActivitySlide | null {
  const objectives = lesson?.objectives ?? [];
  if (objectives.length === 0) return null;
  return {
    slideNumber,
    type: 'intro',
    title: isAr ? '🎯 نتاجات التعلم' : '🎯 Learning Outcomes',
    content: `${lessonTitle}\n\n${objectives.map(o => `• ${o}`).join('\n')}`,
    durationSeconds: 0,
  };
}

/**
 * Append the lesson's book figures, numbered to follow what is already there.
 *
 * Placed right after the objectives slide, which is where `buildLessonDeck`
 * and `assembleDeckSlides` both put them — "here is the lesson, here is how
 * your book draws it, now answer". Keeping the position identical across the
 * three deck builders is the point: a teacher who projects a worksheet and
 * then a quiz should not find the diagrams in a different place each time.
 */
function pushFigures(
  slides: ActivitySlide[],
  kbLessonId: string | null | undefined,
  isAr: boolean,
  figureUri?: (figure: BookFigure) => string | null,
  figureNote?: FigureNoteReader,
): void {
  for (const slide of numberedBookTitles(bookFigureSlides(kbLessonId, isAr, figureUri, BOOK_FIGURE_MAX, figureNote), isAr)) {
    slides.push({ ...slide, slideNumber: slides.length + 1 } as ActivitySlide);
  }
}

/**
 * Quiz → projectable deck. Multiple-choice questions become whole-class
 * response slides; open-ended ones become think-and-write prompts.
 */
export function buildDeckFromQuiz(
  quiz: QuizOutput,
  lessonTitle: string,
  isAr: boolean,
  opts?: {
    lesson?: KBLesson | null;
    /**
     * Whole-deck claim. Kept for callers that genuinely vouch for every key.
     * Prefer `outcomes`: a quiz mixes items the verifier can prove with ones it
     * cannot, so one boolean is wrong in one direction or the other — `true`
     * vouches for keys nobody checked, `false` hides the ones that were.
     */
    verified?: boolean;
    /** Per-question provenance, positionally aligned with quiz.questions. */
    outcomes?: (
      | { verifiedBy: 'symbolic' | 'bank'; computedAnswer?: string }
      | undefined
    )[];
    /**
     * Resolves a book figure to a loadable URI. Injected rather than imported
     * for the reason `bookFigureSlides` documents; omitting it yields no
     * figure slides, exactly as before.
     */
    figureUri?: (figure: BookFigure) => string | null;
    /** Reads a figure's approved note; see `LessonDeckOptions.figureNote`. Omitted → the real notes. */
    figureNote?: FigureNoteReader;
    /** Localised grade and subject for the deck header. Omitted leaves them
     *  blank — it used to stamp «الصف العاشر» on every deck, grade 1 included. */
    grade?: string;
    subject?: string;
  },
): ClassroomActivity {
  const slides: ActivitySlide[] = [introSlide(quiz.title, lessonTitle, isAr)];
  const objSlide = objectivesSlide(opts?.lesson ?? null, lessonTitle, isAr, slides.length + 1);
  if (objSlide) slides.push(objSlide);
  pushFigures(slides, opts?.lesson?.id, isAr, opts?.figureUri, opts?.figureNote);

  quiz.questions.forEach((q, i) => {
    const hasOptions = Array.isArray(q.options) && q.options.length >= 2;
    // A key that names none of the options cannot be ticked: it is shown as
    // an open question with the key as text, never as option A.
    const correct = hasOptions ? indexOfAnswer(q.options!, q.correctAnswer) : -1;
    const asChoice = hasOptions && correct >= 0;
    slides.push({
      slideNumber: slides.length + 1,
      type: asChoice ? 'question' : 'challenge',
      title: isAr ? `سؤال ${i + 1}` : `Question ${i + 1}`,
      // A drawing a slide cannot show is named in words (the slides spec draws it), so the stem is not orphaned.
      content: withVisualAlt(q.text, q.visual, isAr),
      ...(asChoice
        ? {
            options: q.options,
            correctIndex: correct,
            // Per-question outcome wins when supplied. `verifiedBy: 'bank'`
            // still shows a badge — it says the answer came from the reviewed
            // bank, which is a claim about provenance, not about proof.
            ...(opts?.outcomes
              ? outcomeFields(opts.outcomes[i])
              : { verified: opts?.verified === true }),
          }
        : { answer: hasOptions ? (q.correctAnswer ?? '') : q.correctAnswer }),
      durationSeconds: THINK_SECONDS,
      teacher: {
        expectedAnswer: q.correctAnswer ?? '',
        teachingTips: isAr
          ? 'الكل يجيب معًا عند انتهاء المؤقت — اقرأ توزيع الإجابات قبل الكشف.'
          : 'Everyone answers together when the timer ends — read the spread before revealing.',
        ...(q.explanation ? { commonMisconceptions: q.explanation } : {}),
      },
    });
  });

  slides.push(summarySlide(slides.length + 1, lessonTitle, isAr));

  return {
    activityName: quiz.title,
    activityType: 'class-mode-quiz',
    grade: opts?.grade?.trim() ?? '',
    subject: opts?.subject?.trim() ?? '',
    lesson: lessonTitle,
    duration: quiz.duration || 15,
    difficulty: 'standard',
    groupType: 'whole-class',
    learningObjective: isAr
      ? `مراجعة «${lessonTitle}» بإجابة كل الطلبة على كل سؤال`
      : `Review “${lessonTitle}” with every student answering every question`,
    materials: isAr
      ? ['شاشة عرض', 'ألواح صغيرة (اختياري)']
      : ['Projector', 'Mini whiteboards (optional)'],
    teacherPreparation: isAr
      ? 'اعرض الشاشة، شغّل المؤقت، والجميع يجيب من مقاعدهم.'
      : 'Project the screen, run the timer, everyone answers from their seat.',
    teacherNotes: [],
    answerKey: quiz.questions.map((q, i) =>
      isAr ? `سؤال ${i + 1}: ${q.correctAnswer}` : `Q${i + 1}: ${q.correctAnswer}`,
    ),
    printables: [],
    assessment: isAr
      ? 'توزيع الإجابات هو التقييم: أي خيار خاطئ يرتفع كثيرًا يحدد ما يجب إعادة شرحه.'
      : 'The spread of answers is the assessment: a frequent wrong option shows what to re-teach.',
    extensionChallenge: '',
    slides,
  };
}

/**
 * What the class reads for a structured worksheet question: the stem, then the
 * format's own lines laid out for a screen. **Nothing here is an answer** —
 * `pairs`, `order`, `wrongStep`, `fix` and `why` are never read, and the
 * graph's curve rides separately as `visual` + `visualOnReveal`. The key goes
 * in the slide's `answer`, which the presenter shows only on reveal.
 */
function formatDeckContent(f: WorksheetQuestionFormat, isAr: boolean): string {
  const num = (i: number) => (isAr ? toArabicDigits(String(i + 1)) : String(i + 1));
  const lines: string[] = [];
  switch (f.kind) {
    case 'match': {
      // Two blocks, never one row each: `right` is shuffled, so an arrow or a
      // shared row would tell the class left[i] pairs with right[i].
      f.left.forEach((l, i) => lines.push(`${num(i)}) ${l}`));
      lines.push('');
      f.right.forEach((r, i) => lines.push(`${optionLetter(i, isAr)}) ${r}`));
      break;
    }
    case 'order':
      f.steps.forEach((s, i) => lines.push(`${optionLetter(i, isAr)}) ${s}`));
      break;
    case 'spot_error':
      f.steps.forEach((s, i) => lines.push(`${num(i)}) ${s}`));
      break;
    case 'graph':
      // Only what the stem lacks, in the paper's latin «y = …».
      lines.push(...exprsMissingFromStem(f.stem, f.exprs));
      break;
  }
  return lines.length ? [f.stem, '', ...lines].join('\n') : f.stem;
}

/** Worksheet → projectable deck (same rules; sections are flattened). */
export function buildDeckFromWorksheet(
  ws: WorksheetOutput,
  lessonTitle: string,
  isAr: boolean,
  opts?: {
    lesson?: KBLesson | null;
    /**
     * Whole-deck claim. Kept for callers that genuinely vouch for every key.
     * Prefer `outcomes` — see buildDeckFromQuiz's doc for why a single
     * boolean is wrong in one direction or the other.
     */
    verified?: boolean;
    /**
     * Per-question provenance, positionally aligned with the flattened
     * `sections[].questions[]` list — the same order `verifyWorksheetAnswers`
     * returns and the answer key below already uses.
     */
    outcomes?: (
      | { verifiedBy: 'symbolic' | 'bank'; computedAnswer?: string }
      | undefined
    )[];
    /** See `buildDeckFromQuiz`. */
    figureUri?: (figure: BookFigure) => string | null;
    /** Reads a figure's approved note; see `LessonDeckOptions.figureNote`. Omitted → the real notes. */
    figureNote?: FigureNoteReader;
    /** Localised grade and subject for the deck header. Omitted leaves them
     *  blank — it used to stamp «الصف العاشر» on every deck, grade 1 included. */
    grade?: string;
    subject?: string;
  },
): ClassroomActivity {
  const slides: ActivitySlide[] = [introSlide(ws.title, lessonTitle, isAr)];
  const objSlide = objectivesSlide(opts?.lesson ?? null, lessonTitle, isAr, slides.length + 1);
  if (objSlide) slides.push(objSlide);
  pushFigures(slides, opts?.lesson?.id, isAr, opts?.figureUri, opts?.figureNote);

  // A worksheet question carries no answer of its own — the generator only
  // ever fills in the top-level answerKey, keyed by 1-based position across
  // this same flattened section/question order.
  const answerByPosition = new Map(ws.answerKey.map(a => [a.num, a.answer]));
  const solutionByPosition = new Map(ws.answerKey.map(a => [a.num, a.solution]));

  // The worked example is studied before anything is asked. An `intro` slide,
  // not a question: question slides are numbered and verified by flat position
  // (`outcomes[qNum - 1]`), and an extra one would shift every badge after it.
  if (ws.workedExample) {
    const ex = ws.workedExample;
    slides.push({
      slideNumber: slides.length + 1,
      type: 'intro',
      title: isAr ? '✍️ مثال محلول' : '✍️ Worked example',
      content: [ex.problem, '', ...ex.steps.map((step, i) => `${i + 1}) ${step}`), ...(ex.selfExplain ? ['', ex.selfExplain] : [])].join('\n'),
      durationSeconds: 0,
      // The class reads the example off the wall, so the warning goes in the
      // teacher panel. Only an example a model wrote needs it: a bank example
      // was checked by a person and gets no panel at all.
      ...(ex.fromBank ? {} : { teacher: { expectedAnswer: ex.answer, teachingTips: keyWorkingNote(isAr) } }),
    });
  }

  let qNum = 0;
  const answers: string[] = [];
  for (const section of ws.sections ?? []) {
    for (const q of section.questions ?? []) {
      qNum += 1;
      const fmt = q.format;
      // A structured format is an open question: it never becomes a choice
      // slide, even if a stray `options` array rode along.
      const hasOptions = !fmt && Array.isArray(q.options) && q.options.length >= 2;
      const keyAnswer = answerByPosition.get(qNum) ?? '';
      // An order or a spot-the-error is answered with its working: the ordered
      // steps, or the wrong step beside its correction. Plain lines, not the
      // «→» form `workingSteps` would turn into a chain.
      const answer = (fmt?.kind === 'order' || fmt?.kind === 'spot_error') && keyAnswer && solutionByPosition.get(qNum)?.length
        ? [keyAnswer, ...solutionByPosition.get(qNum)!].join('\n')
        : keyAnswer;
      // One line per question: the summary is read line by line, so a
      // multi-line key (أين الخطأ؟'s reason) is joined onto its question's line.
      const summary = keyAnswer.split('\n').map(l => l.trim()).filter(Boolean).join(' — ');
      answers.push(isAr ? `سؤال ${qNum}: ${summary}` : `Q${qNum}: ${summary}`);
      // Same rule as buildDeckFromQuiz: a key naming no option is shown as an
      // open question carrying the key, never as option A.
      const correct = hasOptions ? indexOfAnswer(q.options!, answer) : -1;
      const asChoice = hasOptions && correct >= 0;
      slides.push({
        slideNumber: slides.length + 1,
        type: asChoice ? 'question' : 'challenge',
        title: isAr ? `سؤال ${qNum}` : `Question ${qNum}`,
        // The stem alone for a formatted question: `q.text` is the whole
        // question in plain text and would print the steps a second time.
        content: withVisualAlt(fmt ? formatDeckContent(fmt, isAr) : q.text, q.visual, isAr),
        // A graph question's curve IS the answer, so it rides on the slide but
        // the presenter holds it back until the reveal (`visualOnReveal`).
        ...(fmt?.kind === 'graph'
          ? {
              visual: {
                kind: 'plot' as const,
                series: fmt.exprs.map(e => ({
                  label: `y = ${e}`,
                  points: samplePlot(normalizePlotExpr(e), { from: fmt.window.xMin, to: fmt.window.xMax, steps: 120 }) ?? [],
                })),
              },
              visualOnReveal: true,
            }
          : {}),
        ...(asChoice
          ? {
              options: q.options,
              correctIndex: correct,
              // Per-question outcome wins when supplied — same rule as
              // buildDeckFromQuiz: 'bank' still shows a badge, since that's a
              // claim about provenance (came from the reviewed bank), not a
              // claim that anything checked it.
              ...(opts?.outcomes
                ? outcomeFields(opts.outcomes[qNum - 1])
                : { verified: opts?.verified === true }),
            }
          : answer
            ? { answer }
            : {}),
        durationSeconds: THINK_SECONDS,
        ...(keyAnswer
          ? {
              teacher: {
                expectedAnswer: keyAnswer,
                teachingTips: [
                  isAr ? 'الكل يجيب معًا عند انتهاء المؤقت.' : 'Everyone answers together when the timer ends.',
                  ...(solutionByPosition.get(qNum)?.length
                    ? [
                        // Working a model wrote is not working a person checked.
                        ...(q.fromBank === true ? [] : [keyWorkingNote(isAr)]),
                        isAr ? 'خطوات الحل:' : 'Working:',
                        ...solutionByPosition.get(qNum)!.map((step, i) => `${i + 1}) ${step}`),
                      ]
                    : []),
                ].join('\n'),
              },
            }
          : {}),
      });
    }
  }

  slides.push(summarySlide(slides.length + 1, lessonTitle, isAr));

  return {
    activityName: ws.title,
    activityType: 'class-mode-worksheet',
    grade: opts?.grade?.trim() ?? '',
    subject: opts?.subject?.trim() ?? '',
    lesson: lessonTitle,
    duration: 15,
    difficulty: 'standard',
    groupType: 'whole-class',
    learningObjective: isAr
      ? `حل تمارين «${lessonTitle}» جماعيًا على الشاشة`
      : `Work through “${lessonTitle}” exercises together on screen`,
    materials: isAr
      ? ['شاشة عرض', 'ألواح صغيرة (اختياري)']
      : ['Projector', 'Mini whiteboards (optional)'],
    teacherPreparation: isAr
      ? 'يمكن عرض الورقة نفسها التي وزّعتها على الطلبة.'
      : 'Project the same worksheet you handed out.',
    teacherNotes: [],
    answerKey: answers,
    printables: [],
    assessment: isAr ? 'راقب توزيع الإجابات عند كل كشف.' : 'Watch the spread of answers at each reveal.',
    extensionChallenge: '',
    slides,
  };
}

/**
 * Deck order for Start Class: intro → objectives → [book figures] → [graph] →
 * questions → [teacher's media] → summary.
 *
 * Every part except the intro is optional, and the order is the point: the
 * class sees what it is meant to learn before it sees a question about it.
 * This lived inline in the home screen, where it could not be tested and did
 * not survive that screen being retired.
 *
 * Book figures sit where `buildLessonDeck` puts them — after the lesson's own
 * statement of itself and before the interactive graph, so the sequence reads
 * "here is the lesson, here is how your book draws it, now watch it move".
 * They are a separate slot from `media` because that one is the teacher's own
 * pinned links, which belong after the questions, not before them.
 */
export function assembleDeckSlides(parts: {
  activitySlides: ActivitySlide[];
  objectives?: ActivitySlide | null;
  figures?: ActivitySlide[];
  graph?: ActivitySlide | null;
  chart?: ActivitySlide | null;
  media?: ActivitySlide[];
}): ActivitySlide[] {
  const [intro, ...rest] = parts.activitySlides;
  if (!intro) return [];

  // A trailing summary is moved to the end so appended media does not land
  // after "Well done!". Only a trailing one — a summary mid-deck is a
  // deliberate section break and stays put.
  const tail = [...rest];
  const summary =
    tail.length && tail[tail.length - 1]!.type === 'summary' ? tail.pop()! : null;

  return [
    intro,
    ...(parts.objectives ? [parts.objectives] : []),
    ...(parts.figures ?? []),
    ...(parts.graph ? [parts.graph] : []),
    ...(parts.chart ? [parts.chart] : []),
    ...tail,
    ...(parts.media ?? []),
    ...(summary ? [summary] : []),
  ].map((s, i) => ({ ...s, slideNumber: i + 1 }));
}

function gameIntroSlide(title: string, lessonTitle: string, teamCount: number, isAr: boolean): ActivitySlide {
  return {
    slideNumber: 1,
    type: 'intro',
    title: isAr ? `🏆 تحدي الصف — ${title}` : `🏆 Class Challenge — ${title}`,
    content: isAr
      ? `${lessonTitle}\n\nالقواعد:\n• الصف مقسوم إلى ${arCountPhrase(teamCount, 'فريق', 'فريقين', 'فرق')}\n${sharedThinkingRules(true)}\n• عند انتهاء الوقت: كل فريق يرفع يده للإجابة\n• الفريق المصيب يأخذ ١٠٠ نقطة — والإجابات المتتالية تعطي نقاطًا إضافية`
      : `${lessonTitle}\n\nRules:\n• The class is split into ${teamCount} teams\n${sharedThinkingRules(false)}\n• When time ends: each team raises a hand to answer\n• A correct team scores 100 points — consecutive answers earn a bonus`,
    durationSeconds: 0,
  };
}

/** One scoreable game question. `keep` is carried onto the slide as is (a deck's graph, picture, badge). */
interface GameRound {
  content: string;
  options: string[];
  correctIndex: number;
  answer: string;
  explanation?: string;
  keep?: Partial<ActivitySlide>;
}

/** The questions, a scoreboard every `SCOREBOARD_EVERY`, and the podium. */
function pushGameRounds(slides: ActivitySlide[], rounds: GameRound[], lessonTitle: string, isAr: boolean): void {
  rounds.forEach((r, i) => {
    slides.push({
      ...r.keep,
      slideNumber: slides.length + 1,
      type: 'question',
      title: isAr ? `سؤال ${i + 1}` : `Question ${i + 1}`,
      content: r.content,
      options: r.options,
      correctIndex: r.correctIndex,
      questionIndex: i,
      durationSeconds: GAME_THINK_SECONDS,
      teacher: {
        expectedAnswer: r.answer,
        teachingTips: isAr
          ? 'اكشف الإجابة أولًا، ثم اضغط على الفرق التي أصابت.'
          : 'Reveal the answer first, then tap the teams that were right.',
        ...(r.explanation ? { commonMisconceptions: r.explanation } : {}),
      },
    });

    // Break for the board — but never immediately before the podium, which
    // shows the same standings one slide later.
    const isLast = i === rounds.length - 1;
    if (!isLast && (i + 1) % SCOREBOARD_EVERY === 0) {
      slides.push({
        slideNumber: slides.length + 1,
        type: 'scoreboard',
        title: isAr ? '📊 الترتيب الحالي' : '📊 Standings',
        content: isAr
          ? `بعد ${i + 1} من ${arCountPhrase(rounds.length, 'سؤال', 'سؤالين', 'أسئلة')}`
          : `After ${i + 1} of ${rounds.length} questions`,
        durationSeconds: 0,
      });
    }
  });

  slides.push({
    slideNumber: slides.length + 1,
    type: 'podium',
    title: isAr ? '🏆 النتيجة النهائية' : '🏆 Final Result',
    content: isAr ? `تحدي «${lessonTitle}»` : `“${lessonTitle}” challenge`,
    durationSeconds: 0,
  });
}

/** Fewer than this and a "game" is over before the teams are told apart. */
export const MIN_GAME_QUESTIONS = 3;

/** A deck's own choice questions that a game can score: options and an in-range key. */
export function scoreableSlides(deck: ClassroomActivity): ActivitySlide[] {
  return deck.slides.filter(s =>
    s.type === 'question'
    && (s.options?.length ?? 0) >= 2
    && typeof s.correctIndex === 'number'
    && s.correctIndex >= 0
    && s.correctIndex < s.options!.length);
}

/**
 * What a deck's question slide brings into the game: its badge, hint and the
 * picture or graph the question reads off. An allowlist, not a spread — a kept
 * `layout` would draw a stat/compare/table body in place of the question stem.
 */
function keptQuestionFields(s: ActivitySlide): Partial<ActivitySlide> {
  const keep: Partial<ActivitySlide> = {};
  for (const k of ['hint', 'verified', 'verifiedBy', 'computedAnswer', 'aiWritten', 'graphCommands', 'visual', 'icon',
    'visualOnReveal', 'sideImageUrl', 'sideImageCaption', 'sideImageCredit'] as const) {
    if (s[k] !== undefined) (keep as Record<string, unknown>)[k] = s[k];
  }
  return keep;
}

/** Whether the presenter can offer «play as Class Challenge» for this deck. */
export function canPlayAsGame(deck: ClassroomActivity | null): boolean {
  return !!deck && !deck.game && scoreableSlides(deck).length >= MIN_GAME_QUESTIONS;
}

/**
 * Any deck → Class Challenge, from the choice questions it already holds — a
 * lesson deck's checks, a revision deck, a quiz deck. No generation: the
 * questions, keys, pictures and badges are the deck's own, so the game is
 * exactly as trustworthy as the deck it came from. Open `challenge` slides are
 * left out for the reason `buildGameDeckFromQuiz` gives.
 */
export function buildGameDeckFromSlides(deck: ClassroomActivity, teamCount: number, isAr: boolean): ClassroomActivity {
  const teams = Math.max(2, Math.min(6, Math.floor(teamCount) || 2));
  const lessonTitle = deck.lesson || deck.activityName;
  const source = scoreableSlides(deck);
  const slides: ActivitySlide[] = [gameIntroSlide(isAr ? 'مراجعة الدرس' : 'Lesson review', lessonTitle, teams, isAr)];
  pushGameRounds(slides, source.map(s => ({
    content: s.content,
    options: s.options!,
    correctIndex: s.correctIndex!,
    answer: s.options![s.correctIndex!]!,
    explanation: s.teacher?.commonMisconceptions,
    keep: keptQuestionFields(s),
  })), lessonTitle, isAr);

  return {
    activityName: isAr ? `تحدي الصف — ${lessonTitle}` : `Class Challenge — ${lessonTitle}`,
    activityType: 'class-game',
    grade: deck.grade,
    subject: deck.subject,
    lesson: lessonTitle,
    themeId: deck.themeId,
    duration: Math.max(10, source.length * 2),
    difficulty: 'standard',
    groupType: 'groups',
    learningObjective: isAr
      ? `مراجعة «${lessonTitle}» كمنافسة بين الفرق مع إجابة كل الطلبة`
      : `Review “${lessonTitle}” as a team contest with every student answering`,
    materials: isAr ? ['شاشة عرض', 'تقسيم الصف إلى فرق'] : ['Projector', 'Class split into teams'],
    teacherPreparation: isAr
      ? `قسّم الصف إلى ${arCountPhrase(teams, 'فريق', 'فريقين', 'فرق')} قبل البدء.`
      : `Split the class into ${teams} teams before starting.`,
    teacherNotes: [],
    answerKey: source.map((s, i) => {
      const a = s.options![s.correctIndex!];
      return isAr ? `سؤال ${i + 1}: ${a}` : `Q${i + 1}: ${a}`;
    }),
    printables: [],
    assessment: '',
    extensionChallenge: '',
    game: { teamCount: teams, questionCount: source.length, isAr },
    slides,
  };
}

/**
 * Quiz → Class Challenge deck (the team game).
 *
 * Same phone-free answering routine as `buildDeckFromQuiz` — every student
 * answers on their أ ب ج د card — but the reveal is followed by the teacher
 * awarding teams, and the deck carries scoreboard breaks and a podium.
 *
 * Only multiple-choice questions become scoreable. An open-ended question has
 * no whole-class response a teacher can adjudicate at a glance, so scoring it
 * would mean judging 30 written answers mid-game; those questions are dropped
 * from a game deck rather than becoming un-scoreable slides that break the
 * rhythm. `questionCount` therefore counts the surviving questions, not the
 * quiz's — the ledger and the deck must agree or every streak after the first
 * dropped question is credited to the wrong slide.
 */
export function buildGameDeckFromQuiz(
  quiz: QuizOutput,
  lessonTitle: string,
  isAr: boolean,
  opts: {
    teamCount: number;
    lesson?: KBLesson | null;
    verified?: boolean;
    /** See `buildDeckFromQuiz`. */
    figureUri?: (figure: BookFigure) => string | null;
    /** Reads a figure's approved note; see `LessonDeckOptions.figureNote`. Omitted → the real notes. */
    figureNote?: FigureNoteReader;
    /** Localised grade and subject for the deck header. Omitted leaves them
     *  blank — it used to stamp «الصف العاشر» on every deck, grade 1 included. */
    grade?: string;
    subject?: string;
  },
): ClassroomActivity {
  const teamCount = Math.max(2, Math.min(6, Math.floor(opts.teamCount) || 2));
  // Only a question whose key names one of its options can be adjudicated; the
  // rest used to be served with option A ticked, or threw on a missing key.
  const scoreable = quiz.questions
    .filter(q => Array.isArray(q.options) && q.options.length >= 2)
    .map(q => ({ q, correct: indexOfAnswer(q.options!, q.correctAnswer) }))
    .filter(({ correct }) => correct >= 0);

  const slides: ActivitySlide[] = [gameIntroSlide(quiz.title, lessonTitle, teamCount, isAr)];

  const objSlide = objectivesSlide(opts.lesson ?? null, lessonTitle, isAr, slides.length + 1);
  if (objSlide) slides.push(objSlide);
  pushFigures(slides, opts.lesson?.id, isAr, opts.figureUri, opts.figureNote);

  pushGameRounds(slides, scoreable.map(({ q, correct }) => {
    const figure = q.visual && isSlideFigureKind(q.visual.kind) ? q.visual : null;
    return {
      content: withVisualAlt(q.text, q.visual, isAr),
      options: q.options!,
      correctIndex: correct,
      answer: q.correctAnswer,
      explanation: q.explanation,
      keep: { verified: opts.verified === true, ...(figure ? { visual: { kind: 'figure' as const, figure } } : {}) },
    };
  }), lessonTitle, isAr);

  return {
    activityName: isAr ? `تحدي الصف — ${quiz.title}` : `Class Challenge — ${quiz.title}`,
    activityType: 'class-game',
    grade: opts?.grade?.trim() ?? '',
    subject: opts?.subject?.trim() ?? '',
    lesson: lessonTitle,
    duration: Math.max(10, scoreable.length * 2),
    difficulty: 'standard',
    groupType: 'groups',
    learningObjective: isAr
      ? `مراجعة «${lessonTitle}» كمنافسة بين الفرق مع إجابة كل الطلبة`
      : `Review “${lessonTitle}” as a team contest with every student answering`,
    materials: isAr
      ? ['شاشة عرض', 'تقسيم الصف إلى فرق']
      : ['Projector', 'Class split into teams'],
    teacherPreparation: isAr
      ? `قسّم الصف إلى ${arCountPhrase(teamCount, 'فريق', 'فريقين', 'فرق')} قبل البدء.`
      : `Split the class into ${teamCount} teams before starting.`,
    teacherNotes: [],
    answerKey: scoreable.map(({ q }, i) =>
      isAr ? `سؤال ${i + 1}: ${q.correctAnswer}` : `Q${i + 1}: ${q.correctAnswer}`,
    ),
    printables: [],
    assessment: isAr
      ? 'النتيجة تقيس الفريق، لكن توزيع البطاقات المرفوعة هو ما يكشف الخطأ الشائع — انظر إليه قبل الكشف.'
      : 'The score measures the team, but the spread of raised cards is what exposes the common error — read it before revealing.',
    extensionChallenge: '',
    game: { teamCount, questionCount: scoreable.length, isAr },
    slides,
  };
}
