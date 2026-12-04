/**
 * The database side of the whole-student report: every read it needs, as small
 * queries returning the plain shapes lib/studentReport.ts computes from. Nothing
 * here decides anything — that is the pure module's job.
 *
 * Deliberately NOT shared with `GET /classes/:id/students/:studentId/record`
 * (routes/roster.ts): that route has no test, and changing it would be a risk
 * with no safety net. See the plan's «Decisions made while planning».
 */
import {
  attemptResults,
  attempts,
  classMemberships,
  db,
  evaluations,
  gameResults,
  homework,
  homeworkCompletions,
  homeworkSubmissions,
  levelBands,
  levelScales,
  masteryOverrides,
  mathPracticeResults,
  studentReportNotes,
  studentSkillRatings,
  students,
} from "@workspace/db";
import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { isSkillKey, type Semester, type SkillKey, type SkillLevel } from "@workspace/student-report";
import type { LevelBandInput, ObjectiveScore } from "../modules/assessment/scoring.ts";
import type { EvidenceRow, HomeworkRow } from "./studentReport.ts";

export interface ClassStudent {
  id: string;
  displayName: string;
}

/** A live roster member of this class, owned by this teacher. Undefined for every other case. */
export async function findClassStudent(
  classId: string,
  studentId: string,
  teacherId: string,
): Promise<ClassStudent | undefined> {
  const [row] = await db
    .select({ id: students.id, displayName: students.displayName })
    .from(students)
    .innerJoin(
      classMemberships,
      and(eq(classMemberships.studentId, students.id), eq(classMemberships.classGroupId, classId)),
    )
    .where(and(eq(students.id, studentId), eq(students.teacherId, teacherId), isNull(students.archivedAt)))
    .limit(1);
  return row;
}

export async function listClassStudents(classId: string, teacherId: string): Promise<ClassStudent[]> {
  return db
    .select({ id: students.id, displayName: students.displayName })
    .from(students)
    .innerJoin(
      classMemberships,
      and(eq(classMemberships.studentId, students.id), eq(classMemberships.classGroupId, classId)),
    )
    .where(and(eq(students.teacherId, teacherId), isNull(students.archivedAt)))
    .orderBy(asc(students.displayName));
}

/**
 * The student's marked sittings in this class. Archived exams stay in (they
 * still count as evidence, as in `/classes/:id/mastery`); drafts and unmarked
 * sittings are out. A sitting exists only when the student has an attempt, so
 * the exam-audience filter the record route applies cannot exclude any row.
 */
export async function loadEvidence(classId: string, studentId: string): Promise<EvidenceRow[]> {
  const rows = await db
    .select({
      evaluationId: evaluations.id,
      title: evaluations.title,
      titleAr: evaluations.titleAr,
      submittedAt: attempts.submittedAt,
      gradedAt: attempts.gradedAt,
      earned: attemptResults.earnedMarks,
      total: attemptResults.totalMarks,
      isProvisional: attemptResults.isProvisional,
      competencyScores: attemptResults.competencyScores,
      objectiveScores: attemptResults.objectiveScores,
    })
    .from(attempts)
    .innerJoin(evaluations, eq(evaluations.id, attempts.evaluationId))
    .innerJoin(attemptResults, eq(attemptResults.attemptId, attempts.id))
    .where(
      and(
        eq(attempts.studentId, studentId),
        eq(evaluations.classGroupId, classId),
        ne(evaluations.status, "draft"),
        inArray(attempts.status, ["graded", "needs_review"]),
      ),
    );
  return rows.map(r => ({
    evaluationId: r.evaluationId,
    title: r.titleAr || r.title,
    submittedAt: r.submittedAt,
    gradedAt: r.gradedAt,
    earned: Number(r.earned),
    total: Number(r.total),
    isProvisional: r.isProvisional,
    competencyScores: (r.competencyScores ?? {}) as EvidenceRow["competencyScores"],
    objectiveScores: (r.objectiveScores ?? []) as ObjectiveScore[],
  }));
}

