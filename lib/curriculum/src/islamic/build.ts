// Pure activity builder for the Islamic education corner. Everything a child sees is a title, a clause or a word that
// the book itself prints: wrong choices are drawn from OTHER lessons, never invented.
import { orderFor } from '../arabic/build.ts';
import { g1IslamicSem1LessonKbId } from '../catalogs/g1IslamicSem1.ts';
import { g1IslamicSem2LessonKbId } from '../catalogs/g1IslamicSem2.ts';
import raw1 from '../data/iqra_curriculum_g1_islamic_sem1.json' with { type: 'json' };
import raw2 from '../data/iqra_curriculum_g1_islamic_sem2.json' with { type: 'json' };
import type { IslamicActivity, IslamicRow, IslamicSemester } from './types.ts';

type RawLesson = { id: string; title_ar: string; main_idea_ar: string };
const lessonsOf = (raw: unknown): RawLesson[] =>
  (raw as { units: { lessons: RawLesson[] }[] }).units.flatMap(u => u.lessons);
const RAW: Record<IslamicSemester, Map<string, RawLesson>> = {
  1: new Map(lessonsOf(raw1).map(l => [l.id, l])),
  2: new Map(lessonsOf(raw2).map(l => [l.id, l])),
};

export function rawLesson(row: Pick<IslamicRow, 'key' | 'semester'>): RawLesson {
  const l = RAW[row.semester].get(row.key);
  if (!l) throw new Error(`no lesson ${row.key} in semester ${row.semester}`);
  return l;
}
export const titleOf = (row: Pick<IslamicRow, 'key' | 'semester'>): string => rawLesson(row).title_ar;
export const unitOf = (row: Pick<IslamicRow, 'key'>): number => Number(/^u(\d+)_/.exec(row.key)![1]);
export const lessonIdOf = (row: Pick<IslamicRow, 'key' | 'semester'>): string =>
  row.semester === 1 ? g1IslamicSem1LessonKbId(row.key) : g1IslamicSem2LessonKbId(row.key);

/** What stands where the word was taken out of a fill-in sentence. */
export const BLANK = '_____';

/**
 * Words the book prints in other lessons, offered as the wrong answers of a fill-in. A row never takes a word from its
 * own semester and unit, so «مَكَّةَ» is never offered beside a question about Quraysh.
 */
export const CLOZE_POOL: readonly { word: string; semester: IslamicSemester; key: string }[] = [
  { word: 'الْفيلِ', semester: 1, key: 'u3_l1' },
  { word: 'قُرَيْشٍ', semester: 1, key: 'u3_l2' },
  { word: 'مَكَّةَ', semester: 1, key: 'u3_l1' },
  { word: 'الْأَمْراضِ', semester: 1, key: 'u4_l3' },
  { word: 'الْماءِ', semester: 2, key: 'u4_l2' },
  { word: 'حَليمَةُ', semester: 2, key: 'u3_l3' },
];

/**
 * Pairs of lessons ('s<semester>:<key>') whose meanings overlap. A wrong choice must never also be right, so one of
 * the pair is never offered as a distractor beside the other.
 */
export const CONFLICTS: readonly (readonly [string, string])[] = [
  ['s1:u3_l3', 's1:u1_l3'],
  ['s2:u2_l3', 's2:u3_l2'],
  ['s2:u3_l2', 's2:u4_l2'],
  ['s2:u3_l2', 's2:u4_l3'],
  ['s2:u2_l3', 's2:u4_l2'],
  ['s2:u2_l2', 's2:u4_l2'],
];
const tagOf = (r: Pick<IslamicRow, 'key' | 'semester'>): string => `s${r.semester}:${r.key}`;
const conflicts = (a: IslamicRow, b: IslamicRow): boolean =>
  CONFLICTS.some(([x, y]) => (x === tagOf(a) && y === tagOf(b)) || (y === tagOf(a) && x === tagOf(b)));

/** Permutes `canonical` by `orderFor` and returns the new index of `answer`. */
function shuffled<T>(id: string, canonical: T[], answer: number): { choices: T[]; answer: number } {
  const order = orderFor(id, canonical.length);
  return { choices: order.map(i => canonical[i]!), answer: order.indexOf(answer) };
}

const sameUnit = (a: { semester: number; key: string }, b: { semester: number; key: string }): boolean =>
  a.semester === b.semester && unitOf(a) === unitOf(b);

/** The clauses of a row that name their lesson (the generic ones are left out). */
const plainClauses = (r: IslamicRow): string[] => r.clauses.filter((_, i) => !r.generic?.includes(i));

/** Exactly six activities for a row; `rows` is the whole table. */
export function buildIslamicActivities(row: IslamicRow, rows: readonly IslamicRow[]): IslamicActivity[] {
  const lessonId = lessonIdOf(row);
  const idOf = (kind: string, n: number) => `g1-isl-s${row.semester}-${row.key}-${kind}-${n}`;
  // Other lessons of the same semester and a different unit: where wrong titles and clauses come from.
  const others = rows.filter(r => r.semester === row.semester && unitOf(r) !== unitOf(row) && !conflicts(r, row));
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
    const usable = CLOZE_POOL.filter(p => !sameUnit(p, row) && !tokens.includes(p.word));
    const wrong = orderFor(id, usable.length).slice(0, 2).map(i => usable[i]!.word);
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
