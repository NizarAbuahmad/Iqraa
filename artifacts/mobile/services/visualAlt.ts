/**
 * A question's drawing, said in words, for the places that cannot draw it (the plain-text and Word
 * exports, the class deck). A leaf module: nothing here imports react-native or another service.
 *
 * The line is the figure's own text alternative, generated from the spec by `figureAltText`: it names
 * the rays and the angles and calls an unknown «مجهولة ويُرمز لها بـ س», and never states its value,
 * so a stem that says «في الشكل المجاور» is not orphaned and the key is not given away. A figure that
 * fails the gate gives no line (a saved paper is read directly, so it is gated again here).
 */
import { figureAltText, resolveFigure } from '@workspace/figure';

/** `[رسم: …]` / `[Drawing: …]`, or '' when the question carries no gated drawing. */
export function visualAltLine(visual: unknown, isAr: boolean): string {
  const figure = resolveFigure(visual);
  return figure ? `[${isAr ? 'رسم' : 'Drawing'}: ${figureAltText(figure, isAr ? 'ar' : 'en')}]` : '';
}

/** A stem followed by its drawing's alt line on the next line; the stem alone when there is none. */
export function withVisualAlt(text: string, visual: unknown, isAr: boolean): string {
  const line = visualAltLine(visual, isAr);
  return line ? `${text}\n${line}` : text;
}
