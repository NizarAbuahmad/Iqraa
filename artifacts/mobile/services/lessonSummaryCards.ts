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
import type { Figure } from '@workspace/figure';
import type { LessonTeachingOutput } from './ai/AIService.ts';
import { buildExplanationCards, stripMarker } from './lessonExplanationCards.ts';

export type SummaryCard =
  | { kind: 'know'; items: { title: string; point: string }[] }
  | { kind: 'example'; problem: string; steps: string[]; answer: string; visual?: Figure }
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

  // The worked example is the explanation's own card, not a second copy of its
  // rules: the same cleaning, the same placeholder-answer check and the same
  // drawing (`visual`), so the summary can never show a figure-less version of
  // an example the explanation draws.
  const example = buildExplanationCards(content).find(c => c.kind === 'example');
  if (example?.kind === 'example') {
    cards.push({
      kind: 'example',
      problem: example.problem,
      steps: example.steps,
      answer: example.answer,
      ...(example.visual ? { visual: example.visual } : {}),
    });
  }

  const mistakes = [...new Set(concepts.map(c => clean(c?.misconception)).filter(Boolean))].slice(0, MAX_CONCEPTS);
  if (mistakes.length > 0) cards.push({ kind: 'mistakes', items: mistakes });

  return cards;
}
