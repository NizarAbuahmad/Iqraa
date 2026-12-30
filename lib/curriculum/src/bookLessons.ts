/**
 * One lesson's book material ("book pack"): what its pages print, transcribed from
 * the page images (Grade 1 maths by a person, Grade 10 science by AI). The five teaching tools build from this first
 * (`artifacts/mobile/services/ai/bookFirst.ts`); how to add one is
 * `docs/adding-a-math-grade.md`.
 *
 * Goals are NOT copied here: they are the catalog lesson's `objectives`, and a
 * question names the ones it practises by index. Not exported from `index.ts`:
 * import `@workspace/curriculum/book-lessons`.
 */
import { loadContent } from './loadContent.ts';

export type BookQuestionType = 'multiple_choice' | 'true_false' | 'fill_blank' | 'short_answer';
/** Where the page asks it: «أتحقق من فهمي», «أحل المسألة», «نشاط منزلي», or elsewhere (exercise book, guide). */
export type BookPart = 'check' | 'solve' | 'home' | 'practice';

/** A `@workspace/figure` spec, typed loosely so this package needs no dependency on it. */
export type BookVisual = { kind: string } & Record<string, unknown>;

export interface BookQuestion {
  id: string;
  type: BookQuestionType;
  /** The book's question in clean Arabic, complete on its own (with `visual` where the page draws it). */
  stem: string;
  options?: string[];
  answer: string;
  visual?: BookVisual;
  /** Indices into the catalog lesson's objectives. */
  goals: number[];
  /** The page number the book prints. */
  page: number;
  part: BookPart;
  /** `exercise`: the page is the exercise book's; absent is the student book. */
  book?: 'exercise';
  /** A citation the source already words (the extracted book items), over `page`. */
  cite?: { ar: string; en: string };
}

export interface BookLesson {
  lessonId: string;
  definitions: { term: string; text: string; page: number; visual?: BookVisual }[];
  examples: { problem: string; steps: string[]; answer: string; visual?: BookVisual; page: number }[];
  questions: BookQuestion[];
  activities: { title: string; materials: string[]; steps: string[]; page: number }[];
}

export interface BookPackFile {
  /** The source the page numbers belong to, e.g. `g1-math-s1-student-book`. */
  sourceId: string;
  lessons: BookLesson[];
}

/**
 * One entry per authored file. Each is its own `import()` so a lesson's content
 * stays out of the web entry bundle (see the 25 MiB ceiling in CLAUDE.md).
 */
const PACKS: Record<string, () => Promise<{ default: BookPackFile }>> = {
  'g1-math-s1': () => import('./data/book-lessons/g1MathS1.ts'),
  'g1-math-s2': () => import('./data/book-lessons/g1MathS2.ts'),
  'g3-math-s1': () => import('./data/book-lessons/g3MathS1.ts'),
  'g3-math-s2': () => import('./data/book-lessons/g3MathS2.ts'),
  'g10-biology-s1': () => import('./data/book-lessons/g10BioS1.ts'),
  'g10-biology-s2': () => import('./data/book-lessons/g10BioS2.ts'),
  'g10-chem-s1': () => import('./data/book-lessons/g10ChemS1.ts'),
  'g10-chem-s2': () => import('./data/book-lessons/g10ChemS2.ts'),
  'g10-earth-science-s1': () => import('./data/book-lessons/g10EarthS1.ts'),
  'g10-earth-science-s2': () => import('./data/book-lessons/g10EarthS2.ts'),
  'g10-phys-s1': () => import('./data/book-lessons/g10PhysS1.ts'),
  'g10-phys-s2': () => import('./data/book-lessons/g10PhysS2.ts'),
};

/** `kbl-g1-math-s1-nccd-u1_l6` → `g1-math-s1`; Grade 10's ids carry no grade segment (`g10-chem-s2`). */
export function packKey(lessonId: string): string | null {
  const m = /^kbl-(?:(g\d+)-)?([a-z]+(?:-[a-z]+)*?)-(s\d)-/.exec(lessonId);
  return m ? `${m[1] ?? 'g10'}-${m[2]}-${m[3]}` : null;
}

export async function loadBookLesson(lessonId: string | null | undefined): Promise<BookLesson | null> {
  const load = lessonId ? PACKS[packKey(lessonId) ?? ''] : undefined;
  if (!load) return null;
  const file = (await loadContent(load)).default;
  return file.lessons.find(l => l.lessonId === lessonId) ?? null;
}
