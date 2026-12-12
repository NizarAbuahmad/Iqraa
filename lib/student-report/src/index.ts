/**
 * The whole-student report: what the API and the app must agree on.
 *
 * One file, one source for the five skills, the four levels, the semester rule
 * and the shapes that travel between them, in the same way `lib/exam-paper`
 * is the one source for the exam question order. A skill or a level's wording
 * is a change here, never a data migration: the database stores only the skill
 * KEY and a level number.
 *
 * See docs/superpowers/specs/2026-12-04-student-report-design.md.
 */

// ── The five whole-learner skills ────────────────────────────────────────────

export const SKILL_KEYS = [
  'communication',
  'teamwork',
  'leadership',
  'responsibility',
  'creative_problem_solving',
] as const;
export type SkillKey = (typeof SKILL_KEYS)[number];

export const SKILL_LABELS: Record<SkillKey, { ar: string; en: string }> = {
  communication: { ar: 'التواصل', en: 'Communication' },
  teamwork: { ar: 'العمل الجماعي', en: 'Teamwork' },
  leadership: { ar: 'القيادة والمبادرة', en: 'Leadership and initiative' },
  responsibility: { ar: 'تحمّل المسؤولية والالتزام', en: 'Responsibility and commitment' },
  creative_problem_solving: { ar: 'التفكير الإبداعي وحل المشكلات', en: 'Creative thinking and problem solving' },
};

/** Four levels. Unrated is the ABSENCE of a rating, never a fifth level. */
export const SKILL_LEVELS = [1, 2, 3, 4] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const SKILL_LEVEL_LABELS: Record<SkillLevel, { ar: string; en: string }> = {
  1: { ar: 'يحتاج إلى دعم', en: 'Needs support' },
  2: { ar: 'في تقدّم', en: 'Progressing' },
  3: { ar: 'متمكّن', en: 'Proficient' },
  4: { ar: 'متميّز', en: 'Outstanding' },
};

export const UNRATED_LABEL = { ar: 'لم يُقيَّم بعد', en: 'Not rated yet' } as const;

export const REPORT_NOTE_MAX = 600;

export function isSkillKey(v: unknown): v is SkillKey {
  return typeof v === 'string' && (SKILL_KEYS as readonly string[]).includes(v);
}

/** The grid cell cycle: unrated, 1, 2, 3, 4, then back to unrated. */
export function nextSkillLevel(current: SkillLevel | null): SkillLevel | null {
  if (current === null) return 1;
  if (current === 4) return null;
  return (current + 1) as SkillLevel;
}

// ── The four competencies the exams already use (display only) ───────────────

export const COMPETENCY_ORDER = ['knowledge', 'understanding', 'application', 'critical_thinking'] as const;

export const COMPETENCY_LABELS: Record<(typeof COMPETENCY_ORDER)[number], { ar: string; en: string }> = {
  knowledge: { ar: 'المعرفة', en: 'Knowledge' },
  understanding: { ar: 'الفهم', en: 'Understanding' },
  application: { ar: 'التطبيق', en: 'Application' },
  critical_thinking: { ar: 'التفكير الناقد', en: 'Critical thinking' },
};

// ── Semester, on the Asia/Amman calendar day ─────────────────────────────────

export const SEMESTERS = [1, 2] as const;
export type Semester = (typeof SEMESTERS)[number];

export function isSemester(v: unknown): v is Semester {
  return v === 1 || v === 2;
}

const AMMAN_OFFSET_MS = 3 * 3_600_000; // a fixed UTC+3, as the homework due dates use

