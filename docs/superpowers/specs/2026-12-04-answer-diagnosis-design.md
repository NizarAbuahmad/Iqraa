# Answer diagnosis — what the class got wrong, and how to reteach it — design

2026-12-04. **Status: design agreed with the owner in conversation; written spec awaiting review. Nothing is built.**

## Why

A teacher who has marked a class's exam already sees *which* objective failed and *who* is under the line
(`classInsights.ts`, `supportGroups.ts`, the «الفجوات» panel in `app/evaluations/[id]/results.tsx`). What the app
does not say is **why** students got it wrong or **how to teach it differently**. The data to say it exists:
`attempt_answers.response` keeps the option each student chose, and `evaluation_questions.body` / `expectedAnswer`
keep the options and the key. The `recommendations` table already carries `generatedBy: 'rule' | 'ai'`, left ready
for AI-written advice that was never built.

Goal: for the objectives the class missed, show the teacher the **wrong answer the class chose** (a count, computed
by code) and a **suggested misconception and reteach** (AI, labelled as a suggestion).

## Decisions taken with the owner

- **Scope of the idea:** insight from student results, as diagnosis (why) plus a reteach plan (how). Not a
  cross-exam trend view and not a pre-class coaching note; both are possible later.
- **Who computes what:** code does all the counting; the AI only explains. A count is never produced or confirmed
  by a model.
- **Question types, v1:** single-answer multiple choice and true/false only. Maths numeric answers (grouping
  equal wrong answers, SymPy slip detection) and free text are later steps.
- **Trigger:** on demand. The tally is free and always shown; the AI runs only when the teacher taps a button.
- **Reteach text:** free-form, shown beside the panel's existing worksheet and warm-up buttons. The AI does not
  name app features.
- **Thresholds:** a pattern needs at least 3 students, at least 25% of those who sat the question, and at
  least 8 finished papers in the class.

## Not in scope

Free-text and written answers; numeric and maths answer grouping; multi-select questions; storing diagnoses;
anything a student or parent sees; a cross-exam or term trend; any change to grading, scoring or the gaps
panel's existing numbers.

## Design

### 1. Counting — `modules/assessment/distractors.ts` (pure, no AI, no database)

Input: one evaluation's questions and the answers of its **finished** attempts (`finishedAttempts`, so a
provisional paper never counts, for the reason `classInsights.ts` gives).

Questions tallied: `multiple_choice` without `multiSelect`, and `true_false`. Everything else is skipped.

