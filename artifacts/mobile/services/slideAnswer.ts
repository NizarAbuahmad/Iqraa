/**
 * Whether the presenter gives a slide its own «أظهر الإجابة» block. A question with
 * choices reveals through its option grid; one with a written answer has no grid, and
 * without this block its answer could not be shown at all.
 */
export function hasOwnRevealBlock(slide: { type: string; answer?: string; options?: readonly unknown[] }): boolean {
  return !!slide.answer && (slide.type !== 'question' || !slide.options?.length);
}
