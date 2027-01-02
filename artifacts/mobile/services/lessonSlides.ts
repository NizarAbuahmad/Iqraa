/**
 * Slides Maker — turns a lesson into a projectable teaching deck.
 *
 * The distinction from `classDeck.ts` matters: that file projects *questions*
 * (a quiz or worksheet the class answers together). This one projects the
 * *teaching* — outcomes, vocabulary, the explanation, worked examples, the
 * closing summary. Both emit the same `ClassroomActivity` shape, so
 * `presentation.tsx` renders either one with no changes.
 *
 * Source priority is deliberate. The curriculum book (`KBLesson`) wins over
 * anything generated: its النتاجات, مفردات and أمثلة are what the Ministry
 * actually prescribes, and a teacher projecting them is projecting the real
 * curriculum. A generated `LessonPlanOutput` only fills the pedagogical
 * connective tissue the book does not carry — the hook, the practice
 * instructions, the closure. When neither is present for a section, the
 * section is omitted rather than padded: a projected slide that says nothing
 * costs the class more than a shorter deck does.
 */
import type {
  ActivitySlide,
  ClassroomActivity,
  LessonPlanOutput,
  LessonTeachingOutput,
  TeacherCompanion,
} from './ai/AIService.ts';
import type { KBLesson } from './knowledgeBase.ts';
import { CONCEPTS_CAP, type RevisionUnit } from './revisionScope.ts';
import { buildChartSlide, buildGraphSlide, referencesShownVisual, scanGraphCommands } from './classMedia.ts';
import { chartForLesson, usableChartVisual, usableSlideVisual, visualForSlide, type VisualBlock } from './deckVisuals.ts';
import { type BookFigure, bookPagesForLesson, figuresForLesson } from './bookFigures.ts';
import { figureNote as defaultFigureNote, type FigureNote, type FigureNoteReader } from './bookFigureNotes.ts';
import { exerciseReference, exercisesForLesson } from './bookExercises.ts';
import { inlineSteps, MAX_STAT_VALUE_CHARS, resolveSlideLayout, usableConceptShape } from './slideLayout.ts';
import { iconForTopic, isSectionIconName } from './deckIcons.ts';
import { englishOnly } from './englishText.ts';
import { isSpotTheMistake } from './spotTheMistake.ts';
import { realAnswer } from './lessonExplanationCards.ts';

/**
 * `slide` drawn in `shape` when the gate accepts its data, else exactly as it
 * was. The slide keeps its bullet `content` either way, so a refusal (a list
 * that ran long, a term too wide for a card) is the ordinary list, never a
 * blank slide — the same fallback every renderer relies on.
 */
function withShape(
  slide: Omit<ActivitySlide, 'slideNumber'>,
  shape: Partial<ActivitySlide>,
): Omit<ActivitySlide, 'slideNumber'> {
  const shaped = { ...slide, ...shape };
  return resolveSlideLayout({ ...shaped, slideNumber: 0 }) ? shaped : slide;
}

/**
 * Split a generated warm-up into what the class sees and what only the
 * teacher needs.
 *
 * Generated intros are written *at the teacher* — "ابدأ بطرح السؤال: «…»
 * سجّل إجابات الطلبة على السبورة" — and this slide is projected on the class
 * screen. Stage directions up there tell the room what the teacher is about
 * to do instead of giving it something to think about, so the question is
 * projected alone and the full instruction moves to the teacher notes.
 *
 * Quoted questions are the clean case. Just as common: an unquoted question
 * introduced by a colon mid-paragraph — "...ثم ينتقل إلى سؤال تمهيدي: كيف
 * يمكن جمع هذه الحدود؟ بعد ذلك يوضح أن..." — with narration continuing
 * straight through the question mark on both sides. A whole-text sentence
 * split can't isolate that (Arabic narration here runs on commas, not
 * periods, until the question itself), so the colon is the anchor: it
 * marks where the question starts, and the following "؟"/"?" marks where it
 * ends. Only when neither pattern is found is anything left to lift out,
 * and the text projects as it always did rather than leaving the slide
 * blank.
 */
