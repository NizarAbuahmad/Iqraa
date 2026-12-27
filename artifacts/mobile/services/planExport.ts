/** Plan exports. The HTML builder lives in exportHtml.ts (htmlBase is module-private); this file holds the text form. */
import type { PlanModel } from './remedialPlan.ts';
export { buildPlanHTML } from './exportHtml.ts';

export function formatPlanText(model: PlanModel, isAr: boolean): string {
  const L = (ar: string, en: string) => (isAr ? ar : en);
  const lines: string[] = [model.title, model.examTitle, model.paperLine];
  if (model.leftOutLine) lines.push(model.leftOutLine);
  lines.push('');
  if (model.empty) { lines.push(model.emptyLine); return lines.join('\n'); }
  model.cards.forEach((c, i) => {
    lines.push(`${i + 1}. ${c.title}`);
    if (c.lessonTitle) lines.push(c.lessonTitle);
    lines.push(`${c.percentLine} — ${c.gapLine}`);
    if (c.names.length) lines.push(`${L('الطلبة', 'Students')}: ${c.names.map(n => `${n.name} (${n.percent})`).join(isAr ? '، ' : ', ')}`);
    for (const r of c.reteach) lines.push(`- ${r}`);
    lines.push(c.recheck, '');
  });
  return lines.join('\n').trimEnd();
}
