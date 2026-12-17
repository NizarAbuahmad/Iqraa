/**
 * Which lessons the library has nothing for — the staff list on the library
 * upload screen (`app/admin/library.tsx`).
 *
 * A teacher is pointed at the library under every finished material, but only
 * at rows filed under that lesson's KB id (`lessonLibraryPicks`). A lesson with
 * no such row shows them nothing, so this counts, per lesson, what is filed
 * under it by id — staff uploads and the frozen practice sheets alike — and
 * lists the lessons at zero, in book order, so staff know where an upload
 * would reach a teacher.
 *
 * Rows filed under the whole subject (no lesson) are counted apart: they are in
 * the library, but nothing under a material shows them.
 *
 * Pure: no `react-native`, no `expo-*` — the mobile runner is bare `node --test`.
 */

export interface CoverageLesson {
  id: string;
}

export interface CoverageRow<L extends CoverageLesson> {
  lesson: L;
  /** Rows filed under this lesson's id. */
  count: number;
}

export interface LibraryCoverage<L extends CoverageLesson> {
  /** Every lesson of the subject, in the order given (book order). */
  rows: CoverageRow<L>[];
  /** The lessons with nothing filed under them, in the same order. */
  empty: L[];
  /** Rows of the subject filed under no lesson. */
  subjectWide: number;
}

/**
 * Coverage of one subject's lessons. `items` may hold the whole grade's
 * library: a row counts only if its `lessonId` is one of `lessons`, or — for
 * `subjectWide` — if it has no lesson and its `subjectId` is `subjectId`.
 * A row filed under a lesson the KB no longer has counts for nothing.
 */
export function libraryCoverage<L extends CoverageLesson>(
  lessons: readonly L[],
  items: ReadonlyArray<{ lessonId?: string | null; subjectId?: string | null }>,
  subjectId: string,
): LibraryCoverage<L> {
  const counts = new Map<string, number>(lessons.map(l => [l.id, 0]));
  let subjectWide = 0;
  for (const item of items) {
    if (item.lessonId) {
      const n = counts.get(item.lessonId);
      if (n !== undefined) counts.set(item.lessonId, n + 1);
    } else if (item.subjectId === subjectId) {
      subjectWide += 1;
    }
  }
  const rows = lessons.map(lesson => ({ lesson, count: counts.get(lesson.id) ?? 0 }));
  return { rows, empty: rows.filter(r => r.count === 0).map(r => r.lesson), subjectWide };
}

export interface SubjectCoverage {
  subjectId: string;
  /** Lessons of the subject. */
  total: number;
  /** Lessons with nothing filed under them. */
  empty: number;
}

/**
 * One line per subject of a grade, for the staff summary: how many of its
 * lessons have nothing in the library. `items` is the grade's whole catalog;
 * a subject with no lessons is left out, since there is nothing to fill. Worst
 * first (most empty lessons), ties in the order given, so the list opens on
 * where an upload reaches the most lessons.
 */
export function gradeCoverage<L extends CoverageLesson>(
  subjects: ReadonlyArray<{ subjectId: string; lessons: readonly L[] }>,
  items: ReadonlyArray<{ lessonId?: string | null; subjectId?: string | null }>,
): SubjectCoverage[] {
  return subjects
    .filter(s => s.lessons.length > 0)
    .map((s, order) => ({
      order,
      subjectId: s.subjectId,
      total: s.lessons.length,
      empty: libraryCoverage(s.lessons, items, s.subjectId).empty.length,
    }))
    .sort((a, b) => b.empty - a.empty || a.order - b.order)
    .map(({ subjectId, total, empty }) => ({ subjectId, total, empty }));
}