/** `YYYY-MM-DD` of the Amman calendar day an instant falls on. */
export function ammanDayOf(d: Date): string {
  return new Date(d.getTime() + AMMAN_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Semester 1 runs 1 September to 31 January; semester 2 runs 1 February to 30
 * June. July and August fall in semester 2 (the one that just ended). The two
 * boundaries are this one rule, so a year whose terms fall differently is a
 * one-line change.
 */
export function semesterOf(d: Date): Semester {
  const month = Number(ammanDayOf(d).slice(5, 7));
  return month >= 9 || month === 1 ? 1 : 2;
}

/** `?semester=` from a query string: absent means the current semester, anything but 1 or 2 is null. */
export function parseSemesterParam(v: unknown, now: Date): Semester | null {
  if (v === undefined) return semesterOf(now);
  if (v === '1') return 1;
  if (v === '2') return 2;
  return null;
}

// ── Request bodies ───────────────────────────────────────────────────────────

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const asObject = (body: unknown): Record<string, unknown> | null =>
  body !== null && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;

/** `{ semester, level }`. `level: null` means "back to unrated" and must be explicit. */
export function parseRatingBody(body: unknown): Parsed<{ semester: Semester; level: SkillLevel | null }> {
  const o = asObject(body);
  if (!o) return { ok: false, error: 'Body must be an object' };
  if (!isSemester(o['semester'])) return { ok: false, error: 'semester must be 1 or 2' };
  if (!('level' in o)) return { ok: false, error: 'level is required (1 to 4, or null to clear)' };
  const level = o['level'];
  if (level === null) return { ok: true, value: { semester: o['semester'], level: null } };
  if (typeof level !== 'number' || !(SKILL_LEVELS as readonly number[]).includes(level)) {
    return { ok: false, error: 'level must be a whole number from 1 to 4, or null' };
  }
  return { ok: true, value: { semester: o['semester'], level: level as SkillLevel } };
}

/** `{ semester, note }`. Plain text, trimmed, at most REPORT_NOTE_MAX characters; empty clears it. */
export function parseNoteBody(body: unknown): Parsed<{ semester: Semester; note: string }> {
  const o = asObject(body);
  if (!o) return { ok: false, error: 'Body must be an object' };
  if (!isSemester(o['semester'])) return { ok: false, error: 'semester must be 1 or 2' };
  if (typeof o['note'] !== 'string') return { ok: false, error: 'note must be a string' };
  const note = o['note'].trim();
  if (note.length > REPORT_NOTE_MAX) return { ok: false, error: `note is at most ${REPORT_NOTE_MAX} characters` };
  return { ok: true, value: { semester: o['semester'], note } };
}

// ── What the report endpoint returns ─────────────────────────────────────────

/** The default level scale's four keys, spelled as `LevelKey` in `@workspace/db`. */
export type LevelName = 'beginner' | 'developing' | 'proficient' | 'advanced';

/**
 * Homework done on time, late or not at all, beside the teacher's own
 * responsibility rating (never setting it). Only a roster row with a student
 * account (a `self` link) can tick homework off, so for any other row
 * `trackable` is false and every count is zero: an item nobody is able to mark
 * done must never be called late or missing.
 */
export interface ResponsibilityHint {
  /** The row has a student account that can tick homework; false means the counts say nothing. */
  trackable: boolean;
  /** Homework already due in the semester. */
  due: number;
  onTime: number;
  late: number;
  missing: number;
}

export interface CompetencyBar {
  key: string;
  /** Null when insufficient: there is no honest percentage to show. */
  percent: number | null;
  questionCount: number;
  sufficient: boolean;
}

export interface ReportMarks {
  exams: Array<{ evaluationId: string; title: string; submittedAt: string; earned: number; total: number; percent: number }>;
  earned: number;
  total: number;
  /** Null when no marked paper falls in the semester. */
  percent: number | null;
  levelKey: LevelName | null;
  competencies: CompetencyBar[];
  /** Provisional papers in the semester that were held back from the sums. */
  heldBackProvisional: number;
}

export interface ReportObjective {
  objectiveId: string;
  titleAr: string;
  earned: number;
  total: number;
  percent: number;
  questionCount: number;
}

export interface ReportLesson {
  /** Null for the «دروس أخرى» group: objectives the catalog has no lesson for. */
  lessonId: string | null;
  titleAr: string;
  /** `level`: enough evidence; `insufficient`: fewer than 2 questions; `override`: the teacher let this student through. */
  state: 'level' | 'insufficient' | 'override';
  levelKey: LevelName | null;
  /** What the evidence says, kept even when the state is `override`. */
  computedLevelKey: LevelName | null;
  percent: number | null;
  questionCount: number;
  lastAt: string;
  objectives: ReportObjective[];
  supporting: { practiceAttempts: number; gameAttempts: number };
}

export interface StudentReport {
  student: { id: string; displayName: string };
  className: string;
  semester: Semester;
  marks: ReportMarks;
  understanding: { lessons: ReportLesson[] };
  skills: { ratings: Partial<Record<SkillKey, SkillLevel>>; responsibility: ResponsibilityHint };
  note: string;
}

export interface SkillGrid {
  semester: Semester;
  students: Array<{
    studentId: string;
    displayName: string;
    ratings: Partial<Record<SkillKey, SkillLevel>>;
    responsibility: ResponsibilityHint;
  }>;
}
