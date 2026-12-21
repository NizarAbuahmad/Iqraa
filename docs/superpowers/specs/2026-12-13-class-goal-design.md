# «هدف الصف» — a standing weekly homework goal for a class

Date: 2026-12-13. Status: design, approved in chat on 2026-12-13, awaiting review of this
written spec. One migration (one nullable column), three routes, one pure module, two small
mobile pieces.

## What this is, in one paragraph

A teacher sets one target per class, a percentage («٨٠٪»). Every week (Sunday to Saturday, Amman
time) the app counts the homework that fell due that week and shows how much of it the class
handed in on time, against that target. The teacher sees the numbers on the class screen; the
students linked to the class see a one-line bar on their homework list. Nothing about it
touches marks, mastery, the path, streaks or rankings, and it names no student.

## Decisions this spec rests on

Chosen with the owner on 2026-12-13:

| Question | Decision |
| --- | --- |
| What does it count? | Homework done **on time**. Not practice, not quiz mastery, not a hand-ticked goal. |
| Shape | A **standing weekly goal**: one setting per class, recomputed every week. Not a goal per homework, not a dated challenge. |
| Who sees it | The **teacher and the class's students**. Not parents. |

Settled in design, not asked:

- **No stored results.** The only new stored value is the target. Every week's numbers are
  computed from `homework` and `homework_completions`, so there is no weekly job and nothing to
  go stale.
- **No celebration in this version.** `Celebrate` has five fixed moments
  (`celebrateMoments.test.ts`); a sixth needs its own entry and its own design.
- **No failure state.** A week under the target is shown as a number and nothing else.

## What counts

Everything is per class, per week. A week is **Sunday 00:00 to Saturday 23:59:59.999 Asia/Amman**
(a fixed UTC+3, as in `modules/homework/rules.ts`), named by its Sunday as `YYYY-MM-DD`.

- **Homework in the week:** the class's live homework (`archived_at` null, class not archived)
  whose due day falls in the week. The due day is `dueAtToDueDate(dueAt)`, an Amman calendar date
  compared as a string with `weekStart` and `weekStart + 6`. Never `new Date('YYYY-MM-DD')` and
  never `toISOString()` of a local `Date` (the homework due-date trap in CLAUDE.md).
- **Students counted:** the class's *trackable* students: live roster rows (`students.archived_at`
  null) that are members of the class **and** have a `self` link, the same predicate as
  `classSizes()`'s `trackable` (`hasSelfLink`). A child with no account cannot tick, so is never
  counted as missing. A child who joins mid-week counts for the whole week's homework; a child who
  leaves stops counting at once, like every count in `withCounts`.
- **possible** = homework in the week × trackable students.
- **done on time** = completions of those homework by those students with `done_at <= due_at`.
  A project homework counts through the same row: a hand-in ticks via `tickRows`
  (`lib/homeworkSubmission.ts`), so `done_at` is the hand-in time. A tick taken back and made again
  after the due moment is late, because the row keeps the new `done_at`; that is the existing
  behaviour and this spec does not change it.
- **percent** = `floor(done × 100 / possible)`, and `null` when `possible` is 0. **Reached** is the
  exact integer test `done × 100 >= target × possible`, never the rounded percent, so 79.9% never
  shows as «٨٠٪ ✓».
- The week is "so far": it starts low on Sunday and fills as ticks come in, because homework due
  later in the week is already in the denominator. Last week uses the same rule for `weekStart − 7`.
- Last week is computed live too, so it can still move (a tick taken back, a roster change, a
  homework archived). That is a known limit, not a bug: there is no history table.

The label always says what the number is: ticks the students recorded
(«سجّلوا إنجازه»), not checked work. Nothing here says a student *did* the homework.

## Data

One column, additive, nullable:

```
class_groups.homework_goal_percent  integer  NULL   -- null = no goal
```

Allowed values: 50, 60, 70, 80, 90, 100. Anything else is a 400. The migration is
`ALTER TABLE ... ADD COLUMN` only, so it carries no `destructive-migration: ok` line. No new
table, so `rlsCoverage.test.ts` is unaffected; the plan step must still confirm `iqraa_app`'s
existing grant on `class_groups` covers the new column (a table-level grant does).

## API

All three are path-scoped, with their guards on the route (`mountOrder.test.ts` pins that an
unowned path is a 404, not a 401).

| Route | Who | Does |
| --- | --- | --- |
| `PUT /classes/:id/homework-goal` `{ percent: 50\|60\|70\|80\|90\|100\|null }` | the class's teacher (`TEACHER_ROLES`, `findLiveClass`) | sets or clears the target; answers the same body as the GET |
| `GET /classes/:id/homework-goal` | the class's teacher | `{ target, thisWeek, lastWeek }`, each week `{ weekStart, done, possible, percent, reached }`; `target` null → the card shows «لا يوجد هدف» |
| `GET /student/class-goals` | a student account (same guard family as `GET /student/homework`) | for each live class the account is `self`-linked and a member of, **with a goal and with at least `CLASS_GOAL_MIN_STUDENTS` (5) trackable students**: `{ classGroupId, className, target, thisWeek: { weekStart, percent, reached }, lastWeek: { weekStart, percent } }` |

