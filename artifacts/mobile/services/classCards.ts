/**
 * The class list as colour-blocked cards (bold direction, slice B, 2026-12-09).
 * Spec: docs/superpowers/specs/2026-12-09-bold-direction-design.md, item 5.
 *
 * Pure (no react-native import) so `node --test` can pin it
 * (`services/__tests__/classCards.test.ts`); `components/classes/ClassesList.tsx`
 * draws it. Nothing here invents data: a card shows what `ClassGroup` holds (name,
 * subjects, student count) and what the app already fetches (waiting join requests).
 *
 * The three fills are the same in light and dark mode: only the page ground behind
 * them follows the scheme. Every tint below is an opaque hex, so each pair is
 * measurable: white (the name) and `sub` (the subject line) on `fill`, `chipText`
 * on `chip`.
 */
import { classSubjectIds, subjectLabel, type HasClassSubjects } from './classSubjects.ts';
import { countClasses, countStudents } from './i18n.ts';

/** Text on every card fill: the class name, the trash glyph. */
export const CARD_TEXT = '#FFFFFF';

export interface ClassCardLook {
  fill: string;
  /** The «subject · students» line. */
  sub: string;
  /** A status chip's fill and its text. */
  chip: string;
  chipText: string;
  /**
   * The spec's progress bar (track and fill). RESERVED: the app holds no per-class
   * curriculum progress, so no bar is drawn and no number is made up. When a real
   * figure exists the bar takes these.
   */
  track: string;
  progress: string;
}

/** Teal, indigo, plum: spec order. Appending is safe; reordering moves every class's colour. */
export const CLASS_CARDS: readonly ClassCardLook[] = [
  { fill: '#12302D', sub: '#BBD3CF', chip: '#1F4A45', chipText: '#E6F1EF', track: '#294B47', progress: '#5FD3C2' },
  { fill: '#1D2A52', sub: '#C3CCEA', chip: '#2B3A6E', chipText: '#E6EAF8', track: '#34447A', progress: '#8FB0FF' },
  { fill: '#3A1F4A', sub: '#DCC6E8', chip: '#4B2B5F', chipText: '#F2E8F7', track: '#563468', progress: '#D9A6F5' },
];

/**
 * The look each class wears, by the class's place in CREATION order (then id, for a tie)
 * around the three fills. Counted over the whole roster, never over what is on screen, so
 * filtering by subject, or adding a class (it is the newest), never recolours another.
 *
 * Why not a hash of the id: a hash of three or four uuids into three fills lands two
 * neighbours on one colour about as often as not (the first look at this screen drew
 * three teal cards), and the preview shows the three side by side. The cost of the order:
 * archiving an older class moves the ones created after it on by one colour.
 */
export function classCardLooks(
  classes: readonly { id: string; createdAt?: string | null }[],
): Map<string, ClassCardLook> {
  const when = (c: { createdAt?: string | null }) => {
    const t = c.createdAt ? Date.parse(c.createdAt) : Number.NaN;
    return Number.isFinite(t) ? t : 0;
  };
  const ordered = [...classes].sort((a, b) => when(a) - when(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return new Map(ordered.map((c, i) => [c.id, CLASS_CARDS[i % CLASS_CARDS.length]!] as const));
}

/** Latin digits to Arabic-Indic: display time only (the name a teacher typed is stored as typed). */
export function arabicIndic(s: string): string {
  return s.replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!);
}

/** `s` as shown: Arabic-Indic digits in Arabic, untouched in English. */
export function displayDigits(s: string, lang: 'ar' | 'en'): string {
  return lang === 'ar' ? arabicIndic(s) : s;
}

/**
 * The line under the screen title: «٣ شُعَب · ٩٦ طالباً». The student total is the sum of the
 * counts the roster endpoint sent; a class with none sent counts 0.
 */
export function classesCountLine(classes: readonly { studentCount: number }[], lang: 'ar' | 'en'): string {
  const students = classes.reduce((sum, c) => sum + (Number.isFinite(c.studentCount) ? c.studentCount : 0), 0);
  return displayDigits(`${countClasses(classes.length, lang)} · ${countStudents(students, lang)}`, lang);
}

/**
 * The class name's size: 52 for a section name like «١٠ أ», stepping down so a
 * long name («الصف العاشر – الشعبة الأولى») fits two lines instead of overflowing the card.
 */
export function classNameSize(name: string, textWidth?: number): number {
  const n = [...name.trim()].length;
  const tier = n <= 7 ? 52 : n <= 12 ? 40 : n <= 20 ? 32 : 26;
  // Without a width (first paint, tests) the character count decides. With one, the name steps further down
  // until two lines of it fit: a bold Arabic glyph is about 0.55 of its size wide. The desktop's three-column
  // cell is ~200 points of text, where 26 clipped «الصف العاشر – الشعبة الأولى» with an ellipsis.
  if (!textWidth || textWidth <= 0) return tier;
  for (const size of NAME_SIZES) {
    if (size <= tier && n * size * 0.55 <= 2 * textWidth) return size;
  }
  return NAME_SIZES[NAME_SIZES.length - 1]!;
}

const NAME_SIZES = [52, 40, 32, 26, 22, 18] as const;

/** Line height 1.15 of the size, rounded up so Arabic marks above the line are not clipped (the hero's rule). */
export const classNameLine = (size: number): number => Math.ceil(size * 1.15);

/**
 * The subject chips above the list. A subject is offered only if choosing it would change
 * what is listed: a class teacher whose every section takes the same four subjects, or a
 * teacher with one subject, gets none. First-seen order, so the chips follow the list.
 * An id the catalogue has no name for (in `lang`) is dropped, so a blank chip never appears.
 */
export function subjectFilterIds(classes: readonly HasClassSubjects[], lang: 'ar' | 'en'): string[] {
  const perClass = classes.map(c => classSubjectIds(c));
  const all = [...new Set(perClass.flat())];
  if (perClass.length < 2) return [];
  return all.filter(id => subjectLabel(id, lang).trim() !== '' && perClass.some(ids => !ids.includes(id)));
}

/** The classes that teach `subjectId`; everything for `null`, or for a subject no class has any more. */
export function filterBySubject<T extends HasClassSubjects>(classes: readonly T[], subjectId: string | null): T[] {
  if (!subjectId) return [...classes];
  return classes.filter(c => classSubjectIds(c).includes(subjectId));
}

/**
 * The chip for join requests waiting on one class: «طلب انضمام واحد», «٣ طلبات انضمام».
 * Empty for none: a card with nothing waiting says nothing.
 */
export function joinRequestsChip(n: number, lang: 'ar' | 'en'): string {
  if (!Number.isFinite(n) || n < 1) return '';
  if (lang === 'ar') {
    if (n === 1) return 'طلب انضمام واحد';
    if (n === 2) return 'طلبا انضمام';
    return displayDigits(n <= 10 ? `${n} طلبات انضمام` : `${n} طلب انضمام`, 'ar');
  }
  return `${n} join ${n === 1 ? 'request' : 'requests'}`;
}