export function splitWarmup(intro: string): { projected: string; notes: string } {
  const quoted = intro.match(/[«"“]\s*([^»"”]*[?؟])\s*[»"”]/u);
  if (quoted?.[1]?.trim()) {
    return { projected: quoted[1].trim(), notes: intro };
  }
  const colonIntroduced = intro.match(/:\s*([^:.!]*[?؟])/u);
  if (colonIntroduced?.[1]?.trim()) {
    return { projected: colonIntroduced[1].trim(), notes: intro };
  }
  return { projected: intro, notes: '' };
}

/**
 * Drop one slide from a deck and renumber what is left.
 *
 * Targets the slide *object*, not its position. Deck building is not
 * finished when the outline first renders: photo, video and verification
 * passes land seconds later and `insertVideoSlide` shifts every index after
 * it, so a teacher who deletes slide 9 during that window deletes whatever
 * moved into position 9. Identity survives those passes because they rebuild
 * only the slides they touch.
 */
export function withoutSlide(
  slides: readonly ActivitySlide[],
  target: ActivitySlide,
): ActivitySlide[] {
  return slides
    .filter(s => s !== target)
    .map((s, i) => ({ ...s, slideNumber: i + 1 }));
}

/** Seconds a class gets to attempt a worked example before the reveal. */
const EXAMPLE_THINK_SECONDS = 60;

const SPOT_THE_MISTAKE_AR = '🔍 اكتشف الخطأ';
const SPOT_THE_MISTAKE_EN = '🔍 Spot the Mistake';

export interface LessonDeckOptions {
  /** Curriculum lesson — the authoritative source when present. */
  lesson?: KBLesson | null;
  /** Generated plan, used only for sections the book does not carry. */
  plan?: LessonPlanOutput | null;
  subject?: string;
  grade?: string;
  /** Include worked examples as think-then-reveal slides. */
  includeExamples?: boolean;
  /** Include a practice + homework closing sequence. */
  includePractice?: boolean;
  /**
   * GeoGebra commands extracted from the lesson's own text (see
   * `extractGraphCommands`). Non-empty → a live graph slide lands between
   * the rule and the worked examples. Unlike the quick-check deck, which
   * always adds a (possibly blank) calculator for math, this deck follows
   * its own rule — omit rather than pad — so no commands means no slide.
   */
  graphCommands?: string[];
  /**
   * Formative check questions, already generated (see the quick-check
   * generator). The deck places them; it never invents them. Passing none
   * leaves the deck exactly as it was before checks existed.
   */
  checks?: ActivitySlide[];
  /**
   * Resolves a book figure to a loadable URI — `bookFigureUri` in the app,
   * a stub in tests. Injected rather than imported because that function
   * reaches into `react-native`, and this module is exercised under
   * `node --test`, where importing it would fail at module scope.
   *
   * Omitted → no figure slides, exactly as before figures existed.
   */
  figureUri?: (figure: BookFigure) => string | null;
  /**
   * Reads a figure's approved note (`bookFigureNotes.ts`). Injected so tests
   * can approve notes without editing the shipped files; the app passes
   * nothing and gets the real reader. A figure with no approved note is shown
   * exactly as before notes existed.
   */
  figureNote?: FigureNoteReader;
  /**
   * Show the lesson's own book pages (its first few, as slides) when the lesson
   * has no figure to show. Opt-in for the same reason `figureUri` is: a deck
   * built under `node --test` must not grow slides from the shipped link file.
   * Omitted → no page slides, exactly as before.
   */
  bookPages?: boolean;
  /**
   * The AI-written explanation section (`/generate/lesson-teaching`). Fills
   * what the book data does not carry: a hook question when the plan gave
   * none, the explanation, a worked example when the book has none, and an
   * on-screen practice problem. Omitted → the deck is built from the book
   * and plan alone, exactly as before.
   */
  teaching?: LessonTeachingOutput | null;
}

const PHOTO_QUERY = /^[\x20-\x7E]{3,60}$/;

/**
 * The extras one generated concept may carry, each kept only if the renderers
 * can draw it — the same gates they ask (`resolveSlideLayout`,
 * `isSectionIconName`, `usableChartVisual`). One bad extra is dropped alone; the
 * points always stay as the slide's words, so a refused shape is a list.
 * A chart and a shape never share a slide (the shape fills it), and a photo goes
 * only where neither is. A built-in drawing (a number line, counters, a hundred chart) goes where neither a
 * shape nor a chart is, keeps the photo off the slide too, and must be complete: a concept explains, so a drawing
 * with something left to find (an unknown point, an empty cell, a fact triangle) is refused here as it is on the server.
 */
function conceptExtras(raw: unknown, title: string, points: string[]): Partial<ActivitySlide> {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Partial<ActivitySlide> = {};
  const shape = usableConceptShape(c.shape, title, points.map(p => `• ${p}`).join('\n'));
  if (shape) Object.assign(out, shape);
  if (isSectionIconName(c.icon)) out.icon = c.icon;
  if (!out.layout) {
    const chart = usableChartVisual(c.chart);
    if (chart) out.visual = chart;
  }
  if (!out.layout && !out.visual) {
    const figure = usableSlideVisual(c.visual, false);
    if (figure) out.visual = figure;
  }
  const photo = typeof c.photo === 'string' ? c.photo.trim() : '';
  if (!out.layout && !out.visual && PHOTO_QUERY.test(photo)) out.mediaPrompt = photo;
  return out;
}

/** A cleaned `LessonTeachingOutput`: every string trimmed, empties gone. */
export interface UsableTeaching {
  hook: { question: string; teacherNote: string } | null;
  concepts: { title: string; points: string[]; teacherNote: string; misconception: string; extras: Partial<ActivitySlide> }[];
  workedExample: { problem: string; steps: string[]; answer: string; visual?: VisualBlock } | null;
  practice: { problem: string; hint: string; answer: string } | null;
  mistake: { claim: string; hint: string; answer: string } | null;
}

/** More than this and the explanation stops being a section of the lesson. */
const TEACHING_CONCEPTS_MAX = 5;

/**
 * Keep only the parts of a generated explanation that can stand on a slide.
 *
 * Model output reaches this untyped in practice, so nothing is trusted: a
 * concept without a title or without a single point is a heading over
 * nothing, a worked example whose problem already contains its answer is the
 * «…=25» slide this call exists to stop, and a bullet the model prefixed with
 * its own "•" would print two. Each part that fails is dropped on its own —
 * one bad field costs one slide, never the section.
 */
export function usableTeaching(raw: LessonTeachingOutput | null | undefined): UsableTeaching {
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const lines = (v: unknown, max: number) =>
    (Array.isArray(v) ? v : [])
      .map(x => str(x).replace(/^[•\-*]\s*/u, '').trim())
      .filter(Boolean)
      .slice(0, max);
  const hookQ = str(raw?.hook?.question);
  const concepts = (Array.isArray(raw?.concepts) ? raw!.concepts! : [])
    .map(c => {
      const title = str(c?.title);
      const points = lines(c?.points, 4);
      return { title, points, teacherNote: str(c?.teacherNote), misconception: str(c?.misconception), extras: conceptExtras(c, title, points) };
    })
    .filter(c => c.title && c.points.length > 0)
    .slice(0, TEACHING_CONCEPTS_MAX);
  const problem = str(raw?.workedExample?.problem);
  const answer = realAnswer(raw?.workedExample?.answer);
  const steps = lines(raw?.workedExample?.steps, 6);
  // Only an answer long enough to mean something: «4» appears in half the
  // problems that have 4 as their answer, «(x−2)²+(y+3)²=25» in none of them.
  // Three characters is «x=4» — specific enough, and four let it through.
  const squashedAnswer = answer.replace(/\s+/g, '');
  const answerShown = squashedAnswer.length >= 3
    && problem.replace(/\s+/g, '').includes(squashedAnswer);
  // The example is an attempt first (a challenge slide, answer behind the reveal), so its drawing is gated as a
  // question: it may leave the corner or the point the class is asked for blank.
  const exampleFigure = usableSlideVisual(raw?.workedExample?.visual, true);
  const practiceProblem = str(raw?.practice?.problem);
  // A wrong solution with no correction is a slide that teaches the mistake.
  const mistakeClaim = str(raw?.mistake?.claim);
  const mistakeAnswer = str(raw?.mistake?.answer);
  return {
    hook: hookQ ? { question: hookQ, teacherNote: str(raw?.hook?.teacherNote) } : null,
    concepts,
    workedExample: problem && answer && steps.length > 0 && !answerShown
      ? { problem, steps, answer, ...(exampleFigure ? { visual: exampleFigure } : {}) }
      : null,
    practice: practiceProblem
      ? { problem: practiceProblem, hint: str(raw?.practice?.hint), answer: realAnswer(raw?.practice?.answer) }
      : null,
    mistake: mistakeClaim && mistakeAnswer
      ? { claim: mistakeClaim, hint: str(raw?.mistake?.hint), answer: mistakeAnswer }
      : null,
  };
}

/** Mid-lesson checks, at most. Two interruptions in 45 minutes, not five. */
export const MID_LESSON_CHECK_MAX = 2;
/**
 * Book figures shown per lesson, at most.
 *
 * Lessons carry up to six (median three). All six would be six slides of
 * looking at pictures in a 45-minute period, so the deck still stops short of
 * that — but two was too few: subjects without a stated "rule" or worked
 * examples (biology, physics, earth science) lean on the book's own diagrams
 * to explain the lesson at all, and two disconnected images could not carry
 * that. Four in book order, the rest left out — the same omit-rather-than-pad
 * rule the graph slide follows.
 */
export const BOOK_FIGURE_MAX = 4;
/** Exit-ticket questions, at most. */
export const EXIT_TICKET_MAX = 3;
/**
 * Below this an exit ticket is not one — a single question at the door reads
 * as an afterthought, and that question is worth more mid-lesson where the
 * answer can still change what the teacher does next.
 */
const EXIT_TICKET_MIN = 2;

/**
 * Split generated check questions between the two jobs they do.
 *
 * Mid-lesson checks are diagnostic: the teacher reads the room and decides
 * whether to move on. The exit ticket is summative-ish: it leaves the room on
 * paper and tells the teacher what tomorrow starts with. They must be
 * *different* questions — reusing a mid-lesson question at the door measures
 * whether the class remembers the reveal, not whether it learned.
 *
 * Nothing is padded and nothing is dropped below five: with too few for an
 * exit ticket, the spare question becomes a third mid-lesson check rather
 * than a one-question section pretending to be an exit ticket. At most five
 * are used; a caller that hands over more gets the extras ignored.
 */
export function splitChecks(checks: readonly ActivitySlide[] | undefined): {
  mid: ActivitySlide[];
  exit: ActivitySlide[];
} {
  const usable = (checks ?? []).map(withOwnVisual).filter(isCheckSlide);
  const exit = usable.length >= MID_LESSON_CHECK_MAX + EXIT_TICKET_MIN
    ? usable.slice(MID_LESSON_CHECK_MAX, MID_LESSON_CHECK_MAX + EXIT_TICKET_MAX)
    : [];
  const mid = exit.length > 0
    ? usable.slice(0, MID_LESSON_CHECK_MAX)
    : usable.slice(0, MID_LESSON_CHECK_MAX + 1);
  return { mid, exit };
}

/**
 * A slide that can actually function as a check.
 *
 * An MCQ needs real options and a correct index inside them — a `question`
 * slide without those projects four blank choices. An open `challenge` needs
 * a stem. This is what keeps a non-math lesson honest: the generator returns
 * open write-on-your-board questions when it has no verified bank to draw
 * from, and those are real checks, so they are accepted here rather than the
 * whole feature being gated behind `subject === 'mathematics'`.
 */
function isCheckSlide(s: ActivitySlide): boolean {
  if (!nonEmpty(s.content)) return false;
  // A question that says «في الرسم البياني الظاهر…» and carries no picture is
  // not a hard check, it is an impossible one: the class is asked to read
  // coordinates off something the slide never draws. `withOwnVisual` has
  // already had its chance to plot the question's own equations, so anything
  // still pointing at an absent figure here cannot be rescued and is dropped
  // — the same omit-rather-than-pad rule the rest of this deck follows.
  if (referencesShownVisual(s.content) && !slideShowsVisual(s)) return false;
  if (s.type === 'question') {
    const options = s.options ?? [];
    return options.length >= 2
      && typeof s.correctIndex === 'number'
      && s.correctIndex >= 0
      && s.correctIndex < options.length;
  }
  return s.type === 'challenge';
}

/**
 * Whether this slide actually DRAWS something.
 *
 * `visualForSlide` rather than a length check on `graphCommands`: a command
 * the renderers cannot sample — a circle, a vertical line — leaves the slide
 * as blank as no command at all, and a slide that merely *holds* one must not
 * be able to satisfy a stem that claims a figure is on screen.
 */
function slideShowsVisual(s: ActivitySlide): boolean {
  return visualForSlide(s) !== null;
}

/**
 * Draw the graph a check refers to, when the check itself says what it is.
 *
 * Generated checks are written as if the deck had already put a figure on the
 * slide — «في الرسم البياني الظاهر، يلتقي المستقيمان…» — but a check is a
 * `question` or `challenge` slide, and only a `graph` slide ever carried
 * `graphCommands`, so the picture was never drawn and the sentence was simply
 * false in front of a class.
 *
 * The commands are taken from the check's OWN text and nowhere else. The
 * deck's `graphCommands` come from the lesson's rule and examples, and
 * projecting those beside a question about different lines would put a
 * confident, wrong picture under a sentence claiming it is the right one —
 * worse than the blank slide this is fixing. A check whose text names no
 * plottable function keeps nothing here and `isCheckSlide` drops it.
 */
function withOwnVisual(slide: ActivitySlide): ActivitySlide {
  if (slideShowsVisual(slide) || !referencesShownVisual(slide.content)) return slide;
  const { commands, unplottable } = scanGraphCommands(slide.content);
  // All of the figure, or none of it. «x² + y² = 5 و x − y = 1» gives one
  // drawable line and one circle this build cannot plot; drawing the line
  // alone under a sentence describing both is a picture that contradicts its
  // own caption, so the check keeps nothing and `isCheckSlide` drops it.
  if (unplottable.length > 0 || commands.length === 0) return slide;
  return { ...slide, graphCommands: commands };
}

/**
 * Re-badge a generated check for its place in this deck.
 *
 * `verified`, `verifiedBy` and `computedAnswer` ride along untouched — they
 * are claims about the answer key that only the verifier may make, and
 * re-deriving them here is exactly the mistake that once shipped items
 * flagged verified that nothing had checked. `questionIndex` is dropped: it
 * indexes a Class Challenge scoring ledger, and this deck has none.
 */
function asCheckSlide(slide: ActivitySlide, title: string): ActivitySlide {
  const { questionIndex: _dropped, ...rest } = slide;
  return { ...rest, title };
}

/** Trim, drop empties, and cap — projected bullets stop being readable past 6. */
function bullets(items: readonly string[] | undefined, max = 6): string[] {
  return (items ?? [])
    .map(s => (s ?? '').trim())
    .filter(Boolean)
    .slice(0, max);
}

/** «a», «a and b», «a, b and c». */
function joinEn(items: readonly string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function nonEmpty(s: string | undefined | null): string {
  return (s ?? '').trim();
}

/**
 * Language-correct field pick. KBLesson carries parallel ar/en arrays rather
 * than one localized field, so every read has to branch — centralised here so
 * a missed branch cannot ship an English concept list into an Arabic deck.
 */
function pickLang<T>(ar: T | undefined, en: T | undefined, isAr: boolean): T | undefined {
  return isAr ? ar : en;
}

/**
 * «كتاب الطالب · الفصل الأول · صفحة ٢١» — book, semester and page.
 *
 * The page is the point: it is the one thing that lets a teacher put the
 * projected figure next to the printed one and confirm they match. Arabic
 * digits at display time only, per the repo's convention — `pdfPage` stays a
 * latin number everywhere else.
 */
export function bookFigureCaption(figure: BookFigure, isAr: boolean): string {
  const semester = figure.sourceId.includes('-s2-')
    ? (isAr ? 'الفصل الثاني' : 'Semester 2')
    : (isAr ? 'الفصل الأول' : 'Semester 1');
  const page = isAr
    ? String(figure.pdfPage).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
    : String(figure.pdfPage);
  return isAr
    ? `كتاب الطالب · ${semester} · صفحة ${page}`
    : `Student Book · ${semester} · page ${page}`;
}

/**
 * A figure's caption line: the approved note, then the book citation. With no
 * note, the citation alone — what every figure carried before notes existed.
 * The citation always stays: it is how a teacher checks the projected figure
 * against the printed page.
 */
function figureCaptionWithNote(figure: BookFigure, isAr: boolean, note: FigureNote | null): string {
  const citation = bookFigureCaption(figure, isAr);
  return note ? `${note.caption}\n${citation}` : citation;
}

/**
 * The note's speaker text after any tips the slide already has. No note →
 * the teacher block untouched (undefined stays undefined).
 */
function teacherWithNote(teacher: TeacherCompanion | undefined, note: FigureNote | null): TeacherCompanion | undefined {
  if (!note) return teacher;
  const teachingTips = [teacher?.teachingTips, note.teacher].filter(Boolean).join('\n\n');
  return { ...(teacher ?? { expectedAnswer: '' }), teachingTips };
}

/**
 * A lesson's book figures as media slides, ready to splice into any deck.
 *
 * The slide-side twin of `bookFigureRefsForLesson()` (`bookFigureUri.ts`),
 * which does the same three-step lookup for the document exports. This one
 * lives here rather than there because `bookFigureUri.ts` imports
 * `react-native` to resolve an asset, and every deck builder that needs these
 * (`buildLessonDeck` here, `buildDeckFromQuiz`/`buildDeckFromWorksheet` in
 * `classDeck.ts`) is exercised under `node --test`. Hence the injected
 * `figureUri` rather than an import — the same shape `buildLessonDeck` already
 * took for it.
 *
 * Extracted because it had exactly one caller while three deck builders needed
 * it: a quiz or worksheet projected through Class Mode showed no figure at
 * all, and a lesson deck built from chat showed none either, purely because
 * this loop lived inline in the one builder that had it.
 *
 * `slideNumber` is left to the caller — `buildLessonDeck` pushes through its
 * own counter and `assembleDeckSlides` renumbers the whole deck at the end.
 *
 * Omitting `figureUri` yields nothing, exactly as before figures existed.
 * `note` reads the figure's approved note (`bookFigureNotes.ts`); with none,
 * the slide is exactly as before.
 */
export function bookFigureSlides(
  kbLessonId: string | null | undefined,
  isAr: boolean,
  figureUri?: (figure: BookFigure) => string | null,
  max: number = BOOK_FIGURE_MAX,
  note: FigureNoteReader = defaultFigureNote,
): Omit<ActivitySlide, 'slideNumber'>[] {
  if (!figureUri) return [];
  const out: Omit<ActivitySlide, 'slideNumber'>[] = [];
  for (const figure of figuresForLesson(kbLessonId).slice(0, max)) {
    const uri = figureUri(figure);
    if (!uri) continue;
    const n = note(figure, isAr);
    // Both fields, because the renderers split on them: the presenter draws
    // `content` above the image, the PDF and PowerPoint draw `mediaCaption`.
    const caption = figureCaptionWithNote(figure, isAr, n);
    out.push({
      type: 'media',
      fromBook: true,
      title: isAr ? 'من كتاب الطالب' : 'From the Student Book',
      content: caption,
      mediaKind: 'image',
      mediaUrl: uri,
      mediaCaption: caption,
      durationSeconds: 0,
      ...(n ? { teacher: teacherWithNote(undefined, n) } : {}),
    });
  }
  return out;
}

/**
 * Numbers book-figure slides that would otherwise share one title. A lesson with
 * five figures was five slides all called «من كتاب الطالب» (1,213 of the 3,318
 * lesson decks had such a run), which in the slide list reads as one slide
 * repeated. A lone figure keeps the bare title.
 */
export function numberedBookTitles<T extends { title: string }>(slides: T[], isAr: boolean): T[] {
  if (slides.length < 2) return slides;
  return slides.map((s, i) => ({
    ...s,
    title: `${s.title} (${isAr ? String(i + 1).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!) : i + 1})`,
  }));
}

/** A lesson with no figure shows at most this many of its own book pages. */
export const BOOK_PAGE_SLIDE_MAX = 3;

/**
 * A lesson's own book pages as media slides — for the subjects whose books print
 * no figure to cut out (Arabic, Islamic, physical education, digital skills,
 * civic education: 1,294 lessons had nothing from their book to show). The page
 * IS the book's picture of the lesson there: the text, the photographs and the
 * activity the students have open on their desks.
 *
 * The first pages, because a lesson opens with its picture and its question;
 * past the third a lesson's pages are exercises the teacher reads off the desk.
 * No injected loader: the page URLs are plain strings from `bookPagesForLesson`,
 * which is free of `react-native`. Captioned with book and page, like a figure.
 */
export function bookPageSlides(
  kbLessonId: string | null | undefined,
  isAr: boolean,
  max: number = BOOK_PAGE_SLIDE_MAX,
): Omit<ActivitySlide, 'slideNumber'>[] {
  const pages = bookPagesForLesson(kbLessonId);
  if (!pages) return [];
  return pages.urls.slice(0, max).map((url, i) => {
    const n = pages.page + i;
    const page = isAr ? String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]) : String(n);
    const caption = isAr ? `كتاب الطالب · صفحة ${page}` : `Student Book · page ${page}`;
    return {
      type: 'media' as const,
      fromBook: true as const,
      // The page is what tells three consecutive book-page slides apart.
      title: isAr ? `من كتاب الطالب — صفحة ${page}` : `From the Student Book — page ${page}`,
      content: caption,
      mediaKind: 'image' as const,
      mediaUrl: url,
      mediaCaption: caption,
      durationSeconds: 0,
    };
  });
}

