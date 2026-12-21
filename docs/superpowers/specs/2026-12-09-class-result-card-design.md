# Class-result card on Create — design (draft)

Date: 2026-12-09 · Status: awaiting approval · Mobile only: no API, schema or migration change.

## What it is

A card on the teacher's Create screen, between the lesson band (and the Academy card) and the tools grid:
«ماذا فهم الصف؟». It answers "how did my class do, and what do I do next" without opening the class screen.

## Data (all exists today)

| Need | Source |
| --- | --- |
| Which classes | `useTodayLesson().classes` (already loaded) |
| Per-student overall percent, class gaps, how many evaluations it rests on | `GET /classes/:id/mastery` → `getClassMastery(classId)` |
| Weakest objective, who is under the line, its lesson | `GET /classes/:id/support-groups` → `getSupportGroups(classId)`, first group (the API sorts by most students under the line) |
| The remedial action | `groupWorksheetAction(group)` (services/supportGroups.ts) → `/ai-tools/worksheet` on that objective's lesson, the same route the class screen's «ورقة علاجية» uses |

Levels per student, from the student's overall percent over marked, non-provisional papers:
- `≥ 80` متقن (`MASTERY_PASS_PERCENT`, lessonProgress.ts)
- `60–79` في الطريق
- `< 60` يحتاج دعماً (`STUDENT_GAP_PERCENT`, classInsights.ts, the same line «مجموعات الدعم» uses, so the card and the class screen agree on who is "under").

Students on the roster with no marked paper (`ClassGroup.studentCount` − `students.length`) are drawn as empty dashed squares and counted as «لم تُصحَّح بعد», never as weak.

## Behaviour

- One card; class chips switch the class. Default class = today's lesson's class (`next.classGroupId`), else the first.
- Squares are not tappable. The card header opens `/classes/[id]`.
- Summary line: «٧ يحتاجون دعماً · ٨ في الطريق · ١٧ متقن»; under it «بناءً على N اختبار/ات مصحَّحة» so the weight of evidence is visible.
- Callout (only when there is a support group): the weakest objective title, «N طلاب دون ٦٠٪»,
  button «ورقة علاجية» → `groupWorksheetAction`. No group, or no lesson to open → no button.
- Only the default class is loaded when Create opens (two requests, not two per class); the others load when their chip is tapped.
- The card is **absent** (not shown empty) when the teacher has no classes, when the default class has no marked paper yet, or when loading it fails (logged; Create stays as it is). A first-run teacher sees no card, which is the first-run state in the mockup. Known limit: if only a *non-default* class has results, the card does not appear on open; the teacher still has it on the class screen.
- Once shown, there is a chip for every class (at most 6, like the existing chips). A tapped class without results shows one line «لا نتائج بعد لهذه الشعبة» instead of the map, so switching chips never makes the card vanish under the teacher's finger.

## Colour, motion, access

- Levels use `useColors()` tokens only (success/primary for متقن, a lighter primary for في الطريق, destructive for يحتاج دعماً). Amber is not used (it means *now*).
- Colour is never the only signal: the three levels have different fills and the weak square carries a diagonal hatch (react-native-svg `Pattern`, already a dependency), and the summary line spells the counts. The map is one `accessibilityRole="image"` element with a label of the counts.
- Wrapped in `Entrance`; the card is a `Surface` (no `overflow: hidden`).

## Units

- `services/classResult.ts` — pure: `levelOf(percent)`, `summarize(mastery, groups, rosterCount)` → `{ squares, counts, evaluationCount, top }`. Tested in `services/__tests__/classResult.test.ts` (boundaries 59.99/60/79.99/80, unmarked students, no groups, empty class).
- `hooks/useClassResult.ts` — loads both calls for a class, cancels on class change/unmount, returns `{status, summary}`.
- `components/today/ClassResultCard.tsx` — rendering only.
- Mounted in `PhoneToday.tsx`, and in `LessonWorkspace` (desktop) next to the tools, so the two layouts do not drift. Lesson logic stays in `useTodayLesson`.
- i18n: AR + EN strings in `services/i18n.ts`.
- `WHATS_NEW` entry in `services/whatsNew.ts` (visible to teachers; route `/` or the Create tab), dated the day it merges.

## Not in this change

- Grouping the tools by قبل / أثناء / بعد الحصة (separate step).
- A per-exam view or a student×objective heatmap (would need a new endpoint).
- Any generation: «ورقة علاجية» only navigates to the existing worksheet screen.
- The first-run checklist (the card's absence is its first-run state).

## Verification plan

Unit tests above; `pnpm run typecheck`; mobile `pnpm test`; look at it in `pnpm run dev:mobile:web` on phone and desktop widths, light and dark, RTL, with seeded results for a class (and with none). Stated honestly in the PR if the visual check was not possible.

## Open question

The squares are per **student overall** (all marked papers this term), not per exam. That matches «مجموعات الدعم» but is not "how did the last test go". Per-exam would mean choosing which exam; deliberately not done here.
