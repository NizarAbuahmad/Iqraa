/**
 * Roster — classes and students.
 *
 * Students have no accounts (see lib/db/src/schema/students.ts), so every row
 * here is owned by the teacher who created it and every query is scoped to
 * `req.user.id`. There is no sharing between teachers yet; when a school layer
 * arrives, the ownership check is the thing that has to change.
 *
 * Students are personal data about minors. Names are never logged, and the
 * error paths deliberately say "not found" rather than distinguishing "exists
 * but belongs to another teacher" — the latter leaks the roster of a colleague.
 *
 * An archived class is "not found" on every per-id route too, via
 * `findLiveClass` (lib/classOwnership.ts). Archiving is this module's delete,
 * and for a while only the list honoured it — see that helper for the bug.
 */
import { Router } from "express";
import { db, systemDb } from "@workspace/db";
import {
  attemptResults,
  attempts,
  chatParticipants,
  chatThreads,
  classGroups,
  classMemberships,
  classResources,
  evaluationAssignments,
  evaluations,
  homework,
  libraryResources,
  parentContacts,
  rosterLinkRequests,
  rosterLinks,
  students,
  chatMessageReads,
  refreshTokens,
  users,
  type ParentContactChannel,
} from "@workspace/db";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { getObjectiveById } from "@workspace/curriculum";
import { studentRecord } from "../modules/assessment/studentRecord.ts";
import { aggregateClass, finishedAttempts } from "../modules/assessment/classInsights.ts";
import { supportGroups } from "../modules/assessment/supportGroups.ts";
import type { ObjectiveScore } from "../modules/assessment/scoring.ts";
import {
  authMiddleware,
  requireRole,
  TEACHER_ROLES,
  type AuthenticatedRequest,
} from "../middlewares/auth.js";
import { logger } from "../lib/logger";
import { isSchemaMissing } from "../lib/schemaMissing.js";
import { generateShareCode } from "../modules/assessment/studentView.ts";
import { generateLoginCode, hashLoginCode } from "../lib/loginCode.ts";
import { canReissueLoginCode, reissueRefusal, type ReissueRefusal } from "../lib/loginCodeReissue.ts";
import { isCodeLive } from "../lib/claimDecision.ts";
import { letterReadState } from "../lib/parentContactRead.ts";
import { requireRosterConsent } from "../lib/rosterConsent.js";
import { studentAccountsEnabled } from "../lib/features.js";
import {
  archiveClassThread,
  renameClassGroupThread,
  resyncClassGroupThreadIfExists,
  syncClassThreadsForStudent,
  pruneTeacherChatsAfterUnlink,
} from "../lib/classThread.js";
import { findLiveClass } from "../lib/classOwnership.js";
import { purgeSubmissions } from "../lib/homeworkSubmission.ts";
import { examVisibleTo } from "../modules/assessment/audience.ts";
import { assignedStudentsByEvaluation } from "../lib/evaluationAudience.ts";
import { publicUrl } from "../lib/r2.js";
import { libraryItemSnapshot } from "../lib/librarySnapshot.ts";
import {
  isUuid,
  parseClassResourceInput,
  presentClassResource,
  uploadedLibraryIds,
} from "../lib/classResource.js";
import { labClassResourceSnapshot, parseLabClassResourceInput } from "../lib/labClassResource.js";
import { subjectColumns, withSubjectIds } from "../lib/classSubjects.js";
import { nameKey, nameTakenBy, renamedAccountNames } from "../lib/rosterRename.ts";
import { checkNameAr, MAX_NAME_AR_LENGTH } from "../lib/studentNameAr.ts";
import { objectiveTitles } from "../lib/objectiveTitles.ts";

const router = Router();

// Scoped to this router's own paths. A bare `router.use(authMiddleware)` here
// matches every path, and because this router is mounted at the root of /api it
// then answered 401 for routers mounted after it — chat, generate and the math
// verifier were all guarded by accident of ordering rather than by intent.
// requireRole closes the gap where any authenticated user, not just a
// teacher, could read or edit a roster.
router.use(["/classes", "/students"], authMiddleware, requireRole(...TEACHER_ROLES));
// Entering a child's name is the earliest consent surface in the product and
// the only one live in a teacher-only v1. Scoped to the same two paths, so a
// roster route added later is gated without anyone remembering to gate it;
// reads pass through untouched (see lib/rosterConsent.ts for why).
router.use(["/classes", "/students"], requireRosterConsent);

const MAX_BULK_STUDENTS = 200;

function trimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Single exit for every roster failure: 503 + a code when the schema is absent. */
function failRoster(
  res: Parameters<Parameters<typeof router.get>[1]>[1],
  err: unknown,
  action: string,
  message: string,
): void {
  if (isSchemaMissing(err)) {
    logger.error(
      { err },
      `${action} failed — roster tables are missing from this database. ` +
        "Run `pnpm --filter @workspace/db run push` against DATABASE_URL.",
    );
    res.status(503).json({
      code: "roster_storage_unavailable",
      error: "Roster storage is not set up on this server yet.",
    });
    return;
  }
  logger.error({ err }, `${action} failed`);
  res.status(500).json({ error: message });
}

// ─── Classes ─────────────────────────────────────────────────────────────────

router.get("/classes", async (req: AuthenticatedRequest, res) => {
  try {
    // Left-joined aggregate rather than a correlated subquery: the archived
    // filter has to sit in the JOIN condition, not the WHERE, or classes with
    // no students disappear from the list instead of showing zero.
    const rows = await db
      .select({
        id: classGroups.id,
        name: classGroups.name,
        nameAr: classGroups.nameAr,
        gradeId: classGroups.gradeId,
        subjectId: classGroups.subjectId,
        subjectIds: classGroups.subjectIds,
        academicYear: classGroups.academicYear,
        createdAt: classGroups.createdAt,
        studentCount: count(students.id),
      })
      .from(classGroups)
      .leftJoin(classMemberships, eq(classMemberships.classGroupId, classGroups.id))
      .leftJoin(
        students,
        and(eq(students.id, classMemberships.studentId), isNull(students.archivedAt)),
      )
      .where(and(eq(classGroups.teacherId, req.user!.id), isNull(classGroups.archivedAt)))
      .groupBy(classGroups.id)
      .orderBy(asc(classGroups.createdAt));

    res.json({ classes: rows.map(withSubjectIds) });
  } catch (err) {
    failRoster(res, err, "list classes", "Failed to load classes");
  }
});

router.post("/classes", async (req: AuthenticatedRequest, res) => {
  try {
    const name = trimmed(req.body?.name);
    if (!name) {
      res.status(400).json({ error: "name is required" });
      return;
    }

    const [row] = await db
      .insert(classGroups)
      .values({
        teacherId: req.user!.id,
        name,
        nameAr: trimmed(req.body?.nameAr),
        gradeId: trimmed(req.body?.gradeId),
        ...(subjectColumns(req.body) ?? { subjectId: "", subjectIds: [] }),
        academicYear: trimmed(req.body?.academicYear),
      })
      .returning();

    res.status(201).json({ class: { ...withSubjectIds(row!), studentCount: 0 } });
  } catch (err) {
    failRoster(res, err, "create class", "Failed to create class");
  }
});

/**
 * How many class-code picks wait for this teacher, per live class — the bell's
 * «طلبات الانضمام» row (components/ui/NotificationBell.tsx), so a teacher on the
 * web, who gets no push, still hears of them. The same rows `/classes/:id/link-requests`
 * lists, counted: a name already held by a student account is left out there and here.
 * `total` counts requests, not class rows — a child in two of the teacher's
 * classes is one request shown under both. Declared before `/classes/:id`,
 * which would otherwise take `link-requests` for a class id.
 */