/**
 * The Grade 5 «ضَرْبُ الأَعْدادِ» lesson, taught the way the student book does (pp. 38-39): estimate, multiply place by place with the
 * carries written above, then check the answer is reasonable. The auditor's deck (2026-12-20) taught a grid method the book never
 * uses and drew no stacked layout, because the live model invented it. These slides are the book's own two examples, built from the
 * lesson's id with no model, so the working is always the book's and every line of arithmetic is checked in `lessonSlides.test.ts`.
 * Each example is a steps slide, then the stacked drawing with the estimate and the check. Then the book's two «أتحقق من فهمي» items
 * (3751 × 3, and the 325-seat theatre over 12 days), each an attempt-then-reveal slide that draws the sum UNSOLVED, so the class
 * has the stacked layout to work in; the answer waits for the reveal.
 */
const STACKED_MULT_CHECKS: { a: number; b: number; ar: [string, string]; en: [string, string] }[] = [
  {
    a: 3751, b: 3,
    ar: ['أتحقق من فهمي 1', 'أجد ناتج 3751 × 3'],
    en: ['Check my understanding 1', 'Find 3751 × 3'],
  },
  {
    a: 325, b: 12,
    ar: ['أتحقق من فهمي 2', 'عدد مقاعد مسرح 325، وعُرضت مسرحية مدة 12 يومًا، وكان المسرح ممتلئًا في العروض جميعها. كم شخصًا حضر هذه العروض؟'],
    en: ['Check my understanding 2', 'A theatre has 325 seats. A play ran for 12 days and the theatre was full at every show. How many people came to the shows?'],
  },
];
const STACKED_MULT_LESSON = 'kbl-g5-math-s1-nccd-u2_l3';
const STACKED_MULT: { a: number; b: number; ar: { steps: [string, string[]]; draw: [string, string] }; en: { steps: [string, string[]]; draw: [string, string] } }[] = [
  {
    a: 1263, b: 8,
    ar: {
      steps: ['مثال 1: أجد ناتج 1263 × 8', [
        'أضرب الآحاد: 3 × 8 = 24، أكتب 4 وأحمل 2.',
        'أضرب العشرات: 6 × 8 = 48، و 48 + 2 = 50، أكتب 0 وأحمل 5.',
        'أضرب المئات: 2 × 8 = 16، و 16 + 5 = 21، أكتب 1 وأحمل 2.',
        'أضرب آحاد الألوف: 1 × 8 = 8، و 8 + 2 = 10، أكتب 10.',
      ]],
      draw: ['مثال 1: الحل بالترتيب العمودي', 'أُقَدِّرُ: 1000 × 8 = 8000\nالناتج: 10104\nأتحقق من معقولية الإجابة: 10104 قريبة من التقدير 8000، إذن الإجابة معقولة.'],
    },
    en: {
      steps: ['Example 1: find 1263 × 8', [
        'Multiply the ones: 3 × 8 = 24. Write 4, carry 2.',
        'Multiply the tens: 6 × 8 = 48, and 48 + 2 = 50. Write 0, carry 5.',
        'Multiply the hundreds: 2 × 8 = 16, and 16 + 5 = 21. Write 1, carry 2.',
        'Multiply the thousands: 1 × 8 = 8, and 8 + 2 = 10. Write 10.',
      ]],
      draw: ['Example 1: the stacked working', 'Estimate: 1000 × 8 = 8000\nThe product: 10104\nCheck it is reasonable: 10104 is close to the estimate 8000, so the answer is reasonable.'],
    },
  },
  {
    a: 325, b: 21,
    ar: {
      steps: ['مثال 2: أجد ناتج 325 × 21', [
        'أضرب الآحاد: 325 × 1 = 325.',
        'أضرب العشرات: 325 × 20 = 6500.',
        'أجمع: 325 + 6500 = 6825.',
      ]],
      draw: ['مثال 2: الحل بالترتيب العمودي', 'أُقَدِّرُ: 300 × 20 = 6000\nالناتج: 6825\nأتحقق من معقولية الإجابة: 6825 قريبة من التقدير 6000، إذن الإجابة معقولة.'],
    },
    en: {
      steps: ['Example 2: find 325 × 21', [
        'Multiply the ones: 325 × 1 = 325.',
        'Multiply the tens: 325 × 20 = 6500.',
        'Add: 325 + 6500 = 6825.',
      ]],
      draw: ['Example 2: the stacked working', 'Estimate: 300 × 20 = 6000\nThe product: 6825\nCheck it is reasonable: 6825 is close to the estimate 6000, so the answer is reasonable.'],
    },
  },
];

export function stackedMultSlides(kbLessonId: string | null | undefined, isAr: boolean): Omit<ActivitySlide, 'slideNumber'>[] {
  if (kbLessonId !== STACKED_MULT_LESSON) return [];
  const out: Omit<ActivitySlide, 'slideNumber'>[] = [];
  for (const ex of STACKED_MULT) {
    const text = isAr ? ex.ar : ex.en;
    const visual = usableSlideVisual({ kind: 'column-mult', a: ex.a, b: ex.b, solved: true }, false);
    if (!visual) continue;
    out.push({ type: 'intro', fromBook: true, title: text.steps[0], content: text.steps[1].map(l => `• ${l}`).join('\n'), layout: 'steps' as const, durationSeconds: 0 });
    out.push({ type: 'intro', fromBook: true, title: text.draw[0], content: text.draw[1], visual, durationSeconds: 0 });
  }
  for (const c of STACKED_MULT_CHECKS) {
    const visual = usableSlideVisual({ kind: 'column-mult', a: c.a, b: c.b }, true);
    if (!visual) continue;
    const answer = String(c.a * c.b);
    const [title, content] = isAr ? c.ar : c.en;
    out.push({
      type: 'challenge', fromBook: true, title, content, visual, answer, durationSeconds: EXAMPLE_THINK_SECONDS,
      teacher: {
        expectedAnswer: `${c.a} × ${c.b} = ${answer}`,
        teachingTips: isAr ? 'اتركهم يحاولون أولًا بالترتيب العمودي — اكشف الحل بعد انتهاء المؤقت، ثم قارنوا الناتج بالتقدير.'
          : 'Let them try it stacked first — reveal after the timer ends, then compare the product with the estimate.',
      },
    });
  }
  return out;
}

