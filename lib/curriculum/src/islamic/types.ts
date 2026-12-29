// Types for the Islamic education corner (Grades 1–2, book sentences only).

export type IslamicSemester = 1 | 2;

export type IslamicGrade = 1 | 2;

export type IslamicRow = {
  /** Lesson key in its semester's book JSON, e.g. 'u3_l3'. Keys repeat across semesters. */
  key: string;
  semester: IslamicSemester;
  grade: IslamicGrade;
  /** The main idea cut into pieces: each an exact, in-order substring of `main_idea_ar`. */
  clauses: string[];
  /** The one clause that becomes a fill-in question, and the whole word taken out of it. */
  cloze: { clause: number; word: string; /** Hand-picked wrong words (Grade 2); absent = drawn from `CLOZE_POOL`. */ wrong?: [string, string] };
  /** Clause indices too generic to say which lesson they belong to («عَلَيْنا أَنْ …»); never asked about by title. */
  generic?: number[];
  /** Clause indices that form a sequence in the book's order; present only where the book lists steps. */
  steps?: number[];
};

type Base = { id: string; lessonId: string };

export type ClauseLesson = Base & { kind: 'clause-lesson'; clause: string; choices: string[]; answer: number };
export type LessonClause = Base & { kind: 'lesson-clause'; title: string; choices: string[]; answer: number };
export type ClozeAsk = Base & { kind: 'cloze'; stem: string; clause: string; choices: string[]; answer: number };
export type OrderAsk = Base & { kind: 'order'; steps: string[]; shown: number[] };

export type IslamicActivity = ClauseLesson | LessonClause | ClozeAsk | OrderAsk;