router.get("/classes/link-requests", async (req: AuthenticatedRequest, res) => {
  try {
    const teacherId = req.user!.id;
    const rows = await db
      .select({
        requestId: rosterLinkRequests.id,
        studentId: rosterLinkRequests.studentId,
        classId: classGroups.id,
        name: classGroups.name,
        nameAr: classGroups.nameAr,
      })
      .from(rosterLinkRequests)
      .innerJoin(students, eq(students.id, rosterLinkRequests.studentId))
      .innerJoin(classMemberships, eq(classMemberships.studentId, students.id))
      .innerJoin(
        classGroups,
        and(
          eq(classGroups.id, classMemberships.classGroupId),
          eq(classGroups.teacherId, teacherId),
          isNull(classGroups.archivedAt),
        ),
      )
      .innerJoin(users, eq(users.id, rosterLinkRequests.userId))
      .where(and(eq(students.teacherId, teacherId), isNull(students.archivedAt), eq(users.role, "student")));

    const taken = rows.length === 0
      ? []
      : await db
          .select({ studentId: rosterLinks.studentId })
          .from(rosterLinks)
          .where(and(inArray(rosterLinks.studentId, [...new Set(rows.map(r => r.studentId))]), eq(rosterLinks.relation, "self")));
    const takenIds = new Set(taken.map(t => t.studentId));
    const open = rows.filter(r => !takenIds.has(r.studentId));

    const byClass = new Map<string, { classId: string; name: string; nameAr: string; count: number }>();
    for (const r of open) {
      const entry = byClass.get(r.classId) ?? { classId: r.classId, name: r.name, nameAr: r.nameAr, count: 0 };
      entry.count += 1;
      byClass.set(r.classId, entry);
    }
    res.json({
      total: new Set(open.map(r => r.requestId)).size,
      classes: [...byClass.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    });
  } catch (err) {
    failRoster(res, err, "count link requests", "Failed to load join requests");
  }
});

router.get("/classes/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const group = await findLiveClass(classId, req.user!.id);
    if (!group) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    const roster = await db
      .select({
        id: students.id,
        displayName: students.displayName,
        displayNameAr: students.displayNameAr,
        externalRef: students.externalRef,
        gradeId: students.gradeId,
        teacherNote: students.teacherNote,
        gender: students.gender,
        createdAt: students.createdAt,
      })
      .from(classMemberships)
      .innerJoin(students, eq(students.id, classMemberships.studentId))
      .where(and(eq(classMemberships.classGroupId, classId), isNull(students.archivedAt)))
      .orderBy(asc(students.displayName));

    // Who holds each name, not just whether anyone does. Read in one query for
    // the whole roster rather than one per row, and with the same
    // students → roster_links → users join the contacts picker uses
    // (routes/messaging.ts), so the teacher's own scoped connection can read
    // the linked accounts' names without systemDb.
    const linkRows =
      roster.length === 0
        ? []
        : await db
            .select({
              studentId: students.id,
              userId: users.id,
              relation: rosterLinks.relation,
              firstName: users.firstName,
              lastName: users.lastName,
              linkedAt: rosterLinks.createdAt,
            })
            .from(students)
            .innerJoin(rosterLinks, eq(rosterLinks.studentId, students.id))
            .innerJoin(users, eq(users.id, rosterLinks.userId))
            .where(
              and(
                eq(students.teacherId, req.user!.id),
                inArray(students.id, roster.map(s => s.id)),
              ),
            )
            .orderBy(asc(rosterLinks.createdAt));

    const linksByStudent = new Map<string, Omit<(typeof linkRows)[number], "studentId">[]>();
    for (const { studentId, ...link } of linkRows) {
      const list = linksByStudent.get(studentId) ?? [];
      list.push(link);
      linksByStudent.set(studentId, list);
    }

    res.json({
      class: withSubjectIds(group),
      students: roster.map(s => {
        const links = linksByStudent.get(s.id) ?? [];
        return { ...s, links, linked: links.length > 0 };
      }),
    });
  } catch (err) {
    failRoster(res, err, "get class", "Failed to load class");
  }
});

/**
 * What this class has been weak on all term — not just in one exam.
 *
 * `/evaluations/:id/insights` answers "what did they miss on Tuesday's paper".
 * That is one datapoint, and one datapoint is a grade book. The question a
 * teacher can actually act on is which objectives keep coming back: "weak on
 * quadratics across four checks since September" is a lesson plan, "weak on
 * quadratics on Tuesday" is a bad afternoon.
 *
 * Nothing new is stored. Every attempt already writes `objectiveScores`, so
 * this is the same aggregation `aggregateClass` does within one evaluation,
 * applied one level up again across all of them — marks-weighted, for the
 * reason spelled out in classInsights.ts: averaging percentages would rank the
 * class's real problem below a rounding error.
 *
 * Aggregated on read rather than kept in a rollup table. A class is on the
 * order of five evaluations by thirty students; a table to avoid summing 150
 * rows would be a cache to maintain and a second place for the truth to live.
 *
 * `evaluationCount` travels with the result because the weight of evidence
 * changes what the number means, and a teacher reading "48%" deserves to know
 * whether it rests on one check or six.
 */
router.get("/classes/:id/mastery", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    if (!(await findLiveClass(classId, req.user!.id))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    const rows = await db
      .select({
        objectiveScores: attemptResults.objectiveScores,
        isProvisional: attemptResults.isProvisional,
        studentId: attempts.studentId,
        evaluationId: attempts.evaluationId,
        displayName: students.displayName,
      })
      .from(attemptResults)
      .innerJoin(attempts, eq(attempts.id, attemptResults.attemptId))
      .innerJoin(evaluations, eq(evaluations.id, attempts.evaluationId))
      .innerJoin(students, eq(students.id, attempts.studentId))
      .where(and(eq(evaluations.classGroupId, classId), isNull(students.archivedAt)));

    // Same rule as the per-evaluation insights: an attempt nobody has marked
    // carries an empty breakdown, and letting those in would drag the term
    // average toward zero as the roster grows — "the class is at 31%" would
    // quietly mean "you have not finished marking".
    // A provisional paper is scored over its machine-marked questions only,
    // so it is held back too, as `finishedAttempts` does for the insights.
    const marked = finishedAttempts(rows)
      .map(r => ({ ...r, objectiveScores: (r.objectiveScores as ObjectiveScore[]) ?? [] }))
      .filter(r => r.objectiveScores.length > 0);

    const classRollup = aggregateClass(marked);

    const byStudent = new Map<string, { displayName: string; scores: ObjectiveScore[][] }>();
    for (const row of marked) {
      const entry = byStudent.get(row.studentId) ?? { displayName: row.displayName, scores: [] };
      entry.scores.push(row.objectiveScores);
      byStudent.set(row.studentId, entry);
    }

    // Curriculum objectives and readiness checks' `prior:` concepts alike.
    const byId = objectiveTitles(classRollup.objectiveScores.map(o => o.objectiveId));
    const titled = <T extends ObjectiveScore>(o: T) => ({
      ...o,
      title: byId.get(o.objectiveId)?.title ?? "",
      titleAr: byId.get(o.objectiveId)?.titleAr ?? "",
    });

    res.json({
      evaluationCount: new Set(marked.map(r => r.evaluationId)).size,
      studentCount: byStudent.size,
      mastery: { ...classRollup, objectiveScores: classRollup.objectiveScores.map(titled) },
      students: [...byStudent.entries()]
        .map(([studentId, { displayName, scores }]) => {
          const rollup = aggregateClass(scores.map(objectiveScores => ({ objectiveScores })));
          return {
            studentId,
            displayName,
            attemptCount: scores.length,
            percent: rollup.percent,
            // Projected down to the base ObjectiveScore fields on purpose:
            // `studentsBelowGap` and `studentCount` only mean something when the
            // rows being summed are different students. Here they are the same
            // student across weeks, so carrying them would be a number that
            // reads like a class statistic and is not one.
            objectiveScores: rollup.objectiveScores.map(
              ({ studentsBelowGap: _b, studentCount: _c, ...base }) => titled(base),
            ),
          };
        })
        .sort((a, b) => a.percent - b.percent),
    });
  } catch (err) {
    failRoster(res, err, "class mastery", "Failed to load class mastery");
  }
});

/**
 * One student's record in this class — the per-student view STATUS.md listed as
 * "deliberately not built". Scoped to this class's evaluations, so a subject's
 * objectives stay together. Every refusal is 404, for the reason the rest of
 * this router gives: "exists but not yours" must not be distinguishable.
 */
router.get("/classes/:id/students/:studentId/record", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const studentId = req.params["studentId"] as string;
    const teacherId = req.user!.id;
    if (!isUuid(classId) || !isUuid(studentId)) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    const group = await findLiveClass(classId, teacherId);
    if (!group) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    const [student] = await db
      .select({
        id: students.id,
        displayName: students.displayName,
        teacherNote: students.teacherNote,
        gender: students.gender,
      })
      .from(students)
      .innerJoin(
        classMemberships,
        and(eq(classMemberships.studentId, students.id), eq(classMemberships.classGroupId, classId)),
      )
      .where(and(eq(students.id, studentId), eq(students.teacherId, teacherId), isNull(students.archivedAt)))
      .limit(1);
    if (!student) {
      res.status(404).json({ error: "Student not found" });
      return;
    }

    const rows = await db
      .select({
        evaluationId: evaluations.id,
        title: evaluations.title,
        titleAr: evaluations.titleAr,
        createdAt: evaluations.createdAt,
        archivedAt: evaluations.archivedAt,
        attemptId: attempts.id,
        attemptStatus: attempts.status,
        teacherComment: attempts.teacherComment,
        submittedAt: attempts.submittedAt,
        earned: attemptResults.earnedMarks,
        total: attemptResults.totalMarks,
        percent: attemptResults.percent,
        isProvisional: attemptResults.isProvisional,
        objectiveScores: attemptResults.objectiveScores,
      })
      .from(evaluations)
      .leftJoin(attempts, and(eq(attempts.evaluationId, evaluations.id), eq(attempts.studentId, studentId)))
      .leftJoin(attemptResults, eq(attemptResults.attemptId, attempts.id))
      .where(
        and(
          eq(evaluations.classGroupId, classId),
          // Archived rows are kept on purpose: they still count in the
          // objectives, as in /classes/:id/mastery (studentRecord() hides them
          // from the exam list).
          ne(evaluations.status, "draft"),
        ),
      );

    // Another group's check is not this student's paper: leave it out rather
    // than listing it as «لم يقدّمه». One they hold an attempt on stays.
    const assignedByExam = await assignedStudentsByEvaluation([...new Set(rows.map(r => r.evaluationId))]);
    const ownRows = rows.filter(r => examVisibleTo(assignedByExam.get(r.evaluationId), [studentId], r.attemptId !== null));

    const [guardian] = await db
      .select({ id: rosterLinks.id })
      .from(rosterLinks)
      .where(and(eq(rosterLinks.studentId, studentId), eq(rosterLinks.relation, "guardian")))
      .limit(1);

    const [lastContact] = await db
      .select({ kind: parentContacts.kind, channel: parentContacts.channel, at: parentContacts.createdAt })
      .from(parentContacts)
      .where(and(eq(parentContacts.studentId, studentId), eq(parentContacts.teacherId, teacherId)))
      .orderBy(desc(parentContacts.createdAt))
      .limit(1);

    const record = studentRecord(ownRows.map(({ archivedAt, ...r }) => ({ ...r, archived: archivedAt !== null })), objectiveId => {
      const o = getObjectiveById(objectiveId);
      return o
        ? { titleAr: o.descriptionAr || o.description, lessonId: o.lessonId, lessonTitleAr: o.lessonTitleAr || o.lessonTitle }
        : null;
    });

    res.json({
      student,
      className: group.nameAr || group.name,
      ...record,
      parent: {
        linked: Boolean(guardian),
        lastContact: lastContact
          ? { kind: lastContact.kind, channel: lastContact.channel, at: lastContact.at.toISOString() }
          : null,
      },
    });
  } catch (err) {
    failRoster(res, err, "student record", "Failed to load student record");
  }
});

