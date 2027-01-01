/**
 * The English hub's word lists — Grades 1–5 straight from the lesson JSON,
 * Grades 8–10 from `vocabulary.ts`.
 *
 * Separate subpath, like `vocabulary.ts`: the answers are public on purpose
 * (practice records nothing), so this must never become the source of an exam.
 *
 * The 1–4 books print bare words, glossed into Arabic by hand. The 9–10 books
 * print words with IPA but no Arabic, so their glosses live apart in
 * `data/english_vocabulary_ar.json`, keyed by the word as the book prints it —
 * one sense per word, chosen against the book's own sentence where it has one.
 * Those were drafted, not taken from the book; correct them there.
 * Entries that are topic labels rather than words ("Numbers 11-20",
 * "fair/brown/red/black hair") are dropped here: you cannot hear, spell or
 * match a range.
 */
import type { NccdCurriculumFile } from './catalogs/nccdCatalog.ts';
import { nccdG1EnglishSem1, g1EnglishSem1LessonKbId } from './catalogs/g1EnglishSem1.ts';
import { nccdG1EnglishSem2, g1EnglishSem2LessonKbId } from './catalogs/g1EnglishSem2.ts';
import { nccdG2EnglishSem1, g2EnglishSem1LessonKbId } from './catalogs/g2EnglishSem1.ts';
import { nccdG2EnglishSem2, g2EnglishSem2LessonKbId } from './catalogs/g2EnglishSem2.ts';
import { nccdG3EnglishSem1, g3EnglishSem1LessonKbId } from './catalogs/g3EnglishSem1.ts';
import { nccdG3EnglishSem2, g3EnglishSem2LessonKbId } from './catalogs/g3EnglishSem2.ts';
import { nccdG4EnglishSem1, g4EnglishSem1LessonKbId } from './catalogs/g4EnglishSem1.ts';
import { nccdG4EnglishSem2, g4EnglishSem2LessonKbId } from './catalogs/g4EnglishSem2.ts';
import { nccdG5EnglishSem1, g5EnglishSem1LessonKbId } from './catalogs/g5EnglishSem1.ts';
import { nccdG5EnglishSem2, g5EnglishSem2LessonKbId } from './catalogs/g5EnglishSem2.ts';
import { buildG6EnglishSem1BrowserCatalog } from './catalogs/g6EnglishSem1.ts';
import { buildG6EnglishSem2BrowserCatalog } from './catalogs/g6EnglishSem2.ts';
import { buildG8EngSem1BrowserCatalog } from './catalogs/g8EngSem1.ts';
import { buildG8EngSem2BrowserCatalog } from './catalogs/g8EngSem2.ts';
import { buildG9EngSem1BrowserCatalog } from './catalogs/g9EngSem1.ts';
import { buildG9EngSem2BrowserCatalog } from './catalogs/g9EngSem2.ts';
import { buildEngSem1BrowserCatalog } from './catalogs/g10EnglishSem1.ts';
import { buildEngSem2BrowserCatalog } from './catalogs/g10EnglishSem2.ts';
import { ENGLISH_VOCABULARY } from './vocabulary.ts';
import glossesRaw from './data/english_vocabulary_ar.json' with { type: 'json' };

export interface HubWord {
  en: string;
  ar: string;
}

export interface HubLesson {
  /** Same id the curriculum browser uses, so lesson-detail can link here. */
  id: string;
  grade: number;
  semester: 1 | 2;
  unitNumber: number;
  unitTitle: string;
  unitTitleAr: string;
  title: string;
  titleAr: string;
  words: HubWord[];
  /**
   * True on a grammar-only lesson: listed in `GRAMMAR_ONLY_LESSONS` and under `MIN_HUB_WORDS` words. The app hides its
   * word activities and shows it only once its grammar is signed (`hubLessonVisible`, englishGrammar.ts).
   */
  grammarOnly?: boolean;
}

/** Below this there is nothing to choose between — same floor as the 9–10 drill. */
export const MIN_HUB_WORDS = 4;

/**
 * Grammar-only lessons: Grade 9 lessons whose book statement is a grammar topic but with fewer than `MIN_HUB_WORDS`
 * words (used to; the two present perfects; the first conditional; reported speech), and Grade 10's Articles and its
 * Semester 2 grammar lessons (no vocabulary rows are extracted for Semester 2), and two Grade 8 lessons (Semester 1's Past Simple questions and Semester 2's should and shouldn't). They are in the hub for their grammar only: the lesson screen hides the word activities, and
 * `hubLessonVisible` keeps one out of sight until a teacher signs its unit. A test pins that each id has fewer than
 * four words and a grammar unit, so this list cannot go stale. It lives here because englishGrammar.ts imports this file.
 */