export function buildLessonDeck(
  lessonTitle: string,
  isAr: boolean,
  opts: LessonDeckOptions = {},
): ClassroomActivity {
  const { lesson = null, plan = null } = opts;
  const teaching = usableTeaching(opts.teaching);
  // Whether any generated part reached the deck — the teacher is told which
  // slides the book did not write (see teacherPreparation).
  let aiWritten = false;
  const includeExamples = opts.includeExamples !== false;
  const includePractice = opts.includePractice !== false;
  // One language per deck. English-subject decks used to carry bilingual
  // headings («مفردات الدرس · Key Vocabulary»); they are now built in English
  // end to end (`contentLang`), so the caller's `isAr` alone decides.
  const L = (ar: string, en: string) => (isAr ? ar : en);

  const title = nonEmpty(lessonTitle)
    || nonEmpty(pickLang(lesson?.titleAr, lesson?.titleEn, isAr))
    || nonEmpty(plan?.title)
    || L('الدرس', 'Lesson');

  const subject = nonEmpty(opts.subject) || nonEmpty(plan?.subject);
  const grade = nonEmpty(opts.grade) || nonEmpty(plan?.grade) || L('الصف العاشر', 'Grade 10');

  const slides: ActivitySlide[] = [];
  const push = (slide: Omit<ActivitySlide, 'slideNumber'>) => {
    slides.push({ ...slide, slideNumber: slides.length + 1 } as ActivitySlide);
  };

  const { mid: midChecks, exit: exitChecks } = splitChecks(opts.checks);

  // ── 1. Title ────────────────────────────────────────────────────────────
  // Subject and grade only. The book summary used to sit here too, which for
  // a maths lesson put a paragraph of formulas on the cover — the whole lesson
  // stated before it began. It closes the deck instead (§9).
  const summary = nonEmpty(pickLang(lesson?.summaryAr, lesson?.summaryEn, isAr));
  push({
    type: 'intro',
    title,
    content: subject && grade ? `${subject} · ${grade}` : subject || grade,
    durationSeconds: 0,
  });

  // ── 2. Learning outcomes (النتاجات) ─────────────────────────────────────
  // Straight from the book when the curriculum has them. This is the slide
  // teachers are required to show, so it never gets invented from the plan
  // silently — if it came from the generator the deck says so in `groundedIn`.
  // `??` is wrong here: a curriculum lesson with no النتاجات carries an empty
  // array, not undefined, so nullish-coalescing would keep the empty book list
  // and silently drop the plan's objectives — the outcomes slide would vanish
  // for exactly the lessons that most need a generated fallback.
  const bookObjectives = bullets(lesson?.objectives);
  const objectives = bookObjectives.length > 0 ? bookObjectives : bullets(plan?.objectives);
  if (objectives.length > 0) {
    push({
      type: 'intro',
      title: L('🎯 نتاجات التعلم', '🎯 Learning Outcomes'),
      content: objectives.map(o => `• ${o}`).join('\n'),
      durationSeconds: 0,
      ...(bookObjectives.length > 0 ? { fromBook: true as const } : {}),
    });
  }

  // ── 3. Hook / introduction ──────────────────────────────────────────────
  // (Vocabulary is §4c, after the section break — see there.)
  const intro = nonEmpty(plan?.introduction);
  const warm = intro ? splitWarmup(intro) : null;
  // splitWarmup only lifts a clean line when the model quoted a question or
  // introduced one with a colon (notes non-empty then). Anything else — a
  // narrated "ابدأ بسؤال عن…" — is the teacher's own planning text, same
  // failure as guidedPractice/independentPractice below, so it never projects.
  //
  // With no question to lift there is no slide. It used to project «لنبدأ
  // بسؤال يهيّئنا لموضوع اليوم.» — announcing a question and then asking none,
  // on the one slide meant to catch the room's attention.
  //
  // The plan's own question wins when it has one — it belongs to the plan the
  // teacher is following. The generated hook, written for the screen, covers
  // the case that used to leave the deck without a warm-up at all.
  const hook = warm && warm.notes.length > 0
    ? { question: warm.projected, notes: warm.notes, generated: false }
    : teaching.hook
      ? { question: teaching.hook.question, notes: teaching.hook.teacherNote, generated: true }
      : null;
  if (hook) {
    if (hook.generated) aiWritten = true;
    const tip = L('اسأل ثم انتظر بصمت خمس ثوانٍ قبل استقبال أي إجابة.',
      'Ask, then wait five silent seconds before taking any answer.');
    push({
      type: 'intro',
      title: L('✨ تمهيد', '✨ Warm-up'),
      content: hook.question,
      durationSeconds: 0,
      ...(hook.generated ? { aiWritten: true } : {}),
      teacher: {
        expectedAnswer: L('لا توجد إجابة واحدة — الهدف تفعيل المعرفة السابقة.',
          'No single answer — the point is to activate prior knowledge.'),
        teachingTips: [hook.notes, tip].filter(Boolean).join('\n\n'),
      },
    });
  }

  // ── 4b. Section divider — a pacing break before the dense part starts ────
  // Everything so far has been short orientation slides (title, outcomes,
  // warm-up); the vocabulary and explanation that follow are where the deck
  // gets read-heavy. A full-bleed "chapter
  // title" moment here is cheap (no content to author, just the topic name)
  // and breaks up what would otherwise be one visually uniform deck from
  // start to finish.
  // `keyConceptsAr/En` sometimes carry nothing but the curriculum's bare
  // vocabulary list (index terms with no extracted definition — the G9 NCCD
  // data does this deliberately rather than invent one). A concept slide for
  // one of those projects a heading and nothing else, so it is dropped here:
  // it is already shown in the vocabulary slide below, and this file's own
  // rule is that an empty slide costs the class more than a shorter deck.
  // A concept with a real definition attached gets it appended below; a
  // concept that matches no `keyTerms` entry at all is assumed to already be
  // real explanatory text (a rule, a formula, a defined phrase) and is kept
  // as-is.
  const termFor = (concept: string) =>
    (lesson?.keyTerms ?? []).find(t => (isAr ? t.ar : t.en) === concept);
  // A concept the rule slide (§6) already states word for word is dropped
  // here: «معادلة الدائرة» projected the same formula as «الفكرة 1» and again
  // two slides later as the rule. Compared without whitespace, since the book
  // data spaces formulas inconsistently.
  const squash = (s: string) => s.replace(/\s+/g, '');
  const ruleTexts = bullets(pickLang(lesson?.rulesAr, lesson?.rulesEn, isAr), 5).map(squash);
  const concepts = bullets(pickLang(lesson?.keyConceptsAr, lesson?.keyConceptsEn, isAr), 8)
    .filter(concept => {
      const term = termFor(concept);
      return !term || nonEmpty(isAr ? term.definitionAr : term.definitionEn);
    })
    .filter(concept => !ruleTexts.some(rule => rule.includes(squash(concept))));
  // A generated point that restates the book's rule (§6) is dropped, as the
  // book's own concepts are just above: the class read it twice, two slides
  // apart. Punctuation aside — the model ends sentences, the book often does
  // not — and only when it is most of the rule, not a fragment like «x = 2».
  // Filtered here, once: a concept left with no point is no concept, so the
  // book's own lines and the section break follow what is actually drawn.
  const bare = (s: string) => squash(s).replace(/[.،,؛;:]/g, '');
  const ruleBare = ruleTexts.map(bare);
  const restatesRule = (p: string) => {
    const b = bare(p);
    return ruleBare.some(rule => rule.includes(b) && b.length >= rule.length * 0.8);
  };
  const generatedConcepts = teaching.concepts
    .map(c => ({ ...c, points: c.points.filter(p => !restatesRule(p)) }))
    .filter(c => c.points.length > 0);
  if (concepts.length > 0 || generatedConcepts.length > 0) {
    // The section name is the big line and the lesson the small one. It was the
    // other way round, so the lesson title filled the screen a second time three
    // slides after the cover and «لنبدأ الشرح» was a caption under it — a chapter
    // break that did not say which chapter it was. The exit-ticket divider (§9b)
    // follows the same shape.
    push({
      type: 'divider',
      title: L('لنبدأ الشرح', "Let's dig in"),
      content: title,
      icon: 'bulb',
      durationSeconds: 0,
    });
  }

  // ── 4c. Vocabulary (المفردات) ───────────────────────────────────────────
  // After the warm-up and the section break, not before them. The terms are the
  // explanation's own vocabulary: shown first they were definitions handed to a
  // class that had not yet been asked anything. And with the section break
  // after them, the deck said "orientation" for three slides, "now we begin",
  // and then went on defining terms — the break sat in the middle of the
  // preamble instead of at the end of it.
  const terms = (lesson?.keyTerms ?? []).slice(0, 6);
  if (terms.length >= 2) {
    const pairs = terms.map(term => ({
      word: nonEmpty(isAr ? term.ar : term.en),
      def: nonEmpty(isAr ? term.definitionAr : term.definitionEn),
    }));
    // A term and its meaning is a two-column table, not a bullet with a dash.
    // Only when EVERY term has both halves — a table with a hole in it reads as
    // a missing definition — and when the gate accepts the sizes; otherwise the
    // bullets below are the slide, as before.
    push(withShape({
      type: 'intro',
      title: L('📖 مفردات الدرس', '📖 Key Vocabulary'),
      content: terms
        .map(term => {
          const word = isAr ? term.ar : term.en;
          const def = isAr ? term.definitionAr : term.definitionEn;
          return def ? `• ${word} — ${def}` : `• ${word}`;
        })
        .join('\n'),
      durationSeconds: 0,
    }, pairs.every(p => p.word && p.def)
      ? {
        layout: 'table',
        table: { headers: [L('المصطلح', 'Term'), L('المعنى', 'Meaning')], rows: pairs.map(p => [p.word, p.def]) },
      }
      : {}));
  } else if (terms.length === 1) {
    // One term is not a vocabulary list — a heading over a single bullet. With
    // a definition it is a concept like any other and gets a slide titled by
    // its name; without one there is nothing to show. Skipped when the concept
    // loop below already draws it under that name.
    const word = isAr ? terms[0]!.ar : terms[0]!.en;
    const def = nonEmpty(isAr ? terms[0]!.definitionAr : terms[0]!.definitionEn);
    const drawnAsConcept = generatedConcepts.length === 0 && concepts.includes(word);
    if (def && !drawnAsConcept) {
      push({ type: 'intro', title: word, content: def, durationSeconds: 0 });
    }
  }

  // ── 5. The explanation ──────────────────────────────────────────────────
  // A concept that names itself gets its own slide, titled by that name: a
  // defined term («الجذر» → its definition) or a labelled statement
  // («الصورة العامة: x²+y²+Dx+Ey+F=0»). One per slide because advancing is
  // the teacher's pacing device — it marks "this idea is finished".
  //
  // A bare one-liner has no name to title it with. Those used to get a slide
  // each under «الفكرة 1», «الفكرة 2»… — a label that says nothing, over a
  // single line, four times running. They now share one bulleted slide, at
  // the first one's place — split around a titled slide they came out as two
  // single-bullet slides, which is the thinness this replaced.
  const LABEL_MAX = 40;
  const bareConcepts: string[] = [];
  const conceptSlides: (Omit<ActivitySlide, 'slideNumber'> | 'bare')[] = [];
  for (const concept of concepts) {
    const term = termFor(concept);
    const definition = term ? nonEmpty(isAr ? term.definitionAr : term.definitionEn) : '';
    const colon = concept.search(/[:：]/);
    const label = colon > 0 ? concept.slice(0, colon).trim() : '';
    const rest = colon > 0 ? concept.slice(colon + 1).trim() : '';
    if (definition) {
      conceptSlides.push({ type: 'intro', title: concept, content: definition, durationSeconds: 0 });
    } else if (label && rest && label.length <= LABEL_MAX) {
      // «الحلول الممكنة: 0 أو 1 أو 2» is a figure with a name, not a sentence. As a
      // plain slide it was one small line in the corner of an otherwise empty
      // page; as a stat the value fills it and the name sits beneath. Only for a
      // value that is itself maths or a number: a short plain word («النوع: متغير»)
      // set in display type would be a heading with nothing to say.
      const asStat = rest.length <= MAX_STAT_VALUE_CHARS && /[0-9٠-٩=+×÷^²³√%−-]/.test(rest);
      conceptSlides.push({
        type: 'intro', title: label, content: rest, durationSeconds: 0,
        ...(asStat ? { layout: 'stat' as const, stat: { value: rest, label } } : {}),
      });
    } else {
      if (bareConcepts.length === 0) conceptSlides.push('bare');
      bareConcepts.push(concept);
    }
  }
  //
  // A generated explanation replaces these. The book's key concepts are terse
  // index lines, and they were in the context the explanation was written
  // from; the rule, figures, examples, outcomes and vocabulary — the parts
  // that ARE the book's wording — are all still projected verbatim around it.
  for (const { points, extras, ...c } of generatedConcepts) {
    aiWritten = true;
    push({
      aiWritten: true,
      ...extras,
      type: 'intro',
      title: c.title,
      content: points.map(p => `• ${p}`).join('\n'),
      durationSeconds: 0,
      // The panel always prints the expected answer; for a concept slide that
      // is the idea stated precisely, which is what its title is.
      teacher: {
        expectedAnswer: c.title,
        ...(c.teacherNote ? { teachingTips: c.teacherNote } : {}),
        ...(c.misconception ? { commonMisconceptions: c.misconception } : {}),
      },
    });
  }
  for (const slide of generatedConcepts.length > 0 ? [] : conceptSlides) {
    if (slide !== 'bare') {
      push(slide);
      continue;
    }
    for (let i = 0; i < bareConcepts.length; i += 4) {
      const chunk = bareConcepts.slice(i, i + 4);
      // Short terms fill the slide as cards; a chunk with a sentence in it stays
      // a list (the gate decides — see `withShape`).
      push(withShape({
        type: 'intro',
        title: L('💡 أفكار الدرس', '💡 Key Ideas'),
        content: chunk.map(c => `• ${c}`).join('\n'),
        durationSeconds: 0,
      }, { layout: 'concepts', concepts: chunk }));
    }
  }

  // ── 6. Rules / formulas ─────────────────────────────────────────────────
  //
  // The book's own diagram of the rule rides ALONGSIDE it when the lesson has
  // one, rather than following as a separate slide. Every content slide in
  // this deck was a single column, so «العمود النازل من المركز ينصّف الوتر»
  // and the picture of that exact fact were a click apart — the class read
  // the sentence, then looked at the drawing, and had to hold one in their
  // head to understand the other.
  //
  // Only the first figure, and only onto this slide: the rule is the one
  // piece of prose in the deck a diagram is *about*. The rest stay standalone
  // (§6a) because they illustrate the lesson generally, not one sentence.
  const figures = bookFigureSlides(lesson?.id, isAr, opts.figureUri, BOOK_FIGURE_MAX, opts.figureNote);
  const rules = bullets(pickLang(lesson?.rulesAr, lesson?.rulesEn, isAr), 5);
  const ruleFigure = rules.length > 0 ? figures.shift() : undefined;
  if (rules.length > 0) {
    // One rule that is a procedure written on a single line («الخطوات: 1) …
    // 2) … 3) …») is a sequence, and the numbered-steps layout shows it as
    // one. Not when a figure sits beside the rule: the layout branch comes
    // before that column in every renderer and would cost the slide its image.
    const procedure = rules.length === 1 && !ruleFigure?.mediaUrl ? inlineSteps(rules[0]!) : null;
    push({
      type: 'intro',
      fromBook: true,
      title: L('📐 القاعدة', '📐 The Rule'),
      content: (procedure ?? rules).map(r => `• ${r}`).join('\n'),
      ...(procedure ? { layout: 'steps' as const } : {}),
      durationSeconds: 0,
      // `mediaCaption` already carries the note above the citation when the
      // figure has one; so does its teacher block.
      ...(ruleFigure?.mediaUrl
        ? {
            sideImageUrl: ruleFigure.mediaUrl,
            sideImageCaption: ruleFigure.mediaCaption,
            ...(ruleFigure.teacher ? { teacher: ruleFigure.teacher } : {}),
          }
        : {}),
    });
  }

  // ── 6a. The book's own figures ──────────────────────────────────────────
  // The diagrams the students have open in front of them. Shown after the
  // rule and before the interactive graph so the sequence reads: here is the
  // rule, here is how your book draws it, now watch it move.
  //
  // Every figure is captioned with its book and page, because a picture on a
  // projector with no provenance is indistinguishable from one the AI made up
  // — and these are the opposite of that, cut straight out of the ministry's
  // student book. The caption is what lets a teacher check one against the
  // page on the desk.
  //
  // `figureUri` returning null means the figure exists in the index but was
  // never bundled; the slide is dropped rather than rendered broken.
  //
  // Whatever the rule slide above did not take. With no rule slide — a lesson
  // whose book states none — nothing was taken and this is every figure, so
  // the deck is exactly what it was.
  for (const slide of numberedBookTitles(figures, isAr)) push(slide);
  // A lesson with no figure of its own shows its book pages instead (opt-in).
  //
  // Three full pages are the deck's whole substance only when the lesson has no
  // text of its own. Once it carries a rule or worked examples those become the
  // slides, and the book contributes one page as the reference to hold up — a
  // deck of mostly photographs reads as «images, not slides» from the back row.
  if (opts.bookPages && !ruleFigure && figures.length === 0) {
    const hasOwnText = rules.length > 0
      || bullets(pickLang(lesson?.examplesAr, lesson?.examplesEn, isAr), 1).length > 0;
    for (const slide of bookPageSlides(lesson?.id, isAr, hasOwnText ? 1 : BOOK_PAGE_SLIDE_MAX)) push(slide);
  }

  // The multiplying-numbers lesson: the book's two stacked examples.
  for (const slide of stackedMultSlides(lesson?.id, isAr)) push(slide);

  // ── 6b. Live graph — the concept made draggable ─────────────────────────
  // Between the rule and the examples: the class sees the curve respond to a
  // coefficient change before attempting problems about it. Only when the
  // lesson's own text yielded plottable functions — a blank calculator here
  // would violate this deck's omit-rather-than-pad rule.
  const graphCommands = (opts.graphCommands ?? []).filter(Boolean);
  if (graphCommands.length > 0) {
    push(buildGraphSlide(graphCommands, title, isAr, 0));
  }

  // A chart when the lesson's own text states a dataset — a budget split, a
  // set of shares, a frequency table. Beside the graph rather than instead of
  // it: a graph is a function, a chart is data, and a statistics lesson can
  // legitimately want both.
  //
  // Start Class has done this since it was written (`startClass.ts`); this
  // builder never has, so the *same lesson* produced a chart when a teacher
  // pressed «ابدأ الحصة» and no chart when they generated slides for it — the
  // Slides Maker had no reference to `chart` anywhere. Financial literacy and
  // statistics were the subjects that lost most: their lessons carry the
  // labelled quantities this reads and no plottable function at all, so the
  // equation-driven graph slide above could never fire for them.
  //
  // `chartForLesson` refuses far more than it accepts — a bare list of numbers
  // in a mean-and-median exercise is not a dataset — so most lessons still get
  // nothing here, which is the intended outcome. An invented chart is a claim
  // about data that nothing checked.
  const chartVisual = chartForLesson(
    [
      ...(pickLang(lesson?.examplesAr, lesson?.examplesEn, isAr) ?? []),
      ...(pickLang(lesson?.keyConceptsAr, lesson?.keyConceptsEn, isAr) ?? []),
      nonEmpty(pickLang(lesson?.summaryAr, lesson?.summaryEn, isAr)),
      plan?.mainActivity ?? '',
      plan?.guidedPractice ?? '',
    ]
      .filter(Boolean)
      .join('\n'),
  );
  if (chartVisual) push(buildChartSlide(chartVisual, title, isAr, 0));

  // ── 6c. First check — before anyone has seen a worked example ───────────
  // Placed here on purpose: the class has been told the idea and the rule but
  // has not yet watched the teacher do one. This is the last moment a wrong
  // answer is cheap, and the show of hands decides whether the examples are a
  // demonstration or a re-teach. After the examples it would only measure
  // whether they can copy.
  //
  // With a single check available this point is skipped in favour of the one
  // after the examples — one check is better spent on "can you do it" than on
  // "did you follow me".
  const firstCheckCount = Math.floor(midChecks.length / 2);
  midChecks.slice(0, firstCheckCount).forEach((check, i) => {
    push(asCheckSlide(check, L(`✋ تحقّق سريع ${i + 1}`, `Quick Check ${i + 1}`)));
  });

  // ── 7. Worked examples — attempted before they are shown ────────────────
  // A worked example projected already-solved is a slide students copy. Giving
  // it a timer first makes the same content an attempt, which is why these are
  // 'challenge' slides with the answer behind a reveal.
  const examples = includeExamples
    ? bullets(pickLang(lesson?.examplesAr, lesson?.examplesEn, isAr), 4)
    : [];
  examples.forEach((example, i) => {
    // Examples in the book are stored as "problem = answer" or "problem → answer"
    // when an answer is present; splitting keeps the answer out of view until
    // the reveal instead of projecting it with the question.
    const [problem, answer] = splitExample(example);
    push({
      type: 'challenge',
      fromBook: true,
      title: L(`مثال ${i + 1}`, `Example ${i + 1}`),
      content: problem,
      durationSeconds: EXAMPLE_THINK_SECONDS,
      ...(answer ? { answer } : {}),
      teacher: {
        expectedAnswer: answer || L('اعرض الحل خطوة بخطوة على السبورة.',
          'Work the solution step by step on the board.'),
        teachingTips: L('اتركهم يحاولون أولًا — اكشف الحل بعد انتهاء المؤقت.',
          'Let them attempt it first — reveal only after the timer ends.'),
      },
    });
  });

  // The generated example only when the book offers none — the book's own
  // examples are the ones the students have in front of them. Same
  // attempt-then-reveal slide; the steps go to the teacher, who works them.
  const generatedExample = includeExamples && examples.length === 0 ? teaching.workedExample : null;
  if (generatedExample) {
    aiWritten = true;
    push({
      aiWritten: true,
      type: 'challenge',
      title: L('مثال 1', 'Example 1'),
      content: generatedExample.problem,
      ...(generatedExample.visual ? { visual: generatedExample.visual } : {}),
      durationSeconds: EXAMPLE_THINK_SECONDS,
      answer: generatedExample.answer,
      teacher: {
        expectedAnswer: generatedExample.steps.map((s, i) => `${i + 1}. ${s}`).join('\n'),
        teachingTips: L('اتركهم يحاولون أولًا — اكشف الحل بعد انتهاء المؤقت.',
          'Let them attempt it first — reveal only after the timer ends.'),
      },
    });
  }

  // ── 7a. Spot the mistake — the misconception, as something to catch ─────
  // The explanation names each idea's common error, but only in the teacher
  // panel. Here one of them is projected as a classmate's wrong solution, after
  // the class has watched it done right: finding the error is the attempt, and
  // the correction waits behind the reveal like an example's answer.
  const mistake = includeExamples ? teaching.mistake : null;
  if (mistake) {
    aiWritten = true;
    push({
      aiWritten: true,
      type: 'challenge',
      title: L(SPOT_THE_MISTAKE_AR, SPOT_THE_MISTAKE_EN),
      content: mistake.claim,
      ...(mistake.hint ? { hint: mistake.hint } : {}),
      answer: mistake.answer,
      durationSeconds: EXAMPLE_THINK_SECONDS,
      teacher: {
        expectedAnswer: mistake.answer,
        teachingTips: L('اطلب منهم البحث عن الخطأ في أزواج، ثم اسأل: لماذا يبدو هذا الحل مقنعًا؟',
          'Have pairs hunt for the error, then ask: why does this solution look convincing?'),
      },
    });
  }

  // ── 7b. Second check — now that they have seen one done ─────────────────
  const laterChecks = midChecks.slice(firstCheckCount);
  laterChecks.forEach((check, i) => {
    push(asCheckSlide(
      check,
      L(`✋ تحقّق سريع ${firstCheckCount + i + 1}`, `Quick Check ${firstCheckCount + i + 1}`),
    ));
  });

  // ── 8. Practice ─────────────────────────────────────────────────────────
  // plan.guidedPractice/independentPractice are the teacher's facilitation
  // notes — LESSON_STYLE_RULES_AR/EN in prompts.ts write them as pedagogy
  // ("swap boards, then answer in front of the class"), never as a line meant
  // for a student to read off a screen. This used to push that narration
  // straight into `content`, so the class saw the teacher's own script.
  // The class gets a plain, static prompt; the narration moves to the teacher
  // panel, same split already used for the hook and the worked examples.
  if (includePractice) {
    const guided = nonEmpty(plan?.guidedPractice);
    // A generated practice problem gives this slide something to project: the
    // problem itself, worked together, with the plan's facilitation notes and
    // the answer in the teacher panel. Not a reveal slide — the answer key
    // numbers every revealed challenge as an example.
    if (teaching.practice) {
      const { problem, hint, answer } = teaching.practice;
      aiWritten = true;
      push({
        aiWritten: true,
        type: 'intro',
        title: L('🤝 تدريب موجّه', '🤝 Guided Practice'),
        content: problem,
        durationSeconds: 0,
        teacher: {
          expectedAnswer: answer || L('راجع حلول الطلبة خطوة بخطوة.', "Check the class's working step by step."),
          teachingTips: [hint && L(`تلميح: ${hint}`, `Hint: ${hint}`), guided].filter(Boolean).join('\n\n')
            || L('حلّوها معًا: اطلب الخطوة الأولى من الصف قبل أن تكتبها.',
              'Solve it together: ask the class for the first step before you write it.'),
        },
      });
    } else if (guided) {
      push({
        type: 'intro',
        title: L('🤝 تدريب موجّه', '🤝 Guided Practice'),
        content: L('لنحلّ هذا معًا خطوة بخطوة.', "Let's work through this together, step by step."),
        durationSeconds: 0,
        // The prompt above is the whole slide, by design. Say so, or the
        // teacher meets a blank wall and reads it as a bug — the same reason
        // `graphEmptyHint` exists on the graph slide.
        teacherLed: true,
        teacher: {
          expectedAnswer: L('لا توجد إجابة واحدة ثابتة — راقب تنفيذ الطلبة ووجّههم أثناء العمل.',
            'There is no single fixed answer — monitor the class and guide them as they work.'),
          teachingTips: guided,
        },
      });
    }
    const independent = nonEmpty(plan?.independentPractice);
    if (independent) {
      push({
        type: 'intro',
        title: L('✍️ تدريب مستقل', '✍️ Independent Practice'),
        content: L('حان دوركم — حاولوا بمفردكم.', "Now it's your turn — try it on your own."),
        durationSeconds: 0,
        teacherLed: true,
        teacher: {
          expectedAnswer: L('تختلف الإجابات باختلاف النظام أو المسألة المطروحة — راجعها بعد وقت العمل الفردي.',
            'Answers vary with the system or problem given — review them after independent work time.'),
          teachingTips: independent,
        },
      });
    }
  }

  // ── 9. Closure ──────────────────────────────────────────────────────────
  // plan.closure carries the same risk as guidedPractice/independentPractice
  // and introduction's fallback above: nothing tells the model it is writing
  // for a projector rather than a teacher's plan. The synthesized summary is
  // always safe to project; the model's own closing text — if any — goes to
  // the teacher panel instead of standing in for it.
  //
  // The book's own summary comes first when it says at least two things: it is
  // what the lesson established, whereas the outcomes are what it set out to
  // do — and the outcomes were already projected verbatim on slide 2. The
  // split keeps "2.5" whole: a sentence break needs whitespace after the stop.
  const closure = nonEmpty(plan?.closure);
  const takeaways = summary
    .split(/(?<=[.!?؟])\s+/u)
    .map(s => s.trim().replace(/[.。]$/u, '').trim())
    .filter(Boolean)
    .slice(0, 4);
  const closureSummary = takeaways.length >= 2
    ? takeaways.map(s => `• ${s}`).join('\n')
    : objectives.length > 0
    ? L(`راجعنا اليوم:\n${objectives.map(o => `• ${o}`).join('\n')}`,
        `Today we covered:\n${objectives.map(o => `• ${o}`).join('\n')}`)
    : L(`أنهينا درس «${title}».`, `We finished “${title}”.`);
  push({
    type: 'summary',
    title: L('🎉 ملخص الدرس', '🎉 Lesson Summary'),
    content: closureSummary,
    durationSeconds: 0,
    teacher: closure ? {
      expectedAnswer: L('لا حاجة لإجابة محددة هنا — راجع الأهداف مع الصف.',
        'No specific answer needed — walk the class through the objectives.'),
      teachingTips: closure,
    } : undefined,
  });

  // ── 9b. Exit ticket — the last thing before they leave ──────────────────
  // After the summary, not before: the summary is the teacher's closing
  // statement, and the exit ticket is what the class hands back on the way
  // out. Its own divider, because it is a change of mode — the deck stops
  // teaching and starts measuring, and the class needs to be told that.
  if (exitChecks.length > 0) {
    push({
      type: 'divider',
      title: L('غلق الدرس', 'Exit Ticket'),
      content: title,
      icon: 'ticket',
      durationSeconds: 0,
    });
    exitChecks.forEach((check, i) => {
      push(asCheckSlide(
        check,
        L(`🎫 غلق الدرس ${i + 1}`, `Exit Ticket ${i + 1}`),
      ));
    });
  }

  // ── 10. Homework, only when there is one ────────────────────────────────
  // The book's real exercises go on this slide when the ministry prints any
  // for this lesson — «تمارين ١-١٧، صفحة ١١», read out of the exercise book
  // rather than generated. It is attributed to the book on its own line
  // precisely because the generated homework above it may contain a reference
  // the model invented, and a teacher has to be able to tell which is which.
  const bookExercises = includePractice ? exercisesForLesson(lesson?.id) : null;
  const bookLine = bookExercises
    ? `📖 ${L('من كتاب التمارين', 'From the exercise book')}: `
      + exerciseReference(bookExercises, isAr)
    : '';
  const homework = includePractice ? nonEmpty(plan?.homework) : '';
  if (homework || bookLine) {
    push({
      type: 'intro',
      title: L('🏠 الواجب', '🏠 Homework'),
      content: [homework, bookLine].filter(Boolean).join('\n\n'),
      durationSeconds: 0,
    });
  }

  const grounded = (lesson?.objectives?.length ?? 0) > 0 || concepts.length > 0;

  return {
    activityName: title,
    activityType: 'lesson-slides',
    grade,
    subject,
    lesson: title,
    duration: plan?.duration ?? 45,
    difficulty: 'standard',
    groupType: 'whole-class',
    learningObjective: objectives[0]
      ?? L(`شرح درس «${title}» على الشاشة`, `Teach “${title}” on screen`),
    materials: bullets(plan?.materials).length > 0
      ? bullets(plan?.materials)
      : [L('شاشة عرض', 'Projector')],
    teacherPreparation: grounded && aiWritten
      ? L('الشرائح مبنية على كتاب المنهاج، أما التمهيد والشرح والمثال والتدريب فكتبها الذكاء الاصطناعي من الكتاب — راجعها قبل الحصة وعدّل ما يلزم.',
          'Slides are built from the curriculum book; the warm-up, explanation, example and practice were written by AI from it — review and adjust before class.')
      : grounded
      ? L('الشرائح مبنية على كتاب المنهاج — راجعها قبل الحصة وعدّل ما يلزم.',
          'Slides are built from the curriculum book — review and adjust before class.')
      : L('الشرائح مولّدة وليست مأخوذة من كتاب المنهاج — راجع المحتوى قبل عرضه.',
          'Slides are generated, not taken from the curriculum book — review before projecting.'),
    teacherNotes: bullets(plan?.differentiation ? [plan.differentiation] : []),
    // Built from the slides rather than from `examples`, so the checks are in
    // it too and there is one rule for what the key contains — the previous
    // shape derived it from the book's example list, which never knew about
    // any slide added after it.
    answerKey: rebuildAnswerKey(slides, isAr),
    printables: [],
    assessment: nonEmpty(plan?.assessment),
    extensionChallenge: '',
    slides,
  };
}