/** Lessons this teacher let this student through (the mastery gate's override). */
export async function loadOverrides(studentId: string, teacherId: string): Promise<Set<string>> {
  const rows = await db
    .select({ lessonId: masteryOverrides.lessonId })
    .from(masteryOverrides)
    .where(and(eq(masteryOverrides.studentId, studentId), eq(masteryOverrides.teacherId, teacherId)));
  return new Set(rows.map(r => r.lessonId));
}

/** Practice and game attempts per lesson: shown beside a level, never part of it. */
export async function loadSupporting(
  studentId: string,
): Promise<Map<string, { practiceAttempts: number; gameAttempts: number }>> {
  const out = new Map<string, { practiceAttempts: number; gameAttempts: number }>();
  const entry = (lessonId: string) => {
    const e = out.get(lessonId) ?? { practiceAttempts: 0, gameAttempts: 0 };
    out.set(lessonId, e);
    return e;
  };
  const practice = await db
    .select({ lessonId: mathPracticeResults.lessonId, attempts: mathPracticeResults.attempts })
    .from(mathPracticeResults)
    .where(eq(mathPracticeResults.studentId, studentId));
  for (const p of practice) entry(p.lessonId).practiceAttempts += p.attempts;
  const games = await db
    .select({ lessonId: gameResults.lessonId, attempts: gameResults.attempts })
    .from(gameResults)
    .where(eq(gameResults.studentId, studentId));
  for (const g of games) entry(g.lessonId).gameAttempts += g.attempts;
  return out;
}

/**
 * Per student: this class's live homework with when each was done. A tick is
 * `homework_completions`; a project homework (`requires_submission`) counts as
 * done only when `homework_submissions.submitted_at` is set. Both are keyed by
 * roster row, which is what a class member is.
 *
 * Exactly ONE row per (student, homework item): `responsibilityHint` counts
 * rows, so a duplicate would count one homework twice. That holds by
 * construction — the rows are built by walking `work` (one entry per homework
 * id, its primary key) once per DISTINCT student id, and each looks its tick
 * and its project up in a map keyed `homework:student` (both tables are unique
 * on that pair). Never build them from a join of the completion tables.
 */
export async function loadHomeworkRows(
  classId: string,
  studentIds: readonly string[],
): Promise<Map<string, HomeworkRow[]>> {
  // Deduped: a caller passing one id twice must not get its rows pushed twice.
  const ids = [...new Set(studentIds)];
  const out = new Map<string, HomeworkRow[]>(ids.map(id => [id, []]));
  if (ids.length === 0) return out;
  const work = await db
    .select({ id: homework.id, dueAt: homework.dueAt, requiresSubmission: homework.requiresSubmission })
    .from(homework)
    .where(and(eq(homework.classGroupId, classId), isNull(homework.archivedAt)));
  if (work.length === 0) return out;
  const hwIds = work.map(w => w.id);
  const done = await db
    .select({ homeworkId: homeworkCompletions.homeworkId, studentId: homeworkCompletions.studentId, doneAt: homeworkCompletions.doneAt })
    .from(homeworkCompletions)
    .where(and(inArray(homeworkCompletions.homeworkId, hwIds), inArray(homeworkCompletions.studentId, ids)));
  const handedIn = await db
    .select({ homeworkId: homeworkSubmissions.homeworkId, studentId: homeworkSubmissions.studentId, submittedAt: homeworkSubmissions.submittedAt })
    .from(homeworkSubmissions)
    .where(and(inArray(homeworkSubmissions.homeworkId, hwIds), inArray(homeworkSubmissions.studentId, ids)));
  const tickAt = new Map(done.map(d => [`${d.homeworkId}:${d.studentId}`, d.doneAt]));
  const projectAt = new Map(handedIn.map(s => [`${s.homeworkId}:${s.studentId}`, s.submittedAt]));
  for (const studentId of ids) {
    const rows = out.get(studentId) as HomeworkRow[];
    for (const w of work) {
      const key = `${w.id}:${studentId}`;
      rows.push({ dueAt: w.dueAt, doneAt: (w.requiresSubmission ? projectAt.get(key) : tickAt.get(key)) ?? null });
    }
  }
  return out;
}