export const GRAMMAR_ONLY_LESSONS: readonly string[] = [
  'kbl-g9-eng-s1-nccd-u2_l3',
  'kbl-g9-eng-s1-nccd-u4_l7',
  'kbl-g9-eng-s2-nccd-u7_l1',
  'kbl-g9-eng-s2-nccd-u7_l2',
  'kbl-g9-eng-s2-nccd-u8_l5',
  'kbl-g9-eng-s2-nccd-u9_l3',
  // Grammar, 3 real words: its other "words" were the irregular-verbs table after the Word List (burned, learned…),
  // which the parser no longer reads (extract-english-vocabulary.ts).
  'kbl-g9-eng-s2-nccd-u10_l4',
  'kbl-eng-s1-nccd-u1_l5',
  // Grade 10 semester 1's grammar lessons 4A and the Future Continuous lesson: the Word List's WLu.n markers are a
  // running count per unit, not lesson numbers (extract-english-vocabulary.ts), so these lessons once carried the
  // next lesson's words. They print none of their own.
  'kbl-eng-s1-nccd-u2_l4',
  'kbl-eng-s1-nccd-u3_l4',
  'kbl-eng-s1-nccd-u4_l4',
  'kbl-eng-s1-nccd-u5_l3',
  'kbl-eng-s2-nccd-u6_l1',
  'kbl-eng-s2-nccd-u6_l4',
  'kbl-eng-s2-nccd-u7_l1',
  'kbl-eng-s2-nccd-u7_l5',
  'kbl-eng-s2-nccd-u8_l1',
  'kbl-eng-s2-nccd-u8_l6',
  'kbl-eng-s2-nccd-u9_l1',
  'kbl-eng-s2-nccd-u9_l4',
  'kbl-eng-s2-nccd-u10_l1',
  'kbl-eng-s2-nccd-u10_l3',
  // Grade 8 semester 1's Past Simple questions lesson: it prints no Word List of its own.
  'kbl-g8-eng-s1-nccd-u5_l4',
  // Grade 8 semester 2's should and shouldn't lesson: its Word List has three entries (feel sick, go to the dentist, hurt), under the four the word activities need.
  'kbl-g8-eng-s2-nccd-u9_l4',
];

const BOOKS: [number, 1 | 2, NccdCurriculumFile, (id: string) => string][] = [
  [1, 1, nccdG1EnglishSem1, g1EnglishSem1LessonKbId],
  [1, 2, nccdG1EnglishSem2, g1EnglishSem2LessonKbId],
  [2, 1, nccdG2EnglishSem1, g2EnglishSem1LessonKbId],
  [2, 2, nccdG2EnglishSem2, g2EnglishSem2LessonKbId],
  [3, 1, nccdG3EnglishSem1, g3EnglishSem1LessonKbId],
  [3, 2, nccdG3EnglishSem2, g3EnglishSem2LessonKbId],
  [4, 1, nccdG4EnglishSem1, g4EnglishSem1LessonKbId],
  [4, 2, nccdG4EnglishSem2, g4EnglishSem2LessonKbId],
  [5, 1, nccdG5EnglishSem1, g5EnglishSem1LessonKbId],
  [5, 2, nccdG5EnglishSem2, g5EnglishSem2LessonKbId],
];

/** A topic label, not a word: digits, ranges, slashes, "ordinal numbers: …". */
export function isDrillableWord(en: string): boolean {
  return !!en.trim() && !/[\d:/]/.test(en);
}

const GLOSSES = glossesRaw as Record<string, string>;

/**
 * The word a student sees, from the word as the 9–10 list prints it — or null.
 *
 * The list carries the book's annotations: "eager (phr)", "twin (n, adj)",
 * "wash up (the dishes)". A parenthesis is never something to hear or spell,
 * so it goes, contents and all. "or learnt" is the second half of an
 * irregular-verb pair, not a word on its own.
 */
export function hubWordFromBook(printed: string): string | null {
  const en = printed.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  if (/^or\s/i.test(en) || !isDrillableWord(en)) return null;
  return en;
}

/** The slice of a browser catalog the 9–10 lessons need — both builder shapes satisfy it. */
interface BrowserBook {
  units: { id: string; name: string; nameAr: string; order: number }[];
  lessons: { id: string; unitId: string; title: string; titleAr: string }[];
}