/**
 * Recompute the printable answer key from the slides themselves.
 *
 * The deck's answerKey is derived at build time from the book's examples;
 * once the teacher can edit or delete slides, the stored key would drift
 * from what is actually projected. Rebuilding from the slides keeps the two
 * honest — an edited answer prints as edited, a deleted example drops out.
 *
 * Two kinds of slide carry an answer. Worked examples are numbered as
 * examples, the way they always were. Check questions are keyed by their own
 * title instead, because their number is meaningful only within their section
 * — "غلق الدرس 1" is the first exit-ticket question, not the first
 * question in the deck, and renumbering them into one sequence would make the
 * printed key impossible to line up with the projected slides.
 *
 * Open checks carry no `answer` and no options — the generator refuses to
 * fabricate one — so they contribute nothing here rather than an empty row.
 */
export function rebuildAnswerKey(slides: readonly ActivitySlide[], isAr: boolean): string[] {
  const L = (ar: string, en: string) => (isAr ? ar : en);
  let exampleNum = 0;
  const key: string[] = [];
  for (const s of slides) {
    // A spot-the-mistake slide is a challenge but not an example: «مثال 2» in
    // the key would send the teacher looking for a second worked example.
    // Matched by name so Prompt Slides' model-titled «اكتشف الخطأ» counts too.
    if (isSpotTheMistake(s) && nonEmpty(s.answer)) {
      key.push(`${s.title}: ${s.answer}`);
      continue;
    }
    if (s.type === 'challenge' && nonEmpty(s.answer)) {
      exampleNum += 1;
      key.push(L(`مثال ${exampleNum}: ${s.answer}`, `Example ${exampleNum}: ${s.answer}`));
      continue;
    }
    if (s.type === 'question') {
      const answer = (s.options ?? [])[s.correctIndex ?? -1];
      if (nonEmpty(answer)) key.push(`${s.title}: ${answer}`);
    }
  }
  return key;
}

