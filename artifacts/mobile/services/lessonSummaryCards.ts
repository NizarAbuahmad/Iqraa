/**
 * «ملخص الدرس»: the cards a student revises from, derived from the same stored,
 * admin-approved `lesson-teaching` artifact that «شرح الدرس» draws.
 *
 * Pure, so it runs under bare `node --test`. There is no model call and no new
 * approval: every word here was already approved for a student. What it leaves
 * out is deliberate — the hook and the practice question belong to the first
 * reading, and the server strips `mistake`, `teacherNote`, `check` and
 * `verification` before a student ever receives the artifact, so none of them
 * can appear. Cleaning (list markers, placeholder answers) is
 * `lessonExplanationCards.ts`'s own, so the two screens never disagree about a line.
 */
import type { LessonTeachingOutput } from './ai/AIService.ts';
import { realAnswer, stripMarker } from './lessonExplanationCards.ts';

export type SummaryCard =
  | { kind: 'know'; items: { title: string; point: string }[] }
  | { kind: 'example'; problem: string; steps: string[]; answer: string }
  | { kind: 'mistakes'; items: string[] };

/** A revision card is short on purpose: four ideas, not the whole lesson. */
export const MAX_CONCEPTS = 4;

const clean = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const cleanList = (values: unknown): string[] =>
  Array.isArray(values) ? values.map(v => stripMarker(clean(v))).filter(Boolean) : [];

export function buildSummaryCards(content: LessonTeachingOutput | null | undefined): SummaryCard[] {
  if (!content) return [];
  const cards: SummaryCard[] = [];
  const concepts = Array.isArray(content.concepts) ? content.concepts : [];

  const know: { title: string; point: string }[] = [];
  for (const concept of concepts) {
    const title = clean(concept?.title);
    const point = cleanList(concept?.points)[0] ?? '';
    if (title && point) know.push({ title, point });
    if (know.length === MAX_CONCEPTS) break;
  }
  if (know.length > 0) cards.push({ kind: 'know', items: know });

  const example = content.workedExample;
  const problem = clean(example?.problem);
  const answer = realAnswer(example?.answer);
  // A worked example without its answer teaches nothing on its own.
  if (problem && answer) cards.push({ kind: 'example', problem, steps: cleanList(example?.steps), answer });

  const mistakes = [...new Set(concepts.map(c => clean(c?.misconception)).filter(Boolean))].slice(0, MAX_CONCEPTS);
  if (mistakes.length > 0) cards.push({ kind: 'mistakes', items: mistakes });

  return cards;
}