Per question it returns `sat` (finished papers with an answer row), `unanswered` (counted apart from wrong:
skipping and choosing wrong call for different advice), `correct`, `options[]` (id, text, how many chose it, plus
an `other` bucket for an id no longer in the list or a deleted question's stray rows) and `topDistractor`.

A question is a **pattern** only if all hold, as named constants in this file:

1. `topDistractor` chosen by at least `MIN_DISTRACTOR_STUDENTS = 3`;
2. those students are at least `MIN_DISTRACTOR_SHARE = 0.25` of `sat`;
3. the class has at least `MIN_CLASS_PAPERS = 8` finished papers.

Below that the tally is still returned, flagged `pattern: false`. Results are grouped by `objectiveId` (the same
id the gaps panel uses, so a diagnosis sits under the gap it explains) and ordered by the top distractor's
count. True/false uses the same rule; its wording says "most chose صح where the key is خطأ".

The output carries **counts only**: no student id, no name. The module never receives them.

### 2. The AI call — `POST /evaluations/:id/diagnose`

Request `{ objectiveId }`. Same ownership and role guards as `GET /evaluations/:id/insights`: a teacher who does
not own the evaluation gets 404, a student or parent 403. The route must not be reachable by any non-teacher
role, and must be mounted so it does not become API-wide middleware (CLAUDE.md, «Routers mounted without a path
prefix»); `mountOrder.test.ts` must still pass.

Flow:

1. Load the finished attempts and answers; run the Section 1 tally for the objective.
2. Keep the flagged questions only, at most 3, ordered by top-distractor count.
3. If there are none, or the class is under `MIN_CLASS_PAPERS`, return the tally with a `reason` and make **no
   AI call**.
4. Otherwise one AI call for the objective, through `lib/aiComplete.ts` so the provider fallback,
   `AI_BUDGET_USD` and the per-user cap all apply. The model is `getGenerationModel()`; the prompt is lazily
   imported (the OpenAI client throws at module scope without a key).

What the model receives: each flagged question's stem, options with text, the key, the per-option counts and
the top distractor; the objective/lesson title, grade and subject. **Never** a name, a student id or free text.

What it must return, as validated JSON, per question id: `misconception` (one or two sentences on the thinking
that leads to that option), `reteach` (a short different-way-in explanation, not the book's route) and
`checkQuestion` (one quick question that shows whether it is gone).

Fail-closed rules:

- Counts always come from code. The response merges AI text onto the tally **by question id**; an id the model
  invented is dropped, a missing one simply has no AI text.
- The model is not asked to confirm the key and the card never says «تم التحقق». It describes why students
  chose what they chose, nothing about correctness.
- A malformed or failed reply returns the tally plus `diagnosis: null` and a reason, never a 500 that empties
  the panel.
- With live AI off (`AI_LIVE_MODE` false) the route returns the tally and says the diagnosis is unavailable. It
  must not serve mock text that reads like a real diagnosis (CLAUDE.md, «Mock AI content looks exactly like real
  AI content»).
- Every returned diagnosis is tagged `generatedBy: 'ai'` with `promptVersion: "diagnose-1"` and the model name.

Cost control: results are computed per request and **not stored**, so v1 needs **no migration**. A 10-minute
in-memory cache keyed on evaluation id, objective id and a hash of the tally makes a second tap free, and a
newly marked paper changes the hash so it refreshes. The flag `DIAGNOSE_ENABLED` (read per request, off by
default, like `BOOK_ITEMS_LIVE`) gates the AI part; the tally does not depend on it. A daily cap
`DIAGNOSE_BUDGET_USD_DAILY`, counted inside `AI_BUDGET_USD` as `SITE_BOT_BUDGET_USD_DAILY` is, stops a retry
loop draining the budget. Both are plain env, and neither is referenced in `deploy.yml` as a secret (CLAUDE.md,
«A secret ref in `deploy.yml` before the secret exists fails every deploy»).

The prompt goes in `artifacts/api-server/src/lib/prompts.ts` in Arabic and English variants, with the version
string, following the pinning approach of `exam-gen-9`.

### 3. The screen — `app/evaluations/[id]/results.tsx`

Inside the existing «الفجوات» panel. A gap row with at least one flagged question gets an expandable
«تفاصيل الأخطاء» area; a row with none shows nothing new.

In order: (1) **the tally**, always shown, free: the stem shortened, option bars with the key marked and the top
distractor highlighted, and a sentence such as "١١ من ٢٦ اختاروا (ب)"; (2) a **«شخّص الأخطاء»** button, only
when there is a pattern and `MIN_CLASS_PAPERS` is met, otherwise a quiet "عدد الأوراق قليل لاعتبار هذا نمطاً";
(3) after the tap, **one card per question** with the three AI parts, tagged «اقتراح من الذكاء الاصطناعي» and
visually separate from the tally so fact and suggestion never blend; (4) beside the card the panel's **existing**
worksheet and warm-up buttons (same handlers, no new generation flow) and a «بلّغ عن مشكلة» link.

States: loading (spinner on the button, disabled while it runs); over budget (the existing budget message);
AI failure («تعذّر التشخيص الآن» with retry, tally stays visible); nothing flagged (area absent).

Repo rules this must follow: colours from `useColors()`, never `palette`; amber means *now* and is not used for the
highlighted distractor; `Ionicons` on the 16/20 scale, no emoji ticks or crosses; option text that can hold
maths goes through `forceLtr` / `displayLtr` (`services/mathCalc.ts`) and is checked in a browser; every string
in `services/i18n.ts`, Arabic and English; the Arabic brand «إقرأ», never the old spelling. The view-model (bars,
the "N من M" sentence, the small-class line) lives in a pure file under `services/` so bare `node --test` can
load it. A **«ما الجديد»** entry is added in `services/whatsNew.ts` in the same PR, dated the merge day, with a
route every teacher role may open and no `toolId` (it extends an existing tool). Teacher-only: no student or
parent route returns any of this.

## Testing

- `modules/assessment/__tests__/distractors.test.ts` (the main one): exact counts; unanswered counted apart
  from wrong; the pattern rule at 2 vs 3 students, 24% vs 25%, 7 vs 8 papers; provisional papers excluded;
  multi-select skipped; true/false; a stray option id or deleted question does not throw; the serialized
  output contains none of the fixture students' names.
- `routes/__tests__/diagnose.test.ts`, AI stubbed: 404 for a non-owner, 403 for a student or parent; **no AI
  call** when nothing is flagged or the class is under 8 papers (the stub asserts it was not called); the
  prompt the stub receives contains no name and no student id; an unknown or missing question id is dropped
  and counts stay from code; a malformed reply returns the tally and `diagnosis: null`; live AI off returns the
  tally with the unavailable reason and no mock text.
- A pin test for `diagnose-1`, byte for byte, so a later edit must bump the version.
- A mobile test in `services/__tests__/` for the pure view-model.
- `whatsNew.test.ts` already checks the new entry's keys, date and route; `mountOrder.test.ts` must still pass.

Tests cannot show that the AI's Arabic is right. Before `DIAGNOSE_ENABLED` is turned on, run it on 5–6 real
Grade 10 maths and chemistry multiple-choice questions with realistic tallies, **read each misconception and
reteach text**, and check the misconception really explains that distractor. The write-up records which were
read and what was found. Also check the screen in `pnpm run dev:mobile:web` (phone and desktop, light and dark,
RTL, with maths options).

## Rollout

A merge to `main` deploys the API to Cloud Run, then the web bundle; there is no migration so no schema job. The
app reaches phones as a `preview` OTA on its own and the `production` channel stays a manual step. No native
module is added, so `app.json`'s `version` is untouched. `DIAGNOSE_ENABLED` ships off; the owner turns it on after
the Arabic has been read. The write-up goes at the top of `docs/status-log.md`; `STATUS.md` gets a line only when
the flag is on in production.

## Known limits

Only single-answer multiple choice and true/false are diagnosed. A class under 8 finished papers gets a tally
and no diagnosis. The AI's explanation is a suggestion: nothing in it is checked against the book, and the card
says so. Diagnoses are not stored, so a teacher cannot revisit one after the tally changes without paying for a
new call. A teacher's own edits to a question's options after students sat it can leave old answers under an
option id that no longer matches; those fall into `other` and are not diagnosed.
