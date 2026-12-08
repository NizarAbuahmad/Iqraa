import { expect, test, type Page } from "@playwright/test";
import { insertSavedMaterial, insertSchoolWithManager, resetRateLimits } from "../helpers/db";
import { pinLocale, signUpAndVerify } from "../helpers/journey";

/**
 * A teacher joins their school, sends a lesson plan to the manager, the manager
 * approves it, and the teacher sees it approved (spec
 * docs/superpowers/specs/2026-12-04-school-manager-design.md):
 *
 *   teacher enters the school code → manager approves the request → teacher is in
 *   → teacher taps «Send to the manager» on a saved plan → manager opens
 *   Reviews, opens it, taps Approve → the teacher's list shows «Approved».
 *
 * The school and its first manager are set up in Postgres (a platform admin's act
 * in production); everything after is driven through the real screens. As in the
 * other journeys it asserts "did it arrive", not copy or scores.
 */

const SCHOOL_NAME = `E2E School ${Date.now()}`;
// Codes are unique, and a local run reuses its database: a fresh one per run.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const JOIN_CODE = Array.from({ length: 8 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");
const PLAN = {
  title: `Review plan ${Date.now()}`,
  grade: "Grade 10",
  subject: "Mathematics",
  duration: 45,
  objectives: ["Solve one linear equation"],
  materials: ["Board"],
  introduction: "Start with a question.",
  mainActivity: "Work through two examples.",
  guidedPractice: "Pairs solve three.",
  independentPractice: "Each student solves two.",
  closure: "Summarise the method.",
  assessment: "Exit ticket.",
  differentiation: "Hints for those who need them.",
  homework: "Page 12.",
};

/** A fresh account is held on this screen until it picks a grade and subject; every other route redirects to it. */
async function finishSetup(page: Page) {
  await expect(page).toHaveURL(/setup-subjects/);
  await page.getByText("Grade 10", { exact: true }).click();
  await page.getByText("Mathematics", { exact: true }).click();
  await page.getByText("Show my curriculum", { exact: true }).click();
  await expect(page).not.toHaveURL(/setup-subjects/);
}

test("a teacher joins a school, sends a plan, the manager approves, the teacher sees it approved", async ({ browser }) => {
  // Two sign-ups (password hashing is slow) and a dozen screens after them.
  test.setTimeout(300_000);
  await resetRateLimits();
  const stamp = Date.now();
  const managerEmail = `e2e-mgr-${stamp}@example.com`;
  const teacherEmail = `e2e-tch-${stamp}@example.com`;

  const managerCtx = await browser.newContext();
  const teacherCtx = await browser.newContext();
  await pinLocale(managerCtx);
  await pinLocale(teacherCtx);
  const manager = await managerCtx.newPage();
  const teacher = await teacherCtx.newPage();

  await test.step("two teachers sign up; the first is made the school's manager", async () => {
    await signUpAndVerify(manager, managerEmail);
    await finishSetup(manager);
    await signUpAndVerify(teacher, teacherEmail);
    await finishSetup(teacher);
    await insertSchoolWithManager(managerEmail, { name: SCHOOL_NAME, joinCode: JOIN_CODE });
  });

  await test.step("the second teacher enters the code and sees the waiting state", async () => {
    await teacher.goto("/my-school");
    await teacher.getByPlaceholder("School code").pressSequentially(JOIN_CODE);
    await teacher.getByRole("button", { name: "Join your school" }).click();
    await expect(teacher.getByText("Waiting for the school manager to approve.")).toBeVisible({ timeout: 30_000 });
  });

  await test.step("the manager sees the request and approves it", async () => {
    await manager.goto("/manage-school");
    await expect(manager.getByText("Requests to join", { exact: true })).toBeVisible({ timeout: 30_000 });
    await manager.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(manager.getByText("Requests to join", { exact: true })).toHaveCount(0, { timeout: 30_000 });
  });

  await test.step("the teacher reloads and is in the school", async () => {
    await teacher.goto("/my-school");
    await expect(teacher.getByText(SCHOOL_NAME, { exact: true })).toBeVisible({ timeout: 30_000 });
  });

  const id = await insertSavedMaterial(teacherEmail, { type: "lesson", title: PLAN.title, content: PLAN });

  await test.step("the teacher sends the saved plan to the manager", async () => {
    await teacher.goto(`/workspace/view?id=${id}`);
    await expect(teacher.getByText("Review plan", { exact: false }).first()).toBeVisible({ timeout: 30_000 });
    await teacher.getByRole("button", { name: "Send to the manager" }).first().click();
    await teacher.getByRole("button", { name: "Send", exact: true }).click();
    await expect(teacher.getByText("Sent to the manager.")).toBeVisible({ timeout: 30_000 });
  });

  await test.step("the manager opens it from Reviews and approves", async () => {
    await manager.goto("/manage-school/reviews");
    const row = manager.getByRole("button", { name: new RegExp(PLAN.title) });
    await expect(row).toBeVisible({ timeout: 30_000 });
    await row.click();
    await expect(manager).toHaveURL(/\/manage-school\/reviews\/[0-9a-f-]{36}/);
    await manager.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(manager.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0, { timeout: 30_000 });
  });

  await test.step("the teacher's saved list shows the plan as approved", async () => {
    await teacher.goto("/workspace");
    await expect(teacher.getByText(PLAN.title, { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(teacher.getByText("Approved", { exact: true })).toBeVisible({ timeout: 30_000 });
  });

  await managerCtx.close();
  await teacherCtx.close();
});
