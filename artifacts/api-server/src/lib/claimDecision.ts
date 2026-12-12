/**
 * The rules that decide whether a code may link somebody to a roster row, with
 * no database attached.
 *
 * Split out of rosterClaim.ts rather than living beside the queries because
 * `@workspace/db` throws at import when DATABASE_URL is unset and constructs a
 * pg.Pool when it is (lib/db/src/index.ts) — which is why this repo has no
 * DB-backed tests at all. Anything importing rosterClaim.ts to test these rules
 * would need a live database. Three of them are trust-boundary rules — code
 * expiry, class membership, and one-account-per-student — so "untestable
 * forever" was not an acceptable place to leave them.
 *
 * The two lookups arrive as functions instead of precomputed booleans. Which
 * student a code resolves to is *itself* one of the decisions here, so a caller
 * passing `hasSelfLink` up front would have to work out the target first and
 * would end up duplicating this branching to do it. Injected, each query runs
 * once, only on the path that needs it, and a test hands over a plain stub.
 */

/** Mirrors `RosterLinkRelation` in @workspace/db. Restated rather than imported: importing it would drag in the pool this module exists to avoid. */
export type ClaimRelation = "self" | "guardian";

export type ClaimRole = "student" | "parent";

export type ClaimResolution =
  | {
      ok: true;
      studentId: string;
      relation: ClaimRelation;
      /**
       * The name was picked off a class code's shared list rather than named by
       * a per-student code. The route needs it to re-check the one-parent rule
       * under the row lock — see `hasGuardianLink`.
       */
      viaClassCode: boolean;
      /**
       * The class whose code was used — set only when `viaClassCode`. A held
       * request is about a class, and the roster row may sit in several of the
       * teacher's classes, so the teacher's push opens this one
       * (lib/joinRequestNotify.ts).
       */
      classGroupId?: string;
    }
  | { ok: false; status: number; error: string; code: ClaimErrorCode };

/**
 * What the screen branches on. The `error` strings below are English and this
 * app is Arabic-first, so a client that printed them put an English sentence
 * in the middle of an Arabic screen — carry the code and let the screen choose
 * the wording (the same contract `RosterError` states on the app side).
 */
export type ClaimErrorCode =
  | "claim_code_invalid"
  | "claim_needs_name"
  | "claim_name_not_in_class"
  | "claim_already_linked"
  | "claim_guardian_taken"
  | "claim_parent_needs_student_code";

/** Every rejection a caller may show. Kept in one place so the wording can't drift between the two callers. */
const INVALID = { ok: false, status: 400, code: "claim_code_invalid", error: "That code is invalid or has expired" } as const;
const NEEDS_NAME = { ok: false, status: 400, code: "claim_needs_name", error: "Choose your name from the class list" } as const;
const NOT_IN_CLASS = { ok: false, status: 400, code: "claim_name_not_in_class", error: "That name is not on this class list" } as const;
const ALREADY_LINKED = { ok: false, status: 409, code: "claim_already_linked", error: "This student is already linked to an account" } as const;
const PARENT_NEEDS_STUDENT_CODE = { ok: false, status: 400, code: "claim_parent_needs_student_code", error: "Ask the teacher for the code written for your child" } as const;
const GUARDIAN_TAKEN = { ok: false, status: 409, code: "claim_guardian_taken", error: "A parent account is already linked to this student" } as const;

export interface ClaimInput {
  now: Date;
  role: ClaimRole;
  /** Which roster row the joiner picked. Only meaningful for a class code; ignored by a per-student one, which names its own student. */
  requestedStudentId?: string | undefined;
  /** The `students` row whose claimCode matched, if any. */
  student: { id: string; expiresAt: Date | null } | null;
  /** The `class_groups` row whose joinCode matched, if any. */
  classGroup: { id: string; expiresAt: Date | null } | null;
  isMember: (studentId: string, classGroupId: string) => Promise<boolean>;
  /**
   * Whether some account OTHER than the caller already holds this student's
   * self link. Same rule as `hasGuardianLink`: counting the caller's own link
   * told a student re-entering their own code that the name belonged to
   * another account. The claim transaction in `auth.ts` already excluded the
   * caller; this answer, given first, did not.
   */
  hasSelfLink: (studentId: string) => Promise<boolean>;
  /**
   * Whether some account OTHER than the caller already holds a guardian link to
   * this student. The caller's own link must not count, or a parent re-sending
   * a claim they already made would be told the name was taken by themselves.
   */
  hasGuardianLink: (studentId: string) => Promise<boolean>;
}

