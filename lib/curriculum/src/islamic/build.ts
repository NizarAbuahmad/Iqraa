// Pure activity builder for the Islamic education corner. Everything a child sees is a title, a clause or a word that
// the book itself prints: wrong choices are drawn from OTHER lessons, never invented.
import { orderFor } from '../arabic/build.ts';
import { g1IslamicSem1LessonKbId } from '../catalogs/g1IslamicSem1.ts';
import { g1IslamicSem2LessonKbId } from '../catalogs/g1IslamicSem2.ts';
import raw1 from '../data/iqra_curriculum_g1_islamic_sem1.json' with { type: 'json' };
import { g2IslamicSem1LessonKbId } from '../catalogs/g2IslamicSem1.ts';
import { g2IslamicSem2LessonKbId } from '../catalogs/g2IslamicSem2.ts';
import raw2 from '../data/iqra_curriculum_g1_islamic_sem2.json' with { type: 'json' };
import raw3 from '../data/iqra_curriculum_g2_islamic_sem1.json' with { type: 'json' };
import raw4 from '../data/iqra_curriculum_g2_islamic_sem2.json' with { type: 'json' };
import { CLOZE_POOL } from './pool.ts';
import type { IslamicActivity, IslamicGrade, IslamicRow } from './types.ts';

type RawLesson = { id: string; title_ar: string; main_idea_ar: string };
const lessonsOf = (raw: unknown): RawLesson[] =>
  (raw as { units: { lessons: RawLesson[] }[] }).units.flatMap(u => u.lessons);
const RAW: Record<string, Map<string, RawLesson>> = {
  '1:1': new Map(lessonsOf(raw1).map(l => [l.id, l])),
  '1:2': new Map(lessonsOf(raw2).map(l => [l.id, l])),
  '2:1': new Map(lessonsOf(raw3).map(l => [l.id, l])),
  '2:2': new Map(lessonsOf(raw4).map(l => [l.id, l])),
};

type RowId = Pick<IslamicRow, 'key' | 'semester' | 'grade'>;

export function rawLesson(row: RowId): RawLesson {
  const l = RAW[`${row.grade}:${row.semester}`]!.get(row.key);
  if (!l) throw new Error(`no lesson ${row.key} in grade ${row.grade} semester ${row.semester}`);
  return l;
}
export const titleOf = (row: RowId): string => rawLesson(row).title_ar;
export const unitOf = (row: Pick<IslamicRow, 'key'>): number => Number(/^u(\d+)_/.exec(row.key)![1]);
const LESSON_KB_ID: Record<string, (key: string) => string> = {
  '1:1': g1IslamicSem1LessonKbId,
  '1:2': g1IslamicSem2LessonKbId,
  '2:1': g2IslamicSem1LessonKbId,
  '2:2': g2IslamicSem2LessonKbId,
};
export const lessonIdOf = (row: RowId): string => LESSON_KB_ID[`${row.grade}:${row.semester}`]!(row.key);

/** What stands where the word was taken out of a fill-in sentence. */
export const BLANK = '_____';

/**
 * Pairs of lessons (`tagOf`) whose meanings overlap. A wrong choice must never also be right, so one of the pair is
 * never offered as a distractor beside the other.
 */
export const CONFLICTS: readonly (readonly [string, string])[] = [
  ['g1:s1:u3_l3', 'g1:s1:u1_l3'],
  ['g1:s2:u2_l3', 'g1:s2:u3_l2'],
  ['g1:s2:u3_l2', 'g1:s2:u4_l2'],
  ['g1:s2:u3_l2', 'g1:s2:u4_l3'],
  ['g1:s2:u2_l3', 'g1:s2:u4_l2'],
  ['g1:s2:u2_l2', 'g1:s2:u4_l2'],
  ['g2:s1:u2_l2', 'g2:s1:u4_l2'],
  ['g2:s1:u2_l3', 'g2:s1:u4_l1'],
  ['g2:s2:u2_l3', 'g2:s2:u4_l2'],
  ['g2:s2:u2_l3', 'g2:s2:u3_l2'],
  ['g2:s2:u3_l2', 'g2:s2:u4_l2'],
  ['g2:s2:u3_l2', 'g2:s2:u4_l3'],
  ['g2:s2:u2_l2', 'g2:s2:u4_l2'],
  ['g2:s2:u2_l2', 'g2:s2:u3_l2'],
];
export const tagOf = (r: RowId): string => `g${r.grade}:s${r.semester}:${r.key}`;
const conflicts = (a: IslamicRow, b: IslamicRow): boolean =>
  CONFLICTS.some(([x, y]) => (x === tagOf(a) && y === tagOf(b)) || (y === tagOf(a) && x === tagOf(b)));