/** Explanation-slide photos per deck; with the cover photo that makes three. */
export const MAX_TEACHING_PHOTOS = 2;

/**
 * The generated concept slides that asked for a photo (`mediaPrompt`, from the
 * teaching section's `photo`) and can show one: written by the model, no book
 * figure already beside the text, no layout filling the slide. First two, by
 * distinct query, so one search never puts the same picture on two slides.
 * Matched back by title by the caller, like the unit-break photos, because the
 * teacher may move or delete a slide while the search runs.
 */
export function teachingPhotoTargets(slides: readonly ActivitySlide[]): { title: string; query: string }[] {
  const out: { title: string; query: string }[] = [];
  const seen = new Set<string>();
  for (const s of slides) {
    const query = s.mediaPrompt?.trim() ?? '';
    if (!s.aiWritten || !query || s.sideImageUrl || s.layout || seen.has(query)) continue;
    seen.add(query);
    out.push({ title: s.title, query });
    if (out.length === MAX_TEACHING_PHOTOS) break;
  }
  return out;
}

/**
 * Where a `givens: solution` example turns into its solution, or -1.
 *
 * The text after the colon must look like working — an '=' or an arrow — so a
 * definition («الفاعل: اسم مرفوع») is never hidden behind a reveal, and the text
 * before it must hold givens (a number or symbol), so «حل: x² = 9 → x = ±3»
 * keeps its equation on the slide. A colon needs a space after it, which keeps
 * ratios like 3:4 intact.
 */