/**
 * Support groups (مجموعات الدعم): per objective, the class members under the
 * line and the group's latest re-check. Same access as the record.
 */
router.get("/classes/:id/support-groups", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const teacherId = req.user!.id;
    if (!isUuid(classId)) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    const group = await findLiveClass(classId, teacherId);
    if (!group) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    const members = await db
      .select({ studentId: students.id, displayName: students.displayName })
      .from(classMemberships)
      .innerJoin(students, eq(students.id, classMemberships.studentId))
      .where(and(eq(classMemberships.classGroupId, classId), eq(students.teacherId, teacherId), isNull(students.archivedAt)));

    const papers = await db
      .select({ studentId: attempts.studentId, objectiveScores: attemptResults.objectiveScores })
      .from(attemptResults)
      .innerJoin(attempts, eq(attempts.id, attemptResults.attemptId))
      .innerJoin(evaluations, eq(evaluations.id, attempts.evaluationId))
      .where(and(eq(evaluations.classGroupId, classId), ne(evaluations.status, "draft")));

    const assignmentRows = await db
      .select({
        evaluationId: evaluations.id,
        title: evaluations.title,
        titleAr: evaluations.titleAr,
        status: evaluations.status,
        archivedAt: evaluations.archivedAt,
        createdAt: evaluations.createdAt,
        objectiveIds: evaluations.objectiveIds,
        studentId: evaluationAssignments.studentId,
      })
      .from(evaluationAssignments)
      .innerJoin(evaluations, eq(evaluations.id, evaluationAssignments.evaluationId))
      .where(and(eq(evaluations.classGroupId, classId), isNotNull(evaluationAssignments.studentId)));

    const checksById = new Map<string, Parameters<typeof supportGroups>[0]["checks"][number]>();
    for (const r of assignmentRows) {
      const c = checksById.get(r.evaluationId) ?? {
        evaluationId: r.evaluationId,
        title: r.titleAr || r.title,
        status: r.status,
        archived: r.archivedAt !== null,
        createdAt: r.createdAt,
        objectiveIds: (r.objectiveIds as string[] | null) ?? [],
        assignedStudentIds: [],
      };
      if (r.studentId) c.assignedStudentIds.push(r.studentId);
      checksById.set(r.evaluationId, c);
    }
    const checkIds = [...checksById.keys()];
    const checkAttempts = checkIds.length
      ? await db
          .select({
            evaluationId: attempts.evaluationId,
            studentId: attempts.studentId,
            attemptStatus: attempts.status,
            percent: attemptResults.percent,
            objectiveScores: attemptResults.objectiveScores,
          })
          .from(attempts)
          .leftJoin(attemptResults, eq(attemptResults.attemptId, attempts.id))
          .where(inArray(attempts.evaluationId, checkIds))
      : [];

    const groups = supportGroups(
      { members, papers, checks: [...checksById.values()], checkAttempts },
      objectiveId => {
        const o = getObjectiveById(objectiveId);
        return o
          ? { titleAr: o.descriptionAr || o.description, lessonId: o.lessonId, lessonTitleAr: o.lessonTitleAr || o.lessonTitle }
          : null;
      },
    );
    res.json({ groups });
  } catch (err) {
    failRoster(res, err, "support groups", "Failed to load support groups");
  }
});

router.patch("/classes/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    for (const field of ["name", "nameAr", "gradeId", "academicYear"] as const) {
      if (req.body?.[field] !== undefined) patch[field] = trimmed(req.body[field]);
    }
    // Both columns move together, or the primary subject drifts off the list.
    Object.assign(patch, subjectColumns(req.body));
    if (patch["name"] === "") {
      res.status(400).json({ error: "name cannot be empty" });
      return;
    }

    const [row] = await db
      .update(classGroups)
      .set(patch)
      .where(
        and(
          eq(classGroups.id, classId),
          eq(classGroups.teacherId, req.user!.id),
          isNull(classGroups.archivedAt),
        ),
      )
      .returning();

    if (!row) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    // The class chat is titled after the class; a rename used to reach it only
    // when somebody next opened the thread.
    if ("name" in patch || "nameAr" in patch) {
      await renameClassGroupThread(row.id, row.name, row.nameAr);
    }
    res.json({ class: withSubjectIds(row) });
  } catch (err) {
    failRoster(res, err, "update class", "Failed to update class");
  }
});

/**
 * Archive rather than delete. A class is referenced by assignments and, through
 * them, by results — deleting it would orphan a student's history, which is the
 * one thing the module exists to keep.
 */
router.delete("/classes/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const [owned] = await db
      .select({ id: classGroups.id })
      .from(classGroups)
      .where(and(eq(classGroups.id, classId), eq(classGroups.teacherId, req.user!.id)))
      .limit(1);
    if (!owned) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    // Students' project photos are a minor's work. Once the class is archived neither the teacher nor a
    // student can reach its homework any more (both lookups need a live class), so the photos are removed
    // FIRST, for every homework of the class, drafts included. A purge that throws answers 500 and leaves the
    // class live, so the teacher can send the same DELETE again.
    const classHomework = await db
      .select({ id: homework.id })
      .from(homework)
      .where(and(eq(homework.classGroupId, owned.id), eq(homework.teacherId, req.user!.id)));
    for (const hw of classHomework) await purgeSubmissions(hw.id);

    const [row] = await db
      .update(classGroups)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(classGroups.id, classId), eq(classGroups.teacherId, req.user!.id)))
      .returning({ id: classGroups.id });

    if (!row) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    await archiveClassThread(row.id);
    res.json({ archived: row.id });
  } catch (err) {
    failRoster(res, err, "archive class", "Failed to archive class");
  }
});

// ─── Students ────────────────────────────────────────────────────────────────

router.get("/students", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = trimmed(req.query["classId"]);

    if (classId) {
      const [owned] = await db
        .select({ id: classGroups.id })
        .from(classGroups)
        .where(and(eq(classGroups.id, classId), eq(classGroups.teacherId, req.user!.id)))
        .limit(1);
      if (!owned) {
        res.status(404).json({ error: "Class not found" });
        return;
      }

      const rows = await db
        .select({
          id: students.id,
          displayName: students.displayName,
          displayNameAr: students.displayNameAr,
          externalRef: students.externalRef,
          gradeId: students.gradeId,
          createdAt: students.createdAt,
        })
        .from(classMemberships)
        .innerJoin(students, eq(students.id, classMemberships.studentId))
        .where(and(eq(classMemberships.classGroupId, classId), isNull(students.archivedAt)))
        .orderBy(asc(students.displayName));

      res.json({ students: rows });
      return;
    }

    const rows = await db
      .select({
        id: students.id,
        displayName: students.displayName,
        displayNameAr: students.displayNameAr,
        externalRef: students.externalRef,
        gradeId: students.gradeId,
        teacherNote: students.teacherNote,
        gender: students.gender,
        createdAt: students.createdAt,
      })
      .from(students)
      .where(and(eq(students.teacherId, req.user!.id), isNull(students.archivedAt)))
      .orderBy(asc(students.displayName));

    res.json({ students: rows });
  } catch (err) {
    failRoster(res, err, "list students", "Failed to load students");
  }
});

/**
 * Add students to a class. Accepts one or many, because a teacher setting up
 * for the first time is typing in a register of thirty, not one name a page.
 *
 * Existing students are matched by id and simply joined to the class, so moving
 * a student into a second subject does not duplicate their record or split
 * their history across two rows.
 */
