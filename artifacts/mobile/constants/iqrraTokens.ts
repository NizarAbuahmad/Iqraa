// ─── Iqrra design tokens, TypeScript side ────────────────────────────────────
//
// The mirror of docs/design/iqrra-tokens.css (Material Design 3, Arabic-first).
// The CSS is for the marketing site and any HTML export; this file is for the
// app (React Native + the web build). `iqrraTokens.test.ts` fails the build if
// the two disagree on a single colour, so edit BOTH or neither.
//
// THIS FILE CHANGES NOTHING ON SCREEN BY ITSELF. Nothing imports it yet.
// `constants/colors.ts` is still the palette every screen reads. To adopt the
// new tokens, opt in at one seam:
//
//     export const palette = iqrraPalette(scheme, colors[scheme]);   // colors.ts
//
// …and expect the whole app to repaint at once (see the migration note in
// docs/status-log.md). Do that in its own PR, with screenshots.
//
// It must stay importable by `node --test`: no `react-native`, no `expo-*`.
// `Palette` below is a TYPE import, erased at runtime.
//
// Rules that live here and not in a component:
//   • brand teal (#00A99D) is a logo/decoration colour; it is never a role below
//     that text or a button can use (white on it is 2.9:1).
//   • outline is the edge of a control (≥ 3:1); outlineVariant is for dividers.
//   • use an on-* colour only on its own fill — every pair is measured.

import type { Palette } from './colors.ts';

export type IqrraScheme = 'light' | 'dark';

export type IqrraRoles = {
  brand: string;
  primary: string; onPrimary: string; primaryContainer: string; onPrimaryContainer: string;
  secondary: string; onSecondary: string; secondaryContainer: string; onSecondaryContainer: string;
  tertiary: string; onTertiary: string; tertiaryContainer: string; onTertiaryContainer: string;
  error: string; onError: string; errorContainer: string; onErrorContainer: string;
  background: string; onBackground: string;
  surface: string; onSurface: string; surfaceVariant: string; onSurfaceVariant: string;
  outline: string; outlineVariant: string;
  surfaceLowest: string; surfaceLow: string; surfaceContainer: string; surfaceHigh: string; surfaceHighest: string;
  inverseSurface: string; inverseOnSurface: string; inversePrimary: string;
  success: string; onSuccess: string; successContainer: string; onSuccessContainer: string;
  warning: string; onWarning: string; warningContainer: string; onWarningContainer: string;
};

const LIGHT: IqrraRoles = {
  brand: '#00A99D',
  primary: '#1E6A63', onPrimary: '#E2FFFA', primaryContainer: '#A8F0E6', onPrimaryContainer: '#045C55',
  secondary: '#4A6460', onSecondary: '#E2FFFA', secondaryContainer: '#CCE8E3', onSecondaryContainer: '#3D5653',
  tertiary: '#356579', onTertiary: '#F3FAFF', tertiaryContainer: '#B6E7FE', onTertiaryContainer: '#245669',
  error: '#A83836', onError: '#FFF7F6', errorContainer: '#FFDAD6', onErrorContainer: '#6E0A12',
  background: '#F6FAF8', onBackground: '#2A3433',
  surface: '#F6FAF8', onSurface: '#2A3433', surfaceVariant: '#D9E5E2', onSurfaceVariant: '#56615F',
  outline: '#727D7B', outlineVariant: '#A9B4B2',
  surfaceLowest: '#FFFFFF', surfaceLow: '#EEF5F3', surfaceContainer: '#E7F0ED', surfaceHigh: '#E1EAE8', surfaceHighest: '#D9E5E2',
  inverseSurface: '#0A0F0E', inverseOnSurface: '#999E9C', inversePrimary: '#B6FEF4',
  success: '#2E7D32', onSuccess: '#FFFFFF', successContainer: '#C8E6C9', onSuccessContainer: '#1B5E20',
  warning: '#8A5A00', onWarning: '#FFFFFF', warningContainer: '#FFDEA6', onWarningContainer: '#5C3D00',
};

