/**
 * Whether a grade has any sound a child can hear today. The hub's "sounds come later" note follows the SELECTED grade.
 * Pure: loadable by `node --test`.
 */
import { ARABIC_ALL_LESSONS, clipsForLesson } from '@workspace/curriculum/arabic';
import { arabicClipAudible } from './audioGate.ts';

export const gradeHasAudibleClip = (gradeId: string, reviewed: ReadonlySet<string>, baseUrl: string): boolean =>
  ARABIC_ALL_LESSONS.some(l => l.gradeId === gradeId && clipsForLesson(l.lessonId).some(s => arabicClipAudible(s, reviewed, baseUrl)));
