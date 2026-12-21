/**
 * Which slides of an exported deck hold their answer back until the next click.
 *
 * The in-app presenter shows a check's answer only when the teacher taps
 * «إظهار الإجابة»: a multiple-choice slide marks its correct option, a
 * challenge (a worked example, a «ارسم», a spot-the-mistake) opens its answer
 * card. Both exports used to print those answers on the slide itself, because
 * the file was thought of as the teacher's copy — but a teacher presents the
 * PowerPoint, the Google Slides import and the PDF to the class, and the class
 * then read every answer before anyone had tried.
 *
 * So each such slide is exported twice, the same way a presenter would click
 * through it: first the ask, with nothing marked, then the same slide with its
 * answer. The answer page keeps the slide's own number.
 *
 * Kept apart from both exporters (one imports react-native) so they share one
 * rule and `node --test` can load it.
 */
import type { ActivitySlide } from './ai/AIService.ts';
import { resolveSlideLayout } from './slideLayout.ts';

/**
 * True when the exporters draw this slide through their question or challenge
 * branch AND that branch has an answer to show. A slide drawn in a layout or as
 * a photo never reaches those branches, so it never printed an answer and gets
 * no second page; the deck's first slide is always the title.
 */
export function hasAnswerReveal(slide: ActivitySlide, index: number): boolean {
  if (index === 0 || resolveSlideLayout(slide)) return false;
  if (slide.type === 'challenge') return typeof slide.answer === 'string' && slide.answer.trim().length > 0;
  if (slide.type === 'question') {
    const n = slide.options?.length ?? 0;
    const k = slide.correctIndex;
    return n > 0 && typeof k === 'number' && Number.isInteger(k) && k >= 0 && k < n;
  }
  return false;
}

export type ExportPage = { slide: ActivitySlide; index: number; showAnswer: boolean };

/**
 * The pages an export draws, in order: one per slide, and a second, answered
 * page straight after each slide `hasAnswerReveal` picks. `showAnswer` is true
 * on every page that has nothing to hold back.
 */
export function exportPages(slides: readonly ActivitySlide[]): ExportPage[] {
  return slides.flatMap((slide, index) =>
    hasAnswerReveal(slide, index)
      ? [{ slide, index, showAnswer: false }, { slide, index, showAnswer: true }]
      : [{ slide, index, showAnswer: true }],
  );
}