/**
 * Grade 10 semester 2 has no vocabulary extracted yet, so it contributes no lessons.
 */
const VOCAB_BOOKS: [number, 1 | 2, BrowserBook][] = [
  [6, 1, buildG6EnglishSem1BrowserCatalog()],
  [6, 2, buildG6EnglishSem2BrowserCatalog()],
  [8, 1, buildG8EngSem1BrowserCatalog()],
  [8, 2, buildG8EngSem2BrowserCatalog()],
  [9, 1, buildG9EngSem1BrowserCatalog()],
  [9, 2, buildG9EngSem2BrowserCatalog()],
  [10, 1, buildEngSem1BrowserCatalog()],
  [10, 2, buildEngSem2BrowserCatalog()],
];

function buildFromVocabulary(): HubLesson[] {
  const out: HubLesson[] = [];
  for (const [grade, semester, book] of VOCAB_BOOKS) {
    const units = new Map(book.units.map(u => [u.id, u]));
    for (const l of book.lessons) {
      const u = units.get(l.unitId);
      if (!u) continue;
      const seen = new Set<string>();
      const words: HubWord[] = [];
      for (const v of ENGLISH_VOCABULARY) {
        if (v.lessonId !== l.id) continue;
        const en = hubWordFromBook(v.word);
        const ar = GLOSSES[v.word.trim()];
        if (!en || !ar) continue;
        const key = en.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        words.push({ en, ar });
      }
      const grammarOnly = words.length < MIN_HUB_WORDS;
      if (grammarOnly && !GRAMMAR_ONLY_LESSONS.includes(l.id)) continue;
      out.push({
        id: l.id,
        grade,
        semester,
        unitNumber: u.order,
        unitTitle: u.name,
        unitTitleAr: u.nameAr,
        title: l.title,
        titleAr: l.titleAr,
        words,
        ...(grammarOnly ? { grammarOnly: true } : {}),
      });
    }
  }
  return out;
}

function build(): HubLesson[] {
  const out: HubLesson[] = [];
  for (const [grade, semester, book, kbId] of BOOKS) {
    for (const u of book.units) {
      for (const l of u.lessons) {
        const seen = new Set<string>();
        const words: HubWord[] = [];
        for (const v of l.vocabulary ?? []) {
          const key = v.en.toLowerCase();
          if (!isDrillableWord(v.en) || !v.ar || seen.has(key)) continue;
          seen.add(key);
          words.push({ en: v.en, ar: v.ar });
        }
        if (words.length < MIN_HUB_WORDS) continue;
        out.push({
          id: kbId(l.id),
          grade,
          semester,
          unitNumber: u.number,
          unitTitle: u.title_en,
          unitTitleAr: u.title_ar,
          title: l.title_en,
          titleAr: l.title_ar,
          words,
        });
      }
    }
  }
  return out;
}

export const ENGLISH_HUB_LESSONS: HubLesson[] = [...build(), ...buildFromVocabulary()];

/**
 * Tab order: grade order. The picked grade travels as its number in the URL, never as a
 * position, so a grade can be slotted in (5 went between 4 and 9, 8 between 5 and 9, 6 between 5 and 8).
 * Grade 6 is here with its unit word lists only: headword and Arabic, from the activity book's Wordlist, with
 * no sentences (third-party text). Grade 7 is not here yet: it has no extracted text.
 */
export const ENGLISH_HUB_GRADES = [1, 2, 3, 4, 5, 6, 8, 9, 10] as const;

export function hubLessonsForGrade(grade: number): HubLesson[] {
  return ENGLISH_HUB_LESSONS.filter(l => l.grade === grade);
}

export function hubLesson(id: string): HubLesson | undefined {
  return ENGLISH_HUB_LESSONS.find(l => l.id === id);
}

/**
 * The R2 object name for a word's recording, without prefix or extension.
 *
 * A readable slug rather than a hash: the app has no `crypto` on native, and
 * `pencil-case.mp3` is something a person can check in the bucket. Editing a
 * word's spelling changes its slug, so the script voices it afresh.
 */
export function audioSlug(en: string): string {
  return en.toLowerCase().trim().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
}

/** Every distinct word across the hub — what the audio script voices. */
export function allHubWords(): string[] {
  return [...new Set(ENGLISH_HUB_LESSONS.flatMap(l => l.words.map(w => w.en)))];
}