function lastSolutionColon(text: string): number {
  const found = [...text.matchAll(/[:：](?=\s)/g)];
  for (let i = found.length - 1; i >= 0; i--) {
    const at = found[i]!.index!;
    const before = text.slice(0, at).trim();
    const after = text.slice(at + 1).trim();
    // The part before must itself hold givens — a number or a symbol. A bare
    // instruction («حل:», «Solve:») is a label on the problem, not its givens.
    if (before && after && /[\d=<>⟨√²³]/.test(before) && /[=→⇒]|=>/.test(after)) return at;
  }
  return -1;
}

/**
 * Split a stored example into problem and answer.
 *
 * Book examples arrive as a single string, in three conventions:
 *   - `problem الجواب: answer` — an explicit label;
 *   - `givens: working → … → answer` — a colon after the givens. Everything
 *     after the LAST colon is the solution and stays behind the reveal, so a
 *     chain of steps is not projected as part of the question;
 *   - `problem → answer` — an arrow, split at the last one so
 *     `2x + 3 = 11 → x = 4` keeps its own '=' in the problem.
 * A bare `x + 1 = 5` is not split: it is a problem as often as it is a fact.
 */
export function splitExample(example: string): [problem: string, answer: string] {
  const text = (example ?? '').trim();
  // An explicit "الجواب: …" / "Answer: …" label wins over any other separator.
  const labelled = text.match(/^([\s\S]+?)[\s]*(?:الجواب|الحل|Answer|Solution)\s*[:：]\s*([\s\S]+)$/);
  if (labelled) return [labelled[1].trim(), labelled[2].trim()];
  const colon = lastSolutionColon(text);
  if (colon > 0) return [text.slice(0, colon).trim(), text.slice(colon + 1).trim()];
  const arrow = Math.max(text.lastIndexOf('→'), text.lastIndexOf('=>'), text.lastIndexOf('⇒'));
  if (arrow > 0) {
    const sepLen = text.slice(arrow).startsWith('=>') ? 2 : 1;
    return [text.slice(0, arrow).trim(), text.slice(arrow + sepLen).trim()];
  }
  return [text, ''];
}

// ─── Revision deck — a unit, a semester or the whole book ─────────────────

/** What a unit / semester / whole-book deck is built from — see `buildRevisionDeck`. */
export interface RevisionDeckOptions {
  /** The units in scope, in book order — `ScopeRequest.units` (`revisionUnits`). */
  units: readonly RevisionUnit[];
  /** `revisionPhrase(sel, lang)` — «موضوعات الفصل الأول»: a noun phrase, used inside the title. */
  phrase: string;
  /** The wide (revision) plan; null when its call failed — the units alone still make a deck. */
  plan?: LessonPlanOutput | null;
  /** The wide quick-check's slides, already generated. The deck places them; it never invents one. */
  checks?: ActivitySlide[];
  subject?: string;
  grade?: string;
  /** Practice and homework slides, as on a lesson deck. */
  includePractice?: boolean;
  /**
   * Turns a book figure into a URL the slide can load (`bookFigureUri`). Without
   * it a revision deck carries no pictures from the book, exactly as before.
   */
  figureUri?: (figure: BookFigure) => string | null;
  /** As `LessonDeckOptions.figureNote`. */
  figureNote?: FigureNoteReader;
  /**
   * A unit with no figure of its own shows the first page of its first lesson
   * that has book pages (opt-in, as `LessonDeckOptions.bookPages`). Omitted →
   * no page slides.
   */
  bookPages?: boolean;
}

/**
 * A unit's round shows at most this many of its book figures: one beside its
 * outcomes, one beside its terms. They were three, the extra one on a slide of
 * its own — five slides a unit, two of them «من كتاب الطالب» back to back, and
 * a whole-book deck of 53 that teachers read as the same slides repeated.
 */
const UNIT_FIGURE_MAX = 2;

/**
 * A unit's book figures worth reviewing: the first figure of each of its lessons
 * in book order, then the second of each, and so on, so a unit of four lessons
 * is not shown four pictures of the first. Only figures the app can load.
 */
function unitFigures(
  unit: RevisionUnit,
  figureUri: (figure: BookFigure) => string | null,
): { figure: BookFigure; uri: string }[] {
  const perLesson = unit.lessons.map(l => figuresForLesson(l.id));
  const out: { figure: BookFigure; uri: string }[] = [];
  const rounds = Math.max(0, ...perLesson.map(f => f.length));
  for (let round = 0; round < rounds && out.length < UNIT_FIGURE_MAX; round++) {
    for (const figures of perLesson) {
      const figure = figures[round];
      const uri = figure ? figureUri(figure) : null;
      if (figure && uri) out.push({ figure, uri });
      if (out.length >= UNIT_FIGURE_MAX) break;
    }
  }
  return out;
}

/**
 * A projectable deck for ONE revision session over several units.
 *
 * Not a branch of `buildLessonDeck`. That builder is book-first around one
 * `KBLesson`, and a wide scope has none: handed `lesson: null` it keeps only
 * the plan's connective tissue and never projects the plan's main activity, so
 * a semester deck had no unit in it at all — and its fallbacks splice the title
 * into lesson-shaped sentences («شرح درس «…» على الشاشة», «أنهينا درس «…»»).
 * Kept separate, the lesson deck is untouched byte for byte.
 *
 * Slide by slide: the title; what the session covers (the unit names — the
 * plan's introduction, which states what is left out, goes to the teacher); the
 * plan's goals; its warm-up question when it asks one; per unit a divider and
 * one slide of that unit's official outcomes and key ideas, straight from the
 * curriculum data; the checks; the plan's practice (teacher-led, as on a lesson
 * deck); a summary naming the units; the exit ticket; the plan's homework.
 *
 * A unit's own book figures ride with its round when `figureUri` is given (up to
 * two: beside the outcomes and beside the terms — never a slide of their own).
 * Never: vocabulary, rules, worked examples, a graph or chart, or an
 * exercise-book reference — each belongs to one lesson.
 */
