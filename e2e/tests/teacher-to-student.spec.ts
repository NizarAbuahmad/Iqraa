import { expect, test } from "@playwright/test";
import { resetRateLimits } from "../helpers/db";
import { cspViolations, pinLocale, signUpAndVerify } from "../helpers/journey";

/**
 * The journey a teacher actually takes, end to end, against the real API and
 * a real Postgres:
 *
 *   sign up → verify email → pick subjects → create a class → add students →
 *   generate an exam → turn on instant feedback → publish it → a student (no
 *   account) opens the link, hands it in and sees right and wrong per question
 *   → the teacher sees the attempt.
 *
 * It exists because every unit test can pass while this is broken — a route
 * that 503s, a screen that never renders, a gate that bounces a new user.
 * Assertions are deliberately about "did it arrive", not about wording or
 * scores, so copy edits do not break it.
 *
 * The shareable "quiz" is an Evaluation (`/evaluations/new`), not the
 * ai-tools quiz — that one can only be exported, never sent to students.
 */

const STUDENTS = ["Student One", "Student Two"];

// pinLocale and signUpAndVerify are shared with tour.spec.ts: ../helpers/journey.ts.

test("teacher publishes an exam and a student hands it in", async ({ browser }) => {
  await resetRateLimits();
  const email = `e2e-${Date.now()}@example.com`;

  const teacherCtx = await browser.newContext();
  await pinLocale(teacherCtx);
  const teacher = await teacherCtx.newPage();

  await test.step("sign up and verify email", async () => {
    await signUpAndVerify(teacher, email);
    // A brand-new teacher is gated onto subject setup before anything else.
    await expect(teacher).toHaveURL(/setup-subjects/);
  });

  await test.step("pick Grade 10 mathematics", async () => {
    await teacher.getByText("Grade 10", { exact: true }).click();
    await teacher.getByText("Mathematics", { exact: true }).click();
    await teacher.getByText("Show my curriculum", { exact: true }).click();
    await expect(teacher).not.toHaveURL(/setup-subjects/);
  });

  await test.step("create a class", async () => {
    await teacher.goto("/classes");
    // Roster writes are blocked until the teacher confirms the school has parental consent.
    await teacher.getByText("I confirm", { exact: true }).click();
    await teacher.getByRole("button", { name: "New class" }).first().click();
    await teacher.getByPlaceholder("e.g. Grade 10 Math A").fill("E2E Class");
    await teacher.getByText("Create class", { exact: true }).click();
    // Creating a class opens it; the list screen stays mounted underneath, so assert on the route.
    await expect(teacher).toHaveURL(/\/classes\/[0-9a-f-]{36}/);
    await expect(teacher.getByText("No students in this class")).toBeVisible();
  });

  await test.step("add students", async () => {
    await teacher.getByRole("button", { name: "Add students" }).first().click();
    // Real keystrokes: a multiline React Native Web input ignores a bare fill() — the
    // button below stays disabled because the app never saw a change event.
    const names = teacher.getByPlaceholder("One name per line, or separated by commas");
    await names.click();
    await names.pressSequentially(STUDENTS.join(", "));
    await teacher.getByText("Add to class", { exact: true }).click();
    for (const name of STUDENTS) await expect(teacher.getByText(name).first()).toBeVisible();
  });

  await test.step("open the exam builder", async () => {
    // A slow first request leaves this screen on "Could not load the evaluation" with no
    // retry button, so reloading is what a person would do. A endpoint that is actually
    // broken still fails: toPass gives up after two minutes.
    await expect(async () => {
      await teacher.goto("/evaluations/new");
      // Books are listed by Arabic title only, even in the English UI: grade 10 maths, semester 1.
      await teacher.getByText(/الرياضيات.*العاشر.*الأول/).first().click({ timeout: 25_000 });
    }).toPass({ timeout: 120_000 });
    // First lesson of the first unit. A lesson that the offline maths bank can write questions for.
    await teacher.getByText("حل نظام مكوَّن من معادلة خطية ومعادلة تربيعية", { exact: true }).click();
    // Multiple choice only: it is the one type that is marked automatically. Short answer
    // is selected by default and waits for the teacher, which would leave the attempt ungraded.
    await teacher.getByText("Short answer", { exact: true }).click();
  });

  await test.step("generate questions", async () => {
    await teacher.getByText("Create and generate questions", { exact: true }).click();
    // Generation is a server call (45 s client timeout); the app then opens the exam.
    await expect(teacher).toHaveURL(/\/evaluations\/[0-9a-f-]{36}/, { timeout: 60_000 });
    await expect(teacher.getByText("Publish evaluation").first()).toBeVisible();
  });

  await test.step("turn on instant feedback", async () => {
    // On a draft it is kept for publishing, which then releases the results.
    await teacher.getByText("Turn on instant feedback", { exact: true }).click();
    await teacher.getByRole("alert").getByText("Turn on instant feedback").last().click();
    await expect(teacher.getByText("Turn off instant feedback", { exact: true })).toBeVisible({ timeout: 30_000 });
  });

  await test.step("publish", async () => {
    await teacher.getByText("Publish evaluation", { exact: true }).first().click();
    // The in-app confirm dialog reuses the title as its confirm button's text.
    await teacher.getByRole("alert").getByText("Publish evaluation").last().click();
    await expect(teacher.getByText("Student link")).toBeVisible({ timeout: 30_000 });
  });

  await test.step("attach it to the class", async () => {
    // Students pick their name from the class roster, so the exam needs a class.
    await teacher.getByText("Attach it to a class now", { exact: true }).click();
    await teacher.getByText("E2E Class").last().click();
    // Six characters from an alphabet without 0/O/1/I/L — and not the whole sentence around it.
    await expect(teacher.getByText(/^[A-HJKMN-Z2-9]{6}$/)).toBeVisible({ timeout: 30_000 });
  });
  const code = (await teacher.getByText(/^[A-HJKMN-Z2-9]{6}$/).innerText()).trim();

  // A second browser with no session: the student never signs in.
  const studentCtx = await browser.newContext();
  await pinLocale(studentCtx);
  const student = await studentCtx.newPage();
  let questions: { body: { options: { text: string }[] } }[] = [];

  await test.step("student opens the link and picks their name", async () => {
    await student.goto(`/take/${code}`);
    await expect(student.getByText(STUDENTS[0]!, { exact: true })).toBeVisible({ timeout: 60_000 });
    await student.getByText(STUDENTS[0]!, { exact: true }).click();
    const claimed = student.waitForResponse((r) => /\/take\/[^/]+\/claim$/.test(r.url()));
    await student.getByText("Yes, start", { exact: true }).click();
    questions = (await (await claimed).json()).questions;
    expect(questions.length).toBeGreaterThan(0);
  });

  await test.step("student answers every question", async () => {
    for (const [i, q] of questions.entries()) {
      await expect(student.getByText(`Question ${i + 1} of ${questions.length}`)).toBeVisible({ timeout: 30_000 });
      // The bank draws different options each run, so read them from the API; the screen
      // wraps parts of them in invisible bidi marks, which the pattern tolerates.
      const option = q.body.options[0].text as string;
      const bidi = "[\\u2066-\\u2069]*";
      // Anchored to the whole element: an option is its own text node, and a short
      // option («1», «(2, 3)») unanchored also matches the stem above it — the click
      // then lands on the stem and the question stays unanswered.
      const body = [...option].map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(bidi);
      await student
        .getByText(new RegExp(`^${bidi}${body}${bidi}$`))
        .first()
        .click();
      await student.getByText(i === questions.length - 1 ? "Review" : "Next", { exact: true }).click();
    }
    await expect(student.getByText("You have answered every question.")).toBeVisible();
  });

  await test.step("student hands it in", async () => {
    await student.getByText("Hand in", { exact: true }).click();
    await expect(student.getByText("Handed in", { exact: true })).toBeVisible({ timeout: 60_000 });
  });

  await test.step("student sees what they got right and wrong", async () => {
    // Instant feedback: one card per question with a verdict, and no correct answer yet.
    await expect(student.getByText("What you got right and wrong", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(student.getByText(/^(Correct|Wrong|Partly correct)$/).first()).toBeVisible();
    await expect(student.getByText("Correct answer", { exact: true })).toHaveCount(0);
  });

  await test.step("teacher sees the attempt", async () => {
    await teacher.getByText("Results dashboard", { exact: true }).click();
    // The attempt arrived and was marked. Not asserting a score: the test picks the
    // first option of each question, which is not necessarily the right one.
    await expect(teacher.getByText("1 of 1 students marked")).toBeVisible({ timeout: 60_000 });
    await expect(teacher.getByText(STUDENTS[0]!, { exact: true })).toBeVisible();
  });

  // The build is served with the real Content-Security-Policy (serve.mjs): nothing a teacher
  // or a student did above may have been blocked by it.
  expect(cspViolations(teacherCtx), "CSP violations on the teacher's pages").toEqual([]);
  expect(cspViolations(studentCtx), "CSP violations on the student's pages").toEqual([]);

  await teacherCtx.close();
  await studentCtx.close();
});