/** Permutes `canonical` by `orderFor` and returns the new index of `answer`. */
function shuffled<T>(id: string, canonical: T[], answer: number): { choices: T[]; answer: number } {
  const order = orderFor(id, canonical.length);
  return { choices: order.map(i => canonical[i]!), answer: order.indexOf(answer) };
}

const sameUnit = (a: { grade: IslamicGrade; semester: number; key: string }, b: { grade: IslamicGrade; semester: number; key: string }): boolean =>
  a.grade === b.grade && a.semester === b.semester && unitOf(a) === unitOf(b);

/** The clauses of a row that name their lesson (the generic ones are left out). */
const plainClauses = (r: IslamicRow): string[] => r.clauses.filter((_, i) => !r.generic?.includes(i));

/** Exactly six activities for a row; `rows` is the whole table. */
export function buildIslamicActivities(row: IslamicRow, rows: readonly IslamicRow[]): IslamicActivity[] {
  const lessonId = lessonIdOf(row);
  const idOf = (kind: string, n: number) => `g${row.grade}-isl-s${row.semester}-${row.key}-${kind}-${n}`;
  // Other lessons of the same semester and a different unit: where wrong titles and clauses come from.
  const others = rows.filter(r => r.grade === row.grade && r.semester === row.semester && unitOf(r) !== unitOf(row) && !conflicts(r, row));
  const mine = plainClauses(row);

  const clauseLesson = (n: number): IslamicActivity => {
    const id = idOf('clause-lesson', n);
    const wrong = orderFor(id, others.length).slice(0, 2).map(i => titleOf(others[i]!));
    const s = shuffled(id, [titleOf(row), ...wrong], 0);
    return { id, lessonId, kind: 'clause-lesson', clause: mine[(n - 1) % mine.length]!, choices: s.choices, answer: s.answer };
  };

  const lessonClause = (n: number): IslamicActivity => {
    const id = idOf('lesson-clause', n);
    const right = mine[(n - 1) % mine.length]!;
    const wrong: string[] = [];
    for (const i of orderFor(id, others.length)) {
      const pool = plainClauses(others[i]!);
      wrong.push(pool[orderFor(`${id}:${i}`, pool.length)[0]!]!);
      if (wrong.length === 2) break;
    }
    const s = shuffled(id, [right, ...wrong], 0);
    return { id, lessonId, kind: 'lesson-clause', title: titleOf(row), choices: s.choices, answer: s.answer };
  };

  const cloze = (): IslamicActivity => {
    const id = idOf('cloze', 1);
    const clause = row.clauses[row.cloze.clause]!;
    const tokens = clause.split(' ');
    const at = tokens.indexOf(row.cloze.word);
    const stem = tokens.map((t, i) => (i === at ? BLANK : t)).join(' ');
    const usable = CLOZE_POOL.filter(p => p.grade === row.grade && !sameUnit(p, row) && !tokens.includes(p.word));
    const wrong = row.cloze.wrong ?? orderFor(id, usable.length).slice(0, 2).map(i => usable[i]!.word);
    const s = shuffled(id, [row.cloze.word, ...wrong], 0);
    return { id, lessonId, kind: 'cloze', stem, clause, choices: s.choices, answer: s.answer };
  };

  const order = (): IslamicActivity => {
    const id = idOf('order', 1);
    const steps = row.steps!.map(i => row.clauses[i]!);
    let shown = orderFor(id, steps.length);
    // A child must always have something to put right: never draw the steps already in the book's order.
    if (shown.every((v, k) => v === k)) shown = [...shown.slice(1), shown[0]!];
    return { id, lessonId, kind: 'order', steps, shown };
  };

  return [clauseLesson(1), clauseLesson(2), lessonClause(1), lessonClause(2), cloze(), row.steps ? order() : lessonClause(3)];
}
