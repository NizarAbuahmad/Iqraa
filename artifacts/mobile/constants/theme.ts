/**
 * The type, spacing and radius scales.
 *
 * Measured 2026-10-09: 28 distinct font sizes, 36 corner radii and 34 spacing
 * values across the app, chosen screen by screen. These are the steps the
 * screens already lean on most; new code picks from here, and
 * services/__tests__/designScale.test.ts keeps the count of values outside
 * them from growing while old screens are moved over.
 *
 * Pure data with no imports, so `node --test` can read it.
 */

/**
 * Font sizes. Nothing people read is under 14: `caption` is 14. `dense` (12) is the one
 * smaller step, for badges, chart axes, counters and table cells, and nothing else.
 * Body is Plex 16 (large body 18), captions 14, labels 14.
 * (docs/superpowers/specs/2026-12-06-type-floor-design.md)
 */
export const TYPE = {
  dense: 12,
  caption: 14,
  label: 14,
  body: 16,
  bodyLg: 18,
  title: 20,
  headline: 24,
  display: 28,
  hero: 32,
  /** The oversized screen title of the bold-direction tab screens (Classes, Library): 44, line height 55. */
  screenTitle: 44,
} as const;

/** Padding, margin and gap — a 4-point grid. */
export const SPACE = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 32,
  page: 40,
  hero: 48,
} as const;

/** Corner radii. `colors.radius` (12) stays the default card radius. */
export const RADIUS = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

/**
 * Depth: CSS box-shadow strings in the brand navy. React Native 0.81 (new
 * architecture) and react-native-web both take them as `boxShadow`.
 *
 * Light mode and Android 9+ only. A shadow does not show on the navy dark page,
 * and React Native draws none below Android API 28, so those cards keep a 1px
 * border instead. `useSurface` (components/ui/Surface.tsx)
 * makes that choice; take depth from it, not from hand-written
 * `shadowColor`/`shadowOpacity`, which designScale.test.ts counts.
 */
export const ELEVATION = {
  card: '0px 1px 2px rgba(11, 27, 51, 0.06), 0px 4px 14px rgba(11, 27, 51, 0.06)',
  raised: '0px 2px 4px rgba(11, 27, 51, 0.08), 0px 8px 24px rgba(11, 27, 51, 0.10)',
} as const;

export type Elevation = keyof typeof ELEVATION;
