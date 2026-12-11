/**
 * What this guards: Google sign-in used to turn any caller who sent no role
 * into a TEACHER when the address had no account yet. The login screen sends no
 * role, and the register screen sent none when no pill was picked, so a student
 * who tapped «Continue with Google» got a teacher account without being asked
 * (reports, 2026-12-11). A brand-new account now needs an explicit role while
 * student accounts are on; with them off the product is teacher-only and the
 * old default is still right.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { newGoogleAccountRole } from "../googleSignupRole.ts";

describe("newGoogleAccountRole", () => {
  it("asks for a role instead of guessing teacher when none was sent", () => {
    for (const raw of [undefined, null, "", "  ", "admin", 7, {}]) {
      assert.deepEqual(newGoogleAccountRole(raw, true), {
        ok: false,
        status: 400,
        code: "role_required",
        error: "Choose teacher, parent or student to create an account",
      }, String(raw));
    }
  });

  it("takes an explicit role as it is", () => {
    for (const role of ["teacher", "parent", "student"]) {
      assert.deepEqual(newGoogleAccountRole(role, true), { ok: true, role });
    }
  });

  it("keeps the teacher default while student accounts are off", () => {
    assert.deepEqual(newGoogleAccountRole(undefined, false), { ok: true, role: "teacher" });
    assert.deepEqual(newGoogleAccountRole("teacher", false), { ok: true, role: "teacher" });
  });

  it("still lets the caller of a parent or student request through, for the route's own disabled check to refuse", () => {
    assert.deepEqual(newGoogleAccountRole("student", false), { ok: true, role: "student" });
  });
});
