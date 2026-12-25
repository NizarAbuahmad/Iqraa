/**
 * What the assessment-methods screen shows before and after generation: the
 * docked bar's summary, the desktop preview's rows and the export title.
 * Pure, like `generatorSummary.ts` and `exportTitles.ts`; numbers stay Latin.
 */
import { methodRow, type AssessmentSheet, type SheetCriterion, type SheetItem } from '@workspace/assessment-methods';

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

/** The desktop preview before a sheet exists: the fewest items the method makes, tagged like the real ones. */
export function assessmentPreviewShape(methodId: string, isAr: boolean): { n: number; tag: string }[] {
  const row = methodRow(methodId);
  if (!row) return [];
  const tag = row.itemsHaveAnswers ? (isAr ? 'مع إجابة' : 'With answer') : '';
  return Array.from({ length: row.items.min }, (_, i) => ({ n: i + 1, tag }));
}

/**
 * What the request measures: the ticked objectives in the book's order, then the
 * teacher's own, never more than `max`. So a typed one is used only while fewer
 * than `max` are ticked; the screen says so. `picked` holds indexes as strings.
 * Each is cut to `maxChars`: the API refuses a longer one, and that refusal would
 * quietly hand the teacher the offline sheet.
 */
export function chosenObjectives(
  options: readonly string[],
  picked: ReadonlySet<string>,
  typed: string,
  max: number,
  maxChars: number,
): string[] {
  const ticked = options.filter((_, i) => picked.has(String(i)));
  const own = typed.trim();
  return [...ticked, ...(own && !ticked.includes(own) ? [own] : [])].slice(0, max).map(o => cutAtWord(o, maxChars));
}

/** The sheet with one task item changed. Never mutates: the previous sheet may be restored. */
export function withSheetItem(sheet: AssessmentSheet, index: number, patch: Partial<SheetItem>): AssessmentSheet {
  const items = sheet.task.items.map((it, i) => (i === index ? { ...it, ...patch } : it));
  return { ...sheet, task: { ...sheet.task, items } };
}

/** The sheet with one criterion (its text or its level descriptors) changed. */
export function withSheetCriterion(sheet: AssessmentSheet, index: number, patch: Partial<SheetCriterion>): AssessmentSheet {
  const criteria = sheet.instrument.criteria.map((c, i) => (i === index ? { ...c, ...patch } : c));
  return { ...sheet, instrument: { ...sheet.instrument, criteria } };
}

/** The sheet with the note to the teacher changed. */
export function withSheetNote(sheet: AssessmentSheet, teacherNote: string): AssessmentSheet {
  return { ...sheet, task: { ...sheet.task, teacherNote } };
}

/** The sheet with the exit ticket's «ما الذي أعيد تدريسه» line changed. */
export function withSheetReteach(sheet: AssessmentSheet, reteach: string): AssessmentSheet {
  return { ...sheet, instrument: { ...sheet.instrument, reteach } };
}

/** Cut at a word, so an Arabic word never loses its last letters or marks. */
function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const space = text.lastIndexOf(' ', max);
  return text.slice(0, space > 0 ? space : max).trimEnd();
}

/** A few books print an objective as a paragraph (the longest is 453 characters): the chip shows its start. */
export function objectiveChipLabel(text: string): string {
  const cut = cutAtWord(text, 140);
  return cut === text ? text : `${cut}…`;
}
