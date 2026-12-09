/**
 * A tab-bar button the tour can point at. react-navigation draws the button
 * itself, so there is no ref to take from outside; `tabBarButton` replaces it
 * with the same `PlatformPressable` it would have used, plus a registration.
 * `BottomTabItem` already wraps the button in the View that lays it out, so
 * this adds no wrapper and changes no layout.
 *
 * Used for visible tabs on a phone only (`app/(tabs)/_layout.tsx`), which is also where the floating bar's pill shape is applied. On desktop
 * the sidebar rows register the same ids with a `nav-` prefix instead.
 */
import React from 'react';
import { PlatformPressable } from '@react-navigation/elements';
import type { BottomTabBarButtonProps } from '@react-navigation/bottom-tabs';
import { FLOATING_BAR } from '@/services/floatingTabBar';
import { useTourTarget } from './TourTarget';

// The floating bar's selected tab is a filled pill (the navigator fills the button with
// `tabBarActiveBackgroundColor` but gives it no radius), icon over label, centred in the bar.
// The navigator passes `flex` on the button, and a flexing button (basis 0) ignores `height`.
const PILL = {
  flexGrow: 0,
  // Shrinks (to a 48-point floor, over the 44 target) so four or five tabs still fit a 320-point
  // screen, large fonts or English labels, instead of running past the pill.
  flexShrink: 1,
  flexBasis: 'auto' as const,
  height: FLOATING_BAR.item,
  minWidth: 48,
  borderRadius: FLOATING_BAR.itemRadius,
  justifyContent: 'center' as const,
  alignSelf: 'center' as const,
  paddingHorizontal: 8,
  paddingVertical: 0,
};

export function TourTabButton({ tabName, style, ...props }: BottomTabBarButtonProps & { tabName: string }) {
  const ref = useTourTarget(`tab-${tabName}`);
  return <PlatformPressable {...props} style={[style, PILL]} ref={ref} />;
}
