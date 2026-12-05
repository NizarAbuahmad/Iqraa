/**
 * The whole-student report, computed. Pure on purpose: the route only fetches
 * rows (lib/studentReportData.ts), so every rule below can be tested without a
 * database. See docs/superpowers/specs/2026-12-04-student-report-design.md.
 *
 * Three lenses, never merged: marks (by semester), understanding (per lesson,
 * from the LATEST evidence — not by semester), and the responsibility hint
 * that sits beside a teacher's own rating and never sets it.
 */
import {
  semesterOf,
  type ReportLesson,
  type ReportMarks,
  type ReportObjective,
  type ResponsibilityHint,
  type Semester,
} from "@workspace/student-report";
import { COMPETENCY_KEYS } from "../modules/assessment/competency.ts";
import {
  MIN_QUESTIONS_PER_COMPETENCY,
  MIN_SHARE_OF_TOTAL_MARKS,
  resolveLevel,
  type LevelBandInput,
  type ObjectiveScore,
} from "../modules/assessment/scoring.ts";

/** One marked sitting, reduced to what the report needs. Numbers, not numeric strings. */
export interface EvidenceRow {
  evaluationId: string;
  title: string;
  submittedAt: Date | null;
  gradedAt: Date | null;
  earned: number;
  total: number;
  isProvisional: boolean;
  competencyScores: Record<string, { earned: number; total: number; questionCount: number } | undefined>;
  objectiveScores: ObjectiveScore[];
}

export interface LessonInfo {
  titleAr: string;
  lessonId: string | null;
  lessonTitleAr: string;
}

