/**
 * Whether a grade has any sound a child can hear today. The hub's "sounds come later" note follows the SELECTED grade:
 * a grade whose clips are all still unreviewed explains why it has no speakers. Pure: loadable by `node --test`.
 */
import { ISLAMIC_LESSONS, islamicClipsForLesson } from '@workspace/curriculum/islamic';
import { islamicClipAudible } from './audioGate.ts';

export const gradeHasAudibleClip = (gradeId: string, reviewed: ReadonlySet<string>, baseUrl: string): boolean =>
  ISLAMIC_LESSONS.some(l => l.gradeId === gradeId && islamicClipsForLesson(l.lessonId).some(s => islamicClipAudible(s, reviewed, baseUrl)));
