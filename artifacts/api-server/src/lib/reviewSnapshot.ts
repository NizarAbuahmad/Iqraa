/**
 * The frozen copy a school review is about (spec 2026-12-04-school-manager-design.md §2
 * "Snapshots are sanitised on write"). One pure function per source kind. Each BUILDS the
 * snapshot from an allow-list of fields, so a column added to a table later is not copied
 * until someone adds it here; free-form content (a material's `content`, a question's
 * `body`) is scrubbed of forbidden keys at any depth; and `seal` then asserts that no
 * forbidden key survived and that the whole is under the size cap. Pure: the rows are
 * read by lib/reviewSources.ts, the copy is written by lib/schoolReviews.ts.
 */
import { ammanDay } from "./dailyActivity.ts";
import { copyableFormState, redactOwnerNotes } from "./materialShare.ts";

export const SNAPSHOT_MAX_BYTES = 1024 * 1024;

export class SnapshotError extends Error {
  readonly code: "forbidden" | "too_large";
  constructor(code: "forbidden" | "too_large", message: string) {
    super(message);
    this.code = code;
  }
}

/**
 * Keys that identify a student, a code, or an account — whatever else a content blob contains.
 * A key is normalised first (lower-cased, spaces, `_` and `-` removed), so `Share Code`,
 * `share-code` and `ShareCode` are one key. Matched exactly against the set below, or by
 * containing one of the four identifying words. Deliberately NO blanket `student`, `answers`
 * or `score` token: lesson-plan content legitimately has keys like `studentActivities`.
 */
const FORBIDDEN_EXACT = new Set([
  "sharecode", "sharecodes", "sharecodeexpiresat", "joincode", "joincodes", "logincode", "logincodehash",
  "studentid", "studentids", "studentname", "studentemail", "students", "roster", "audience",
  "attempt", "attempts", "attemptid", "attemptids", "completion", "completions", "submission", "submissions",
  "email", "emails", "parentemail", "teacheremail", "password", "passwordhash",
  "classgroupid", "classgroupids", "classid", "userid", "userids", "teacherid", "teacherids",
]);
const FORBIDDEN_CONTAINS = ["email", "password", "sharecode", "joincode", "logincode"];

export function isForbiddenKey(key: string): boolean {
  const n = key.toLowerCase().replace(/[\s_-]/g, "");
  return FORBIDDEN_EXACT.has(n) || FORBIDDEN_CONTAINS.some(w => n.includes(w));
}

export function scrubKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrubKeys);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).filter(([k]) => !isForbiddenKey(k)).map(([k, v]) => [k, scrubKeys(v)]));
  }
  return value;
}

export function assertSafe(value: unknown, path = "$"): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertSafe(v, `${path}[${i}]`));
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      if (isForbiddenKey(k)) throw new SnapshotError("forbidden", `snapshot carries «${k}» at ${path}`);
      assertSafe(v, `${path}.${k}`);
    }
  }
}

export function seal(snapshot: Record<string, unknown>): Record<string, unknown> {
  assertSafe(snapshot);
  if (Buffer.byteLength(JSON.stringify(snapshot), "utf8") > SNAPSHOT_MAX_BYTES) {
    throw new SnapshotError("too_large", "snapshot is too large");
  }
  return snapshot;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);

export interface EvaluationInput {
  title: string; titleAr: string; gradeId: string; subjectId: string; difficulty: string; language: string;
  totalMarks: string; timeLimitMin: number | null; targetQuestionCount: number;
}
export interface QuestionInput {
  orderIndex: number; type: string; body: unknown; expectedAnswer: unknown; rubric: unknown; marks: string;
  competencyKey: string; skill: string | null; difficulty: string; workedSteps: string[] | null;
}

