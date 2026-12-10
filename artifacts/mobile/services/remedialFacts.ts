/**
 * Remedial worksheet facts — the pure half. No react-native import, so bare
 * `node --test` loads it. The API re-parses all of this (`lib/remedial.ts`);
 * the caps here only keep the request and the route URL small.
 *
 * What goes in is code-computed from the class's answer tally: the stems of
 * questions most of the class got wrong and, where a pattern is real, the
 * wrong choice most picked. Nothing identifies a student. Design:
 * docs/superpowers/specs/2026-12-08-quiz-to-remedial-loop-design.md (Link 2).
 */
import type { ClassDistractors, QuestionTally } from './evaluations.ts';

export type RemedialItem = { stem: string; wrongChoice?: string };

export const MAX_REMEDIAL = 4;
const MAX_CHARS = 300;
/** A question needs this many answers before "the class missed it" means anything. */
const MIN_SAT = 3;

const cut = (s: string): string => s.trim().slice(0, MAX_CHARS);

function wrongChoiceOf(q: QuestionTally, lang: 'ar' | 'en'): string | undefined {
  const top = q.topDistractor;
  if (!q.candidate || !top) return undefined;
  if (q.type === 'true_false' && lang === 'en') return top.id === 'true' ? 'True' : 'False';
  const text = cut(top.text);
  return text || undefined;
}

export function remedialFactsFor(
  distractors: ClassDistractors | undefined,
  objectiveId: string,
  lang: 'ar' | 'en',
): RemedialItem[] {
  // Under 8 finished papers there is no pattern to aim at: fall back to the plain worksheet.
  if (!distractors || !distractors.classBigEnough) return [];
  const tallies = distractors.byObjective[objectiveId] ?? [];
  return tallies
    .filter(q => q.sat >= MIN_SAT && q.correct / q.sat < 0.5 && cut(q.stem) !== '')
    .sort((a, b) => a.correct / a.sat - b.correct / b.sat || b.sat - a.sat)
    .slice(0, MAX_REMEDIAL)
    .map(q => {
      const wrongChoice = wrongChoiceOf(q, lang);
      return wrongChoice ? { stem: cut(q.stem), wrongChoice } : { stem: cut(q.stem) };
    });
}

export function encodeRemedialParam(items: RemedialItem[]): string | undefined {
  return items.length > 0 ? JSON.stringify(items) : undefined;
}

export function parseRemedialParam(raw: string | string[] | undefined): RemedialItem[] {
  const text = Array.isArray(raw) ? raw[0] : raw;
  if (!text) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return []; }
  if (!Array.isArray(parsed)) return [];
  const out: RemedialItem[] = [];
  for (const r of parsed) {
    if (out.length >= MAX_REMEDIAL) break;
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const stem = typeof o.stem === 'string' ? cut(o.stem) : '';
    if (!stem) continue;
    const wrong = typeof o.wrongChoice === 'string' ? cut(o.wrongChoice) : '';
    out.push(wrong ? { stem, wrongChoice: wrong } : { stem });
  }
  return out;
}

/**
 * Whether the carried facts still describe the paper being made. They are about ONE lesson's quiz: once the
 * teacher picks another lesson, or widens to a unit or a semester, the prompt's «an earlier quiz on this
 * lesson» would be false, and a wide scope also resets `contextSource` to 'curriculum' (which would let the
 * request into the shared pool). So they apply only while the picked lesson is the one they arrived with
 * and the scope is a single lesson; otherwise the request is the plain worksheet request.
 */
export function remedialApplies(o: {
  factsLessonId: string | undefined;
  pickedLessonId: string | undefined;
  wide: boolean;
}): boolean {
  if (o.wide) return false;
  if (!o.factsLessonId || !o.pickedLessonId) return false;
  return o.factsLessonId === o.pickedLessonId;
}
