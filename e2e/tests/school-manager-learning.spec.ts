import { expect, test, type Page } from "@playwright/test";
import { insertSchoolWithManager, resetRateLimits } from "../helpers/db";
import { pinLocale, signUpAndVerify } from "../helpers/journey";

/**
 * How a school manager learns the app (PR 4 of the school-manager work):
 *
 *   the guide opens signed out → a new manager replays the tour from the
 *   overview's «Quick tour» and walks it to Done → a reload does not start it
 *   → the overview's «School manager’s guide» opens the guide.
 *
 * `pinLocale` sets the device switch (`@iqra_tour_off_v1`), which suppresses the
 * tour's autostart; the replay ignores it, so this journey drives the replay. The
 * school and its first manager are set up in Postgres (a platform admin's act in
 * production), as in school-review.spec.ts. It asserts "did it arrive", never
 * copy beyond a title: the steps and their wording are pinned by
 * services/__tests__/tour*.
 */

const SCHOOL_NAME = `E2E Learning School ${Date.now()}`;
// Codes are unique, and a local run reuses its database: a fresh one per run.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const JOIN_CODE = Array.from({ length: 8 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");

/** A fresh account is held on this screen until it picks a grade and subject; every other route redirects to it. */
async function finishSetup(page: Page) {
  await expect(page).toHaveURL(/setup-subjects/);
  await page.getByText("Grade 10", { exact: true }).click();
  await page.getByText("Mathematics", { exact: true }).click();
  await page.getByText("Show my curriculum", { exact: true }).click();
  await expect(page).not.toHaveURL(/setup-subjects/);
}

test("the guide opens signed out; a manager replays the tour and reaches the guide", async ({ browser }) => {
  // One sign-up (password hashing is slow) and a few screens after it.
  test.setTimeout(240_000);
  await resetRateLimits();

  await test.step("the guide opens signed out", async () => {
    const ctx = await browser.newContext();
    await pinLocale(ctx);
    const page = await ctx.newPage();
    await page.goto("/manager-guide");
    await expect(page.getByRole("heading", { name: "School manager’s guide", exact: true })).toBeVisible();
    await expect(page).toHaveURL(/manager-guide/);
    await ctx.close();
  });

  const ctx = await browser.newContext();
  await pinLocale(ctx);
  const page = await ctx.newPage();
  const tour = page.getByRole("dialog");
  const next = tour.getByRole("button", { name: "Next", exact: true });
  const done = tour.getByRole("button", { name: "Done", exact: true });

  await test.step("a teacher signs up and is made a school's manager", async () => {
    const email = `e2e-mgr-learn-${Date.now()}@example.com`;
    await signUpAndVerify(page, email);
    await finishSetup(page);
    await insertSchoolWithManager(email, { name: SCHOOL_NAME, joinCode: JOIN_CODE });
  });

  await test.step("«Quick tour» walks the manager's tour to Done", async () => {
    await page.goto("/manage-school");
    const replay = page.getByRole("button", { name: "Quick tour", exact: true });
    await expect(replay).toBeVisible();
    // The tour's teachers step points at the teacher rows, which arrive after the page: wait for the manager's own row.
    await expect(page.getByText("· Manager")).toBeVisible();
    await replay.click();
    await expect(tour.getByText("Welcome, school manager", { exact: true })).toBeVisible();
    // Bounded: the manager's tour is five steps; ten means Next never reaches Done.
    for (let i = 0; i < 10 && (await next.count()) > 0; i++) await next.click();
    // A button that merely says Done would also be there if every middle step had
    // been dropped (a target the screen never registered), so the count has to say
    // all of them were reached.
    await expect(tour.getByText("Step 5 of 5", { exact: true })).toBeVisible();
    await done.click();
    await expect(tour).toHaveCount(0);
  });

  await test.step("a reload does not start it on its own", async () => {
    await page.reload();
    await expect(page.getByRole("button", { name: "Quick tour", exact: true })).toBeVisible();
    // This proves only the device switch (`@iqra_tour_off_v1`, set by pinLocale):
    // with it on, nothing autostarts. The rule that a walked tour sets the
    // account's done flag is pinned by services/__tests__/tour.test.ts.
    await page.waitForTimeout(2000);
    await expect(tour).toHaveCount(0);
  });

  await test.step("«School manager’s guide» opens the guide", async () => {
    await page.getByRole("button", { name: "School manager’s guide", exact: true }).click();
    await expect(page).toHaveURL(/\/manager-guide/);
    // The overview stays mounted under the pushed page, its chip included: the page's heading is the guide.
    await expect(page.getByRole("heading", { name: "School manager’s guide", exact: true })).toBeVisible();
  });

  await ctx.close();
});
