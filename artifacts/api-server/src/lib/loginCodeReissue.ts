/**
 * Whether a teacher may reissue an account's login code.
 *
 * Only for an account whose way in IS the code. A Google account and one that
 * never had a code are refused. So is one with a **verified** email and a
 * password: it can reset its own.
 *
 * What changed (2026-10-23): a password alone no longer closes this. A
 * code-only student can add an email and password later (`/auth/add-email`),
 * but the address starts unverified and `/auth/login` needs a verified one, so
 * until the 6-digit code is entered the login code is the only door. A student
 * who mistyped the address and then lost the code was locked out of both, and
 * the teacher's button answered `not_a_code_account`.
 */
export function canReissueLoginCode(target: {
  loginCodeHash: string | null;
  passwordHash: string | null;
  googleId: string | null;
  emailVerified: boolean;
}): boolean {
  if (!target.loginCodeHash || target.googleId) return false;
  if (target.passwordHash && target.emailVerified) return false;
  return true;
}

/**
 * Why a teacher may not reissue THIS account's code even though it is a code
 * account, or null when they may.
 *
 * A reissue deletes the account's sessions and hands the teacher a fresh code
 * that signs in as it. That is fair for the family of the teacher's own
 * student. It is not fair for an account that is also linked to another
 * teacher's student — a parent of two children taught by two teachers is one
 * account with two roster links — because the teacher would then hold a
 * session that reads the OTHER teacher's child's marks, homework and messages.
 * Nor for a role that is not a family's: a code-only account is only ever a
 * student or a parent.
 */
export type ReissueRefusal = "not_a_family_account" | "shared_account";

export function reissueRefusal(
  target: { role: string },
  linkedToAnotherTeachersStudent: boolean,
): ReissueRefusal | null {
  if (target.role !== "student" && target.role !== "parent") return "not_a_family_account";
  if (linkedToAnotherTeachersStudent) return "shared_account";
  return null;
}
