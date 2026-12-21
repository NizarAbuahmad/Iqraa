/**
 * The params a tool opens with — pure, so `node --test` can pin it
 * (services/__tests__/toolLaunch.test.ts). Used by components/tools/ToolsGrid.tsx.
 *
 * Arrived from a class: the class decides the scope, so no lesson is read — the
 * saved pick can belong to another subject, and a topic from one subject under
 * another's indices is refused as a conflict. Otherwise the lesson the caller
 * is showing (Create passes Today's), else the saved pick. An explicit
 * `routeParams.topic` wins whole: the lesson's grade must not ride along with
 * somebody else's topic. Explicit route params always win, key by key.
 */
import type { ClassToolParams } from './classToolParams.ts';

export function toolLaunchParams(args: {
  routeParams?: Record<string, string>;
  forClass: ClassToolParams | null;
  lessonParams: Record<string, string> | null;
  pickParams: Record<string, string>;
}): Record<string, string> {
  const { routeParams, forClass, lessonParams, pickParams } = args;
  if (forClass) return { ...forClass, ...routeParams } as Record<string, string>;
  const lesson = routeParams?.topic ? {} : (lessonParams ?? pickParams);
  return { ...lesson, ...routeParams };
}
