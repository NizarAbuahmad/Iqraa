/**
 * What the teacher's answer-entry screen does when it opens a student's paper.
 *
 * `POST /evaluations/:id/attempts` is find-or-create, and the schema allows one
 * paper per student per exam. Called on screen open, it created a
 * teacher-entry paper for a student who had not started a live online exam,
 * and the student's own link then refused them («name taken») with nothing in
 * the app to undo it. So the screen first reads the attempts it already has,
 * and asks before creating one while a student could still be sitting online.
 * Pure, so `teacherEntryOpen.test.ts` can pin it.
 */
import { isPaperExam } from './paperMarks.ts';
import type { EvaluationQuestion, EvaluationStatus } from './evaluations.ts';

export type TeacherEntryOpen =
  /** The student has a paper: open it. Nothing is written. */
  | { kind: 'open'; attemptId: string }
  /** No student could be sitting it online: start the teacher's paper now. */
  | { kind: 'start' }
  /** The link is live and the student has not started: ask before starting. */
  | { kind: 'confirm' };

export function teacherEntryOpen(input: {
  status: EvaluationStatus;
  shareCode: string | null | undefined;
  questions: readonly Pick<EvaluationQuestion, 'gradingMode' | 'body'>[];
  attempts: readonly { id: string; studentId: string }[];
  studentId: string;
}): TeacherEntryOpen {
  const existing = input.attempts.find(a => a.studentId === input.studentId);
  if (existing) return { kind: 'open', attemptId: existing.id };
  // A paper exam has nothing to answer online; a closed exam or one with no
  // code has no open link. Only a live online exam can be taken from under them.
  const linkLive = input.status === 'published' && !!input.shareCode && !isPaperExam(input.questions);
  return linkLive ? { kind: 'confirm' } : { kind: 'start' };
}

/**
 * After the teacher pressed «أدخل إجاباته من الورقة». The press is a
 * find-or-create, and the card can stay open for minutes: if the student
 * started from the link meanwhile, it hands back THEIR paper, and every answer
 * the teacher typed would overwrite the child's. So only a paper this press
 * created is opened for entry.
 */
export function teacherEntryAfterPress(input: { created: boolean }): 'enter' | 'student_started' {
  return input.created ? 'enter' : 'student_started';
}
