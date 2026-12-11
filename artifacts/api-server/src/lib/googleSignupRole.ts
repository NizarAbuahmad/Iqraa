/**
 * The role of an account Google sign-in is about to CREATE (an address with no
 * account yet).
 *
 * It used to read "anything but student or parent" as teacher. The login screen
 * sends no role at all, and the register screen sent none when no pill had been
 * picked, so a student who tapped «Continue with Google» was made a teacher
 * without being asked. While student accounts are on, a new account must now say
 * what it is; the caller answers `role_required` and the screen asks. With them
 * off the product is teacher-only and there is nothing to ask.
 *
 * Only for a NEW account: an existing one keeps its role, and a role sent for it
 * is handled by `googleRoleConflict` / `decideRoleSwitch`.
 *
 * Pure, with no database, so it runs under the bare test runner.
 */
export type NewGoogleAccountRole =
  | { ok: true; role: "teacher" | "parent" | "student" }
  | { ok: false; status: 400; code: "role_required"; error: string };

export function newGoogleAccountRole(rawRole: unknown, studentAccountsOn: boolean): NewGoogleAccountRole {
  if (rawRole === "teacher" || rawRole === "parent" || rawRole === "student") {
    return { ok: true, role: rawRole };
  }
  if (!studentAccountsOn) return { ok: true, role: "teacher" };
  return {
    ok: false,
    status: 400,
    code: "role_required",
    error: "Choose teacher, parent or student to create an account",
  };
}
