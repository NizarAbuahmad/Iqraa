/**
 * The rules for homework that need no database: reading a teacher's input,
 * converting between the calendar day a teacher means and the instant we store,
 * and deciding what state an item is in.
 *
 * The school day is Asia/Amman. Jordan stopped changing its clocks in 2022 and
 * sits at a fixed UTC+3, so "end of the due day" is 20:59:59.999Z of that date
 * — no tz database needed, and no client ever converts a due date itself.
 */
export const TITLE_MAX = 120;
export const INSTRUCTIONS_MAX = 2000;
/** Attached Library items per homework. */
export const RESOURCES_MAX = 10;
/** Families see homework due this many days ago or later; older work drops off. */
export const FAMILY_WINDOW_DAYS = 14;
export const FAMILY_LIMIT = 200;

const AMMAN_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
// Copied from lib/classResource.ts rather than imported: that file pulls in
// @workspace/curriculum, which `node --test` cannot load.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

/** `YYYY-MM-DD` that names a real day → that day's last millisecond in Amman; else null. */
export function dueDateToDueAt(date: unknown): Date | null {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const probe = new Date(Date.UTC(y, m - 1, d));
  // Date.UTC rolls 2026-02-30 into March; a real date survives the round trip.
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return null;
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - AMMAN_OFFSET_MS);
}

/** The Amman calendar date an instant falls on, as `YYYY-MM-DD`. */
export function dueAtToDueDate(dueAt: Date): string {
  return new Date(dueAt.getTime() + AMMAN_OFFSET_MS).toISOString().slice(0, 10);
}

export type HomeworkState = "done" | "overdue" | "open";

export function homeworkState(input: { dueAt: Date; done: boolean; now: Date }): HomeworkState {
  if (input.done) return "done";
  return input.now.getTime() > input.dueAt.getTime() ? "overdue" : "open";
}

/** How far ahead a teacher may set a due date, in Amman calendar days from today (inclusive). Never before today. */
export const DUE_FUTURE_DAYS = 366;
const DUE_RANGE_ERROR = "dueDate must be today or later, and within the next year";

/** `YYYY-MM-DD` plus `days` calendar days (negative goes back). Pure date arithmetic, no clock. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * A due date is in range when, as an Amman calendar day, it falls between
 * today and today + 366 days inclusive ("today" being the Amman date of `now`).
 * Judged on the day, not the instant, so it reads the way a teacher counts. A
 * past day is refused (it was allowed up to 30 days back until 2026-10-17); the
 * far end is only a cap against typos like 2062, not against a deliberate
 * far-off date inside the year.
 */
function dueDateInRange(date: string, now: Date): boolean {
  const today = dueAtToDueDate(now);
  return date >= today && date <= addDays(today, DUE_FUTURE_DAYS);
}

export function familyCutoff(now: Date): Date {
  return new Date(now.getTime() - FAMILY_WINDOW_DAYS * DAY_MS);
}

export interface CreateInput {
  classGroupId: string;
  title: string;
  instructions: string;
  dueAt: Date;
  evaluationId: string | null;
  /** Raw items, each checked by the route (parseClassResourceInput needs @workspace/curriculum). */
  resources: unknown[];
  /** Students hand in a project (photos and a note) instead of just ticking it off. */
  requiresSubmission: boolean;
  /**
   * «تغذية راجعة فورية» for the linked exam; null when the client did not say,
   * which `homeworkFeedbackTarget` reads as ON (an app from before the switch).
   */
  instantFeedback: boolean | null;
}
export interface PatchInput {
  title?: string;
  instructions?: string;
  dueAt?: Date;
  evaluationId?: string | null;
  resources?: unknown[];
  requiresSubmission?: boolean;
  /** Not a homework column: applied to the linked exam (`homeworkFeedbackTarget`). */
  instantFeedback?: boolean;
}
/** `code` is a machine-readable reason a client can branch on; absent for the ordinary field errors. */
type Parsed<T> = { ok: true; value: T } | { ok: false; error: string; code?: string };

