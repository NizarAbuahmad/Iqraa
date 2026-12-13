/**
 * The one query behind «هدف الصف»: for a class and a week, how many on-time ticks were possible and made.
 * The connection is an argument: the teacher's route passes `db`, the student's (routes/studentClassGoals.ts,
 * which is pinned in the list of files that use the owner connection) passes that owner connection, because a
 * student's identity cannot read the other students' completions and under row-level security the count would
 * quietly come back short. (Do not write that connection's name in a comment here: the pin test greps for it.)
 *
 * Counted students are the class's live members with a `self` link (`hasSelfLink`, the same predicate as
 * `classSizes`); a child with no account cannot tick, so is never counted as missing. A completion counts when
 * `done_at <= due_at`.
 *
 * `done` can never pass `possible`: a completion is unique per (homework, student), a membership per (class,
 * student), and `hasSelfLink` is an `exists`, so a child with two linked accounts is neither counted nor ticked
 * twice. The tick of a child outside the counted set (no account, left the class, archived) is not counted.
 */
import { classMemberships, db, homework, homeworkCompletions, students } from "@workspace/db";
import { and, count, countDistinct, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { hasSelfLink } from "./homeworkSubmission.ts";
import { weekBounds, type WeekCounts } from "../modules/homework/classGoal.ts";

/** Only `select` is used, so the app connection and the owner connection (a different pool type) both fit. */
export type Executor = Pick<typeof db, "select">;

export interface ClassWeek extends WeekCounts {
  /** The counted students, kept for the privacy floor; never sent to a student. */
  trackable: number;
}

export async function weekCounts(exec: Executor, classId: string, weekStart: string): Promise<ClassWeek> {
  const { from, to } = weekBounds(weekStart);
  const [due, [size]] = await Promise.all([
    exec
      .select({ id: homework.id })
      .from(homework)
      .where(and(eq(homework.classGroupId, classId), isNull(homework.archivedAt), gte(homework.dueAt, from), lte(homework.dueAt, to))),
    exec
      .select({ n: countDistinct(students.id) })
      .from(classMemberships)
      .innerJoin(students, eq(students.id, classMemberships.studentId))
      .where(and(eq(classMemberships.classGroupId, classId), isNull(students.archivedAt), hasSelfLink(students.id))),
  ]);
  const trackable = Number(size?.n ?? 0);
  const ids = due.map(h => h.id);
  if (ids.length === 0 || trackable === 0) return { weekStart, done: 0, possible: 0, trackable };

  const [row] = await exec
    .select({ n: count() })
    .from(homeworkCompletions)
    .innerJoin(homework, eq(homework.id, homeworkCompletions.homeworkId))
    .innerJoin(
      classMemberships,
      and(eq(classMemberships.classGroupId, homework.classGroupId), eq(classMemberships.studentId, homeworkCompletions.studentId)),
    )
    .innerJoin(students, eq(students.id, homeworkCompletions.studentId))
    .where(
      and(
        inArray(homeworkCompletions.homeworkId, ids),
        isNull(students.archivedAt),
        hasSelfLink(students.id),
        lte(homeworkCompletions.doneAt, homework.dueAt),
      ),
    );
  return { weekStart, done: Number(row?.n ?? 0), possible: ids.length * trackable, trackable };
}