router.post("/classes/:id/students", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const group = await findLiveClass(classId, req.user!.id);
    if (!group) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    const raw = Array.isArray(req.body?.students)
      ? req.body.students
      : req.body?.displayName !== undefined
        ? [req.body]
        : null;

    if (!raw || raw.length === 0) {
      res.status(400).json({ error: "Provide a student or a students array" });
      return;
    }
    if (raw.length > MAX_BULK_STUDENTS) {
      res.status(400).json({ error: `At most ${MAX_BULK_STUDENTS} students per request` });
      return;
    }

    const toCreate: { displayName: string; externalRef: string | null }[] = [];
    const existingIds: string[] = [];

    for (const entry of raw) {
      const id = trimmed(entry?.id);
      if (id) {
        // Deduplicated: the ownership check below compares row count to id
        // count, and the same id listed twice used to read as "not found".
        if (!existingIds.includes(id)) existingIds.push(id);
        continue;
      }
      const displayName = trimmed(entry?.displayName);
      if (!displayName) {
        res.status(400).json({ error: "Every student needs a displayName or an id" });
        return;
      }
      toCreate.push({ displayName, externalRef: trimmed(entry?.externalRef) || null });
    }

    /**
     * Skip names already in this class.
     *
     * Without this, a teacher who re-pastes their register — or adds three
     * latecomers by pasting the whole list again — gets a second student row
     * with the same name. From that point the child's results are split across
     * two records, and nothing on screen shows why one of them is half empty.
     *
     * Matching is scoped to this class and is whitespace-normalized only. It
     * deliberately does not reach across classes or fold Arabic orthography:
     * merging two people who happen to share a name is a worse failure than
     * creating a duplicate, because it cannot be undone from the UI. Two real
     * students with identical names in one class have to be distinguished by
     * the teacher — their own register has the same problem.
     */
    const alreadyInClass = await db
      .select({ displayName: students.displayName })
      .from(classMemberships)
      .innerJoin(students, eq(students.id, classMemberships.studentId))
      .where(and(eq(classMemberships.classGroupId, classId), isNull(students.archivedAt)));

    const takenNames = new Set(alreadyInClass.map(s => nameKey(s.displayName)));
    const skipped = toCreate.filter(s => takenNames.has(nameKey(s.displayName)));
    const fresh = toCreate.filter(s => !takenNames.has(nameKey(s.displayName)));
    toCreate.length = 0;
    toCreate.push(...fresh);

    // Only ever attach students this teacher owns — an id from elsewhere must
    // not pull a stranger's student into this roster.
    let ownedExisting: { id: string }[] = [];
    if (existingIds.length > 0) {
      ownedExisting = await db
        .select({ id: students.id })
        .from(students)
        .where(and(eq(students.teacherId, req.user!.id), inArray(students.id, existingIds)));

      if (ownedExisting.length !== existingIds.length) {
        res.status(404).json({ error: "One or more students not found" });
        return;
      }
    }

    const created =
      toCreate.length > 0
        ? await db
            .insert(students)
            .values(
              toCreate.map(s => ({
                teacherId: req.user!.id,
                displayName: s.displayName,
                externalRef: s.externalRef,
                gradeId: group.gradeId,
              })),
            )
            .returning()
        : [];

    const allIds = [...created.map(s => s.id), ...ownedExisting.map(s => s.id)];
    let joined: { studentId: string }[] = [];
    if (allIds.length > 0) {
      joined = await db
        .insert(classMemberships)
        .values(allIds.map(studentId => ({ classGroupId: classId, studentId })))
        // Re-adding a student already in the class is a no-op, not an error —
        // it is what happens when a teacher taps twice on a slow connection.
        .onConflictDoNothing()
        .returning({ studentId: classMemberships.studentId });
    }

    // A student brought in from another class may already hold a linked
    // account, and class-chat membership is derived from the roster — so the
    // thread has to learn about them now, not when somebody next opens it.
    // Freshly created rows have no account yet, so only the attach path can
    // change membership.
    if (joined.length > 0 && ownedExisting.length > 0) {
      await resyncClassGroupThreadIfExists(classId, req.user!.id);
    }

    // `added` counts memberships actually created, so a duplicate tap reports 0
    // rather than claiming an add that did not happen. `skipped` names the
    // students who were already on the roster, so the teacher can see that the
    // shortfall was intentional rather than a failure.
    res.status(201).json({
      added: joined.length,
      created: created.length,
      skipped: skipped.map(s => s.displayName),
      students: created,
    });
  } catch (err) {
    failRoster(res, err, "add students", "Failed to add students");
  }
});

/** Remove from the class only. The student record and their history survive. */
router.delete("/classes/:id/students/:studentId", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const studentId = req.params["studentId"] as string;

    if (!(await findLiveClass(classId, req.user!.id))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    const removed = await db
      .delete(classMemberships)
      .where(
        and(
          eq(classMemberships.classGroupId, classId),
          eq(classMemberships.studentId, studentId),
        ),
      )
      .returning({ id: classMemberships.id });

    if (removed.length === 0) {
      res.status(404).json({ error: "Student is not in this class" });
      return;
    }

    // Class-chat membership is derived from the roster. Until this call, a
    // linked student taken off the class kept their seat in its chat until
    // someone next opened the thread — reading, and able to post.
    await resyncClassGroupThreadIfExists(classId, req.user!.id);

    res.json({ removed: studentId });
  } catch (err) {
    failRoster(res, err, "remove student", "Failed to remove student");
  }
});

// ─── Class-code claims waiting for the teacher ───────────────────────────────
// A student who picks a name off the class code is held in roster_link_requests
// (routes/auth.ts); until the teacher approves it the account has no roster
// link and so no access to anything. See lib/claimDecision.ts.

/** After a link is made: into this teacher's class chats for the child, as the claim route does. Never throws. */
async function syncThreadsAfterApproval(studentId: string): Promise<void> {
  try {
    await syncClassThreadsForStudent(studentId);
  } catch (err) {
    logger.warn({ studentId, code: (err as { code?: unknown } | null)?.code }, "class thread sync after approval failed");
  }
}

router.get("/classes/:id/link-requests", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    if (!isUuid(classId) || !(await findLiveClass(classId, req.user!.id))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    const rows = await db
      .select({
        id: rosterLinkRequests.id,
        studentId: students.id,
        studentName: students.displayName,
        userId: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        requestedAt: rosterLinkRequests.createdAt,
        // A code-only signup (POST /auth/redeem) has no email, and its account is
        // named after the roster row it picked (lib/redeemPolicy.ts), so firstName /
        // lastName say nothing about who is asking. The banner needs to know that.
        codeSignup: sql<boolean>`(${users.email} is null)`,
      })
      .from(rosterLinkRequests)
      .innerJoin(students, eq(students.id, rosterLinkRequests.studentId))
      .innerJoin(
        classMemberships,
        and(eq(classMemberships.studentId, students.id), eq(classMemberships.classGroupId, classId)),
      )
      .innerJoin(users, eq(users.id, rosterLinkRequests.userId))
      .where(
        and(
          eq(students.teacherId, req.user!.id),
          isNull(students.archivedAt),
          // A request from an account that has since become something else is not a student claim.
          eq(users.role, "student"),
        ),
      )
      .orderBy(asc(rosterLinkRequests.createdAt));

    // A name that already has a student account has nothing left to approve.
    const taken = rows.length === 0
      ? []
      : await db
          .select({ studentId: rosterLinks.studentId })
          .from(rosterLinks)
          .where(and(inArray(rosterLinks.studentId, rows.map(r => r.studentId)), eq(rosterLinks.relation, "self")));
    const takenIds = new Set(taken.map(t => t.studentId));

    res.json({ requests: rows.filter(r => !takenIds.has(r.studentId)) });
  } catch (err) {
    failRoster(res, err, "list link requests", "Failed to load join requests");
  }
});

/** The request, only if it is for this teacher's live student. "Not found" either way. */
async function findOwnRequest(requestId: string, studentId: string, teacherId: string) {
  if (!isUuid(requestId) || !isUuid(studentId)) return null;
  const [row] = await db
    .select({ id: rosterLinkRequests.id, userId: rosterLinkRequests.userId })
    .from(rosterLinkRequests)
    .innerJoin(students, eq(students.id, rosterLinkRequests.studentId))
    // In one of this teacher's live classes, as the list requires: a request the
    // list hides must not be actionable by id either.
    .innerJoin(classMemberships, eq(classMemberships.studentId, students.id))
    .innerJoin(
      classGroups,
      and(
        eq(classGroups.id, classMemberships.classGroupId),
        eq(classGroups.teacherId, teacherId),
        isNull(classGroups.archivedAt),
      ),
    )
    .where(
      and(
        eq(rosterLinkRequests.id, requestId),
        eq(rosterLinkRequests.studentId, studentId),
        eq(students.teacherId, teacherId),
        isNull(students.archivedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

router.post("/students/:id/link-requests/:requestId/approve", async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = req.params["id"] as string;
    const requestId = req.params["requestId"] as string;
    const request = await findOwnRequest(requestId, studentId, req.user!.id);
    if (!request) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    // Consume the request FIRST, in the same transaction that decides what to do
    // with it, so a withdrawal or a role switch that lands between a read and a
    // write cannot be linked after the fact. Whatever the outcome below, the
    // request is gone when this commits: a stale or already-answered request is
    // not left behind for the list to hide.
    //
    // The transaction runs as the teacher (RLS on): the delete policy on
    // roster_link_requests and roster_links_insert both use app_teaches_student.
    const outcome = await db.transaction(async tx => {
      const [consumed] = await tx
        .delete(rosterLinkRequests)
        .where(and(eq(rosterLinkRequests.id, request.id), eq(rosterLinkRequests.studentId, studentId)))
        .returning({ userId: rosterLinkRequests.userId });
      if (!consumed) return "gone" as const;

      // The sender's role, locked: POST /auth/role updates this row, so a switch
      // either commits before this read (and we see it) or waits for our commit.
      // An account that became anything but a student while it waited must not be
      // linked as the child's own: it would read a child's exam answers.
      const [sender] = await tx
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, consumed.userId))
        .for("update");
      if (sender?.role !== "student") return "stale" as const;

      // ON CONFLICT DO NOTHING, not a caught unique violation: a violation would
      // abort this transaction and take the delete above with it.
      // roster_links_one_self_idx: one student account per name, enforced where a race cannot get past it.
      const [linked] = await tx
        .insert(rosterLinks)
        .values({ studentId, userId: consumed.userId, relation: "self" })
        .onConflictDoNothing()
        .returning({ id: rosterLinks.id });
      return linked ? ({ linked: consumed.userId } as const) : ("taken" as const);
    });

    if (outcome === "gone") {
      res.status(404).json({ error: "Request not found" });
      return;
    }
    if (outcome === "stale") {
      res.status(409).json({ error: "That request is no longer valid", code: "claim_request_stale" });
      return;
    }
    if (outcome === "taken") {
      res.status(409).json({ error: "This student is already linked to an account", code: "claim_already_linked" });
      return;
    }

    // Everyone else who was waiting on this name is answered by the link itself.
    await db.delete(rosterLinkRequests).where(eq(rosterLinkRequests.studentId, studentId));
    await syncThreadsAfterApproval(studentId);

    res.json({ approved: request.id, studentId, userId: outcome.linked });
  } catch (err) {
    failRoster(res, err, "approve link request", "Failed to approve the request");
  }
});

