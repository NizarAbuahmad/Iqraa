/**
 * The whole-student report's wording and small decisions, pure so `node --test`
 * can pin them (nothing here may import react-native or expo-*).
 *
 * Counts are phrased with `arCountPhrase` and digits are turned Arabic only at
 * display time (CLAUDE.md): the API sends plain numbers.
 */
import {
  SKILL_KEYS,
  SKILL_LABELS,
  SKILL_LEVEL_LABELS,
  UNRATED_LABEL,
  type ReportLesson,
  type ResponsibilityHint,
  type SkillKey,
  type SkillLevel,
} from '@workspace/student-report';
import { arCountPhrase } from './arCount.ts';
import { toArabicDigits } from './labFormat.ts';

type Ratings = Partial<Record<SkillKey, SkillLevel>>;

const num = (n: number, isAr: boolean) => (isAr ? toArabicDigits(String(n)) : String(n));

/** A cell's words. Unrated is its own wording, never a level. */
export function cellLabel(level: SkillLevel | null, isAr: boolean): string {
  const l = level === null ? UNRATED_LABEL : SKILL_LEVEL_LABELS[level];
  return isAr ? l.ar : l.en;
}

export function skillLabel(key: SkillKey, isAr: boolean): string {
  return isAr ? SKILL_LABELS[key].ar : SKILL_LABELS[key].en;
}

/** How strongly a cell is filled with the primary colour: intensity, not a colour name, so it reads in dark mode and is never amber. */
export function levelFillOpacity(level: SkillLevel | null): number {
  return level === null ? 0 : [0.16, 0.34, 0.58, 0.9][level - 1];
}

/** «الواجبات في وقتها: ٨ من ٩». Empty when nothing has fallen due, so no hint is drawn. */
export function responsibilityHintText(h: ResponsibilityHint, isAr: boolean): string {
  // No student account can tick this child's homework: say so, never count it as missing.
  if (!h.trackable) {
    return isAr
      ? 'لا يمكن متابعة الواجبات: لا يوجد حساب مرتبط بالطالب'
      : 'Homework cannot be tracked: no student account is linked';
  }
  if (h.due === 0) return '';
  // Words between the numbers, never a slash: under bidi «٨/٩» can print as «٩/٨».
  return isAr
    ? `الواجبات في وقتها: ${num(h.onTime, true)} من ${num(h.due, true)}`
    : `Homework on time: ${h.onTime} of ${h.due}`;
}

/** «٣ أسئلة · آخر محاولة ٢٠ نوفمبر ٢٠٢٦». `dateLabel` formats the ISO day for the reader's locale. */
export function lessonEvidenceLine(lesson: ReportLesson, isAr: boolean, dateLabel: (iso: string) => string): string {
  const when = dateLabel(lesson.lastAt);
  if (!isAr) return `${lesson.questionCount} question${lesson.questionCount === 1 ? '' : 's'} · last attempt ${when}`;
  const n = lesson.questionCount;
  const count = n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : n >= 3 && n <= 10 ? `${num(n, true)} أسئلة` : `${num(n, true)} سؤالًا`;
  return `${count} · آخر محاولة ${when}`;
}

/** «٤ محاولات تدريب · ٢ محاولتا لعب»: shown beside a level, never part of it. */
export function supportingLine(s: { practiceAttempts: number; gameAttempts: number }, isAr: boolean): string {
  const parts: string[] = [];
  if (s.practiceAttempts > 0) {
    parts.push(isAr
      ? `${arCountPhrase(s.practiceAttempts, 'محاولة تدريب', 'محاولتا تدريب', 'محاولات تدريب').replace(/\d+/, d => toArabicDigits(d))}`
      : `${s.practiceAttempts} practice attempt${s.practiceAttempts === 1 ? '' : 's'}`);
  }
  if (s.gameAttempts > 0) {
    parts.push(isAr
      ? `${arCountPhrase(s.gameAttempts, 'محاولة لعب', 'محاولتا لعب', 'محاولات لعب').replace(/\d+/, d => toArabicDigits(d))}`
      : `${s.gameAttempts} game attempt${s.gameAttempts === 1 ? '' : 's'}`);
  }
  return parts.join(' · ');
}

/** At most one decimal place, so a half mark reads «١٧٫٥», never «١٧٫٤٩٩٩». */
const roundForDisplay = (n: number) => String(Math.round(n * 10) / 10);

/** «٩٠٪» / "90%". The API's percentages are latin numbers; they turn Arabic only here. */
export function percentText(p: number, isAr: boolean): string {
  const v = roundForDisplay(p);
  return isAr ? `${toArabicDigits(v)}٪` : `${v}%`;
}

/** «١٨ من ٢٠ · ٩٠٪»: words between the numbers, so no slash is left to the bidi algorithm. */
export function marksLine(m: { earned: number; total: number; percent: number }, isAr: boolean): string {
  const earned = roundForDisplay(m.earned);
  const total = roundForDisplay(m.total);
  return isAr
    ? `${toArabicDigits(earned)} من ${toArabicDigits(total)} · ${percentText(m.percent, true)}`
    : `${earned} of ${total} · ${percentText(m.percent, false)}`;
}

/** «١٢٠ من ٦٠٠ حرف» under the note box. */
export function noteCounter(length: number, max: number, isAr: boolean): string {
  return isAr ? `${num(length, true)} من ${num(max, true)} حرف` : `${length} of ${max} characters`;
}

/** Ratings with one skill set or cleared, as a new object (the optimistic update). */
export function withRating(ratings: Ratings, skill: SkillKey, level: SkillLevel | null): Ratings {
  const next = { ...ratings };
  if (level === null) delete next[skill];
  else next[skill] = level;
  return next;
}

/**
 * The report as the server holds it, for the PDF: the ratings and the note are
 * what the server last confirmed, never an optimistic value still saving (which
 * could fail and leave the paper disagreeing with the record). A skill with no
 * confirmed value (`null` or `undefined`) is printed unrated. A copy: the screen's
 * report is untouched.
 */
export function withConfirmed<R extends { skills: { ratings: Ratings }; note: string }>(
  report: R,
  confirmedRating: (skill: SkillKey) => SkillLevel | null | undefined,
  confirmedNote: string | undefined,
): R {
  let ratings: Ratings = {};
  for (const k of SKILL_KEYS) ratings = withRating(ratings, k, confirmedRating(k) ?? null);
  return { ...report, skills: { ...report.skills, ratings }, note: confirmedNote ?? report.note };
}
