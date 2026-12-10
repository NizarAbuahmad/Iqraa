import { Appearance } from 'react-native';
import { iqrraPalette } from './iqrraTokens.ts';

// ─── IQRA Palette ─────────────────────────────────────────────────────────────
//
//  Since 2026-12-06 the Material roles come from the Iqrra design tokens
//  (docs/design/iqrra-tokens.css, constants/iqrraTokens.ts): `legacy` below keeps
//  only what the handoff does not cover, and `iqrraPalette` overwrites the rest
//  (background, foreground, card, primary, secondary, selected, muted,
//  destructive, border, controlBorder, input, success, warning, text, tint).
//  The values left in `legacy` for those keys are dead: edit the tokens file, and
//  `iqrraTokens.test.ts` measures every pair.
//
//  Still decided here, and passed through untouched:
//    brand  #00A99D — the logo colour. Decorative only: 2.9:1 on white.
//    hero / ink     — solid header bands that carry white text.
//    accent         — light mint, AI element highlights on ink, never text.
//    live           — saffron: «ابدأ الحصة», the class happening now. `cta` (from the tokens) is the
//                     same saffron for every primary button; one per screen (Ink and saffron, 2026-12-10).
//    info
//
//  Rules that hold for every pair: text on a selected fill is `foreground`,
//  `primary` or `selectedForeground()`, never `mutedForeground` (3.36:1 in dark);
//  a control's edge is `controlBorder` (≥ 3:1), `border` is only a hairline.

const legacy = {
  light: {
    text:                '#0B1B33',
    tint:                '#006D65',
    background:          '#F6F5F1',
    foreground:          '#0B1B33',
    card:                '#FFFFFF',
    cardForeground:      '#0B1B33',
    primary:             '#006D65',
    primaryForeground:   '#FFFFFF',
    secondary:           '#E3F2EF',
    secondaryForeground: '#006A63',
    selected:            '#CDE9E3',   // a chosen option/row/tab: a fill a projector can't wash out (a 7–10% tint can); primary 4.85:1, muted 4.53:1 on it
    muted:               '#EFEDE7',
    mutedForeground:     '#5C6675',
    accent:              '#8FD6B8',   // light mint — AI element highlights on ink, never text
    accentForeground:    '#0C3B2E',
    brand:               '#00A99D',   // logo teal — decoration only
    hero:                '#0C3B2E',   // solid header bands (ink emerald); white text on it
    ink:                 '#0C3B2E',   // ink emerald as a SURFACE: header bands, splash, login
    live:                '#F2A93B',   // saffron — «ابدأ الحصة», the class happening now; ink text on it 6.5:1 (palette.cta is the same hue)
    destructive:         '#C4281C',
    destructiveForeground: '#FFFFFF',
    border:              '#E6E3DB',
    controlBorder:       '#E6E3DB',   // overwritten by iqrraPalette
    input:               '#F2F0EB',
    success:             '#067647',
    warning:             '#B54708',
    info:                '#2B5A85',
    cta:                 '#F2A93B',   // overwritten by iqrraPalette
    ctaForeground:       '#0C3B2E',
  },
  dark: {
    text:                '#E8EEF4',
    tint:                '#2DD4BF',
    background:          '#0A1628',
    foreground:          '#E8EEF4',
    card:                '#111F36',
    cardForeground:      '#E8EEF4',
    primary:             '#2DD4BF',
    primaryForeground:   '#081B3A',
    secondary:           '#12302F',
    secondaryForeground: '#5EEAD4',
    selected:            '#14403F',   // primary 6.15:1, foreground 9.79:1, muted 4.78:1 on it
    muted:               '#16243B',
    mutedForeground:     '#9AA9BC',
    accent:              '#8FD6B8',
    accentForeground:    '#0C3B2E',
    brand:               '#00A99D',
    hero:                '#1B6B50',   // white on it is 6.4:1; primary here is too light for that
    ink:                 '#14251D',   // a band must still read as a band on the dark page
    live:                '#F2A93B',   // saffron, ink text on it, in both schemes
    destructive:         '#F87171',
    destructiveForeground: '#2A0A0A',
    border:              '#1F3050',
    controlBorder:       '#1F3050',   // overwritten by iqrraPalette
    input:               '#16243B',
    success:             '#34D399',
    warning:             '#FBBF24',
    info:                '#9CC4E6',
    cta:                 '#F2A93B',
    ctaForeground:       '#0C3B2E',
  },
  radius: 12,
};

// `Palette` comes from `legacy`, not from `colors`: `colors` is built by a function
// that returns a `Palette`, so deriving it from `colors` would be a circular type.
export type Palette = typeof legacy.light;

const colors = {
  light: iqrraPalette('light', legacy.light),
  dark: iqrraPalette('dark', legacy.dark),
  radius: legacy.radius,
};

/**
 * The scheme, read once at startup.
 *
 * ponytail: not live. ~30 screens keep module-level colour constants
 * (`const ACCENT = palette.primary`) that feed StyleSheets and sub-components;
 * a live switch would flip the tokens but not those, and a half-flipped screen
 * is worse than a late one. A change of system theme applies on next launch.
 * Going live means moving those constants into components (useColors).
 */
export const scheme: 'light' | 'dark' = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
export const palette: Palette = colors[scheme];

export default colors;