router.post("/students/:id/link-requests/:requestId/reject", async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = req.params["id"] as string;
    const requestId = req.params["requestId"] as string;
    const request = await findOwnRequest(requestId, studentId, req.user!.id);
    if (!request) {
      res.status(404).json({ error: "Request not found" });
      return;
    }
    await db.delete(rosterLinkRequests).where(eq(rosterLinkRequests.id, request.id));
    res.json({ rejected: request.id });
  } catch (err) {
    failRoster(res, err, "reject link request", "Failed to reject the request");
  }
});

// ─── Class resources ─────────────────────────────────────────────────────────
// What a teacher has put in front of a class from the Library. Rows are a
// pointer plus a snapshot, except a staff upload's link, which the GET builds
// from its Library row on every read; see lib/db/src/schema/classResources.ts
// and docs/superpowers/specs/2026-10-04-class-resources-design.md.

router.get("/classes/:id/resources", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    if (!(await findLiveClass(classId, req.user!.id))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    let rows: (typeof classResources.$inferSelect)[];
    try {
      rows = await db
        .select()
        .from(classResources)
        .where(eq(classResources.classGroupId, classId))
        .orderBy(desc(classResources.createdAt));
    } catch (err) {
      // The table comes from a manual schema push. Until then an empty shelf is
      // the truth a teacher can act on; a 503 here would blank the class screen.
      // Say so in the log, though: this branch answers 200, so a missed push
      // would otherwise leave no trace anywhere.
      if (isSchemaMissing(err)) {
        logger.warn(
          { err },
          "GET /classes/:id/resources: class_resources is missing from this database — " +
            "answering an empty shelf. Run `pnpm --filter @workspace/db run push` against DATABASE_URL.",
        );
        res.json({ resources: [] });
        return;
      }
      throw err;
    }

    // A staff upload can be deleted after a teacher added it. One query for all
    // of them, not one per row. The same query gives each survivor's current
    // link: it is built here, on every read, the way the POST builds it, so a
    // moved R2_PUBLIC_BASE_URL does not strand rows stored under the old host.
    const present = new Set<string>();
    const liveUrls = new Map<string, string | null>();
    const ids = uploadedLibraryIds(rows);
    if (ids.length > 0) {
      try {
        const found = await db
          .select({
            id: libraryResources.id,
            r2Key: libraryResources.r2Key,
            sourceUrl: libraryResources.sourceUrl,
          })
          .from(libraryResources)
          .where(inArray(libraryResources.id, ids));
        for (const f of found) {
          present.add(f.id);
          liveUrls.set(f.id, f.r2Key ? publicUrl(f.r2Key) : f.sourceUrl);
        }
      } catch (err) {
        // Cannot tell, so call every row available rather than all of them gone,
        // and serve the stored links rather than none.
        logger.error({ err }, "class resources: library lookup failed");
        liveUrls.clear();
        for (const id of ids) present.add(id);
      }
    }

    res.json({ resources: rows.map(row => presentClassResource(row, present, liveUrls)) });
  } catch (err) {
    failRoster(res, err, "list class resources", "Failed to load class resources");
  }
});

router.post("/classes/:id/resources", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    if (!(await findLiveClass(classId, req.user!.id))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    // A Science Lab item: validated and titled from the catalogue, not the app.
    if (req.body && typeof req.body === "object" && (req.body as Record<string, unknown>)["kind"] === "lab") {
      const lab = parseLabClassResourceInput(req.body);
      if ("error" in lab) {
        res.status(400).json({ error: lab.error });
        return;
      }
      const snap = labClassResourceSnapshot(lab.itemId)!;
      // No unique index covers lab rows (that would be DDL), so the route checks.
      const [existing] = await db
        .select({ id: classResources.id })
        .from(classResources)
        .where(
          and(
            eq(classResources.classGroupId, classId),
            eq(classResources.kind, "lab"),
            eq(classResources.libraryNativeId, lab.itemId),
          ),
        )
        .limit(1);
      if (existing) {
        res.status(409).json({ code: "already_added", error: "Already added to this class" });
        return;
      }
      const [row] = await db
        .insert(classResources)
        .values({
          classGroupId: classId,
          teacherId: req.user!.id,
          kind: "lab",
          librarySource: null,
          libraryNativeId: lab.itemId,
          ...snap,
        })
        .returning();
      res.status(201).json({ resource: presentClassResource(row!, new Set()) });
      return;
    }

    const input = parseClassResourceInput(req.body);
    if ("error" in input) {
      res.status(400).json({ error: input.error });
      return;
    }

    const snapshot = await libraryItemSnapshot(input);
    if (!snapshot) {
      res.status(404).json({ error: "Library item not found" });
      return;
    }

    const [row] = await db
      .insert(classResources)
      .values({
        classGroupId: classId,
        teacherId: req.user!.id,
        kind: "library",
        librarySource: input.source,
        libraryNativeId: input.nativeId,
        ...snapshot,
      })
      .onConflictDoNothing()
      .returning();

    if (!row) {
      // The partial unique index refused it: this item is already on the shelf.
      res.status(409).json({ code: "already_added", error: "Already added to this class" });
      return;
    }
    res.status(201).json({ resource: presentClassResource(row, new Set([input.nativeId])) });
  } catch (err) {
    failRoster(res, err, "add class resource", "Failed to add the resource");
  }
});

router.delete("/classes/:id/resources/:rid", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const rid = req.params["rid"] as string;
    if (!(await findLiveClass(classId, req.user!.id))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    // A malformed id would be a Postgres cast error (a 500); to the caller it is
    // simply not there.
    if (!isUuid(rid)) {
      res.status(404).json({ error: "Resource not found" });
      return;
    }

    const removed = await db
      .delete(classResources)
      .where(
        and(
          eq(classResources.id, rid),
          eq(classResources.classGroupId, classId),
          eq(classResources.teacherId, req.user!.id),
        ),
      )
      .returning({ id: classResources.id });

    if (removed.length === 0) {
      res.status(404).json({ error: "Resource not found" });
      return;
    }
    // Removes the class's row only; the Library item itself is never touched.
    res.json({ removed: rid });
  } catch (err) {
    failRoster(res, err, "remove class resource", "Failed to remove the resource");
  }
});

/**
 * After a rename, the linked code-only accounts (a login code set, no password,
 * no Google id) are named from the roster row, so they are re-derived here — but
 * only while they still carry the OLD roster name (see lib/rosterRename.ts).
 *
 * systemDb: it writes other users' rows, which the app role cannot. That is a
 * second connection, so this cannot share a transaction with the roster update;
 * it runs after it and only logs on failure, because the rename the teacher
 * asked for has already been saved and must not be reported as failed.
 *
 * What a failure logs: the student id, the account id being written (when
 * there is one) and the database error code. It never logs the error object:
 * drizzle's query error carries the SQL parameters in its message, and for the
 * update those are the child's new first and last name.
 */
async function syncLinkedAccountNames(studentId: string, oldName: string, newName: string): Promise<void> {
  let userId: string | undefined;
  try {
    const linked = await systemDb
      .select({
        userId: users.id,
        relation: rosterLinks.relation,
        firstName: users.firstName,
        lastName: users.lastName,
        loginCodeHash: users.loginCodeHash,
        passwordHash: users.passwordHash,
        googleId: users.googleId,
      })
      .from(rosterLinks)
      .innerJoin(users, eq(users.id, rosterLinks.userId))
      .where(eq(rosterLinks.studentId, studentId));

    for (const account of linked) {
      if (!account.loginCodeHash || account.passwordHash || account.googleId) continue;
      const next = renamedAccountNames({
        relation: account.relation,
        oldRosterName: oldName,
        newRosterName: newName,
        current: account,
      });
      if (next) {
        userId = account.userId;
        await systemDb.update(users).set(next).where(eq(users.id, account.userId));
      }
    }
  } catch (err) {
    const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
    const code = [e?.cause?.code, e?.code].find((c): c is string => typeof c === "string");
    logger.error({ studentId, userId, code }, "renaming a student's linked accounts failed — the roster name was saved");
  }
}

