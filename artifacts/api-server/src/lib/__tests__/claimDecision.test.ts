/**
 * What this guards: who a code is allowed to attach to whom.
 *
 * A class join code is one string handed to thirty families, so the three rules
 * below are the only thing standing between "the roster" and "any name on it".
 * They are checked here rather than through the routes because importing
 * anything that reaches @workspace/db needs a live database (see the header of
 * ../claimDecision.ts) — this file imports the decision alone, no pool, no
 * DATABASE_URL.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { decideClaim, isCodeLive, type ClaimInput } from "../claimDecision.ts";

const NOW = new Date("2026-09-05T12:00:00Z");
const LIVE = new Date("2026-10-05T12:00:00Z");
const DEAD = new Date("2026-08-05T12:00:00Z");

/** Nothing found, nothing linked, nobody in any class — each test opts into what it needs. */
const base: ClaimInput = {
  now: NOW,
  role: "parent",
  student: null,
  classGroup: null,
  isMember: async () => false,
  hasSelfLink: async () => false,
  hasGuardianLink: async () => false,
};

const decide = (over: Partial<ClaimInput>) => decideClaim({ ...base, ...over });

describe("per-student claim codes", () => {
  it("resolves without a studentId, exactly as before class codes existed", async () => {
    const got = await decide({ student: { id: "stu-1", expiresAt: LIVE } });
    assert.deepEqual(got, { ok: true, studentId: "stu-1", relation: "guardian", viaClassCode: false });
  });

  it("ignores a studentId sent alongside one — the code already names its student", async () => {
    const got = await decide({
      student: { id: "stu-1", expiresAt: LIVE },
      requestedStudentId: "stu-99",
    });
    assert.deepEqual(got, { ok: true, studentId: "stu-1", relation: "guardian", viaClassCode: false });
  });

  it("refuses an expired one", async () => {
    const got = await decide({ student: { id: "stu-1", expiresAt: DEAD } });
    assert.equal(got.ok, false);
    assert.equal(got.ok === false && got.status, 400);
  });

  it("refuses one that was never given an expiry", async () => {
    const got = await decide({ student: { id: "stu-1", expiresAt: null } });
    assert.equal(got.ok, false);
  });
});

describe("class join codes", () => {
  // A parent can no longer link through a class code (see "a parent never links
  // through a class code" below), so the mechanics of picking a name off the
  // list are a student's, and are tested as one.
  const decide = (over: Partial<ClaimInput>) => decideClaim({ ...base, role: "student", ...over });
  const classGroup = { id: "cls-1", expiresAt: LIVE };
  const inClass: Partial<ClaimInput> = { classGroup, isMember: async () => true };

  it("refuses a live code with no name picked, and says so distinctly", async () => {
    const got = await decide({ classGroup });
    assert.equal(got.ok, false);
    assert.equal(got.ok === false && got.status, 400);
    // Not the "invalid or expired" wording: the code worked, the joiner just
    // has one more step, and telling them otherwise sends them back to the
    // teacher for a code that was fine.
    assert.match(got.ok === false ? got.error : "", /name/i);
  });

  it("refuses a name that is not on this class list", async () => {
    const got = await decide({ classGroup, requestedStudentId: "stu-9", isMember: async () => false });
    assert.equal(got.ok, false);
    assert.equal(got.ok === false && got.status, 400);
  });

  it("resolves a member name", async () => {
    const got = await decide({ ...inClass, requestedStudentId: "stu-1" });
    assert.deepEqual(got, { ok: true, studentId: "stu-1", relation: "self", viaClassCode: true, classGroupId: classGroup.id });
  });

  it("refuses an expired class code even when the name is a real member", async () => {
    const got = await decide({
      classGroup: { id: "cls-1", expiresAt: DEAD },
      requestedStudentId: "stu-1",
      isMember: async () => true,
    });
    assert.equal(got.ok, false);
  });

  it("checks membership against the class the code belongs to", async () => {
    const seen: Array<[string, string]> = [];
    await decide({
      classGroup,
      requestedStudentId: "stu-1",
      isMember: async (studentId, classGroupId) => {
        seen.push([studentId, classGroupId]);
        return true;
      },
    });
    assert.deepEqual(seen, [["stu-1", "cls-1"]]);
  });

  it("never asks about membership on the per-student path", async () => {
    let asked = false;
    await decide({
      student: { id: "stu-1", expiresAt: LIVE },
      isMember: async () => {
        asked = true;
        return false;
      },
    });
    assert.equal(asked, false);
  });
});

