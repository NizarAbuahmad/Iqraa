// The Library's entry tiles as colour blocks, bold direction slice C (2026-12-09).
// Spec: docs/superpowers/specs/2026-12-09-bold-direction-design.md, item 6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DESC_LINE,
  DESC_LINES,
  GLASS_BOX,
  TILE_GAP,
  TILE_HEIGHT,
  TILE_PAD,
  TILE_RADIUS,
  TILE_SIDE,
  TILE_TEXT,
  TITLE_LINE,
  TITLE_LINES,
  WATERMARK_ALPHA,
  spansRow,
  tileCellWidth,
  tileColumns,
  tileContentNeed,
  tileFill,
  watermarkFor,
  type LibraryTileKey,
} from '../libraryTiles.ts';
import { CORNERS } from '../../constants/corners.ts';
import { TYPE } from '../../constants/theme.ts';
import { contrast, tintOver } from '../readableColor.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
/** The file's code, without its comments (which are allowed to name what the code must not use). */
const code = (...p: string[]) => read(...p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** Every tile the Library draws: the three of its own and the five corners it links to. */
const KEYS: LibraryTileKey[] = ['curriculum', 'book-images', 'english', 'lab', 'math', 'quran', 'skills', 'exams'];

test('the tile is the spec\'s: 176 high, radius 28, white text, a 16 % watermark', () => {
  assert.equal(TILE_HEIGHT, 176);
  assert.equal(TILE_RADIUS, 28);
  assert.equal(TILE_TEXT, '#FFFFFF');
  assert.equal(WATERMARK_ALPHA, 0.16);
});

test('white reads on every tile fill, and on the fill under the watermark, at 4.5:1 (the same in light and dark)', () => {
  for (const key of KEYS) {
    const fill = tileFill(key);
    assert.match(fill, /^#[0-9A-F]{6}$/i, `${key}: fill is one opaque hex`);
    assert.ok(contrast(TILE_TEXT, fill) >= 4.5, `${key}: white on ${fill} is ${contrast(TILE_TEXT, fill).toFixed(2)}`);
    // The 14-point description can sit over the 16 % white watermark, which lightens the fill beneath the text.
    const underMark = tintOver('#FFFFFF', WATERMARK_ALPHA, fill);
    assert.ok(contrast(TILE_TEXT, underMark) >= 4.5, `${key}: white on ${fill} under the watermark (${underMark}) is ${contrast(TILE_TEXT, underMark).toFixed(2)}`);
  }
});

test('a corner tile wears its corner\'s own band colour, in both schemes alike', () => {
  for (const id of ['english', 'lab', 'math', 'quran', 'skills'] as const) {
    assert.equal(tileFill(id), CORNERS[id].light.hero, id);
    assert.equal(CORNERS[id].light.hero, CORNERS[id].dark.hero, `${id}: the hero must not change by scheme, or the tile would`);
  }
});

test('the tiles that are no corner take the spec\'s palette', () => {
  assert.equal(tileFill('curriculum'), '#0B4A45', 'hero teal');
  assert.equal(tileFill('book-images'), '#0C6580', 'homework\'s teal-blue (#0E6E8C) darkened: white under the watermark was 4.20:1 on it');
  assert.equal(tileFill('exams'), '#B02A64', 'activity\'s magenta');
});

test('no two tiles that can sit side by side are the same fill', () => {
  const fills = KEYS.map(tileFill);
  assert.equal(new Set(fills).size, fills.length, 'two tiles share a fill');
});

test('every tile has a watermark, and its line height clears the type floor (1.2 at 48 and above)', () => {
  const seen = new Set<string>();
  for (const key of KEYS) {
    const m = watermarkFor(key);
    assert.ok(m.text.length > 0, key);
    assert.ok(m.size >= 48, `${key}: a watermark is large`);
    assert.ok(m.line / m.size >= 1.2, `${key}: line ${m.line} over size ${m.size}`);
    seen.add(m.text);
  }
  assert.equal(seen.size, KEYS.length, 'two tiles share a watermark');
  // The preview's glyphs, for the ones it draws.
  assert.equal(watermarkFor('math').text, 'x²');
  assert.equal(watermarkFor('lab').text, 'H₂O');
  assert.equal(watermarkFor('english').text, 'Aa');
  assert.equal(watermarkFor('quran').text, 'ق');
  assert.equal(watermarkFor('skills').text, '٪');
});

test('maths stays in latin: the x of x² is not the Arabic س', () => {
  assert.match(watermarkFor('math').text, /^x/);
  assert.doesNotMatch(watermarkFor('math').text, /[؀-ۿ]/);
});

test('the grid is two columns on a phone and fills the track', () => {
  assert.equal(tileColumns(390), 2);
  assert.equal(tileColumns(599), 2);
  assert.equal(tileColumns(600), 3);
  assert.equal(tileColumns(899), 3);
  assert.equal(tileColumns(1120), 4);
  // 390 wide: 350 inside the 20-point sides, one 12 gap, two 169 cells.
  assert.equal(tileCellWidth(390, 2), 169);
  for (const [track, cols] of [[390, 2], [768, 3], [1120, 4]] as const) {
    const w = tileCellWidth(track, cols);
    assert.ok(w * cols + TILE_GAP * (cols - 1) <= track - TILE_SIDE * 2, `${track}: cells overflow the track`);
    assert.ok(w * cols + TILE_GAP * (cols - 1) >= track - TILE_SIDE * 2 - cols, `${track}: cells leave a gap`);
  }
  assert.equal(tileCellWidth(0, 2), 0, 'an unmeasured frame never draws a negative width');
});

test('on a phone only a lone last tile takes the whole row', () => {
  assert.equal(spansRow(6, 7, 2), true);
  assert.equal(spansRow(5, 7, 2), false);
  assert.equal(spansRow(7, 8, 2), false, 'an even count leaves none alone');
  assert.equal(spansRow(6, 7, 3), false, 'a wider grid leaves its last row short instead');
  assert.equal(spansRow(0, 1, 2), true, 'a single tile is its own row');
});

// ------------------------------------------------------------------ the screen and the tile

test('the tile reads no theme colour: fixed white on a solid fill, no palette, no useColors', () => {
  const src = code('components', 'library', 'LibraryTile.tsx');
  assert.doesNotMatch(src, /from '@\/constants\/colors'/, 'palette ignores the scheme and the corner');
  assert.doesNotMatch(src, /useColors|colors\./, 'the fill is the same in light and dark: nothing is read from the theme');
  assert.match(src, /backgroundColor: tileFill\(tileKey\)/);
  assert.match(src, /color: TILE_TEXT/);
});

test('the watermark is decoration: hidden from screen readers and from touch', () => {
  const src = read('components', 'library', 'LibraryTile.tsx');
  const layer = src.slice(src.lastIndexOf('<View', src.indexOf('styles.markLayer')), src.indexOf('styles.markLayer'));
  assert.ok(layer.length > 50, 'found the watermark layer');
  assert.match(layer, /accessibilityElementsHidden/);
  assert.match(layer, /importantForAccessibility="no-hide-descendants"/);
  assert.match(layer, /\baria-hidden\b/, 'react-native-web only maps aria-hidden');
  assert.match(src, /markLayer: \{[^}]*pointerEvents: 'none'/);
  const text = src.slice(src.lastIndexOf('<Text', src.indexOf('styles.mark,')), src.indexOf('{mark.text}'));
  assert.match(text, /allowFontScaling=\{false\}/, 'a larger text size must not grow the watermark');
  // It sits away from the text, so it follows the reading direction.
  assert.match(src, /isRTL \? \{ left: -6 \} : \{ right: -6 \}/);
});

test('a tile is a pressable that gives, labelled «title, line», and keeps its 44-point target', () => {
  const src = read('components', 'library', 'LibraryTile.tsx');
  assert.match(src, /<PressableScale/);
  assert.match(src, /accessibilityRole="button"/);
  assert.match(src, /accessibilityLabel=\{`\$\{title\}, \$\{desc\}`\}/);
  assert.match(src, /minHeight: TILE_HEIGHT/, 'far above 44');
  assert.match(src, /<ConceptIcon icon=\{icon\} glyph=\{glyph\}/, 'the corner\'s own drawing is still drawn');
});

test('the tile grows with its content: the worst case needs more than 176 leaves, so the height is a minimum and only the watermark is clipped', () => {
  // Icon square, a two-line title, the gap and a two-line description.
  assert.equal(tileContentNeed(), GLASS_BOX + TITLE_LINES * TITLE_LINE + 2 + DESC_LINES * DESC_LINE);
  assert.equal(tileContentNeed(), 144);
  const room = TILE_HEIGHT - 2 * TILE_PAD;
  assert.ok(tileContentNeed() > room, `the worst case (${tileContentNeed()}) no longer overflows ${room}: revisit the minHeight rule`);
  // So a fixed height would cut the description on a narrow phone or at a large text size: it must be a minimum.
  const src = code('components', 'library', 'LibraryTile.tsx');
  const tile = src.slice(src.indexOf('  tile: {'), src.indexOf('markLayer: {'));
  assert.doesNotMatch(tile, /[^n]height: /, 'the tile has a fixed height');
  assert.match(tile, /minHeight: TILE_HEIGHT/);
  assert.match(tile, /flexGrow: 1/, 'tiles in one row stay equal: the tile fills its stretched cell');
  assert.doesNotMatch(tile, /overflow/, 'the tile clips nothing; only the watermark layer does');
  assert.match(src, /markLayer: \{[^}]*borderRadius: TILE_RADIUS[^}]*overflow: 'hidden'/, 'the clip is the watermark layer\'s, rounded to the tile');
  // The line heights the budget uses are the ones drawn, and clear the type floor.
  assert.match(src, /fontSize: TYPE\.headline, lineHeight: TITLE_LINE/);
  assert.match(src, /fontSize: TYPE\.caption, lineHeight: DESC_LINE/);
  assert.ok(TITLE_LINE / TYPE.headline >= 1.25 && DESC_LINE / TYPE.caption >= 1.35);
  assert.match(src, /numberOfLines=\{2\}/, 'the budget assumes two lines');
});

test('the screen takes its colours from useColors() and the tile table; the header is on the page ground, with no band', () => {
  const src = read('app', 'curriculum', 'resources.tsx');
  assert.match(src, /useColors\(\)/);
  assert.match(src, /backgroundColor: colors\.background/, 'the ground follows the scheme');
  assert.doesNotMatch(src, /<Band\b/, 'the old teal band is gone');
  assert.doesNotMatch(src, /useLightStatusBar/, 'with no dark band under the status bar, light icons would vanish on the page in light mode');
  // The new header and search read the theme, not the global palette.
  const header = src.slice(src.indexOf('styles.header'), src.indexOf('{grades.length > 1'));
  assert.ok(header.length > 800, 'found the header and the search');
  assert.doesNotMatch(header, /palette\./);
  assert.match(header, /color: colors\.foreground/);
  assert.match(header, /accessibilityRole="header"/);
  assert.match(header, /backgroundColor: colors\.card/);
  // The tile fill comes from the table, never a literal in the screen.
  assert.match(src, /tileKey=\{tile\.tileKey\}/);
  assert.doesNotMatch(src, /look=\{|motif=\{/, 'the strip-and-motif tile is gone');
});

test('the title is 44 and keeps 1.25 of line height; the search is 56 high, a pill, with a 44 clear button', () => {
  const src = read('app', 'curriculum', 'resources.tsx');
  assert.equal(TYPE.screenTitle, 44);
  assert.match(src, /title: \{ fontSize: TYPE\.screenTitle, lineHeight: 55,/);
  assert.ok(55 / TYPE.screenTitle >= 1.25, 'the type floor wants 1.25 on a title this size');
  assert.match(src, /search: \{[^}]*borderRadius: 28[^}]*minHeight: 56/);
  assert.match(src, /searchClear: \{ width: 44, height: 44/);
  assert.match(src, /chip: \{\s*paddingHorizontal: 16,\s*minHeight: 44/);
});

test('every behaviour the old screen had is still there', () => {
  const src = read('app', 'curriculum', 'resources.tsx');
  assert.match(src, /placeholder=\{t\('resourcesSearchPlaceholder'\)\}/, 'the search field');
  assert.match(src, /filterResources\(items, \{ lessonId: lessonId \?\? undefined, query, alsoMatch: searchExtra \}\)/, 'the search still narrows the shelves');
  assert.match(src, /floatingBarReserve\(insets\.bottom\)/, 'room under the floating bar');
  assert.match(src, /<BackButton color=\{colors\.foreground\}/, 'a pushed library keeps its way back');
  assert.match(src, /pathname: '\/admin\/library'/, 'staff keep their add button');
  assert.match(src, /key: 'quran'/);
  assert.match(src, /quranCornerVisible\(QURAN_CORNER_RELEASED, __DEV__\)/, 'the Quran tile keeps its release gate');
  assert.match(src, /\.\.\.\(isTeacher\s/, 'the skills tile stays a teacher\'s');
  assert.match(src, /isStudent \|\| isParent/, 'the exams tile stays a student\'s and a parent\'s');
  assert.match(src, /ENGLISH_HUB_GRADES/, 'the English tile stays grade-gated');
  assert.match(src, /loadPremade|usePremadeReady/, 'the sheets stay lazy');
  assert.doesNotMatch(src, /import[^;]*from '@workspace\/curriculum\/premade\.json'/);
});

test('no count is made up: the tile\'s second line is the description the screen already had', () => {
  const src = code('app', 'curriculum', 'resources.tsx');
  const start = src.indexOf('const front: FrontTile[]');
  const front = src.slice(start, src.indexOf('return (', start));
  for (const k of ['libraryCurriculumDesc', 'bookImagesDesc', 'hubListenDesc', 'labEntryHint', 'mathEntryHint', 'quranEntryHint', 'skillsEntryHint', 'myExamsTileDesc']) {
    assert.ok(front.includes(`t('${k}')`), `${k} is still the tile's line`);
  }
  assert.doesNotMatch(front, /دروس|lessons?\b|lessonCount/, 'no lesson count is invented for a tile');
  assert.doesNotMatch(src, /تابع من حيث توقفت/, 'no «continue» strip: the app records no last-opened lesson');
});

test('the front tiles keep their order: append, never insert', () => {
  const src = read('app', 'curriculum', 'resources.tsx');
  const keys = [...src.matchAll(/^\s+(?:\.\.\.\(.*\n\s+\? \[\{\n\s+)?key: '([a-z-]+)'/gm)].map(m => m[1]);
  const order = ['curriculum', 'book-images', 'english', 'lab', 'math', 'quran', 'skills', 'exams'];
  assert.deepEqual(keys.filter(k => order.includes(k!)), order);
});