const STUDENT_GENDERS = new Set(["male", "female", ""]);

router.patch("/students/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = req.params["id"] as string;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    let renamedFrom: string | null = null;
    if (req.body?.displayName !== undefined) {
      const displayName = trimmed(req.body.displayName);
      if (!displayName) {
        res.status(400).json({ error: "displayName cannot be empty" });
        return;
      }
      const [current] = await db
        .select({ displayName: students.displayName })
        .from(students)
        .where(and(eq(students.id, studentId), eq(students.teacherId, req.user!.id)))
        .limit(1);
      if (!current) {
        res.status(404).json({ error: "Student not found" });
        return;
      }
      if (displayName !== current.displayName) {
        // The same rule the add route applies: a name already in one of this
        // student's classes would split a child's results across two look-alike
        // rows. Other classes and other teachers are free to reuse it.
        const myClasses = db
          .select({ id: classMemberships.classGroupId })
          .from(classMemberships)
          .where(eq(classMemberships.studentId, studentId));
        const peers = await db
          .selectDistinct({ displayName: students.displayName })
          .from(classMemberships)
          .innerJoin(students, eq(students.id, classMemberships.studentId))
          .where(
            and(
              inArray(classMemberships.classGroupId, myClasses),
              ne(students.id, studentId),
              eq(students.teacherId, req.user!.id),
              isNull(students.archivedAt),
            ),
          );
        if (nameTakenBy(displayName, peers.map(p => p.displayName))) {
          res.status(409).json({
            error: "A student with this name is already in the class",
            code: "student_name_taken",
          });
          return;
        }
        renamedFrom = current.displayName;
      }
      patch["displayName"] = displayName;
    }
    // Empty clears it (the column is NOT NULL, '' = not recorded). Anything else
    // must be Arabic script: a Latin name here would be printed into an Arabic
    // letter as if it were the Arabic one.
    if (req.body?.displayNameAr !== undefined) {
      const checked = checkNameAr(req.body.displayNameAr);
      if (!checked.ok) {
        res.status(400).json({
          error: checked.code === "student_name_ar_too_long"
            ? `displayNameAr must be at most ${MAX_NAME_AR_LENGTH} characters`
            : "displayNameAr must be written in Arabic letters",
          code: checked.code,
        });
        return;
      }
      patch["displayNameAr"] = checked.value;
    }
    if (req.body?.externalRef !== undefined) {
      patch["externalRef"] = trimmed(req.body.externalRef) || null;
    }
    // Not `|| null` like externalRef above: an empty note is the teacher
    // clearing it, and the column is NOT NULL. Only surrounding whitespace goes.
    if (req.body?.teacherNote !== undefined) {
      patch["teacherNote"] = trimmed(req.body.teacherNote);
    }
    if (req.body?.gender !== undefined) {
      if (!STUDENT_GENDERS.has(req.body.gender)) {
        res.status(400).json({ error: "gender must be 'male', 'female' or ''" });
        return;
      }
      patch["gender"] = req.body.gender;
    }

    const [row] = await db
      .update(students)
      .set(patch)
      .where(and(eq(students.id, studentId), eq(students.teacherId, req.user!.id)))
      .returning();

    if (!row) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    if (renamedFrom !== null) {
      await syncLinkedAccountNames(studentId, renamedFrom, row.displayName);
    }
    res.json({ student: row });
  } catch (err) {
    failRoster(res, err, "update student", "Failed to update student");
  }
});

// ─── Parent contact log ──────────────────────────────────────────────────────
// See lib/db/src/schema/parentContacts.ts. Kinds mirror MessageKind in the
// mobile app's services/parentMessage.ts.

const PARENT_CONTACT_KINDS = new Set([
  "praise", "progress", "missing-homework", "academic-concern", "absence", "behaviour", "meeting",
]);
const PARENT_CONTACT_CHANNELS = new Set(["in_app", "share", "copy"]);

async function ownsStudent(studentId: string, teacherId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: students.id })
    .from(students)
    .where(and(eq(students.id, studentId), eq(students.teacherId, teacherId)))
    .limit(1);
  return Boolean(row);
}

router.post("/students/:id/parent-contacts", async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = req.params["id"] as string;
    const kind = trimmed(req.body?.kind);
    const channel = trimmed(req.body?.channel) as ParentContactChannel;
    if (!PARENT_CONTACT_KINDS.has(kind) || !PARENT_CONTACT_CHANNELS.has(channel)) {
      res.status(400).json({ error: "Invalid kind or channel" });
      return;
    }
    if (!(await ownsStudent(studentId, req.user!.id))) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    // In-app only: which chat messages the letter became, so `read` can be
    // decided from them (lib/parentContactRead.ts). Not verified against
    // chat_messages here — a wrong id just leaves that letter looking unread.
    const rawIds: unknown = req.body?.messageIds;
    const messageIds = channel === "in_app" && Array.isArray(rawIds)
      ? [...new Set(rawIds.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64))].slice(0, 50)
      : [];
    const [row] = await db
      .insert(parentContacts)
      .values({ teacherId: req.user!.id, studentId, kind, channel, messageIds: messageIds.length > 0 ? messageIds : null })
      .returning({ kind: parentContacts.kind, channel: parentContacts.channel, createdAt: parentContacts.createdAt });
    // A letter just sent has not been read: say so, rather than leave the
    // history strip without an answer until the next load.
    res.status(201).json({ contact: { ...row, read: channel === "in_app" ? false : null } });
  } catch (err) {
    failRoster(res, err, "log parent contact", "Failed to log parent contact");
  }
});

/**
 * Per student: the latest time any linked guardian opened their direct thread
 * with this teacher (`chat_participants.lastReadAt`, set on open and on reply —
 * see routes/messaging.ts). This was how every in-app letter's `read` was
 * decided until 2026-10-02, and it is wrong for the reason
 * lib/parentContactRead.ts gives; it now answers only for letters logged
 * before message ids were recorded with them. The thread key is built exactly like messaging.ts builds it
 * (sorted ids joined with ':'), in JS rather than SQL so uuid ordering can't
 * differ by collation.
 */
async function guardianLastRead(teacherId: string, studentIds: string[]): Promise<Map<string, Date>> {
  const out = new Map<string, Date>();
  if (studentIds.length === 0) return out;
  const links = await db
    .select({ studentId: rosterLinks.studentId, userId: rosterLinks.userId })
    .from(rosterLinks)
    .where(and(inArray(rosterLinks.studentId, studentIds), eq(rosterLinks.relation, "guardian")));
  if (links.length === 0) return out;
  const keyOf = (userId: string) => [teacherId, userId].sort().join(":");
  const reads = await db
    .select({ directKey: chatThreads.directKey, userId: chatParticipants.userId, lastReadAt: chatParticipants.lastReadAt })
    .from(chatThreads)
    .innerJoin(chatParticipants, eq(chatParticipants.threadId, chatThreads.id))
    .where(inArray(chatThreads.directKey, [...new Set(links.map(l => keyOf(l.userId)))]));
  for (const l of links) {
    const r = reads.find(x => x.userId === l.userId && x.directKey === keyOf(l.userId));
    if (!r?.lastReadAt) continue;
    const prev = out.get(l.studentId);
    if (!prev || r.lastReadAt > prev) out.set(l.studentId, r.lastReadAt);
  }
  return out;
}

/**
 * `read` for each letter, decided by lib/parentContactRead.ts: from the
 * letter's own messages' receipts (chat_message_reads) where it has them, and
 * from `guardianLastRead` above for letters logged before those existed. The
 * legacy map is only fetched when some row still needs it.
 */
async function withReadState<T extends { studentId: string; channel: string; createdAt: Date; messageIds: string[] | null }>(
  teacherId: string,
  rows: T[],
): Promise<(Omit<T, "messageIds"> & { read: boolean | null })[]> {
  const inApp = rows.filter(r => r.channel === "in_app");
  const allIds = [...new Set(inApp.flatMap(r => r.messageIds ?? []))];
  const readRows = allIds.length > 0
    ? await db
        .select({ messageId: chatMessageReads.messageId })
        .from(chatMessageReads)
        .where(inArray(chatMessageReads.messageId, allIds))
    : [];
  const legacyStudents = [...new Set(inApp.filter(r => !r.messageIds?.length).map(r => r.studentId))];
  const legacy = await guardianLastRead(teacherId, legacyStudents);
  return letterReadState(rows, new Set(readRows.map(r => r.messageId)), legacy)
    // The ids are the mechanism, not something the history strip shows.
    .map(({ messageIds: _ids, ...c }) => c);
}