describe("one account per student", () => {
  const classGroup = { id: "cls-1", expiresAt: LIVE };

  it("refuses a second student on the same name, with 409", async () => {
    const got = await decide({
      role: "student",
      classGroup,
      requestedStudentId: "stu-1",
      isMember: async () => true,
      hasSelfLink: async () => true,
    });
    assert.equal(got.ok, false);
    assert.equal(got.ok === false && got.status, 409);
  });

  it("a student account does not stop a parent claiming the same name with the child's own code", async () => {
    const got = await decide({
      role: "parent",
      student: { id: "stu-1", expiresAt: LIVE },
      hasSelfLink: async () => true,
    });
    assert.deepEqual(got, { ok: true, studentId: "stu-1", relation: "guardian", viaClassCode: false });
  });

  it("still lets a teacher add the second parent with that child's own code", async () => {
    const got = await decide({
      role: "parent",
      student: { id: "stu-1", expiresAt: LIVE },
      hasGuardianLink: async () => true,
    });
    assert.deepEqual(got, { ok: true, studentId: "stu-1", relation: "guardian", viaClassCode: false });
  });

  it("does not ask about parents when the claimant is a student", async () => {
    let asked = false;
    await decide({
      role: "student",
      classGroup,
      requestedStudentId: "stu-1",
      isMember: async () => true,
      hasGuardianLink: async () => {
        asked = true;
        return true;
      },
    });
    assert.equal(asked, false);
  });

  it("never asks about a roster name for a parent on the class code, so the list leaks nothing about parents", async () => {
    const asked: string[] = [];
    const got = await decide({
      role: "parent",
      classGroup,
      requestedStudentId: "stu-7",
      isMember: async id => {
        asked.push(`member:${id}`);
        return true;
      },
      hasGuardianLink: async id => {
        asked.push(`guardian:${id}`);
        return false;
      },
    });
    assert.equal(got.ok === false && got.code, "claim_parent_needs_student_code");
    assert.deepEqual(asked, []);
  });

  it("guards the per-student code path too", async () => {
    const got = await decide({
      role: "student",
      student: { id: "stu-1", expiresAt: LIVE },
      hasSelfLink: async () => true,
    });
    assert.equal(got.ok === false && got.status, 409);
  });

  it("checks the link against the picked name, not the code", async () => {
    const seen: string[] = [];
    await decide({
      role: "student",
      classGroup,
      requestedStudentId: "stu-7",
      isMember: async () => true,
      hasSelfLink: async id => {
        seen.push(id);
        return false;
      },
    });
    assert.deepEqual(seen, ["stu-7"]);
  });
});

describe("no code at all", () => {
  it("refuses when neither lookup matched", async () => {
    const got = await decide({ requestedStudentId: "stu-1" });
    assert.equal(got.ok, false);
    assert.equal(got.ok === false && got.status, 400);
  });
});