const DARK: IqrraRoles = {
  brand: '#00A99D',
  primary: '#9CD1C9', onPrimary: '#0F4843', primaryContainer: '#265B55', onPrimaryContainer: '#B8EEE6',
  secondary: '#B1CCC7', onSecondary: '#2C4541', secondaryContainer: '#27403D', onSecondaryContainer: '#A9C5C0',
  tertiary: '#D9F2FF', onTertiary: '#2D5E72', tertiaryContainer: '#245669', onTertiaryContainer: '#B6E7FE',
  error: '#FA746F', onError: '#490006', errorContainer: '#871F21', onErrorContainer: '#FFC9C4',
  background: '#0A0F0E', onBackground: '#DCE8E5',
  surface: '#0A0F0E', onSurface: '#DCE8E5', surfaceVariant: '#1D2826', onSurfaceVariant: '#A2ADAB',
  outline: '#6D7875', outlineVariant: '#3F4A48',
  surfaceLowest: '#000000', surfaceLow: '#0E1514', surfaceContainer: '#131B1A', surfaceHigh: '#192120', surfaceHighest: '#1D2826',
  inverseSurface: '#F6FAF8', inverseOnSurface: '#515655', inversePrimary: '#346862',
  success: '#81C784', onSuccess: '#0D3B10', successContainer: '#1B5E20', onSuccessContainer: '#C8E6C9',
  warning: '#FFCC80', onWarning: '#3B2600', warningContainer: '#5C3D00', onWarningContainer: '#FFDEA6',
};

export const IQRRA_ROLES: Record<IqrraScheme, IqrraRoles> = { light: LIGHT, dark: DARK };

// ─── Sections: three areas, tints of one palette (data-section in the CSS) ───

export const SECTION_IDS = ['create', 'classes', 'library'] as const;
export type SectionId = typeof SECTION_IDS[number];

/** create → primary teal, classes → tertiary blue-teal, library → secondary grey-teal. */
export function sectionColors(id: SectionId, scheme: IqrraScheme): { accent: string; container: string; onContainer: string } {
  const r = IQRRA_ROLES[scheme];
  switch (id) {
    case 'classes': return { accent: r.tertiary, container: r.tertiaryContainer, onContainer: r.onTertiaryContainer };
    case 'library': return { accent: r.secondary, container: r.secondaryContainer, onContainer: r.onSecondaryContainer };
    default: return { accent: r.primary, container: r.primaryContainer, onContainer: r.onPrimaryContainer };
  }
}

// ─── The seam with today's palette ───────────────────────────────────────────

/**
 * `base` (today's `colors[scheme]`) with every key that has a clear Material
 * role replaced. Keys with NO Material equivalent pass through untouched:
 *   accent, accentForeground (AI highlight aqua), brand, hero and ink (solid
 *   header bands), live (the amber that means "now"), info.
 * Those are product decisions, not tokens, and the handoff does not cover them.
 *
 * Choices worth knowing:
 *   card       ← surfaceLow       (tonal elevation: a card is a step off the page, not white)
 *   border     ← surfaceVariant   (a card or divider hairline, ~1.2:1 like today's; 674 uses in 202
 *                                  files, so it must stay faint. outlineVariant at 2:1 looked ~1.7× heavier)
 *   controlBorder ← outline       (a chip's / input's / option row's edge, ≥ 3:1; WCAG 1.4.11)
 *   selected   ← primaryContainer (a chosen row/chip/tab)
 *   secondary  ← secondaryContainer (the app's `secondary` is a pale tint, not M3's solid secondary)
 *   muted/input← surfaceContainer
 *
 * RULE (decided 2026-12-06): text on a `selected` row, chip or tab is
 * `foreground`, `primary` or `selectedForeground(scheme)`, NEVER `mutedForeground`.
 * In dark, Material's secondary text on `primary-container` is 3.36:1 (today's
 * palette has 4.78:1), so a caption on a selected row must use one of those
 * three. Adopting this mapping means auditing the ~17 screens that read both
 * `selected` and `mutedForeground`; that audit belongs to the adoption PR.
 * `iqrraTokens.test.ts` measures every foreground/background pair the app uses
 * against the result, in both schemes.
 */