router.get("/students/:id/parent-contacts", async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = req.params["id"] as string;
    if (!(await ownsStudent(studentId, req.user!.id))) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    const rows = await db
      .select({
        studentId: parentContacts.studentId,
        kind: parentContacts.kind,
        channel: parentContacts.channel,
        createdAt: parentContacts.createdAt,
        messageIds: parentContacts.messageIds,
      })
      .from(parentContacts)
      .where(and(eq(parentContacts.studentId, studentId), eq(parentContacts.teacherId, req.user!.id)))
      .orderBy(desc(parentContacts.createdAt))
      .limit(50);
    const contacts = (await withReadState(req.user!.id, rows)).map(({ studentId: _s, ...c }) => c);
    res.json({ contacts });
  } catch (err) {
    failRoster(res, err, "load parent contacts", "Failed to load parent contacts");
  }
});

/**
 * Every letter to the parents of this class's students, newest first. The
 * client already holds the roster (GET /classes/:id), so the "who hasn't been
 * contacted" rollup is done there against it rather than duplicated here.
 */
router.get("/classes/:id/parent-contacts", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    if (!(await findLiveClass(classId, req.user!.id))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    const rows = await db
      .select({
        studentId: parentContacts.studentId,
        kind: parentContacts.kind,
        channel: parentContacts.channel,
        createdAt: parentContacts.createdAt,
        messageIds: parentContacts.messageIds,
      })
      .from(parentContacts)
      .innerJoin(classMemberships, eq(classMemberships.studentId, parentContacts.studentId))
      .where(and(eq(classMemberships.classGroupId, classId), eq(parentContacts.teacherId, req.user!.id)))
      .orderBy(desc(parentContacts.createdAt))
      // ponytail: flat cap — ~30 students × a year of letters fits; paginate if a class ever outgrows it.
      .limit(2000);
    res.json({ contacts: await withReadState(req.user!.id, rows) });
  } catch (err) {
    failRoster(res, err, "load class parent contacts", "Failed to load parent contacts");
  }
});

/**
 * Returns the student's current claim code, so the teacher can re-open the
 * screen and share the code they already handed out.
 *
 * Without this the only affordance was minting, which overwrites — a teacher
 * who generated a code, gave it to a parent, and came back saw an empty card
 * and one button that silently invalidated the parent's code.
 *
 * An expired code is reported as no code at all. Collapsing it here rather
 * than in the client leaves the screen two states instead of three, and means
 * anything it displays is something `resolveClaimCode` will accept — the two
 * share `isCodeLive` (lib/claimDecision.ts) so they cannot drift apart.
 *
 * Readable at all only because `students.claimCode` is stored in plain text,
 * which that schema argues for deliberately (it grants a chat link, not
 * exam-answering access). If it ever becomes a hash, this endpoint goes with it.
 */
router.get("/students/:id/claim-code", async (req: AuthenticatedRequest, res) => {
  try {
    // Same refusal as the mint below: handing back a code minted before the
    // flag flipped is still handing out something nothing can redeem.
    if (!studentAccountsEnabled()) {
      res.status(403).json({
        code: "student_accounts_disabled",
        error: "Parent and student accounts are not enabled on this deployment.",
      });
      return;
    }

    const studentId = req.params["id"] as string;
    const [row] = await db
      .select({
        claimCode: students.claimCode,
        claimCodeExpiresAt: students.claimCodeExpiresAt,
      })
      .from(students)
      // Ownership in the WHERE, not a separate check: another teacher's
      // student is a 404 here, the same as everywhere else in this router.
      .where(and(eq(students.id, studentId), eq(students.teacherId, req.user!.id)))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: "Student not found" });
      return;
    }

    if (!isCodeLive(row.claimCodeExpiresAt)) {
      res.json({ claimCode: null, claimCodeExpiresAt: null });
      return;
    }
    res.json({ claimCode: row.claimCode, claimCodeExpiresAt: row.claimCodeExpiresAt });
  } catch (err) {
    failRoster(res, err, "read claim code", "Failed to load the link code");
  }
});

/**
 * Mints a fresh claim code so the teacher can hand it to a parent or the
 * student themself for self-serve signup — see /auth/register and
 * /auth/claim. Regenerating overwrites the previous code rather than
 * allowing several live at once: a code the teacher no longer trusts just
 * stops working the moment they ask for a new one.
 *
 * This is now the deliberate branch, not the default one — the client asks
 * before calling it when a live code already exists (see the GET above).
 */
router.post("/students/:id/claim-code", async (req: AuthenticatedRequest, res) => {
  try {
    // A code nobody can redeem is a dead end that looks like a feature. When
    // parent and student accounts are off, minting one would have the teacher
    // hand a child a code that answers 403 at signup.
    if (!studentAccountsEnabled()) {
      res.status(403).json({
        code: "student_accounts_disabled",
        error: "Parent and student accounts are not enabled on this deployment.",
      });
      return;
    }

    const studentId = req.params["id"] as string;
    const claimCode = generateShareCode();
    const claimCodeExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const [row] = await db
      .update(students)
      .set({ claimCode, claimCodeExpiresAt, updatedAt: new Date() })
      .where(and(eq(students.id, studentId), eq(students.teacherId, req.user!.id)))
      .returning({ id: students.id });

    if (!row) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    res.status(201).json({ claimCode, claimCodeExpiresAt });
  } catch (err) {
    failRoster(res, err, "generate claim code", "Failed to generate claim code");
  }
});

/**
 * Every live student of one class with their per-student code, for the
 * teacher's «رموز أولياء الأمور» screen: one place to hand each family its
 * code, instead of opening the per-student screen thirty times. Only live
 * codes are returned (`isCodeLive`, the same rule as the per-student GET), so
 * anything shown is something sign-up will accept.
 *
 * The codes stay per student on purpose. A parent who redeems one is linked
 * to that child at once, with no approval, so they must never be posted to a
 * group: the screen hands them out one family at a time, or printed on slips.
 */
async function classCodes(classId: string, teacherId: string) {
  const rows = await db
    .select({
      studentId: students.id,
      claimCode: students.claimCode,
      claimCodeExpiresAt: students.claimCodeExpiresAt,
    })
    .from(classMemberships)
    .innerJoin(students, eq(students.id, classMemberships.studentId))
    .where(
      and(
        eq(classMemberships.classGroupId, classId),
        eq(students.teacherId, teacherId),
        isNull(students.archivedAt),
      ),
    )
    .orderBy(asc(students.displayName));
  return rows.map(r =>
    isCodeLive(r.claimCodeExpiresAt)
      ? { studentId: r.studentId, claimCode: r.claimCode, claimCodeExpiresAt: r.claimCodeExpiresAt }
      : { studentId: r.studentId, claimCode: null, claimCodeExpiresAt: null },
  );
}

const CLAIM_CODE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