/**
 * Whether a code (per-student or class-wide — both just have an expiry
 * column) is still redeemable.
 *
 * Exported, not private, because `GET /students/:id/claim-code` needs the
 * identical check outside `decideClaim`: the teacher isn't resolving a code
 * to a student, they're asking "is the code I already have still good" so the
 * screen can decide whether to show it or the empty state. One function keeps
 * the two questions from ever disagreeing about what "still good" means.
 */
export function isCodeLive(expiresAt: Date | null, now: Date = new Date()): boolean {
  return !!expiresAt && expiresAt > now;
}

const live = isCodeLive;

export async function decideClaim(input: ClaimInput): Promise<ClaimResolution> {
  const { now, role, requestedStudentId, student, classGroup } = input;
  const relation: ClaimRelation = role === "student" ? "self" : "guardian";

  // A per-student code names its own student, so it never needs a picked name
  // and ignores one that was sent anyway. Checked first: on the (roughly 1 in
  // 887M) chance the two unique indexes mint the same 6 characters, the
  // narrower code — one student, 30 days — is the safer one to honour.
  const target = live(student?.expiresAt ?? null, now)
    ? student!.id
    : live(classGroup?.expiresAt ?? null, now)
      ? requestedStudentId
      : null;

  if (target === null) return INVALID;
  // A parent never links through the class code. It is one string written on a
  // board for a whole room, and anyone can register an account as a "parent":
  // before this, a classmate could do exactly that, pick any child on the
  // class list that had no parent yet, and be linked at once — to that child's
  // marks, homework and the teacher's messages — locking the real parent out
  // (claim_guardian_taken). A student's class-code claim waits for the teacher
  // (`claimNeedsApproval`); there is no such queue for a parent, so the parent
  // uses the code the teacher wrote for the child, which names its own student.
  // Checked before the name is asked for, so a parent is told this at once
  // rather than after picking a name that will not be accepted.
  if (relation === "guardian" && !live(student?.expiresAt ?? null, now)) return PARENT_NEEDS_STUDENT_CODE;
  // A live class code with no name picked. Distinct from INVALID on purpose:
  // the code worked, the joiner just has one more step.
  if (target === undefined) return NEEDS_NAME;

  // Only reached on the class-code path — a per-student code already named its
  // own student, so there is nothing to verify it against.
  const viaClassCode = !live(student?.expiresAt ?? null, now);
  if (viaClassCode) {
    if (!(await input.isMember(target, classGroup!.id))) return NOT_IN_CLASS;

    // Not reached for a parent any more (refused above); kept as a backstop for
    // the day a held-for-approval parent flow lets one through.
    // One parent per name on the shared list. A class code is one string handed
    // to a whole class and its picker lists every child's name, so before this
    // anyone holding it could pick a child that already had a parent and read
    // that child's letters too. The name stays on the list, marked taken; the
    // second parent of the same child is added on purpose, by the teacher, with
    // that child's own code (the branch above this one, which is not limited).
    if (relation === "guardian" && (await input.hasGuardianLink(target))) return GUARDIAN_TAKEN;
  }

  // One student, one self-link. A second sibling or friend trying the same code
  // as a student is refused. Guardians are limited only on the class-code path,
  // above; a per-student code from the teacher may add another.
  if (relation === "self" && (await input.hasSelfLink(target))) return ALREADY_LINKED;

  return viaClassCode
    ? { ok: true, studentId: target, relation, viaClassCode, classGroupId: classGroup!.id }
    : { ok: true, studentId: target, relation, viaClassCode };
}

/**
 * Whether a resolved claim waits for the teacher instead of linking at once.
 *
 * Only a student who picked a name off a CLASS code: it is one string shared with
 * a whole room, so nothing proves the person holding it is the child whose name
 * they tapped, and a classmate could take another child's name. A per-student
 * code was given to that child by the teacher, and a parent can only ever use
 * the per-student code (lib/redeemPolicy.ts), so neither is held.
 */
export function claimNeedsApproval(resolved: Extract<ClaimResolution, { ok: true }>): boolean {
  return resolved.relation === "self" && resolved.viaClassCode;
}

/**
 * How many accounts may wait on one name. Several are allowed on purpose — one
 * squatter must not lock the real child out — but not without limit, or a
 * teacher's list becomes a place to spam.
 */
export const MAX_PENDING_CLAIMS_PER_STUDENT = 5;

/** `othersPending` counts the other accounts already waiting on this name, not the caller. */
export function pendingLimitReached(othersPending: number): boolean {
  return othersPending >= MAX_PENDING_CLAIMS_PER_STUDENT;
}
