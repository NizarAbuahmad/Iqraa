/**
 * «جرّب نفسك»: up to three questions a student answers from memory, each
 * labelled with what it really is.
 *
 *  1. Book items first (Grade 10 maths today; the book's `exercise` items, never
 *     the unit test): cited to the page, and carrying
 *     `bookStatusLabel`'s caveat when the key was only computed.
 *  2. Then the lesson's bank questions, which are `generated`. Nothing has
 *     checked them, so they are never called verified — and no item here ever
 *     says «تم التحقق» (CLAUDE.md, *Things that have bitten before*).
 *
 * The lesson arrives as a KB lesson, never a title, so the bank wrappers
 * resolve its own subject. Chemistry's bank falls back to `general_chem` for
 * any lesson at all, so this refuses to draw from it unless the lesson's family
 * was actually detected. Pure apart from `Math.random` inside the bank.
 */
import { bookCitation, bookStatusLabel, displayMath, takeBookItem, type BookItem } from '@workspace/curriculum/bookItems';
import { lessonTextBlob } from '@workspace/math-practice';
import type { KBLesson } from './knowledgeBase.ts';
import { detectChemFamily, isChemContext, takeConcreteChem } from './ai/chemPractice.ts';
import { isMathContext, takeConcreteMath, type DiffTier, type PracticeWQ } from './ai/mathPractice.ts';

export type SelfTestItem = {
  id: string;
  source: 'book' | 'generated';
  question: string;
  answer: string;
  /** The book citation, or null for a generated item (the screen names those). */
  label: string | null;
  /** What the student should be told about the key, or null. */
  caveat: string | null;
};

export const SELF_TEST_COUNT = 3;

/** Easy to hard, so the three questions climb. */
const TIERS: readonly DiffTier[] = ['easy', 'medium', 'hard'];

function fromBook(item: BookItem, lang: 'ar' | 'en'): SelfTestItem {
  return {
    id: `book:${item.id}`,
    source: 'book',
    question: `${item.instruction}\n${displayMath(item.stem)}`,
    // Always the typed key: `printedAnswer` is the guide's text layer, which
    // flattens fractions («c < - 1 3»). For a printed item the two agree by value.
    answer: displayMath(item.computedAnswer),
    label: bookCitation(item, lang),
    caveat: bookStatusLabel(item, lang),
  };
}

function bankTake(kb: KBLesson, topic: string, lang: 'ar' | 'en', tier: DiffTier, session: Set<string>): PracticeWQ | null {
  if (isChemContext(topic, kb)) {
    if (detectChemFamily(lessonTextBlob(topic, kb)) === 'general_chem') return null;
    return takeConcreteChem('short_answer', topic, kb, tier, lang, 1, session, false);
  }
  if (isMathContext(topic, kb)) return takeConcreteMath('short_answer', topic, kb, tier, lang, 1, session, false);
  return null;
}

export function pickSelfTest(
  kb: KBLesson,
  lang: 'ar' | 'en',
  opts: { count?: number; rng?: () => number } = {},
): SelfTestItem[] {
  const count = opts.count ?? SELF_TEST_COUNT;
  const rng = opts.rng ?? Math.random;
  const out: SelfTestItem[] = [];

  // `exercise` only. The end-of-unit test («اختبار نهاية الوحدة») is what a
  // class is examined on, and its answers are printed in the teacher's guide
  // alone: a student's own app does not hand them out.
  const spent = new Set<string>();
  for (let i = 0; out.length < count; i++) {
    const book = takeBookItem({ lessonId: kb.id, kind: ['exercise'], tier: TIERS[i % TIERS.length]!, session: spent, rng });
    if (!book) break;
    out.push(fromBook(book, lang));
  }

  // The same Arabic title in both languages keeps family detection from
  // depending on the UI language.
  const topic = kb.titleAr || kb.titleEn;
  const bankSession = new Set<string>();
  for (let i = out.length; out.length < count && i < count * 2; i++) {
    const q = bankTake(kb, topic, lang, TIERS[i % TIERS.length]!, bankSession);
    if (!q) break;
    if (out.some(o => o.question === q.text)) continue;
    out.push({ id: `gen:${out.length}`, source: 'generated', question: q.text, answer: q.answer, label: null, caveat: null });
  }
  return out;
}