/** Machine code for a due date outside the allowed window (POST and PATCH 400 bodies carry it next to `error`). */
export const DUE_RANGE_CODE = "due_date_out_of_range";

/** Machine code of the 409 a PATCH gets when it flips `requiresSubmission` on a homework a student has already started. */
export const SUBMISSION_LOCKED_CODE = "submission_locked";
const DUE_RANGE_FAIL = { ok: false, error: DUE_RANGE_ERROR, code: DUE_RANGE_CODE } as const;

function record(body: unknown): Record<string, unknown> | null {
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

function parseTitle(v: unknown): Parsed<string> {
  if (typeof v !== "string" || v.trim() === "") return { ok: false, error: "title is required" };
  const t = v.trim();
  if (t.length > TITLE_MAX) return { ok: false, error: `title must be at most ${TITLE_MAX} characters` };
  return { ok: true, value: t };
}
function parseInstructions(v: unknown): Parsed<string> {
  if (typeof v !== "string") return { ok: false, error: "instructions must be text" };
  const t = v.trim();
  if (t.length > INSTRUCTIONS_MAX) return { ok: false, error: `instructions must be at most ${INSTRUCTIONS_MAX} characters` };
  return { ok: true, value: t };
}
function parseEvaluationId(v: unknown): Parsed<string | null> {
  if (v === null || v === "") return { ok: true, value: null };
  return isUuid(v) ? { ok: true, value: v } : { ok: false, error: "evaluationId must be an exam id or null" };
}

function parseResources(v: unknown): Parsed<unknown[]> {
  if (!Array.isArray(v)) return { ok: false, error: "resources must be a list" };
  if (v.length > RESOURCES_MAX) return { ok: false, error: `at most ${RESOURCES_MAX} resources` };
  return { ok: true, value: v };
}

function parseRequiresSubmission(v: unknown): Parsed<boolean> {
  return typeof v === "boolean" ? { ok: true, value: v } : { ok: false, error: "requiresSubmission must be true or false" };
}
function parseInstantFeedback(v: unknown): Parsed<boolean> {
  return typeof v === "boolean" ? { ok: true, value: v } : { ok: false, error: "instantFeedback must be true or false" };
}

/**
 * Which exam's «تغذية راجعة فورية» a homework write sets, and to what — or
 * null for none. Homework is practice, so an exam linked to one gets the
 * feedback ON unless the teacher's switch said otherwise (the owner's decision,
 * 2026-12-04). `existingEvaluationId` is the stored link (null on a create).
 *
 * - A newly linked exam (create, or a PATCH that changes the exam) gets the
 *   switch's value, ON when absent.
 * - An edit that keeps the exam sets it only when the switch is sent: older apps
 *   resend the same exam on every edit, and that must not turn the feedback back
 *   on after the teacher switched it off on the exam screen.
 * - Detaching the exam, or a homework with none, sets nothing: the exam's own
 *   setting is the exam screen's business.
 */
export function homeworkFeedbackTarget(
  existingEvaluationId: string | null,
  input: { evaluationId?: string | null; instantFeedback?: boolean | null },
): { evaluationId: string; enabled: boolean } | null {
  const linked = input.evaluationId === undefined ? existingEvaluationId : input.evaluationId;
  if (!linked) return null;
  const isNew = linked !== existingEvaluationId;
  const said = input.instantFeedback ?? undefined;
  if (isNew) return { evaluationId: linked, enabled: said ?? true };
  return said === undefined ? null : { evaluationId: linked, enabled: said };
}

export function parseCreate(body: unknown, now: Date = new Date()): Parsed<CreateInput> {
  const b = record(body);
  if (!b) return { ok: false, error: "A JSON object is required" };
  if (!isUuid(b["classGroupId"])) return { ok: false, error: "classGroupId is required" };
  const title = parseTitle(b["title"]);
  if (!title.ok) return title;
  const instructions = b["instructions"] === undefined ? ({ ok: true, value: "" } as const) : parseInstructions(b["instructions"]);
  if (!instructions.ok) return instructions;
  const dueAt = dueDateToDueAt(b["dueDate"]);
  if (!dueAt) return { ok: false, error: "dueDate must be a real date, YYYY-MM-DD" };
  if (!dueDateInRange(b["dueDate"] as string, now)) return DUE_RANGE_FAIL;
  const evaluationId = b["evaluationId"] === undefined ? ({ ok: true, value: null } as const) : parseEvaluationId(b["evaluationId"]);
  if (!evaluationId.ok) return evaluationId;
  const resources = parseResources(b["resources"] ?? []);
  if (!resources.ok) return resources;
  const requiresSubmission = b["requiresSubmission"] === undefined ? ({ ok: true, value: false } as const) : parseRequiresSubmission(b["requiresSubmission"]);
  if (!requiresSubmission.ok) return requiresSubmission;
  const instantFeedback = b["instantFeedback"] === undefined ? ({ ok: true, value: null } as const) : parseInstantFeedback(b["instantFeedback"]);
  if (!instantFeedback.ok) return instantFeedback;
  return {
    ok: true,
    value: {
      classGroupId: b["classGroupId"],
      title: title.value,
      instructions: instructions.value,
      dueAt,
      evaluationId: evaluationId.value,
      resources: resources.value,
      requiresSubmission: requiresSubmission.value,
      instantFeedback: instantFeedback.value,
    },
  };
}

/**
 * `existing` is the stored row. A due date on the same Amman calendar day as the
 * stored one (not the same instant: a row from SQL or an import may hold any
 * time of day) is not
 * re-bounded: the mobile edit form always resends the date, so bounding it
 * would make every edit of a homework whose day has passed a 400 — a teacher
 * could not fix a typo in an old one. A CHANGED date is still bounded.
 */
export function parsePatch(body: unknown, now: Date = new Date(), existing?: { dueAt: Date }): Parsed<PatchInput> {
  const b = record(body);
  if (!b) return { ok: false, error: "A JSON object is required" };
  const out: PatchInput = {};
  if (b["title"] !== undefined) {
    const r = parseTitle(b["title"]);
    if (!r.ok) return r;
    out.title = r.value;
  }
  if (b["instructions"] !== undefined) {
    const r = parseInstructions(b["instructions"]);
    if (!r.ok) return r;
    out.instructions = r.value;
  }
  if (b["dueDate"] !== undefined) {
    const d = dueDateToDueAt(b["dueDate"]);
    if (!d) return { ok: false, error: "dueDate must be a real date, YYYY-MM-DD" };
    const unchanged = existing !== undefined && dueAtToDueDate(existing.dueAt) === dueAtToDueDate(d);
    if (!unchanged && !dueDateInRange(b["dueDate"] as string, now)) return DUE_RANGE_FAIL;
    out.dueAt = d;
  }
  if (b["evaluationId"] !== undefined) {
    const r = parseEvaluationId(b["evaluationId"]);
    if (!r.ok) return r;
    out.evaluationId = r.value;
  }
  if (b["resources"] !== undefined) {
    const r = parseResources(b["resources"]);
    if (!r.ok) return r;
    out.resources = r.value;
  }
  if (b["requiresSubmission"] !== undefined) {
    const r = parseRequiresSubmission(b["requiresSubmission"]);
    if (!r.ok) return r;
    out.requiresSubmission = r.value;
  }
  if (b["instantFeedback"] !== undefined) {
    const r = parseInstantFeedback(b["instantFeedback"]);
    if (!r.ok) return r;
    out.instantFeedback = r.value;
  }
  if (Object.keys(out).length === 0) return { ok: false, error: "Nothing to change" };
  return { ok: true, value: out };
}
