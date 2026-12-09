/**
 * The Classes tab (`/my-classes`). Named `my-classes`, not `classes`: `(tabs)`
 * is a route group, so `(tabs)/classes.tsx` would serve `/classes` and collide
 * with the stack screens in app/classes/. `/classes` and `/classes/[id]` stay
 * above the tabs, so a class opened from here goes back here.
 */
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { floatingBarTop } from '@/services/floatingTabBar';
import { ClassesList } from '@/components/classes/ClassesList';

export default function MyClassesTab() {
  // The list's room under it and its «+» sit above the floating bar's top edge, not the docked bar's height.
  const bottomInset = floatingBarTop(useSafeAreaInsets().bottom);
  return <ClassesList embedded bottomInset={bottomInset} />;
}