/** The default level scale's bands (empty when none is seeded: levels then read as absent, never wrong). */
export async function loadDefaultBands(): Promise<LevelBandInput[]> {
  const [scale] = await db
    .select({ id: levelScales.id })
    .from(levelScales)
    .where(and(eq(levelScales.scope, "system"), eq(levelScales.isDefault, true)))
    .limit(1);
  if (!scale) return [];
  const bands = await db.select().from(levelBands).where(eq(levelBands.scaleId, scale.id));
  return bands.map(b => ({ key: b.key, minPercent: Number(b.minPercent), maxPercent: Number(b.maxPercent) }));
}

export type Ratings = Partial<Record<SkillKey, SkillLevel>>;

/** A teacher's ratings for a semester, by student. An unrated skill is simply absent. */
export async function loadRatings(
  classId: string,
  semester: Semester,
  studentIds: readonly string[],
): Promise<Map<string, Ratings>> {
  const out = new Map<string, Ratings>(studentIds.map(id => [id, {}]));
  if (studentIds.length === 0) return out;
  const rows = await db
    .select({ studentId: studentSkillRatings.studentId, skill: studentSkillRatings.skill, level: studentSkillRatings.level })
    .from(studentSkillRatings)
    .where(
      and(
        eq(studentSkillRatings.classGroupId, classId),
        eq(studentSkillRatings.semester, semester),
        inArray(studentSkillRatings.studentId, [...studentIds]),
      ),
    );
  for (const r of rows) {
    // A row naming a skill this code no longer knows is left out, never shown as something else.
    if (isSkillKey(r.skill) && (r.level === 1 || r.level === 2 || r.level === 3 || r.level === 4)) {
      (out.get(r.studentId) as Ratings)[r.skill] = r.level;
    }
  }
  return out;
}

export async function loadNote(classId: string, studentId: string, semester: Semester): Promise<string> {
  const [row] = await db
    .select({ note: studentReportNotes.note })
    .from(studentReportNotes)
    .where(
      and(
        eq(studentReportNotes.classGroupId, classId),
        eq(studentReportNotes.studentId, studentId),
        eq(studentReportNotes.semester, semester),
      ),
    )
    .limit(1);
  return row?.note ?? "";
}

/** Rate one skill, or return it to unrated (`level: null` deletes the row). Idempotent. */
export async function saveRating(
  classId: string,
  studentId: string,
  semester: Semester,
  skill: SkillKey,
  level: SkillLevel | null,
  teacherId: string,
): Promise<void> {
  if (level === null) {
    await db
      .delete(studentSkillRatings)
      .where(
        and(
          eq(studentSkillRatings.classGroupId, classId),
          eq(studentSkillRatings.studentId, studentId),
          eq(studentSkillRatings.semester, semester),
          eq(studentSkillRatings.skill, skill),
        ),
      );
    return;
  }
  await db
    .insert(studentSkillRatings)
    .values({ studentId, classGroupId: classId, semester, skill, level, ratedBy: teacherId })
    .onConflictDoUpdate({
      target: [
        studentSkillRatings.studentId,
        studentSkillRatings.classGroupId,
        studentSkillRatings.semester,
        studentSkillRatings.skill,
      ],
      set: { level, ratedBy: teacherId, updatedAt: sql`now()` },
    });
}

/** The semester's note; an empty note deletes it. */
export async function saveNote(
  classId: string,
  studentId: string,
  semester: Semester,
  note: string,
  teacherId: string,
): Promise<void> {
  if (note === "") {
    await db
      .delete(studentReportNotes)
      .where(
        and(
          eq(studentReportNotes.classGroupId, classId),
          eq(studentReportNotes.studentId, studentId),
          eq(studentReportNotes.semester, semester),
        ),
      );
    return;
  }
  await db
    .insert(studentReportNotes)
    .values({ studentId, classGroupId: classId, semester, note, updatedBy: teacherId })
    .onConflictDoUpdate({
      target: [studentReportNotes.studentId, studentReportNotes.classGroupId, studentReportNotes.semester],
      set: { note, updatedBy: teacherId, updatedAt: sql`now()` },
    });
}
