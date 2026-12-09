/**
 * Classes list, as a stack screen (back arrow). The list itself is
 * components/classes/ClassesList.tsx, which the Classes tab (`/my-classes`)
 * renders too.
 */
import React from 'react';
import { ClassesList } from '@/components/classes/ClassesList';

export default function ClassesScreen() {
  return <ClassesList />;
}
