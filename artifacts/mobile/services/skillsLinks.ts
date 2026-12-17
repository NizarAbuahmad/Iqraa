/**
 * Routes for the Skills Corner («ركن المهارات»), mirroring `labLinks.ts`. A
 * present-mode URL is shareable, so the id in the route param is untrusted: it
 * resolves to a known routine or to null, never to a guess.
 */
import { getSkillRoutine, type SkillRoutine } from '@workspace/curriculum/skills';
import { PROD_ORIGIN } from './siteOrigin.ts';

export const SKILLS_ROUTE = '/curriculum/skills';

export function skillsRoutinePath(id: string): string {
  return `${SKILLS_ROUTE}/${encodeURIComponent(id)}`;
}

/** Built from the production origin, like `labShareUrl` (see its note). */
export function skillsShareUrl(id: string): string {
  return `${PROD_ORIGIN}${skillsRoutinePath(id)}`;
}

export function resolveSkillParam(param: string | string[] | undefined): SkillRoutine | null {
  const id = Array.isArray(param) ? param[0] : param;
  if (!id) return null;
  return getSkillRoutine(id) ?? null;
}
