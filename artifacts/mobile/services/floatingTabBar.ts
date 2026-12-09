/**
 * The phone's tab bar, bold direction (2026-12-09): a dark pill floating over the
 * page, 68 high at radius 34, inset 16 from the sides and 18 from the bottom (or
 * the home-indicator inset, whichever is larger). The selected tab is a filled pill
 * in the page colour with the icon over the label; idle tabs are pale on the dark.
 * Pure (no react-native import) so `node --test` can pin it
 * (`services/__tests__/floatingTabBar.test.ts`); `app/(tabs)/_layout.tsx` draws it.
 *
 * It floats, so screens under it must reserve room (`floatingBarReserve`) instead of
 * relying on the old docked bar's height: a list's last row would sit behind it.
 * The desktop sidebar is not a bar and does not use any of this.
 */
export const FLOATING_BAR = {
  height: 68,
  radius: 34,
  /** Inset from the left and right edges. */
  side: 16,
  /** Gap under the bar when the device has no bottom inset. */
  bottom: 18,
  /** The selected pill's height and radius inside the bar. */
  item: 52,
  itemRadius: 26,
  /** The bar's ground and the ink drawn on the selected pill. */
  fill: '#10201F',
  /** The selected pill: the page colour. */
  active: '#F6F3EC',
  activeInk: '#10201F',
  /** Idle icons and labels. */
  idle: '#C9D6D3',
} as const;

/** How far above the screen's bottom edge the bar sits. */
export const floatingBarBottom = (insetBottom: number): number => Math.max(FLOATING_BAR.bottom, insetBottom);

/** The bar's top edge, measured from the screen's bottom edge: a button that floats above the bar sits over this. */
export const floatingBarTop = (insetBottom: number): number => floatingBarBottom(insetBottom) + FLOATING_BAR.height;

/** Bottom padding for a tab screen's scroll content: the bar and 24 points of air above it. */
export const floatingBarReserve = (insetBottom: number): number => floatingBarTop(insetBottom) + 24;
