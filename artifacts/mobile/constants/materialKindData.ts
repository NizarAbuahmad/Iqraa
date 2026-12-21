/**
 * The colour and icon of each saved-material kind, as pure data.
 *
 * Split out of `materialKind.ts`, which reads the colour scheme from
 * `colors.ts` (react-native) and so cannot be loaded by `node --test`.
 * `services/__tests__/iconSystem.test.ts` pins this file.
 *
 * A material that IS a teaching concept takes its icon and colour from
 * `CONCEPTS` (constants/icons.ts), so a quiz is the same glyph in the same hue
 * on the Tools tab, the prep board, «موادي» and a printed copy. It used to keep
 * a table of its own and disagree: the quiz was `help-circle-outline` in rose,
 * the worksheet a brown (`#8A5A00`, in the amber family that means "now"), the
 * activity a green, the lesson plan the brand teal. `MATERIAL_CONCEPT` names
 * the concept. Every kind is one since 2026-11-20, when the whiteboard became
 * a tool with a card of its own and so a concept (slate, as the board always was).
 */
import { conceptOf, type ConceptId, type IconName } from './icons.ts';
import { IQRRA_ROLES } from './iqrraTokens.ts';
import { readableOn } from '../services/readableColor.ts';
import type { MaterialType } from '@/services/workspace';

/** Which concept each kind is. */
export const MATERIAL_CONCEPT: Record<MaterialType, ConceptId> = {
  lesson: 'lesson-plan',
  worksheet: 'worksheet',
  quiz: 'quiz',
  flow: 'lesson-flow',
  activity: 'activity',
  slides: 'slides',
  'prompt-slides': 'prompt-slides',
  board: 'whiteboard',
};

const KINDS = ['lesson', 'worksheet', 'quiz', 'flow', 'activity', 'slides', 'prompt-slides', 'board'] as const satisfies readonly MaterialType[];

const lookOf = (kind: MaterialType): { icon: IconName; color: string } => conceptOf(MATERIAL_CONCEPT[kind]);

/**
 * The kind's hue. Every one carries white text at 4.5:1 (it is a header band
 * in `workspace/view.tsx`) and is text on white at the same ratio. The printed
 * and projected copies use the same colours (`DOC_ACCENT` in
 * services/exportHtml.ts).
 */
export const MATERIAL_FILL = Object.fromEntries(KINDS.map(k => [k, lookOf(k).color])) as Record<MaterialType, string>;

/** `palette.card` in dark mode: the Iqrra tokens' surface-low (constants/iqrraTokens.ts, via colors.ts). Read from there, not typed, so it cannot go stale. */
export const DARK_CARD = IQRRA_ROLES.dark.surfaceLow;

/**
 * The same hues lifted for the dark card: each ≥ 7:1 there. Derived, not
 * typed, so a concept that moves brings its dark twin with it. The label of a
 * material sits on its own 18% tint of the colour, which costs about a point
 * of contrast, hence 7 and not 4.5.
 */
export const MATERIAL_ON_DARK = Object.fromEntries(KINDS.map(k => [k, readableOn(lookOf(k).color, DARK_CARD, 7)])) as Record<MaterialType, string>;

export const MATERIAL_ICON = Object.fromEntries(KINDS.map(k => [k, lookOf(k).icon])) as Record<MaterialType, IconName>;