export interface HomeworkRow {
  dueAt: Date;
  /** When the student ticked it (or handed the project in); null when they have not. */
  doneAt: Date | null;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** When a sitting happened. A row with neither timestamp cannot be placed in time. */
export const evidenceAt = (r: EvidenceRow): Date | null => r.submittedAt ?? r.gradedAt;

/**
 * Oldest first; equal instants break on the evaluation id (code points, not
 * locale), so two papers stamped alike resolve the same way whatever order the
 * database returned them in.
 */
const byEvidenceAt = (a: EvidenceRow, b: EvidenceRow): number =>
  (evidenceAt(a) as Date).getTime() - (evidenceAt(b) as Date).getTime() ||
  (a.evaluationId < b.evaluationId ? -1 : a.evaluationId > b.evaluationId ? 1 : 0);

const OTHER_LESSONS_AR = "دروس أخرى";
const OTHER_KEY = "__other__";

// ── Lens 1: marks, by semester ───────────────────────────────────────────────

export function marksForSemester(
  rows: readonly EvidenceRow[],
  semester: Semester,
  bands: readonly LevelBandInput[],
): ReportMarks {
  const inTerm = rows.filter(r => {
    const at = evidenceAt(r);
    return at !== null && semesterOf(at) === semester;
  });
  const counted = inTerm.filter(r => !r.isProvisional);

  const earned = round2(counted.reduce((s, r) => s + r.earned, 0));
  const total = round2(counted.reduce((s, r) => s + r.total, 0));
  const percent = total > 0 ? round2((earned / total) * 100) : null;

  const competencies = COMPETENCY_KEYS.map(key => {
    let e = 0;
    let t = 0;
    let q = 0;
    for (const r of counted) {
      const c = r.competencyScores[key];
      if (c) {
        e += c.earned;
        t += c.total;
        q += c.questionCount;
      }
    }
    // The same rule the results screen uses: two questions and a tenth of the marks.
    const sufficient = q >= MIN_QUESTIONS_PER_COMPETENCY && total > 0 && t >= MIN_SHARE_OF_TOTAL_MARKS * total;
    return { key, percent: sufficient && t > 0 ? round2((e / t) * 100) : null, questionCount: q, sufficient };
  });

  return {
    exams: [...counted]
      .sort((a, b) => byEvidenceAt(b, a)) // newest first
      .map(r => ({ r, at: evidenceAt(r) as Date }))
      .map(({ r, at }) => ({
        evaluationId: r.evaluationId,
        title: r.title,
        submittedAt: at.toISOString(),
        earned: round2(r.earned),
        total: round2(r.total),
        percent: r.total > 0 ? round2((r.earned / r.total) * 100) : 0,
      })),
    earned,
    total,
    percent,
    levelKey: percent === null ? null : resolveLevel(percent, bands),
    competencies,
    heldBackProvisional: inTerm.length - counted.length,
  };
}

// ── Lens 2: understanding, per lesson, latest evidence ───────────────────────

interface LessonGroup {
  at: Date;
  lessonId: string | null;
  titleAr: string;
  earned: number;
  total: number;
  questionCount: number;
  objectives: ReportObjective[];
}

export function understandingForLessons(
  rows: readonly EvidenceRow[],
  describe: (objectiveId: string) => LessonInfo | null,
  overrides: ReadonlySet<string>,
  bands: readonly LevelBandInput[],
  supporting: ReadonlyMap<string, { practiceAttempts: number; gameAttempts: number }>,
): ReportLesson[] {
  // Oldest first, so a later paper overwrites an earlier one lesson by lesson.
  const usable = rows.filter(r => !r.isProvisional && evidenceAt(r) !== null).sort(byEvidenceAt);

  const latest = new Map<string, LessonGroup>();
  // «دروس أخرى» is not one lesson, so no paper replaces it wholesale: each
  // uncatalogued objective keeps its own latest score, and the group is rebuilt
  // from all of them (an older paper's objective is never dropped).
  const otherLatest = new Map<string, { at: Date; objective: ReportObjective }>();
  for (const r of usable) {
    const at = evidenceAt(r) as Date;
    const groups = new Map<string, LessonGroup>();
    for (const o of r.objectiveScores) {
      const info = describe(o.objectiveId);
      const lessonId = info?.lessonId ?? null;
      const key = lessonId ?? OTHER_KEY;
      const g = groups.get(key) ?? {
        at,
        lessonId,
        titleAr: lessonId !== null && info ? info.lessonTitleAr || info.titleAr : OTHER_LESSONS_AR,
        earned: 0,
        total: 0,
        questionCount: 0,
        objectives: [],
      };
      g.earned += o.earned;
      g.total += o.total;
      g.questionCount += o.questionCount;
      g.objectives.push({
        objectiveId: o.objectiveId,
        titleAr: info?.titleAr ?? "",
        earned: o.earned,
        total: o.total,
        percent: o.percent,
        questionCount: o.questionCount,
      });
      groups.set(key, g);
    }
    for (const [key, g] of groups) {
      if (key === OTHER_KEY) for (const o of g.objectives) otherLatest.set(o.objectiveId, { at, objective: o });
      else latest.set(key, g);
    }
  }
  if (otherLatest.size > 0) {
    const entries = [...otherLatest.values()];
    latest.set(OTHER_KEY, {
      at: entries.reduce((m, e) => (e.at.getTime() > m.getTime() ? e.at : m), entries[0].at),
      lessonId: null,
      titleAr: OTHER_LESSONS_AR,
      earned: entries.reduce((s, e) => s + e.objective.earned, 0),
      total: entries.reduce((s, e) => s + e.objective.total, 0),
      questionCount: entries.reduce((s, e) => s + e.objective.questionCount, 0),
      objectives: entries.map(e => e.objective),
    });
  }

  return [...latest.values()]
    .map((g): ReportLesson => {
      const percent = g.total > 0 ? round2((g.earned / g.total) * 100) : null;
      const computed =
        percent !== null && g.questionCount >= MIN_QUESTIONS_PER_COMPETENCY ? resolveLevel(percent, bands) : null;
      const overridden = g.lessonId !== null && overrides.has(g.lessonId);
      const state: ReportLesson["state"] = overridden ? "override" : computed !== null ? "level" : "insufficient";
      return {
        lessonId: g.lessonId,
        titleAr: g.titleAr,
        state,
        levelKey: state === "level" ? computed : null,
        computedLevelKey: computed,
        percent,
        questionCount: g.questionCount,
        lastAt: g.at.toISOString(),
        objectives: g.objectives,
        supporting: (g.lessonId !== null ? supporting.get(g.lessonId) : undefined) ?? { practiceAttempts: 0, gameAttempts: 0 },
      };
    })
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt) || a.titleAr.localeCompare(b.titleAr));
}

// ── The responsibility hint (beside a teacher's rating, never setting it) ────

/**
 * `trackable`: the roster row has a student account (a `self` link). Only such
 * an account can tick homework off (lib/homeworkDone.ts), so without one every
 * count is zero — an item nobody is able to mark done is never late or missing.
 */
export function responsibilityHint(
  rows: readonly HomeworkRow[],
  semester: Semester,
  now: Date,
  trackable: boolean,
): ResponsibilityHint {
  if (!trackable) return { trackable: false, due: 0, onTime: 0, late: 0, missing: 0 };
  let due = 0;
  let onTime = 0;
  let late = 0;
  for (const r of rows) {
    if (r.dueAt.getTime() > now.getTime()) continue; // not due yet
    if (semesterOf(r.dueAt) !== semester) continue;
    due += 1;
    if (r.doneAt === null) continue;
    if (r.doneAt.getTime() <= r.dueAt.getTime()) onTime += 1;
    else late += 1;
  }
  return { trackable: true, due, onTime, late, missing: due - onTime - late };
}