router.get("/classes/:id/claim-codes", async (req: AuthenticatedRequest, res) => {
  try {
    if (!studentAccountsEnabled()) {
      res.status(403).json({
        code: "student_accounts_disabled",
        error: "Parent and student accounts are not enabled on this deployment.",
      });
      return;
    }
    const classId = req.params["id"] as string;
    if (!(await findLiveClass(classId, req.user!.id))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    res.json({ codes: await classCodes(classId, req.user!.id) });
  } catch (err) {
    failRoster(res, err, "read class claim codes", "Failed to load the class's codes");
  }
});

/**
 * Mints a code for every live student of the class who has NO live code, and
 * leaves every live one alone. That is the difference from the per-student
 * POST, which overwrites: a code already handed to a family must keep working,
 * so a teacher can press this again for a student added later without
 * breaking anyone's slip. Answers the whole list, as the GET does.
 *
 * Row by row, not one statement: `claim_code` is unique, and a collision
 * (31^6 codes) is retried once with a fresh code rather than failing the
 * class. A failure part-way leaves the rows already minted in place, and
 * pressing again only fills the rest.
 */
router.post("/classes/:id/claim-codes", async (req: AuthenticatedRequest, res) => {
  try {
    if (!studentAccountsEnabled()) {
      res.status(403).json({
        code: "student_accounts_disabled",
        error: "Parent and student accounts are not enabled on this deployment.",
      });
      return;
    }
    const classId = req.params["id"] as string;
    const teacherId = req.user!.id;
    if (!(await findLiveClass(classId, teacherId))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    const missing = (await classCodes(classId, teacherId)).filter(c => c.claimCode === null);
    const claimCodeExpiresAt = new Date(Date.now() + CLAIM_CODE_TTL_MS);
    let minted = 0;
    for (const { studentId } of missing) {
      for (let attempt = 0; ; attempt++) {
        try {
          const [row] = await db
            .update(students)
            .set({ claimCode: generateShareCode(), claimCodeExpiresAt, updatedAt: new Date() })
            // Re-checks ownership, and that no live code appeared meanwhile (another
            // tab, the per-student screen): that one may already be on a slip.
            .where(
              and(
                eq(students.id, studentId),
                eq(students.teacherId, teacherId),
                sql`(${students.claimCodeExpiresAt} IS NULL OR ${students.claimCodeExpiresAt} <= now())`,
              ),
            )
            .returning({ id: students.id });
          if (row) minted++;
          break;
        } catch (err) {
          const code = (err as { code?: string; cause?: { code?: string } }).code ?? (err as { cause?: { code?: string } }).cause?.code;
          if (code === "23505" && attempt === 0) continue;
          throw err;
        }
      }
    }
    res.status(minted > 0 ? 201 : 200).json({ minted, codes: await classCodes(classId, teacherId) });
  } catch (err) {
    failRoster(res, err, "mint class claim codes", "Failed to create the class's codes");
  }
});

/**
 * One code for the whole class — the joiner types it and picks their own name
 * off the roster (see GET /auth/join/:code, which is where the picking
 * happens, and lib/claimDecision.ts for the rules).
 *
 * Exists because the per-student route above is six taps deep and has to be
 * repeated once per child: a class of thirty meant thirty codes handed out one
 * at a time, which is why teachers had nobody to put in a group.
 *
 * Regenerating overwrites, same as the per-student code: a code the teacher no
 * longer trusts stops working the moment they ask for a new one. Longer-lived
 * though — a class code goes on the whiteboard in week 1 and is still being
 * redeemed by stragglers in week 6.
 */
const JOIN_CODE_TTL_MS = 180 * 24 * 60 * 60 * 1000;

router.post("/classes/:id/join-code", async (req: AuthenticatedRequest, res) => {
  try {
    // Same reasoning as the per-student route: a code that answers 403 at
    // signup is worse than no code.
    if (!studentAccountsEnabled()) {
      res.status(403).json({
        code: "student_accounts_disabled",
        error: "Parent and student accounts are not enabled on this deployment.",
      });
      return;
    }

    const classId = req.params["id"] as string;
    const joinCode = generateShareCode();
    const joinCodeExpiresAt = new Date(Date.now() + JOIN_CODE_TTL_MS);

    const [row] = await db
      .update(classGroups)
      .set({ joinCode, joinCodeExpiresAt, updatedAt: new Date() })
      // GET /auth/join/:code already refuses an archived class, so a code
      // minted here would be one nothing can redeem — refuse to mint it.
      .where(
        and(
          eq(classGroups.id, classId),
          eq(classGroups.teacherId, req.user!.id),
          isNull(classGroups.archivedAt),
        ),
      )
      .returning({ id: classGroups.id });

    if (!row) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    res.status(201).json({ joinCode, joinCodeExpiresAt });
  } catch (err) {
    failRoster(res, err, "generate join code", "Failed to generate join code");
  }
});

/**
 * Unlinks one account from one roster row — the undo for a wrong claim.
 *
 * A class code is one string shared with thirty families, so somebody
 * eventually picks the wrong name. Until this route existed `roster_links` was
 * insert-only and a mis-claim was permanent, with deleting the child's roster
 * row as the sole way out.
 *
 * What this actually reverses, and what it does not:
 *   - The teacher's contact list and `isConnected` both join `roster_links`
 *     live, so the person disappears from both immediately — no new thread or
 *     group can include them.
 *   - Class-group chat membership is derived from the roster, so
 *     syncClassThreadsForStudent is called below to rebuild it now rather than
 *     leaving the wrong adult in a thread full of children until the next time
 *     somebody happens to open it.
 *   - The teacher's direct thread with the account is cut only when this was
 *     the account's LAST link to any of this teacher's students
 *     (pruneTeacherChatsAfterUnlink). It exists only for someone connected to
 *     the teacher and sending checks participation alone, so leaving it let an
 *     unlinked stranger keep reading and posting. A parent unlinked from one
 *     child but still linked to another stays in it. If the teacher links them
 *     again and opens the chat, the same thread comes back.
 *   - Custom groups are NOT touched here. A group is a list the teacher built
 *     on purpose, and an unlink is often a roster correction, so cascading
 *     would silently drop a parent out of "أولياء أمور ١٠-أ". The teacher
 *     removes someone from a group in the group's own member list. (An account
 *     withdrawing its own claim, DELETE /auth/claim, does leave the groups.)
 */
router.delete("/students/:id/links/:userId", async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = req.params["id"] as string;
    const linkedUserId = req.params["userId"] as string;

    // Ownership first, and "not found" either way — saying "that student is
    // not yours" would confirm the row exists on a colleague's roster.
    const [student] = await db
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.id, studentId), eq(students.teacherId, req.user!.id)))
      .limit(1);
    if (!student) {
      res.status(404).json({ error: "Student not found" });
      return;
    }

    const [removed] = await db
      .delete(rosterLinks)
      .where(and(eq(rosterLinks.studentId, studentId), eq(rosterLinks.userId, linkedUserId)))
      .returning({ id: rosterLinks.id });
    // The link delete commits on its own, so a request that failed after it
    // (the cleanup below threw) is retried against a link that is already gone.
    // The cleanup is idempotent, so the retry runs it here too before saying
    // "not linked", rather than leaving the account in the chats for good.
    // Rebuild every existing class thread this student sits in, so the
    // unlinked account loses its place in them now. One derivation rule, one
    // implementation — and it is a no-op where no chat exists yet, so an
    // unlink does not conjure empty class chats into the teacher's inbox.
    // Then out of this teacher's direct chat, unless another of their students
    // still links the account to them. Groups stay: they are the teacher's own
    // list, edited in the group's member list, and an unlink is often a roster
    // correction (see pruneTeacherChatsAfterUnlink).
    const cleanUp = async () => {
      await syncClassThreadsForStudent(studentId);
      await pruneTeacherChatsAfterUnlink(linkedUserId, [studentId], { alsoGroups: false });
    };
    if (!removed) {
      await cleanUp();
      res.status(404).json({ error: "That account is not linked to this student" });
      return;
    }

    await cleanUp();

    res.json({ removedUserId: linkedUserId });
  } catch (err) {
    failRoster(res, err, "unlink account", "Failed to unlink account");
  }
});

/**
 * POST /students/:id/links/:userId/login-code — the way back in for a parent or
 * student who signed up from a code and lost the personal login code that came
 * with it (a new phone, a reinstall). There is no email to send a reset to, so
 * the teacher who vouched for the link is the recovery path.
 *
 * Mints a new code, invalidates the old one, and ends every open session of that
 * account — the old code may be in someone else's hands, which is often why it is
 * being replaced. The new code is returned once, to be handed over in person;
 * only its hash is kept.
 *
 * Refused for an account that has a password or Google sign-in: that person has
 * an email and a reset of their own, and a teacher minting credentials for an
 * account that already has working ones would be a way into it, not a rescue.
 */
router.post("/students/:id/links/:userId/login-code", async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = req.params["id"] as string;
    const linkedUserId = req.params["userId"] as string;

    // Ownership first, and "not found" either way — same as the unlink above.
    const [student] = await db
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.id, studentId), eq(students.teacherId, req.user!.id)))
      .limit(1);
    if (!student) {
      res.status(404).json({ error: "Student not found" });
      return;
    }

    const [link] = await db
      .select({ id: rosterLinks.id })
      .from(rosterLinks)
      .where(and(eq(rosterLinks.studentId, studentId), eq(rosterLinks.userId, linkedUserId)))
      .limit(1);
    if (!link) {
      res.status(404).json({ error: "That account is not linked to this student" });
      return;
    }

    const loginCode = generateLoginCode();
    // systemDb: it deletes the account's refresh tokens, which the app role cannot touch.
    const reissued = await systemDb.transaction(async (tx): Promise<boolean | ReissueRefusal> => {
      // Locked, so a sign-in racing this either finishes before the old code
      // dies or waits and finds the old code gone — never mints a session after.
      const [target] = await tx
        .select({
          loginCodeHash: users.loginCodeHash,
          passwordHash: users.passwordHash,
          googleId: users.googleId,
          emailVerified: users.emailVerified,
          role: users.role,
        })
        .from(users)
        .where(eq(users.id, linkedUserId))
        .for("update");
      if (!target || !canReissueLoginCode(target)) return false;

      // Another teacher's student on the same account? Then this teacher must not
      // end up holding a session that reads that teacher's class (reissueRefusal).
      const [elsewhere] = await tx
        .select({ id: rosterLinks.id })
        .from(rosterLinks)
        .innerJoin(students, eq(students.id, rosterLinks.studentId))
        .where(and(eq(rosterLinks.userId, linkedUserId), ne(students.teacherId, req.user!.id)))
        .limit(1);
      const refusal = reissueRefusal(target, !!elsewhere);
      if (refusal) return refusal;

      await tx.update(users).set({ loginCodeHash: hashLoginCode(loginCode)! }).where(eq(users.id, linkedUserId));
      await tx.delete(refreshTokens).where(eq(refreshTokens.userId, linkedUserId));
      return true;
    });
    if (reissued === "shared_account" || reissued === "not_a_family_account") {
      logger.warn({ teacherId: req.user!.id, studentId, userId: linkedUserId, reason: reissued }, "login code reissue refused");
      res.status(409).json({
        error:
          reissued === "shared_account"
            ? "This account is also linked to another teacher's student, so only the account holder can reset it"
            : "Only a student or parent account can be given a new code",
        code: reissued,
      });
      return;
    }
    if (!reissued) {
      res.status(409).json({
        error: "This account signs in with an email and password, so it can reset its own",
        code: "not_a_code_account",
      });
      return;
    }

    // Names both people and never the code.
    logger.info({ teacherId: req.user!.id, studentId, userId: linkedUserId }, "teacher reissued a login code");
    res.json({ loginCode });
  } catch (err) {
    failRoster(res, err, "reissue login code", "Failed to issue a new code");
  }
});

export default router;
