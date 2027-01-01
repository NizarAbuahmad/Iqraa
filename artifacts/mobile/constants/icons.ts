/**
 * Icons follow one system. Pure data (no react-native import) so `node --test`
 * can load it; `services/__tests__/iconSystem.test.ts` enforces all of it.
 *
 * SIZES. Four steps for a UI icon and four for a large decorative glyph. An
 * audit on 2026-10-23 found 15 sizes between 12 and 48, mostly 16/18/20/22
 * side by side in one row, which reads as an accident rather than a choice.
 *  - `sm`  14 — inline with small text, chips, meta lines
 *  - `md`  16 — beside body text, in buttons and list rows
 *  - `lg`  20 — row leading icons, header actions, tab bars
 *  - `xl`  24 — a tile's glyph, a prominent action
 * `ICON_DISPLAY` is for glyphs that ARE the picture: empty states, trophies,
 * hero tiles.
 *
 * STYLE. Outline for actions and navigation. Filled for status
 * (`checkmark-circle`, `close-circle`, `alert-circle`, `information-circle`) and
 * for the selected tab.
 *
 * CONCEPTS. Each teaching concept has one icon and one colour, whichever screen
 * draws it. The Tools catalog and the prep board used to keep their own copies
 * and disagreed (the quiz was two different icons; the quiz and the class
 * challenge shared #B54708, which sits beside the amber that means "now" —
 * `palette.live` — and nothing else). Every colour carries white text at 4.5:1;
 * none is amber; none is a near twin of another.
 */
import type { Ionicons } from '@expo/vector-icons';
import type { GlyphId } from './glyphs.ts';

export type IconName = keyof typeof Ionicons.glyphMap;

export const ICON = { sm: 14, md: 16, lg: 20, xl: 24 } as const;
export type IconSize = (typeof ICON)[keyof typeof ICON];

export const ICON_DISPLAY = [32, 40, 48, 64] as const;
export type IconDisplaySize = (typeof ICON_DISPLAY)[number];

/**
 * `glyph` is Iqraa's own drawing (`constants/glyphs.ts`), drawn in place of
 * `icon` by `ConceptIcon`; `icon` stays as the stock fallback and for surfaces
 * that need a font glyph name (the command palette).
 */
export type Concept = { icon: IconName; color: string; glyph?: GlyphId };

export const CONCEPTS = {
  'lesson-plan': { icon: 'document-text-outline', color: '#4338CA', glyph: 'lesson-plan' },
  worksheet: { icon: 'list-outline', color: '#0F766E', glyph: 'worksheet' },
  quiz: { icon: 'checkmark-done-outline', color: '#7C3AED', glyph: 'quiz' },
  slides: { icon: 'tv-outline', color: '#0369A1', glyph: 'slides' },
  activity: { icon: 'people-outline', color: '#C2410C', glyph: 'activity' },
  homework: { icon: 'home-outline', color: '#0E7490', glyph: 'homework' },
  evaluations: { icon: 'clipboard-outline', color: '#BE185D', glyph: 'evaluations' },
  /** The class-challenge tool (tool id `game`). */
  challenge: { icon: 'trophy-outline', color: '#BE123C', glyph: 'challenge' },
  /** The public games hub. */
  games: { icon: 'game-controller-outline', color: '#15803D', glyph: 'games' },
  classroom: { icon: 'grid-outline', color: '#3F6212' },
  /**
   * «غلق الدرس»: the classroom builder opened on its exit-ticket activity. Muted sage: the first pick, plum
   * #702459, sat 6.7 from teaching-strategies #4C1D3D on the dark card once that arrived, and stone was the
   * document shelf's own colour. ΔE2000 at least 15.4 from every concept on both cards, 12.3 from every shelf
   * and lesson-flow colour of its own, outside the amber hues.
   */
  'exit-ticket': { icon: 'ticket-outline', color: '#405040' },
  /**
   * «تحقق سريع»: the classroom builder opened on its quick-check activity, the class raising hands to answer.
   * Dark umber, hue 16° (outside the amber band): the colour furthest from everything already drawn, ΔE2000 at
   * least 14.3 from every Tools-tab concept on both cards, 18.5 from every concept and 17.4 from every shelf,
   * lesson-flow and saved-material colour. White on it is 13:1.
   */
  'quick-check': { icon: 'hand-left-outline', color: '#4A281C' },
  /** The board tool and a saved board (`MATERIAL_CONCEPT.board`): slate, the neutral. */
  whiteboard: { icon: 'easel-outline', color: '#475569' },
  'parent-msg': { icon: 'mail-outline', color: '#A21CAF' },
  'lesson-flow': { icon: 'git-branch-outline', color: '#4D7C0F' },
  /** «ورقة المفردات»: a printed word search or missing-letters page. */
  'vocab-sheet': { icon: 'text-outline', color: '#701A75' },
  /** «اقترح طريقة تدريس»: a method suggested for a lesson. */
  'teaching-methods': { icon: 'bulb-outline', color: '#312E81' },
  'prompt-slides': { icon: 'sparkles-outline', color: '#1D4ED8' },
  geogebra: { icon: 'analytics-outline', color: '#990000' },
  /**
   * The teaching-strategies library (`app/teaching-strategies`): a shelf of articles to read, where
   * «اقترح طريقة تدريس» (`teaching-methods`, the bulb) picks a method for one lesson. Deep plum: navy
   * sat ΔE2000 5.6 from the advisor's indigo, the greens within 7 of the audio shelf and the games hub,
   * and a wine #6B1D3A 4.8 from the lesson game's spot accent (gameAmber.test.ts).
   */
  'teaching-strategies': { icon: 'library-outline', color: '#4C1D3D' },
} as const satisfies Record<string, Concept>;

export type ConceptId = keyof typeof CONCEPTS;

/** A concept widened to `Concept`, so `glyph` reads as optional on any id. */
export const conceptOf = (id: ConceptId): Concept => CONCEPTS[id];

/** `IconTile` sizes and the glyph each carries (always a step on the scale). */
export const TILE_ICON = { 36: ICON.lg, 44: ICON.xl, 56: 32 } as const;
export type TileSize = keyof typeof TILE_ICON;
