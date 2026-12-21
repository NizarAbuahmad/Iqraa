/**
 * Display titles for the objective ids a result carries.
 *
 * Most are curriculum objectives. A readiness check's are `prior:` ids
 * (`@workspace/curriculum/prior-knowledge`), which `resolveObjectiveIds` does
 * not know — without this they reached the insights panel and the class
 * mastery rollup with an empty title.
 */
import { resolveObjectiveIds } from "@workspace/curriculum";
import { resolvePriorObjective } from "@workspace/curriculum/prior-knowledge";

export interface ObjectiveTitle {
  title: string;
  titleAr: string;
}

export function objectiveTitles(ids: readonly string[]): Map<string, ObjectiveTitle> {
  const titles = new Map<string, ObjectiveTitle>();
  const { found } = resolveObjectiveIds([...ids]);
  for (const o of found) {
    titles.set(o.id, { title: o.description ?? "", titleAr: o.descriptionAr || o.description || "" });
  }
  for (const id of ids) {
    if (titles.has(id)) continue;
    const prior = resolvePriorObjective(id);
    if (prior) titles.set(id, { title: prior.text, titleAr: prior.text });
  }
  return titles;
}
