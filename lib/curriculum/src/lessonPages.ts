/**
 * Where each lesson sits in its student book: the pages `knowledge-base/book-page-links.json`
 * records (verified against the live book, see `scripts/verify_book_pages.py`).
 *
 * `passagesForUnit` uses these to put a lesson's OWN pages first. Without them
 * it ranks by term overlap alone, and for the Arabic and Islamic books that
 * ranked the teacher's guide and the book's contents page above the lesson —
 * measured 2026-12-05: a lesson's own student-book page came back for 4 of 50
 * Grade 10 Arabic lessons and 1 of 50 Grade 10 Islamic, though those pages are
 * extracted and readable.
 *
 * The data is a derived copy, `data/lesson-pages.json`, because this package's
 * `rootDir` stops at `lib/curriculum` (so it cannot import the knowledge-base
 * file) and because the API bundle ships only what is imported or copied.
 * `scripts/build-lesson-pages.ts` writes it; `lessonPages.test.ts` fails when it
 * has drifted from the source.
 */
import pages from './data/lesson-pages.json' with { type: 'json' };

export interface LessonPageRange {
  sourceId: string;
  /** 1-based PDF page of the source, inclusive. */
  startPage: number;
  endPage: number;
}

/** The shape `book-page-links.json` stores per lesson (other fields are ignored). */
export interface BookPageLink {
  sourceId: string;
  startPage: number;
  endPage: number;
}

type Row = readonly [sourceId: string, startPage: number, endPage: number];
const RANGES = pages as unknown as Record<string, Row>;

/** The lesson's student-book pages, or null when no range is recorded for it. */
export function lessonPageRange(lessonId: string): LessonPageRange | null {
  const row = RANGES[lessonId];
  return row ? { sourceId: row[0], startPage: row[1], endPage: row[2] } : null;
}

/**
 * The committed file's content for a links file. Keys sorted so a diff shows
 * only real changes; a link with an unusable range is left out rather than
 * written as something retrieval would have to second-guess.
 */
export function buildLessonPages(links: { lessons: Record<string, BookPageLink> }): Record<string, Row> {
  const out: Record<string, Row> = {};
  for (const id of Object.keys(links.lessons).sort()) {
    const l = links.lessons[id]!;
    if (!l.sourceId || !Number.isInteger(l.startPage) || !Number.isInteger(l.endPage)) continue;
    if (l.startPage < 1 || l.endPage < l.startPage) continue;
    out[id] = [l.sourceId, l.startPage, l.endPage];
  }
  return out;
}
