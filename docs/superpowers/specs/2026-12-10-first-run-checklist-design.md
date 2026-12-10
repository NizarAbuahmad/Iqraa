# First-run checklist on Create — design (draft)

Date: 2026-12-10 · Status: awaiting approval · Mobile only: no API, schema or migration change.

Step 4 of the redesign. The mockup is `FirstRun` (the teacher's first use, no results yet).

## What it is

A card on the teacher's Create screen, in the slot where the class-result card sits
(between the lesson band / Academy card and the tools grid), for a teacher who has
not yet reached a first result: «الطريق إلى أول نتيجة», four short steps, one main
button that does the next undone step, and a way to preview what the result will
look like.

One slot, two states: while no class has a marked paper the teacher sees this
checklist; once one does, the checklist disappears and `ClassResultCard` takes its place.

## The four steps and how each is detected

Nothing is stored for the steps themselves: each is derived from data Create already loads
(or one extra read), so it can never disagree with the app.

| # | Step | Done when | Main button |
| --- | --- | --- | --- |
| 1 | اختيار الصف والمادة | `!needsTeacherSetup(user)` (grades or subjects chosen). The sign-in gate makes this mandatory for a teacher, so on Create it is almost always already done and the card starts at «١ من ٤», as the mockup does. | `/setup-subjects?mode=edit` (only reachable if the gate let someone through) |
| 2 | إنشاء أول مادة لهذا الدرس | saved materials (already loaded by `useTodayLesson`, exposed as `hasMaterial`) is not empty | `/ai-tools/worksheet` on today's lesson (`toolParams`) |
| 3 | إنشاء صف ومشاركة الرمز | `classes.length > 0` (already loaded) | `/classes` |
| 4 | اختبار قصير من ٣ أسئلة | `listEvaluations()` returns one whose status is not `draft` | `/ai-tools/quiz` with `toolParams` (the lesson's own grade and subject) |

Step 4 is the only extra request, and it is only made while the checklist could be on screen.
A failed read leaves step 4 not done and never hides the card (fail towards showing the
way, not towards hiding it).

**The card waits until it knows.** It paints nothing until (a) the device flag is read, (b) the materials and the
classes have been read once (`useTodayLesson().listsRead`, true only after the classes request *succeeded*),
(c) the opening class's result has been read (or there is no class), and (d) the quiz read has answered or failed.
Otherwise a teacher with marked papers would see the checklist for a frame before the result card arrived, or a step
would flip from open to done under the teacher's eye. A failed read of the opening class's *result* keeps the
checklist hidden (it must not say "waiting for answers" beside a results error).

The headline reads «أربع خطوات قصيرة، وتصلك أول نتيجة عن صفك»; with all four done it reads
«كل شيء جاهز. بانتظار إجابات الطلاب». The progress line is «أنجزت N من ٤».

Steps are not forced in order: a teacher may have a class before a material. The main button is
always the first step that is not done.

## When it shows

Shown while all of these hold:
- the account is a teacher (the card sits on the teacher's Create, as the result card does);
- no class has a marked paper (`ClassResultCard`'s `shown` is false) — see "Handing over" below;
- it was not closed for this account on this device;
- the first-run tour is not on screen (`useTourActive()`), so its rings do not land beside it.

A close button («إخفاء») stores `@iqra_first_run_done_v1:<userId>` on the device, like the tour
flag. It is the only thing persisted. There is no "reopen" control: Profile → «ما الجديد» and the
tools grid are still there, and the card has done its job once the first result exists.

### Handing over to the result card

`useClassResult` already knows when the opening class has a marked paper (`shown`). The checklist
needs the same fact, so the hook is called once, by a new `CreateResultSlot` that both layouts mount in the
result card's place; it gives the result to `ClassResultCard` (now presentational, taking `result` as a prop) and
decides whether to show the checklist instead.

## The demo toggle: «جرّب بصف تجريبي» (local preview only)

A button on the card shows what the result will look like, with made-up data, **entirely on the
device**:

- No class is created, nothing is sent to or read from the server, nothing is saved. It is a
  `useState` on the card.
- The preview is `ClassResultCard`'s own map drawn from a fixed synthetic summary
  (17 mastered, 8 on the way, 7 need support, plus the weakest objective with «ورقة علاجية»).
  The synthetic summary is built through `summarizeClass`'s output shape, so the preview cannot drift from the real card.
- It is unmistakably fake: a «تجريبي · صف وهمي» chip where the class chip would be, and the line
  «هذه بيانات وهمية لتجربة الشكل فقط» under the map. The «ورقة علاجية» button is shown but inert in the
  preview (it explains itself instead of generating anything).
- It disappears when toggled off, when the card is closed or when a real result arrives.

It is a separate presentational piece (`ClassResultView`) used by both the real card and the preview, so
the preview is the real drawing with different input, never a second copy of the layout.

Rejected: creating a real sample class on the server. It would need a route, seeded students and marks,
a way to delete it, and a guarantee that fake rows never reach a family, a school's numbers or the
shared artifact pool. That is a separate project and not needed to show the shape.

## Colour, motion, access

- `useColors()` tokens only, a `Surface`, `Entrance`, `PressableScale`; no `palette`, no `overflow: 'hidden'`.
- Done steps: a filled check (`checkmark-circle`) plus the label struck lighter; not-done steps an empty
  circle with the number. Colour is never the only signal.
- The main button is the primary fill (`colors.primary` / `primaryForeground`). Amber is not used
  (it means *now*).
- The step list is one group with `accessibilityLabel` «أنجزت N من ٤»; each row carries its done/not-done state
  as text, and the toggle uses `aria-pressed`.
- Touch targets ≥ 44.

## Units

- `services/firstRun.ts` — pure: `firstRunSteps({ hasAssignments, hasMaterial, hasClass, hasPublishedQuiz })`
  → `{ steps, doneCount, next, allDone }`, `shouldShowFirstRun({ isTeacher, resultShown, closed, tourActive })`,
  `hasPublishedQuiz`, `firstRunClosedKey`, and `demoClassSummary()` (the preview's numbers, built through the real
  `summarizeClass`). Tested in `services/__tests__/firstRun.test.ts`. The copy lives in `services/i18n.ts`.
- `services/firstRunClosed.ts` — read/write the per-account device flag (like `academyStorage.ts`; a broken store reads
  as closed). The key is built in `firstRun.ts` so it can be tested (AsyncStorage cannot load under `node --test`).
- `hooks/useFirstRun.ts` — the flag, and step 4's read on focus, ignoring a stale answer (the generation pattern of
  `useClassResult`); `ready` is false until both are known.
- `components/today/FirstRunCard.tsx` — the checklist and the toggle. `components/today/ClassResultView.tsx` — extracted
  drawing, used by `ClassResultCard` and by the preview. `components/today/CreateResultSlot.tsx` — the two-state slot.
- `useTodayLesson` gains `hasMaterial` and `listsRead`.
- Mounted in `PhoneToday.tsx` and the desktop `app/(tabs)/index.tsx`, in the result card's slot, so the two layouts agree.
- i18n: AR and EN keys in `services/i18n.ts`. `WHATS_NEW` entry in `services/whatsNew.ts` (teacher, no route, dated the
  day it merges). A «Verified / Not verified» entry at the top of `docs/status-log.md`.

## Not done here (on purpose)

- No change to the first-run tour, the intro carousel or `/setup-grade`.
- No server-side record of progress (the device flag is per device; a second device shows the card again until a
  result exists, which is the same cost the tour accepts).
- No sample data in the database.
- The «بانتظار إجابات الطلاب» state does not poll: it clears the next time Create is focused, when the result card appears.

## Open questions

None blocking. One default to veto: the close button is per device.

Correction to the first draft: it said step 1 counted from `teachingAssignments` and led to `/setup-grade`. That was
wrong on both counts: `/setup-grade` is the student/parent picker, a teacher's is `/setup-subjects`, and a teacher
cannot skip it (`needsTeacherSetup` gates the sign-in), so step 1 is the negation of that gate.

Known limit (the same as the result card's): if only a *non-default* class has marked papers, the card does not
know, so the checklist can show beside a class that already has results. It can be closed, and the result card is on
the class screen.
