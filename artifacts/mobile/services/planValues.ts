import { valuesForLesson, type PlanValue } from '@workspace/curriculum/values';
import type { KBLesson } from './knowledgeBase.ts';

/** The values a lesson may carry, from its own id (never its title): the book's lines, else the fixed list. */
export function lessonValuesFor(
  kb: Pick<KBLesson, 'id' | 'unitId' | 'titleAr' | 'objectives'> | null,
  req: { lessonId?: string },
): PlanValue[] {
  if (!kb) return [];
  return valuesForLesson({ lessonId: req.lessonId ?? kb.id, unitId: kb.unitId, title: kb.titleAr, objectives: kb.objectives ?? [] });
}
