/**
 * What the teacher has ticked for a lesson plan's teaching style, as the two
 * values the screens save.
 *
 * `styleIdx` is the position in `LESSON_STYLE_IDS`, kept exactly as it always
 * was so every old route URL and saved plan still opens; for a blend it is the
 * blend's FIRST style. `blend` is set only when two styles are ticked. Both the
 * lesson-plan screen and the lesson-prep panel use this, so they cannot drift.
 *
 * Pure and import-light: `node --test` loads it.
 */
import {
  LESSON_STYLE_IDS, chipsOf, isLessonBlendId, teachingStyleOf, toggleChip,
  type LessonBlendId, type LessonStyleId, type TeachingStyleValue,
} from '@workspace/lesson-style';

export interface StyleChoice {
  styleIdx: number;
  blend: LessonBlendId | null;
}

/** The `teachingStyle` to send. */
export function choiceValue(c: StyleChoice): TeachingStyleValue {
  return c.blend ?? LESSON_STYLE_IDS[c.styleIdx] ?? 'direct';
}

/** The chips that are ticked, in lesson order. */
export function choiceChips(c: StyleChoice): LessonStyleId[] {
  return chipsOf(choiceValue(c));
}

/** The choice after the teacher taps a chip. */
export function tapChip(c: StyleChoice, id: LessonStyleId): StyleChoice {
  const value = teachingStyleOf(toggleChip(choiceChips(c), id)) ?? 'direct';
  return {
    styleIdx: LESSON_STYLE_IDS.indexOf(chipsOf(value)[0]!),
    blend: isLessonBlendId(value) ? value : null,
  };
}
