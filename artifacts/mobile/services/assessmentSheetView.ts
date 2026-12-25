/**
 * What the assessment-methods screen shows before and after generation: the
 * docked bar's summary, the desktop preview's rows and the export title.
 * Pure, like `generatorSummary.ts` and `exportTitles.ts`; numbers stay Latin.
 */
import { methodRow, type AssessmentSheet } from '@workspace/assessment-methods';

/** One preview row per task item; the tag says which items carry a model answer. */
export function assessmentPreviewRows(sheet: AssessmentSheet, isAr: boolean): { n: number; tag: string }[] {
  return sheet.task.items.map((it, i) => ({
    n: i + 1,
    tag: it.modelAnswer ? (isAr ? 'مع إجابة' : 'With answer') : '',
  }));
}

function arObjectives(n: number): string {
  if (n === 1) return 'هدف واحد';
  if (n === 2) return 'هدفان';
  if (n >= 3 && n <= 10) return `${n} أهداف`;
  return `${n} هدفًا`;
}

/** «الملاحظة · هدفان» / «Observation · 2 objectives». */
export function assessmentSummary(methodId: string, objectives: number, isAr: boolean): string {
  const row = methodRow(methodId);
  const label = row ? (isAr ? row.ar : row.en) : methodId;
  const count = isAr ? arObjectives(objectives) : `${objectives} ${objectives === 1 ? 'objective' : 'objectives'}`;
  return `${label} · ${count}`;
}

/** «الملاحظة: المشتقة» / «Observation: Derivatives». */
export function assessmentExportTitle(methodId: string, topic: string, isAr: boolean): string {
  const row = methodRow(methodId);
  const label = row ? (isAr ? row.ar : row.en) : methodId;
  return `${label}: ${topic}`;
}
