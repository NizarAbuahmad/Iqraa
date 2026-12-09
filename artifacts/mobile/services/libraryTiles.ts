/**
 * The Library's entry tiles as colour blocks (bold direction, slice C, 2026-12-09).
 * Spec: docs/superpowers/specs/2026-12-09-bold-direction-design.md, item 6.
 *
 * Pure (no react-native import) so `node --test` can pin it
 * (`services/__tests__/libraryTiles.test.ts`); `components/library/LibraryTile.tsx`
 * draws it. The tiles are the ones the screen always had (the curriculum, the book
 * images, the corners, «my exams»); this file only says what colour each is, which
 * faded watermark it carries, and how wide a cell is. It holds no counts: a tile's
 * second line is the description the screen already had, because the app has no
 * per-corner lesson count to show and none is made up.
 *
 * The Library is not a corner: its tiles borrow each corner's own colour (so a hue
 * is learned before the corner is entered) and its own chrome stays brand teal. A
 * corner's `hero` is its band colour, white text on it, the same in light and dark.
 * The three tiles with no corner take the spec's palette. Every fill is solid, the
 * same in both schemes, and white on each is measured at 4.5:1 by the test.
 */
import { CORNERS, type CornerId } from '../constants/corners.ts';

/** Text on every tile fill: the title, the description, the watermark's tint source. */
export const TILE_TEXT = '#FFFFFF';
/** The watermark: white at 16 %, as the preview draws it. A graphic, so it carries no text contrast. */
export const WATERMARK_ALPHA = 0.16;
/** The tile's MINIMUM height: it grows with its content (see `tileContentNeed`). */
export const TILE_HEIGHT = 176;
export const TILE_RADIUS = 28;
/** Padding inside a tile, the icon square, the title's and the description's line heights, and the gap between them. */
export const TILE_PAD = 18;
export const GLASS_BOX = 40;
export const TITLE_LINE = 30;
export const DESC_LINE = 21;
export const DESC_GAP = 2;
/** Lines a title and a description may take before they are cut with an ellipsis. */
export const TITLE_LINES = 2;
export const DESC_LINES = 2;

/**
 * The most a tile's content can need inside its padding: the icon square, a title of
 * `TITLE_LINES` lines and a description of `DESC_LINES` lines. This is more than
 * `TILE_HEIGHT - 2 * TILE_PAD` leaves (144 against 140), which is why the tile cannot have a
 * fixed height: a narrow phone, or a larger text size, would cut the description.
 */
export const tileContentNeed = (): number => GLASS_BOX + TITLE_LINES * TITLE_LINE + DESC_GAP + DESC_LINES * DESC_LINE;
export const TILE_GAP = 12;
/** The screen's side padding; the grid sits inside it. */
export const TILE_SIDE = 20;

/** The games corner has its own screen, not a Library tile. */
type LibraryCorner = Exclude<CornerId, 'play'>;
export type LibraryTileKey = 'curriculum' | 'book-images' | LibraryCorner | 'exams';

/** A tile that is not a corner: the spec's hero teal, a teal-blue near homework's, and activity's magenta. */
const OWN_FILL = {
  curriculum: '#0B4A45',
  // Homework's teal-blue (#0E6E8C) darkened just enough: white at 14 over the 16 % watermark fell to 4.20:1 on it.
  'book-images': '#0C6580',
  exams: '#B02A64',
} as const;

/** The solid fill of a tile. A corner's is its band colour, which is the same in light and dark. */
export function tileFill(key: LibraryTileKey): string {
  return key in OWN_FILL ? OWN_FILL[key as keyof typeof OWN_FILL] : CORNERS[key as LibraryCorner].light.hero;
}

export type Watermark = { text: string; size: number; line: number };

/**
 * Faded glyph per tile, from the preview (x², H₂O, ق, Aa, ٪); the rest are single letters of their word.
 * The Latin ones are smaller than the preview's 92 and 78 (80, 56 and 72): a tile also carries a small icon on the
 * text side, and a wider watermark ran under it.
 */
const MARKS: Record<LibraryTileKey, { text: string; size: number }> = {
  curriculum: { text: 'ك', size: 110 },
  'book-images': { text: 'ص', size: 110 },
  math: { text: 'x²', size: 80 },
  lab: { text: 'H₂O', size: 56 },
  english: { text: 'Aa', size: 72 },
  quran: { text: 'ق', size: 110 },
  skills: { text: '٪', size: 110 },
  exams: { text: 'خ', size: 110 },
};

/** A watermark's line height is 1.2 × its size: the type floor wants at least that on a size of 48 or more. */
export function watermarkFor(key: LibraryTileKey): Watermark {
  const m = MARKS[key];
  return { text: m.text, size: m.size, line: Math.ceil(m.size * 1.2) };
}

/** Tiles per row, from the width of the content track (not the window): two on a phone. */
export function tileColumns(trackWidth: number): 2 | 3 | 4 {
  if (trackWidth >= 900) return 4;
  if (trackWidth >= 600) return 3;
  return 2;
}

/**
 * The width of one cell, in points, from the track the screen measured. The grid keeps the
 * screen's `TILE_SIDE` padding and `TILE_GAP` between cells; the floor keeps a first,
 * unmeasured frame from drawing a negative width.
 */
export function tileCellWidth(trackWidth: number, cols: number): number {
  const inner = Math.max(0, trackWidth - TILE_SIDE * 2);
  return Math.max(0, Math.floor((inner - TILE_GAP * (cols - 1)) / cols));
}

/**
 * Whether tile `index` of `count` takes the whole row: only on the phone's two columns, only
 * the last one, only when it would otherwise sit alone beside a hole. A wider grid leaves
 * its last row short instead (a stretched tile at four columns would be a banner).
 */
export function spansRow(index: number, count: number, cols: number): boolean {
  return cols === 2 && count % 2 === 1 && index === count - 1;
}