describe("a parent never links through a class code", () => {
  // The class code is one string written on a board, and anyone can register an
  // account as a parent. Without this, a classmate could pick any child that had
  // no parent yet and be linked at once, with no teacher in the loop.
  const classGroup = { id: "cls-1", expiresAt: LIVE };

  it("is refused with a code the app already translates, whatever name is picked", async () => {
    for (const requestedStudentId of ["stu-1", undefined]) {
      const got = await decide({ role: "parent", classGroup, requestedStudentId, isMember: async () => true });
      assert.equal(got.ok, false);
      assert.equal(got.ok === false && got.status, 400);
      assert.equal(got.ok === false && got.code, "claim_parent_needs_student_code");
    }
  });

  it("is told so before being asked for a name", async () => {
    const got = await decide({ role: "parent", classGroup });
    assert.equal(got.ok === false && got.code, "claim_parent_needs_student_code");
  });

  it("still gets 'invalid' for a code that matches nothing, so the refusal is not an oracle for live class codes", async () => {
    const got = await decide({ role: "parent", requestedStudentId: "stu-1" });
    assert.equal(got.ok === false && got.code, "claim_code_invalid");
    const expired = await decide({ role: "parent", classGroup: { id: "cls-1", expiresAt: DEAD } });
    assert.equal(expired.ok === false && expired.code, "claim_code_invalid");
  });

  it("links with the child's own code, as before", async () => {
    const got = await decide({ role: "parent", student: { id: "stu-1", expiresAt: LIVE } });
    assert.deepEqual(got, { ok: true, studentId: "stu-1", relation: "guardian", viaClassCode: false });
  });

  it("does not change a student on the class code", async () => {
    const got = await decide({ role: "student", classGroup, requestedStudentId: "stu-1", isMember: async () => true });
    assert.equal(got.ok, true);
  });
});

describe("machine-readable rejection codes", () => {
  // The app is Arabic-first and this server answers in English, so every
  // rejection carries a `code` the screen can translate. Without one the
  // client had nothing to branch on and printed the English sentence — which
  // is how "Choose your name from the class list" reached a parent in the
  // middle of an otherwise Arabic screen.
  // Class-code mechanics are a student's; the parent's refusal has its own case below.
  const decide = (over: Partial<ClaimInput>) => decideClaim({ ...base, role: "student", ...over });
  const classGroup = { id: "cls-1", expiresAt: LIVE };
  const codeOf = (got: Awaited<ReturnType<typeof decide>>) =>
    got.ok === false ? got.code : undefined;

  it("codes a code that matched nothing", async () => {
    assert.equal(codeOf(await decide({ requestedStudentId: "stu-1" })), "claim_code_invalid");
  });

  it("codes an expired per-student code the same way", async () => {
    assert.equal(codeOf(await decide({ student: { id: "stu-1", expiresAt: DEAD } })), "claim_code_invalid");
  });

  it("codes a live class code with no name picked distinctly from invalid", async () => {
    assert.equal(codeOf(await decide({ classGroup })), "claim_needs_name");
  });

  it("codes a name that is not on the class list", async () => {
    const got = await decide({ classGroup, requestedStudentId: "stu-9", isMember: async () => false });
    assert.equal(codeOf(got), "claim_name_not_in_class");
  });

  it("codes a student name already held by an account", async () => {
    const got = await decide({
      role: "student",
      classGroup,
      requestedStudentId: "stu-1",
      isMember: async () => true,
      hasSelfLink: async () => true,
    });
    assert.equal(codeOf(got), "claim_already_linked");
  });

  it("codes a parent on a class code as needing the child's own code", async () => {
    const got = await decide({
      role: "parent",
      classGroup,
      requestedStudentId: "stu-1",
      isMember: async () => true,
    });
    assert.equal(codeOf(got), "claim_parent_needs_student_code");
  });
});

describe("isCodeLive", () => {
  // Exported for GET /students/:id/claim-code, which asks the identical
  // question outside decideClaim: not "does this code resolve to a student"
  // but "is the code I already have still good enough to show". Tested
  // directly because that route depends on it on its own, not through decide().
  it("treats a missing expiry as not live", () => {
    assert.equal(isCodeLive(null, NOW), false);
  });

  it("distinguishes past from future against the given `now`", () => {
    assert.equal(isCodeLive(DEAD, NOW), false);
    assert.equal(isCodeLive(LIVE, NOW), true);
  });

  it("defaults `now` to the real clock when the caller omits it", () => {
    assert.equal(isCodeLive(new Date(Date.now() - 1000)), false);
    assert.equal(isCodeLive(new Date(Date.now() + 60_000)), true);
  });
});
