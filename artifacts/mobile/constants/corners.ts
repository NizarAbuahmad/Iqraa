// artifacts/mobile/constants/corners.ts
/**
 * The corners' identities — one hue and one band motif each, on top of the
 * shared cards, type and spacing. Design:
 * docs/superpowers/specs/2026-10-21-corner-identities-design.md
 *
 * Pure data with no runtime imports, so `node --test` can read it. `CornerTokens` is
 * the slice of the palette a corner overrides; the provider spreads it over
 * `palette` (constants/colors.ts) and every `useColors()` under it follows.
 * Every pair here is measured by services/__tests__/cornerTheme.test.ts —
 * change a value and the test tells you what stopped reading.
 *
 * `selected` is lighter than the teal palette's (#CDE9E3) on purpose: these
 * hues are darker than teal, and the binding pair is the muted grey caption
 * (#5C6675) on the chip, which fails before the primary does.
 */
import type { GlyphId } from './glyphs.ts';
export type CornerId = 'math' | 'english' | 'lab' | 'quran' | 'play' | 'skills' | 'arts' | 'arabic' | 'islamic';
export type MotifId = 'grid' | 'bubbles' | 'hex' | 'stars' | 'confetti' | 'leaf' | 'nodes' | 'staff';

export type CornerTokens = {
  /** The band; white text on it. */
  hero: string;
  /** Text, links, buttons, the active chip fill. */
  primary: string;
  primaryForeground: string;
  tint: string;
  /** Icon-square tint. */
  secondary: string;
  secondaryForeground: string;
  /** A chosen chip or row. */
  selected: string;
};

export type Corner = {
  id: CornerId;
  route: string;
  /** Ionicons glyph for the library tile — the fallback for `drawing`. */
  icon: string;
  /** Iqraa's own icon for the corner (`constants/glyphs.ts`), drawn on the library tile. */
  drawing: GlyphId;
  motif: MotifId;
  motifOpacity: number;
  /** Large glyph in the band's far corner, phones only. */
  glyph: string;
  /** A hairline under the band (quran: gold). */
  hairline?: string;
  light: CornerTokens;
  dark: CornerTokens;
};

const light = (hero: string, primary: string, secondary: string, selected: string): CornerTokens => ({
  hero, primary, primaryForeground: '#FFFFFF', tint: primary, secondary, secondaryForeground: primary, selected,
});
const dark = (hero: string, primary: string, secondary: string, selected: string): CornerTokens => ({
  hero, primary, primaryForeground: '#081B3A', tint: primary, secondary, secondaryForeground: primary, selected,
});

export const CORNERS: Record<CornerId, Corner> = {
  math: {
    id: 'math', route: '/curriculum/math', icon: 'calculator-outline', drawing: 'math', motif: 'grid', motifOpacity: 0.14, glyph: '∑',
    light: light('#3730A3', '#4338CA', '#F2F1FB', '#E5E3F8'),
    dark: dark('#3730A3', '#A5B4FC', '#1C1D47', '#2E2A6B'),
  },
  english: {
    id: 'english', route: '/curriculum/english', icon: 'headset', drawing: 'english', motif: 'bubbles', motifOpacity: 0.10, glyph: 'Aa',
    light: light('#9A3412', '#C2410C', '#FBF4F0', '#FAF0EC'),
    dark: dark('#9A3412', '#FDBA74', '#3A1F10', '#5A2A10'),
  },
  lab: {
    id: 'lab', route: '/curriculum/lab', icon: 'flask-outline', drawing: 'lab', motif: 'hex', motifOpacity: 0.14, glyph: '⚗',
    light: light('#5B21B6', '#6D28D9', '#F5F0FC', '#EBE1FA'),
    dark: dark('#5B21B6', '#C4B5FD', '#261B47', '#3B2A6B'),
  },
  quran: {
    id: 'quran', route: '/curriculum/quran', icon: 'book-outline', drawing: 'quran', motif: 'stars', motifOpacity: 0.14, glyph: '۞', hairline: '#E3C25C',
    light: light('#14532D', '#166534', '#ECF3EF', '#DCE8E1'),
    dark: dark('#14532D', '#86EFAC', '#10281C', '#1A3D2A'),
  },
  play: {
    id: 'play', route: '/play', icon: 'game-controller-outline', drawing: 'games', motif: 'confetti', motifOpacity: 0.14, glyph: '★',
    light: light('#BE185D', '#BE185D', '#FAEFF4', '#F6DFE8'),
    dark: dark('#9D174D', '#F9A8D4', '#331222', '#4A1A33'),
  },
  // Spec: docs/superpowers/specs/2026-12-04-skills-corner-design.md — deep blue,
  // apart from brand teal, from amber («now») and from the other corners' hues.
  skills: {
    id: 'skills', route: '/curriculum/skills', icon: 'bulb-outline', drawing: 'skills', motif: 'nodes', motifOpacity: 0.14, glyph: '؟',
    light: light('#1E3A8A', '#1D4ED8', '#EFF4FC', '#E1EAFA'),
    dark: dark('#1E3A8A', '#93C5FD', '#14244A', '#1E3366'),
  },
  // The creative-arts subject's own catalog colour (#A21CAF), deepened for white text. The music room is its
  // first room (docs/superpowers/specs/2026-12-04-music-room-design.md); every pair is measured by cornerTheme.test.ts.
  arts: {
    id: 'arts', route: '/curriculum/arts', icon: 'musical-notes-outline', drawing: 'music', motif: 'staff', motifOpacity: 0.14, glyph: '♪',
    light: light('#86198F', '#A21CAF', '#FAF0FB', '#F5E1F7'),
    dark: dark('#86198F', '#F0ABFC', '#341238', '#4A1A52'),
  },
  // «لغتي»: Grade 1 letters. Rose, apart from the arts magenta, English orange and the play pink.
  // Reuses the English drawing and the bubbles motif on purpose.
  arabic: {
    id: 'arabic', route: '/curriculum/arabic', icon: 'text-outline', drawing: 'english', motif: 'bubbles', motifOpacity: 0.10, glyph: 'ع',
    light: light('#9F1239', '#BE123C', '#FDF1F4', '#FADCE4'),
    dark: dark('#9F1239', '#FDA4AF', '#3A1220', '#5A1A30'),
  },
  // «التربية الإسلامية»: Grades 1 and 2 sentences from the book. Olive, apart from every other corner's hue
  // (math indigo, quran green, skills blue, lab violet, arts magenta, arabic rose, play pink, english orange).
  islamic: {
    id: 'islamic', route: '/curriculum/islamic', icon: 'book-outline', drawing: 'quran', motif: 'stars', motifOpacity: 0.12, glyph: 'د',
    light: light('#365314', '#3F6212', '#F5F8EC', '#E9F0D6'),
    dark: dark('#365314', '#BEF264', '#1D2A0B', '#2F4412'),
  },
};

/** Library tile order. Append, never insert (see CLAUDE.md on picker order). */
export const CORNER_IDS = ['math', 'english', 'lab', 'quran', 'play', 'skills', 'arts', 'arabic', 'islamic'] as const satisfies readonly CornerId[];