export function evaluationSnapshot(ev: EvaluationInput, questions: QuestionInput[]): Record<string, unknown> {
  return seal({
    kind: "evaluation",
    title: ev.titleAr.trim() || ev.title,
    gradeId: ev.gradeId,
    subjectId: ev.subjectId,
    difficulty: ev.difficulty,
    language: ev.language,
    totalMarks: ev.totalMarks,
    timeLimitMin: ev.timeLimitMin,
    questions: [...questions]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map(q => ({
        type: q.type,
        marks: q.marks,
        competencyKey: q.competencyKey,
        skill: q.skill,
        difficulty: q.difficulty,
        body: scrubKeys(q.body),
        expectedAnswer: scrubKeys(q.expectedAnswer),
        rubric: scrubKeys(q.rubric),
        workedSteps: q.workedSteps,
      })),
  });
}

export interface HomeworkInput {
  title: string; instructions: string; dueAt: Date; requiresSubmission: boolean; resources: unknown[];
}

function homeworkResource(r: unknown): Record<string, unknown> | null {
  if (typeof r !== "object" || r === null) return null;
  const o = r as Record<string, unknown>;
  // `materialId` is deliberately not kept: a manager reads the copy, never the teacher's file.
  if (o.kind === "library") return { kind: "library", source: str(o.source), title: str(o.title), mediaKind: str(o.mediaKind), url: strOrNull(o.url), thumbnailUrl: strOrNull(o.thumbnailUrl) };
  if (o.kind === "material") return { kind: "material", title: str(o.title), type: str(o.type) };
  if (o.kind === "game") return { kind: "game", title: str(o.title), game: str(o.game), lessonId: str(o.lessonId) };
  return null;
}

export function homeworkSnapshot(h: HomeworkInput): Record<string, unknown> {
  return seal({
    kind: "homework",
    title: h.title,
    instructions: h.instructions,
    dueDate: ammanDay(h.dueAt),
    requiresSubmission: h.requiresSubmission,
    resources: h.resources.map(homeworkResource).filter((r): r is Record<string, unknown> => r !== null),
  });
}

export interface SavedMaterialInput {
  type: string; title: string; subject: string; grade: string; topic: string; language: string; content: unknown; formState: unknown;
}

export function savedMaterialSnapshot(m: SavedMaterialInput): Record<string, unknown> {
  return seal({
    kind: "saved_material",
    type: m.type,
    title: m.title,
    subject: m.subject,
    grade: m.grade,
    topic: m.topic,
    language: m.language,
    content: scrubKeys(redactOwnerNotes(m.content, m.formState)),
    formState: scrubKeys(copyableFormState(m.formState)),
  });
}

export interface ClassResourceInput {
  kind: string; librarySource: string | null; title: string; mediaKind: string; url: string | null; thumbnailUrl: string | null;
}

export function classResourceSnapshot(r: ClassResourceInput): Record<string, unknown> {
  return seal({
    kind: "class_resource",
    resourceKind: r.kind,
    librarySource: r.librarySource,
    title: r.title,
    mediaKind: r.mediaKind,
    url: r.url,
    thumbnailUrl: r.thumbnailUrl,
  });
}

export interface TeachingPlanInput {
  title: string; schoolName: string; grades: string; subjectId: string; topics: string; date: string; time: string;
  notes: string; entries: unknown;
}

export function teachingPlanSnapshot(p: TeachingPlanInput): Record<string, unknown> {
  const entries = Array.isArray(p.entries)
    ? p.entries.filter((e): e is { lessonId: string; date: string } =>
        typeof e === "object" && e !== null && typeof (e as { lessonId?: unknown }).lessonId === "string" && typeof (e as { date?: unknown }).date === "string")
        .map(e => ({ lessonId: e.lessonId, date: e.date }))
    : [];
  // `notes` is the owner's free text about their own class (it can name a pupil) — ruling 11, not copied.
  return seal({
    kind: "teaching_plan",
    title: p.title,
    schoolName: p.schoolName,
    grades: p.grades,
    subjectId: p.subjectId,
    topics: p.topics,
    date: p.date,
    time: p.time,
    entries,
  });
}
