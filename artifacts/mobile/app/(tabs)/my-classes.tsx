/**
 * The Classes tab (`/my-classes`). Named `my-classes`, not `classes`: `(tabs)`
 * is a route group, so `(tabs)/classes.tsx` would serve `/classes` and collide
 * with the stack screens in app/classes/. `/classes` and `/classes/[id]` stay
 * above the tabs, so a class opened from here goes back here.
 */
import React from 'react';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { ClassesList } from '@/components/classes/ClassesList';

export default function MyClassesTab() {
  const bottomInset = useBottomTabBarHeight();
  return <ClassesList embedded bottomInset={bottomInset} />;
}
