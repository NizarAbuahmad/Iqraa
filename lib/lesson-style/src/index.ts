/**
 * The teaching styles of a lesson plan, and the two ways two of them combine.
 *
 * `teachingStyle` on a lesson-plan request is one string. It is a single style
 * (`direct`, `inquiry`, `collaborative`) or a **blend** of two — a lesson that
 * runs one style and then the other. Only two blends are offered, because only
 * those two hold together as one lesson (see
 * `docs/superpowers/specs/2026-12-04-combined-teaching-styles-design.md`):
 *
 * | Blend | Runs | Why this order |
 * | --- | --- | --- |
 * | `discover-consolidate` | inquiry, then direct | explore first, then the teacher names the idea and students practise it |
 * | `teach-collaborate` | direct, then collaborative | teach first, then groups work with individual accountability |
 *
 * Inquiry + collaborative and all three are deliberately absent. The app and
 * the API both import this file, so the picker, the prompt and the offline
 * blueprints cannot disagree about which pairs exist.
 */
export const LESSON_STYLE_IDS = ['direct', 'inquiry', 'collaborative'] as const;
export type LessonStyleId = (typeof LESSON_STYLE_IDS)[number];

export const LESSON_BLEND_IDS = ['discover-consolidate', 'teach-collaborate'] as const;
export type LessonBlendId = (typeof LESSON_BLEND_IDS)[number];

/** Everything `teachingStyle` may hold on the wire. */
export type TeachingStyleValue = LessonStyleId | LessonBlendId;

/** The two styles of each blend, in the order the lesson runs them. */
export const BLEND_SEQUENCE: Readonly<Record<LessonBlendId, readonly [LessonStyleId, LessonStyleId]>> = {
  'discover-consolidate': ['inquiry', 'direct'],
  'teach-collaborate': ['direct', 'collaborative'],
};

export function isLessonStyleId(v: unknown): v is LessonStyleId {
  return typeof v === 'string' && (LESSON_STYLE_IDS as readonly string[]).includes(v);
}

export function isLessonBlendId(v: unknown): v is LessonBlendId {
  return typeof v === 'string' && (LESSON_BLEND_IDS as readonly string[]).includes(v);
}

/**
 * The value to send for the chips that are ticked: the style itself for one
 * chip, the blend for a supported pair, `null` for anything else.
 */
export function teachingStyleOf(chips: readonly LessonStyleId[]): TeachingStyleValue | null {
  const set = new Set(chips);
  if (set.size === 1) return [...set][0]!;
  if (set.size === 2) {
    for (const id of LESSON_BLEND_IDS) {
      const [a, b] = BLEND_SEQUENCE[id];
      if (set.has(a) && set.has(b)) return id;
    }
  }
  return null;
}

/**
 * The chips a value shows ticked, in the order the lesson runs them. Anything
 * unknown reads as `direct` — the fallback every reader of this string already has.
 */
export function chipsOf(value: unknown): LessonStyleId[] {
  if (isLessonBlendId(value)) return [...BLEND_SEQUENCE[value]];
  return isLessonStyleId(value) ? [value] : ['direct'];
}

/** For a surface that only knows single styles (grade 1–3 plans, revision plans). */
export function firstStyleOf(value: unknown): LessonStyleId {
  return chipsOf(value)[0]!;
}

/**
 * Tapping a chip.
 *
 * - A ticked chip of a pair is unticked; the last tick never goes.
 * - An unticked chip that pairs with the single ticked one joins it.
 * - Any other unticked chip **replaces** the selection. Disabling it instead
 *   would be a dead end: with only «استقصائي» ticked, which cannot be cleared,
 *   «تعاوني» would be unreachable.
 */
export function toggleChip(chips: readonly LessonStyleId[], id: LessonStyleId): LessonStyleId[] {
  if (chips.includes(id)) return chips.length > 1 ? chips.filter(c => c !== id) : [...chips];
  if (chips.length === 1) {
    const value = teachingStyleOf([chips[0]!, id]);
    if (value !== null) return chipsOf(value);
  }
  return [id];
}
