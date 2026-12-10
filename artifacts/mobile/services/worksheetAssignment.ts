/**
 * Sending a worksheet to a class as a digital assignment — the app's half.
 *
 * The server converts and decides what is marked automatically
 * (`modules/assessment/fromWorksheet.ts`); the rules live there only, so this
 * file never guesses what a question will become. What it does decide is what
 * the send sheet offers and exactly what leaves the phone.
 *
 * Pure: loaded by `node --test`.
 */
import { getObjectivesForLesson, type CurriculumObjective } from '@workspace/curriculum';
import type { Figure } from '@workspace/figure';

import type { WorksheetOutput, WorksheetQuestionFormat } from './ai/AIService.ts';

/**
 * The objectives the sheet can be filed under: its own lesson's. The KB lesson
 * id a worksheet carries is the curriculum lesson id, so this is a lookup, not
 * a search — a title would drift to another lesson.
 */
export function lessonObjectivesForSend(lessonId: string | undefined): CurriculumObjective[] {
  return lessonId ? getObjectivesForLesson(lessonId) : [];
}

/**
 * The teacher's classes, those of the sheet's grade and subject first. Nothing
 * is hidden: a teacher may well send a review sheet to another class, and an
 * older class with no grade or subject set counts as a match rather than being
 * pushed to the bottom for a field it never had.
 */
export function classesForSend<T extends { gradeId: string; subjectId: string; subjectIds?: string[] }>(
  classes: readonly T[],
  gradeId: string,
  subjectId: string,
): T[] {
  const matches = (c: T) =>
    (!c.gradeId || c.gradeId === gradeId)
    && (!c.subjectId || c.subjectId === subjectId || (c.subjectIds ?? []).includes(subjectId));
  return [...classes.filter(matches), ...classes.filter(c => !matches(c))];
}

export interface WorksheetSendBody {
  title: string;
  sections: {
    questions: {
      text: string;
      options?: string[];
      points: number;
      figure?: { uri: string; caption: string };
      /**
       * The drawing the question was made with (an angles figure). Carried as stored: the server
       * rebuilds it field by field through the figure gate and drops a malformed one, so the stem
       * keeps its text either way.
       */
      visual?: Figure;
      /** Carried whole: the server rebuilds it field by field and falls back to `text` if it is malformed. */
      format?: WorksheetQuestionFormat;
    }[];
  }[];
  answerKey: { num: number; answer: string; solution?: string[] }[];
}

/** A drawing question is answered on paper: a digital exam cannot take it and a `short_answer` that says «ارسم…» is unanswerable. */
const isPaperOnly = (q: { format?: WorksheetQuestionFormat }): boolean => q.format?.kind === 'draw';

/** How many of the sheet's questions stay on the printed paper (the send sheet says so). */
export function paperOnlyCount(ws: WorksheetOutput): number {
  let n = 0;
  for (const sec of ws.sections) for (const q of sec.questions) if (isPaperOnly(q)) n += 1;
  return n;
}

/**
 * Only what the server converts. The worked example is study material and is
 * not sent (the sheet says so); provenance and pooling ids mean nothing to an
 * exam.
 *
 * A draw question is paper-only and its finished figure is an ANSWER, so it is
 * left out whole, and a section it empties goes with it. The key maps to
 * questions by flat position across sections, so each remaining key item is
 * renumbered (the draw's own item is dropped) and keeps its `solution`.
 */
export function worksheetSendPayload(ws: WorksheetOutput): WorksheetSendBody {
  // Flat 1-based positions of the omitted questions, in order.
  const omitted: number[] = [];
  let pos = 0;
  for (const sec of ws.sections) for (const q of sec.questions) { pos += 1; if (isPaperOnly(q)) omitted.push(pos); }
  const sections: WorksheetSendBody['sections'] = [];
  for (const sec of ws.sections) {
    const kept = sec.questions.filter(q => !isPaperOnly(q));
    if (kept.length === 0 && sec.questions.length > 0) continue;
    sections.push({
      questions: kept.map(q => ({
        text: q.text,
        ...(q.options?.length ? { options: q.options } : {}),
        points: q.points,
        ...(q.figure ? { figure: { uri: q.figure.uri, caption: q.figure.caption } } : {}),
        ...(q.visual ? { visual: q.visual } : {}),
        ...(q.format ? { format: q.format } : {}),
      })),
    });
  }
  return {
    title: ws.title,
    sections,
    answerKey: ws.answerKey
      .filter(k => !omitted.includes(k.num))
      .map(k => ({
        num: k.num - omitted.filter(p => p < k.num).length,
        answer: k.answer,
        ...(k.solution?.length ? { solution: k.solution } : {}),
      })),
  };
}