export function iqrraPalette(scheme: IqrraScheme, base: Palette): Palette {
  const r = IQRRA_ROLES[scheme];
  return {
    ...base,
    text: r.onSurface,
    tint: r.primary,
    background: r.background,
    foreground: r.onBackground,
    card: r.surfaceLow,
    cardForeground: r.onSurface,
    primary: r.primary,
    primaryForeground: r.onPrimary,
    secondary: r.secondaryContainer,
    secondaryForeground: r.onSecondaryContainer,
    selected: r.primaryContainer,
    muted: r.surfaceContainer,
    mutedForeground: r.onSurfaceVariant,
    destructive: r.error,
    destructiveForeground: r.onError,
    border: r.surfaceVariant,
    controlBorder: r.outline,
    input: r.surfaceContainer,
    success: r.success,
    warning: r.warning,
  };
}

/**
 * Text and icons on a selected row, chip or tab (`palette.selected`). Use this,
 * `foreground` or `primary` — never `mutedForeground`, which falls to 3.36:1 on
 * the dark selected fill. It is the Material pair for that fill, so it always reads.
 */
export const selectedForeground = (scheme: IqrraScheme): string => IQRRA_ROLES[scheme].onPrimaryContainer;

/**
 * The edge of a chip, input or any bordered control: ≥ 3:1 on every surface
 * (WCAG 1.4.11). `palette.border` is the lighter divider colour and is NOT enough
 * for a control's boundary.
 */
export const controlBorder = (scheme: IqrraScheme): string => IQRRA_ROLES[scheme].outline;

// ─── Type ────────────────────────────────────────────────────────────────────

/**
 * Sizes in px, weight as RN's fontWeight, lineHeight in px (Arabic needs ~1.6
 * for body). Nothing is below 14px and there is no 12px label. Arabic: no
 * letterSpacing, no uppercase, no italics — emphasis is weight.
 */
const t = (size: number, weight: '400' | '600' | '700', ratio: number) =>
  ({ size, weight, lineHeight: Math.round(size * ratio) });

export const IQRRA_TYPE = {
  display: t(36, '700', 1.3),
  headline: t(28, '700', 1.35),
  titleLg: t(22, '600', 1.4),
  titleMd: t(16, '600', 1.5),
  bodyLg: t(18, '400', 1.7),   // lesson / worksheet text
  bodyMd: t(16, '400', 1.6),   // default
  bodySm: t(14, '400', 1.6),   // captions, metadata only
  labelLg: t(14, '600', 1.4),  // buttons, chips
} as const;

/**
 * NOT LOADED YET. The app ships Almarai and Readex Pro today; switching to IBM
 * Plex Sans Arabic means adding the font package, loading it in the root
 * layout, and checking it on the pilot schools' low-end Androids first (an open
 * item in the handoff). Until then screens keep their current fontFamily.
 */
export const IQRRA_FONT_STACK = ['IBM Plex Sans Arabic', 'Noto Sans Arabic'] as const;

// ─── Shape, space, targets ───────────────────────────────────────────────────

export const IQRRA_RADIUS = { chip: 999, input: 12, card: 16, sheet: 28 } as const;
/** Index 0 is `space-1`. 4px base. */
export const IQRRA_SPACE = [4, 8, 12, 16, 24, 32, 48] as const;
/** Minimum tap target in px. The generator screens pin 44 today; see the note in status-log. */
export const IQRRA_TOUCH_TARGET = 48;

// ─── Motion ──────────────────────────────────────────────────────────────────

export const IQRRA_MOTION = {
  duration: { short: 120, medium: 220, long: 320 },
  /** cubic-bezier control points, for `Easing.bezier(...easing)`. No overshoot, no bounce. */
  easing: [0.2, 0, 0, 1],
} as const;

/** A duration in ms, or 0 when the user asked for reduced motion. */
export function motionDuration(kind: keyof typeof IQRRA_MOTION.duration, reduceMotion: boolean): number {
  return reduceMotion ? 0 : IQRRA_MOTION.duration[kind];
}

/** Hover / focus / press overlay opacities (state layers). */
export const IQRRA_STATE_LAYER = { hover: 0.08, focus: 0.1, press: 0.1 } as const;