The student response carries **no counts and no names**: `done`, `possible` and any student id are
never in it, and a route test asserts the exact key set.

### One module, two connections

`modules/homework/classGoal.ts` is pure over its inputs where it can be:

- `weekStartOf(now)` and `weekRange(weekStart)` — Amman Sunday arithmetic, no `Date` local time.
- `tally(rows, target)` — turns `{ dueAt, doneAt | null }` pairs plus a trackable-student count into
  `{ done, possible, percent, reached }`. The integer `reached` test lives here.
- `weekCounts(executor, classId, weekStart)` — the one query, taking the connection as an argument.

The teacher route calls it with `db`, as `withCounts` already does. The student route cannot: a
student's identity cannot read the other students' `homework_completions` rows, so under row-level
security the query would quietly return fewer rows (CLAUDE.md, «Row-level security fails
quietly»). It calls it with `systemDb`, in its own file `routes/studentClassGoals.ts`, which is
**added to the pinned list in `systemDbFiles.test.ts` with that reason**. The class ids it queries
come only from the account's own `self` links, resolved before the aggregate runs, and only the
aggregate leaves the file.

## Privacy

Students are minors and the bar is one number they all share, so:

- Fewer than 5 trackable students → the student route returns nothing for that class (with so
  few, one child's tick moves the bar visibly). The teacher still sees the class.
- Students see a percentage and a target, never `done of possible`.
- Parents are not served it: no route, no screen.
- `possible = 0` (no homework due that week) → `percent` null; the bar says
  «لا واجبات هذا الأسبوع», never «٠٪».

## App

Mobile, no new native module, so `app.json`'s `version` is not bumped.

- **`services/classGoal.ts`** (pure, no `react-native`, explicit `.ts` imports): turns the API
  payloads into display state (`none`, `noHomework`, `progress`, `reached`) and owns the target
  list `[50, 60, 70, 80, 90, 100]`. Arabic digits only at display time.
- **Teacher — `ClassGoalCard`**, at the top of `components/classes/HomeworkTab.tsx` (the class
  screen's «الواجبات» tab, `app/classes/[id]/index.tsx`). A `Stepper` over the target list plus
  «إيقاف الهدف»; the week's bar with «٣٦ من ٤٨» and the target marked on it; one line for last
  week («الأسبوع الماضي ٧٢٪»). Setting or clearing calls the PUT and re-reads.
- **Student — `ClassGoalBar`**, one line above the homework list on `app/(tabs)/school.tsx`:
  «هدف الصف ٨٠٪ · الآن ٦٣٪», one bar per class, nothing when the route returns none. A failed
  request draws nothing and logs; the homework list never waits on it.
- Colours from `useColors()` and `ELEVATION`/`useSurface()`; a card takes `useSurface()` and drops its own
  `borderWidth`; no `palette`. **Amber is not used** (`palette.live` means *now*). Colour is never
  the only signal: the target is a tick mark with a label, and the bar has an
  `accessibilityRole="progressbar"` with its value in words. Entrance motion goes through
  `useReduceMotion()`.
- All copy in `services/locales/ar.ts` and `en.ts`. Never «Iqraa»; the product is «إقرأ».
- **«ما الجديد»:** one entry in `services/whatsNew.ts`, roles `['teacher','student']`, dated the day
  it merges, route a screen both roles may open (`whatsNew.test.ts` checks that). Not a new tool,
  so no `toolId`.

## Testing

- `modules/homework/__tests__/classGoal.test.ts`: week boundaries (Saturday 23:59:59 Amman vs
  Sunday 00:00, an instant that is already "tomorrow" in Amman but still "today" in UTC), `reached`
  at the exact line (79.9% not reached, 80% reached), `possible = 0`, `done_at` one millisecond
  either side of `due_at`.
- `routes/__tests__/classGoal.db.test.ts` (real Postgres, the built bundle):
  an untracked child (no account) is not in `possible`; a child who left the class is not counted;
  an archived homework is not counted; another teacher's class is a 404; a bad percent is a 400;
  a project hand-in counts; a student route answer for a class with 4 trackable students is empty
  and with 5 is not; the student payload's key set is exact (no `done`, `possible`, ids).
- `systemDbFiles.test.ts` gains the new file and its reason; `mountOrder.test.ts` still passes.
- `services/__tests__/classGoal.test.ts`: display states and the target list.
- Before the PR: a browser check on phone width, Arabic and English, light and dark, as teacher
  and as student, against a throwaway database; then the repo's full suites and root typecheck.

## Left out, on purpose

- Parents seeing it.
- A history of past weeks, a table of results, or a weekly job.
- Notifications («وصل الصف إلى هدفه»).
- A `Celebrate` moment.
- Goals on practice or quiz mastery, per-homework targets, or dated challenges.
- Any per-student view, ranking or streak. This spec cannot grow one without a new design
  («مسارك» bans them too).
- Verifying that a tick means the work was done. The app has never done that for homework ticks.

## Risks to watch in the plan

- The student route is a new `systemDb` reader. The pin test and its reason are the guard; the
  plan must keep the query to class ids from the account's own links.
- A mid-week class with little homework swings hard: one homework times five students is five
  ticks. The teacher card shows `done of possible` for that reason.
- If `homework_completions` is ever backfilled or its `done_at` rewritten, last week's number moves.
