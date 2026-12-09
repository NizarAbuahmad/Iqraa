/**
 * The hero on Create (bold direction, 2026-12-09): a full-bleed deep-teal block
 * that holds today's lesson. Pure (no react-native import) so `node --test` can
 * pin the numbers (`services/__tests__/todayHero.test.ts`); the drawing is
 * `components/today/TodayHero.tsx`, and the lesson it shows is `useTodayLesson`'s.
 *
 * The hero is the same colour in light and dark mode, and it no longer wears the
 * lesson's subject (it did from 2026-10 to 2026-12-09): the approved preview has
 * one teal, and the subject is said by the line under the title.
 */
import { toArabicDigits } from './labFormat.ts';

export const HERO = {
  /** Deep teal: the "create" colour of the palette. */
  fill: '#0B4A45',
  radius: 36,
  /** Text on the fill: the title, and the muted lines under it. */
  text: '#FFFFFF',
  muted: '#D5EAE6',
  /** The pill «الآن»: amber means now, and nothing else. */
  nowFill: '#F5B301',
  nowText: '#1A1200',
} as const;

/** The faded period numeral behind the title: a graphic at 280, not text on the type scale. */
export const HERO_NUMERAL_SIZE = 280;

/** The title's size steps down for a long lesson name, so a whole title fits in four lines. */
export function heroTitleSize(topic: string): number {
  const n = [...topic.trim()].length;
  if (n <= 16) return 46;
  if (n <= 28) return 38;
  if (n <= 44) return 32;
  return 28;
}

/** Line height is 1.15 of the size, rounded up so Arabic marks above the line are not clipped. */
export const heroTitleLine = (size: number): number => Math.ceil(size * 1.15);

export type HeroPill = 'now' | 'next' | null;

/** Amber only when a period is happening now; a coming period gets the quiet pill; no period line, none. */
export function heroPill(next: { happeningNow: boolean } | null | undefined, periodLine: string): HeroPill {
  if (!next || !periodLine) return null;
  return next.happeningNow ? 'now' : 'next';
}

/** The faded numeral behind the title: the period's number, Arabic-Indic in Arabic. '' without a period. */
export function heroNumeral(periodNumber: number | null | undefined, lang: 'ar' | 'en'): string {
  if (!periodNumber || periodNumber < 1) return '';
  const digit = String(periodNumber);
  return lang === 'ar' ? toArabicDigits(digit) : digit;
}