export function buildRevisionDeck(isAr: boolean, opts: RevisionDeckOptions): ClassroomActivity {
  const { units, plan = null } = opts;
  const includePractice = opts.includePractice !== false;
  const L = (ar: string, en: string) => (isAr ? ar : en);
  // An English deck takes no Arabic LETTER from the curriculum data or from an
  // offline plan built on it: the official outcomes are Arabic only, and some
  // English concept lists, lesson titles and terms are Arabic glosses
  // (measured: 629 of 1413 English scopes carried one; the offline plan's goals
  // are the same outcomes). What is left is what the data can say in English —
  // the same rule the English revision plan applies (`englishOnly`): a Quranic
  // mark in a Latin title is content, a short letter gloss («The Letter Baa
  // (ب)») is the lesson's name, a longer bracketed gloss is cut and the English
  // kept. It filters only what this builder takes from the data — a question a
  // generator wrote is placed as it came, never dropped or rewritten here.
  const fit = (s: string): string | null => (isAr ? s : englishOnly(s));
  const fitAll = (list: readonly string[]): string[] => list.map(fit).filter((x): x is string => x !== null);

  const phrase = nonEmpty(opts.phrase);
  const title = phrase ? L(`مراجعة ${phrase}`, `Revision: ${phrase}`) : L('حصة مراجعة', 'Revision session');
  const subject = nonEmpty(opts.subject) || nonEmpty(plan?.subject);
  // No «الصف العاشر» default here: a wrong grade on a revision cover is worse than none.
  const grade = nonEmpty(opts.grade) || nonEmpty(plan?.grade);
  const unitList = units.map(u => nonEmpty(u.title)).filter(Boolean).map(u => `• ${u}`).join('\n');

  const slides: ActivitySlide[] = [];
  const push = (slide: Omit<ActivitySlide, 'slideNumber'>) => {
    slides.push({ ...slide, slideNumber: slides.length + 1 } as ActivitySlide);
  };
  const { mid: midChecks, exit: exitChecks } = splitChecks(opts.checks);
  // The generated parts that actually became slides, in slide order — the
  // teacher's preparation note names these and no others.
  const generated: Array<{ ar: string; en: string }> = [];

  // The warm-up projects only a question the plan actually asks — the same rule
  // as the lesson deck's §3. When it does, its slide carries the introduction.
  const intro = nonEmpty(plan?.introduction);
  const warm = intro ? splitWarmup(intro) : null;
  const hasWarmup = !!warm && warm.notes.length > 0;

  // ── 1. Title ────────────────────────────────────────────────────────────
  push({
    type: 'intro',
    title,
    content: subject && grade ? `${subject} · ${grade}` : subject || grade,
    durationSeconds: 0,
  });

  // ── 2. What the session covers ──────────────────────────────────────────
  if (unitList) {
    push({
      type: 'intro',
      title: L('🗂️ ما نراجعه اليوم', '🗂️ What we revise today'),
      content: unitList,
      durationSeconds: 0,
      teacher: {
        expectedAnswer: L('لا إجابة محددة — الغرض أن يعرف الطلبة ما تشمله المراجعة.',
          'No set answer — the point is that the class knows what the revision covers.'),
        ...(intro && !hasWarmup ? { teachingTips: intro } : {}),
      },
    });
  }

  // ── 3. Goals ────────────────────────────────────────────────────────────
  const objectives = fitAll(bullets(plan?.objectives));
  if (objectives.length > 0) {
    generated.push({ ar: 'الأهداف', en: 'goals' });
    push({
      type: 'intro',
      title: L('🎯 أهداف المراجعة', '🎯 Revision Goals'),
      content: objectives.map(o => `• ${o}`).join('\n'),
      durationSeconds: 0,
    });
  }

  // ── 4. Warm-up ──────────────────────────────────────────────────────────
  if (warm && hasWarmup) {
    generated.push({ ar: 'التمهيد', en: 'warm-up' });
    push({
      type: 'intro',
      title: L('✨ تمهيد', '✨ Warm-up'),
      content: warm.projected,
      durationSeconds: 0,
      teacher: {
        expectedAnswer: L('لا توجد إجابة واحدة — الهدف تفعيل المعرفة السابقة.',
          'No single answer — the point is to activate prior knowledge.'),
        teachingTips: [warm.notes, L('اسأل ثم انتظر بصمت خمس ثوانٍ قبل استقبال أي إجابة.',
          'Ask, then wait five silent seconds before taking any answer.')].join('\n\n'),
      },
    });
  }

  // ── 5. One round per unit, in book order ────────────────────────────────
  // The unit's own outcomes and key ideas, as the curriculum states them —
  // `RevisionUnit` already caps each at three, one per lesson first.
  const shownBefore = new Set<string>();
  units.forEach((unit, i) => {
    const unitTitle = nonEmpty(unit.title);
    if (!unitTitle) return;
    // The unit's own icon (an atom for force and motion, a globe for earth and
    // space) on its section break and its key-ideas slide; a generic one when
    // the title names nothing recognisable, because a flat panel with a title on
    // it is the look every unit break had.
    const unitIcon = iconForTopic(unitTitle);
    push({
      type: 'divider',
      title: unitTitle,
      content: units.length > 1
        ? L(`الجولة ${i + 1} من ${units.length}`, `Round ${i + 1} of ${units.length}`)
        : L('جولة المراجعة', 'Revision round'),
      icon: unitIcon ?? 'books',
      durationSeconds: 0,
    });
    // A unit with no English ideas left shows its lesson titles instead (see `fit`).
    const lessonTitles = fitAll(unit.lessons.map(l => nonEmpty(l.title)).filter(Boolean));
    // What the unit expects of a student (its outcomes — sentences) and the terms
    // it teaches (its concepts — the book's «المفاهيم والمصطلحات» box) are two
    // different slides: sentences and one-word cards cannot share a layout, and
    // the old mixed list ran them together and cut the terms to three.
    const outcomes = [...new Set(fitAll(unit.outcomes.map(s => nonEmpty(s)).filter(Boolean)))].slice(0, 6);
    const concepts = [...new Set(fitAll((unit.allConcepts ?? unit.concepts).map(s => nonEmpty(s)).filter(Boolean)))]
      .slice(0, CONCEPTS_CAP);
    const shown = outcomes.length > 0 ? outcomes : concepts.length > 0 ? concepts : lessonTitles.slice(0, 6);
    if (shown.length === 0) return;
    // With outcomes on the first slide the terms get their own; without them the
    // first slide IS the terms (or, last resort, the lesson titles).
    const termsOwnSlide = outcomes.length > 0 && concepts.length >= 2;
    const terms = bullets(fitAll(unit.terms), 3);
    // The unit's own book pictures, when the screen can load them. The first
    // sits beside the key ideas (an ordinary slide, whose renderers all draw a
    // side picture); the cards layout fills the slide and has no column for one.
    const figures = opts.figureUri ? unitFigures(unit, opts.figureUri) : [];
    const [first, second] = figures;
    const readNote = opts.figureNote ?? defaultFigureNote;
    const firstNote = first ? readNote(first.figure, isAr) : null;
    const secondNote = second ? readNote(second.figure, isAr) : null;
    // A unit whose list says exactly what an earlier unit's said — Grade 1
    // Arabic units are all «أستمع… أتحدث… أقرأ… أكتب» — adds nothing but a
    // copy; its divider and its own book page still mark the round.
    const repeat = shownBefore.has(shown.join('\n'));
    shownBefore.add(shown.join('\n'));
    // A unit with no picture to sit beside used to show its outcomes and then its
    // terms on two slides that each filled a third of the screen (a whole Grade 1
    // maths book was 36 slides of that). Side by side they are one full slide.
    const sideBySide: Omit<ActivitySlide, 'slideNumber'> | null = termsOwnSlide && !repeat && !first
      && outcomes.length <= 4 && concepts.length <= 6
      ? {
        type: 'intro',
        title: L('نتاجات الوحدة ومصطلحاتها', 'Unit outcomes and terms'),
        icon: unitIcon ?? 'bulb',
        content: outcomes.map(s => `• ${s}`).join('\n'),
        durationSeconds: 0,
        layout: 'compare',
        compare: {
          leftTitle: L('نتاجات الوحدة', 'Unit outcomes'),
          left: outcomes,
          rightTitle: L('المفاهيم والمصطلحات', 'Key concepts and terms'),
          right: concepts,
        },
        teacher: {
          expectedAnswer: lessonTitles.length > 0
            ? L(`دروس الوحدة في هذه المراجعة: ${lessonTitles.join('، ')}`,
              `This unit's lessons in the revision: ${lessonTitles.join(', ')}`)
            : unitTitle,
          ...(terms.length > 0
            ? { teachingTips: L(`مصطلحات تستحق السؤال عنها: ${terms.join('، ')}`, `Terms worth asking about: ${terms.join(', ')}`) }
            : {}),
        },
      }
      : null;
    const oneSlide = sideBySide !== null && resolveSlideLayout({ ...sideBySide, slideNumber: 0 }) !== null;
    if (oneSlide && sideBySide) push(sideBySide);
    if (!repeat && !oneSlide) push(withShape({
      type: 'intro',
      // No leading emoji: with one, the heading draws the bulb and the unit's
      // own icon never shows. Not the unit's name either: the divider just
      // above says it, and the outline listed every unit twice running.
      title: outcomes.length > 0
        ? L('نتاجات الوحدة', 'Unit outcomes')
        : concepts.length > 0 ? L('المفاهيم والمصطلحات', 'Key concepts and terms') : L('دروس الوحدة', 'Unit lessons'),
      icon: unitIcon ?? 'bulb',
      content: shown.map(s => `• ${s}`).join('\n'),
      durationSeconds: 0,
      ...(first ? { sideImageUrl: first.uri, sideImageCaption: figureCaptionWithNote(first.figure, isAr, firstNote) } : {}),
      teacher: teacherWithNote({
        expectedAnswer: lessonTitles.length > 0
          ? L(`دروس الوحدة في هذه المراجعة: ${lessonTitles.join('، ')}`,
            `This unit's lessons in the revision: ${lessonTitles.join(', ')}`)
          : unitTitle,
        ...(terms.length > 0
          ? { teachingTips: L(`مصطلحات تستحق السؤال عنها: ${terms.join('، ')}`, `Terms worth asking about: ${terms.join(', ')}`) }
          : {}),
      }, firstNote),
    }, first || outcomes.length > 0 ? {} : { layout: 'concepts', concepts: shown }));
    if (termsOwnSlide && !repeat && !oneSlide) {
      // The unit's second figure sits beside its terms, as the first does beside
      // its outcomes — the cards layout fills the slide, so a figure costs it the
      // cards and the terms stay a list.
      push(withShape({
        type: 'intro',
        title: L('المفاهيم والمصطلحات', 'Key concepts and terms'),
        icon: unitIcon ?? 'bulb',
        content: concepts.map(c => `• ${c}`).join('\n'),
        durationSeconds: 0,
        ...(second ? { sideImageUrl: second.uri, sideImageCaption: figureCaptionWithNote(second.figure, isAr, secondNote) } : {}),
        ...(secondNote ? { teacher: teacherWithNote(undefined, secondNote) } : {}),
      }, second ? {} : { layout: 'concepts', concepts }));
    }
    // A unit whose book prints no figure shows the opening page of its first
    // lesson that has pages — the book's own picture of what the round covers.
    if (opts.bookPages && figures.length === 0) {
      const opener = unit.lessons.map(l => bookPageSlides(l.id, isAr, 1)[0]).find(Boolean);
      if (opener) push(opener);
    }
  });

  // ── 6. Checks — after the rounds: a generated check is about the scope, not one round ──
  if (midChecks.length + exitChecks.length > 0) generated.push({ ar: 'الأسئلة', en: 'questions' });
  midChecks.forEach((check, i) => {
    push(asCheckSlide(check, L(`✋ تحقّق سريع ${i + 1}`, `Quick Check ${i + 1}`)));
  });

  // ── 7. Practice — teacher-led, as on the lesson deck (§8 there) ─────────
  if (includePractice) {
    const guided = nonEmpty(plan?.guidedPractice);
    const independent = nonEmpty(plan?.independentPractice);
    if (guided || independent) generated.push({ ar: 'التدريب', en: 'practice' });
    if (guided) {
      push({
        type: 'intro',
        title: L('🤝 تدريب موجّه', '🤝 Guided Practice'),
        content: L('لنحلّ هذا معًا خطوة بخطوة.', "Let's work through this together, step by step."),
        durationSeconds: 0,
        teacherLed: true,
        teacher: {
          expectedAnswer: L('لا توجد إجابة واحدة ثابتة — راقب تنفيذ الطلبة ووجّههم أثناء العمل.',
            'There is no single fixed answer — monitor the class and guide them as they work.'),
          teachingTips: guided,
        },
      });
    }
    if (independent) {
      push({
        type: 'intro',
        title: L('✍️ تدريب مستقل', '✍️ Independent Practice'),
        content: L('حان دوركم — حاولوا بمفردكم.', "Now it's your turn — try it on your own."),
        durationSeconds: 0,
        teacherLed: true,
        teacher: {
          expectedAnswer: L('تختلف الإجابات باختلاف المسألة المطروحة — راجعها بعد وقت العمل الفردي.',
            'Answers vary with the problem given — review them after independent work time.'),
          teachingTips: independent,
        },
      });
    }
  }

  // ── 8. Summary — the units, which is what the session covered ───────────
  const closure = nonEmpty(plan?.closure);
  push({
    type: 'summary',
    title: L('🎉 ملخص المراجعة', '🎉 Revision Summary'),
    content: unitList ? L(`راجعنا اليوم:\n${unitList}`, `Today we revised:\n${unitList}`) : title,
    durationSeconds: 0,
    teacher: closure ? {
      expectedAnswer: L('لا حاجة لإجابة محددة هنا — المهم أن يذكر الصف ما راجعه.',
        'No specific answer needed — what matters is that the class can say what it revised.'),
      teachingTips: closure,
    } : undefined,
  });

  // ── 9. Exit ticket ──────────────────────────────────────────────────────
  if (exitChecks.length > 0) {
    push({ type: 'divider', title: L('غلق الحصة', 'Exit Ticket'), content: title, icon: 'ticket', durationSeconds: 0 });
    exitChecks.forEach((check, i) => {
      push(asCheckSlide(check, L(`🎫 غلق الحصة ${i + 1}`, `Exit Ticket ${i + 1}`)));
    });
  }

  // ── 10. Homework — the plan's only: no single lesson, so no exercise-book line ──
  const homework = includePractice ? nonEmpty(plan?.homework) : '';
  if (homework) {
    generated.push({ ar: 'الواجب', en: 'homework' });
    push({ type: 'intro', title: L('🏠 الواجب', '🏠 Homework'), content: homework, durationSeconds: 0 });
  }

  return {
    activityName: title,
    activityType: 'lesson-slides',
    grade,
    subject,
    lesson: title,
    duration: plan?.duration ?? 45,
    difficulty: 'standard',
    groupType: 'whole-class',
    learningObjective: objectives[0] ?? title,
    materials: bullets(plan?.materials).length > 0 ? bullets(plan?.materials) : [L('شاشة عرض', 'Projector')],
    // «الوحدات» on a one-unit deck would be a sentence about units that are not there.
    // The generated parts named are the ones that are on the slides: a deck whose
    // plan failed has no warm-up or practice to promise.
    teacherPreparation: L(
      `أفكار ${units.length === 1 ? 'الوحدة' : 'الوحدات'} في هذه الشرائح مأخوذة من بيانات المنهاج${generated.length > 0 ? `، وما سواها (${generated.map(g => g.ar).join(' و')}) مولّد` : ''} — راجعها قبل الحصة وعدّل ما يلزم.`,
      `The unit ideas on these slides come from the curriculum data${generated.length > 0 ? `; everything else (${joinEn(generated.map(g => g.en))}) is generated` : ''} — review and adjust before class.`,
    ),
    teacherNotes: bullets(plan?.differentiation ? [plan.differentiation] : []),
    answerKey: rebuildAnswerKey(slides, isAr),
    printables: [],
    assessment: nonEmpty(plan?.assessment),
    extensionChallenge: '',
    slides,
  };
}
