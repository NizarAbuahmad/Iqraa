# «ركن المهارات» — the Skills Corner (skills for the age of AI) — design

2026-12-04. **Status: approved by the owner; built on claude/cool-volta-quy3s2.**

## Why

Students now have an AI that writes, solves and summarises for them. Producing an answer is no longer the
scarce skill. Judging whether an answer is right, asking a good question, having an idea the AI would not
have, and working with people are. The app names some of these today, but only as labels:

| Where | What it does | File |
| --- | --- | --- |
| Lesson plan goal «تفكير ناقد» | a goal a teacher can tick | `services/i18n.ts` (`teachingGoalCritical`) |
| Evaluation competency «التفكير الناقد» | a label on a question | `services/i18n.ts` (`competencyCriticalThinking`) |
| Worksheet «سؤال التفكير الناقد» | one closing question | `services/ai/generators.ts` |

Nothing **teaches** the skill: there is no routine for a teacher to run and no practice for a class. The corner
fills that gap.

The skill set follows the direction of the World Economic Forum's *Future of Jobs Report 2025* (analytical and
creative thinking, technology literacy, resilience, curiosity) and UNESCO's *AI competency framework for
students* (2024) (a human-centred mindset, the ethics of AI). Both are cited from memory, as direction only;
check the exact wording before quoting them in copy.

## Decisions taken with the owner

- **Audience for v1: teachers, running routines in class (projected on the board).** Students practising on
  their own is out of scope for v1.
- **The six skills**, in two groups:
  - *Working with AI:* «تحقّق من الذكاء الاصطناعي» (check the AI), «اسأل جيدًا» (ask well),
    «استخدمه بأمانة» (use AI honestly).
  - *Human skills AI can't replace:* «التفكير الناقد» (critical thinking), «التفكير الإبداعي» (creative
    thinking), «التواصل والتعاون» (communication & collaboration).
  - "Learning to learn" (curiosity, persistence after a mistake) runs through every routine rather than
    standing as a seventh skill.
- **Fixed, hand-written content, not AI-generated.** It ships with a normal over-the-air update and the web
  bundle. It needs no API, database, AI or migration change.
- **Name:** «ركن المهارات», subtitle «مهارات عصر الذكاء الاصطناعي». It is a **corner**, not a "lab":
  «المختبر» is already the Science Lab.
- **Lead routine:** «اكتشف خطأ الذكاء الاصطناعي» ("Find the AI's mistake").

## What the teacher sees

### Library tile

A new tile in `app/curriculum/resources.tsx`, built with `cornerTile('skills')` and placed after the existing
corner tiles. **It is shown to teachers only** (`isTeacherRole(user?.role)`). The route itself is not gated:
`/curriculum` is already open to non-teachers by prefix, and nothing in a routine is private, so a student who
opens a shared link sees the routine. That is accepted.

### The shelf: `/curriculum/skills`

- `CornerFrame` titled «ركن المهارات», with the subtitle above.
- Two rows of filter chips:
  - **skill**: all, plus the six skills
  - **subject**: all / maths / chemistry, matching a routine that has at least one example in that subject
- A `CornerGrid` of routine cards. Each card shows:
  - the title
  - its skill (a chip)
  - its length («١٠ دقائق»)
  - its group size (فردي / أزواج / مجموعات / الصف كاملًا)
  - a one-line purpose
- Tapping a card opens present mode.
- With nothing matching the filters, the shelf shows a short empty line, not a blank grid.

### Present mode: `/curriculum/skills/[routineId]`

Full screen for the projector, like Lab present mode (`app/curriculum/lab/[itemId].tsx`).

- **Prep panel**, collapsible and open by default. It is meant for the teacher before showing the screen:
  - **purpose**
  - «لماذا الآن؟»: one or two sentences on why the skill matters now that AI exists
  - **steps**
  - «ماذا أقول»: lines to read to the class, quoted in «»
  - «كيف أعرف أنه نجح؟»: three levels, «بداية» / «في الطريق» / «متمكّن»
- **Board view**: one example at a time, with previous/next and «مثال ٢ من ٤».
  - The example's answer stays hidden until the teacher taps «أظهر الإجابة» ("show answer").
  - Moving to another example hides the answer again.
  - The example names its lesson (`getLessonById(lessonId)`), so the teacher sees where it comes from.
- **Share**: copies the routine's link, as the Lab does with `labShareUrl`. The link always uses the production
  web address, so it opens the same way on every device.
- An unknown or malformed `routineId` shows «لم نجد هذا النشاط» ("we couldn't find this activity") inside the
  corner frame; it never crashes. The id is untrusted URL input.

## The first 12 routines (two per skill)

| Skill | id | Title | Board example (what the class sees) |
| --- | --- | --- | --- |
| Check the AI | `find-ai-mistake` | «اكتشف خطأ الذكاء الاصطناعي» | a solution in numbered steps with one planted mistake |
| Check the AI | `does-it-make-sense` | «هل الجواب معقول؟» | an AI-style answer to check by estimate, units and size |
| Ask well | `vague-to-clear` | «من سؤال غامض إلى سؤال واضح» | a vague question to rewrite with context and limits |
| Ask well | `five-questions` | «اسأل خمسة أسئلة» | something to observe (a graph, a reaction) and ask five questions about |
| Use AI honestly | `help-or-replace` | «ساعدني أم أدّى عنّي؟» | a scenario to sort: did the AI help learning, or replace it? |
| Use AI honestly | `share-and-cite` | «ماذا أشارك وكيف أذكر؟» | what is safe to tell an AI, and how to say you used one |
| Critical thinking | `odd-one-out` | «أيّها لا ينتمي؟» | four items to judge; more than one answer can be defended |
| Critical thinking | `claim-evidence` | «ادّعاء ودليل وتفسير» | a claim to back or refute with evidence and reasoning |
| Creative thinking | `answer-to-question` | «أعطيتك الجواب، اكتب السؤال» | an answer; students write questions that lead to it |
| Creative thinking | `change-one-thing` | «غيّر شيئًا واحدًا» | a problem; change one part of it and predict the effect |
| Communication & collaboration | `explain-younger` | «اشرحها لطالب أصغر في دقيقة» | an idea to explain simply; a partner checks |
| Communication & collaboration | `think-pair-share` | «فكّر، ناقش، شارك» | a question with team roles and polite disagreement |

- Every routine has **at least one maths example and one chemistry example** from Grade 10 lessons.
  `find-ai-mistake` has four: two maths, two chemistry.
- Every routine has its text in both Arabic and English; the Arabic is written first.
- **Review before merge.** Claude drafts all of the text and checks every answer. The owner, or a teacher the
  owner names, then reviews the Arabic and the maths and chemistry before the PR merges. CLAUDE.md: a model's
  Arabic reads fluently either way.

## «اكتشف خطأ الذكاء الاصطناعي» and how it stays honest

- **Shape.** An example is a problem and a solution in 3–6 numbered steps. **Exactly one** step is wrong
  (`wrongStep`), and it carries an explanation and the corrected step.
- **The mistakes are realistic.** Each is the kind an AI really makes: a sign slip, a wrong formula, a made-up
  value or constant, a unit lost, or a confident but wrong reason. Wording stays fluent and sure of itself,
  which is the point of the exercise.
- **The label is honest.** The solution is shown under «حلّ تدريبي بأسلوب الذكاء الاصطناعي — كتبته إقرأ
  للتدريب» ("a practice solution in the style of AI, written by Iqrra for practice"). It is never presented as
  real output from a real AI model. It never shows «تم التحقق» and has no `check` or `verified` field: per
  CLAUDE.md, `verified` means the verifier confirmed it, and nothing here goes through the verifier.
- **Maths display.** Maths is stored in latin (`x`, Western digits) and converted to «س» and Arabic digits
  only at display time. Steps and answers are drawn with `MathParagraph` (`components/ui/MathParagraph.tsx`), which worksheets and slides already use, so maths reads the same as everywhere else. Counters and minutes take Arabic digits through `toArabicDigits`.

## Architecture

### Data: `lib/curriculum/src/skills.ts` + `lib/curriculum/src/data/skills_routines.json`

This is the same layout as `lab.ts`. The module is pure: it can be loaded by plain `node --test`.

```ts
export const SKILL_IDS = ['check-ai', 'ask-well', 'honest-ai', 'critical', 'creative', 'communicate'] as const;
export type SkillId = (typeof SKILL_IDS)[number];
export type GroupMode = 'individual' | 'pairs' | 'groups' | 'class';

export interface SkillRoutine {
  /** Stable slug: the present-mode URL. Never renamed once shipped. */
  id: string;
  skill: SkillId;
  minutes: number;
  group: GroupMode;
  titleAr: string; titleEn: string;
  purposeAr: string; purposeEn: string;
  whyNowAr: string; whyNowEn: string;        // «لماذا الآن؟»
  stepsAr: string[]; stepsEn: string[];      // 3–6, same length in both languages
  sayAr: string[]; sayEn: string[];          // lines to the class
  levelsAr: [string, string, string];        // بداية / في الطريق / متمكّن
  levelsEn: [string, string, string];
  examples: SkillExample[];                  // ≥ 2: at least one maths and one chemistry
}

export interface SkillExample {
  /** `kbl-*` lesson id — never a title (CLAUDE.md: titles repeat across books). */
  lessonId: string;
  /** Must equal the lesson's own subject. */
  subjectId: string;
  promptAr: string; promptEn: string;        // what the board shows
  answerAr: string; answerEn: string;        // hidden until «أظهر الإجابة»
  /** Only for `find-ai-mistake`: the solution steps and the one planted mistake. */
  aiSolution?: {
    stepsAr: string[]; stepsEn: string[];    // 3–6
    wrongStep: number;                       // 0-based index into steps
    fixAr: string; fixEn: string;            // the corrected step
  };
}
```

Exports:
- `SKILL_ROUTINES`, the list, in shelf order
- `getSkillRoutine(id)`
- `filterSkillRoutines({ skill, subjectId })`

They are exported from the package as `@workspace/curriculum/skills`, as `lab` is.

### Corner

- **`constants/corners.ts`**:
  - `CornerId` gains `'skills'`, and `CORNER_IDS` gains `'skills'` **appended at the end, never inserted**.
  - `route: '/curriculum/skills'`, `drawing: 'skills'`.
  - Hue: **deep blue**, so it is distinct from brand teal, from amber (which means "now") and from the other
    corners (indigo, orange, violet, green, pink).
  - Proposed values: light hero `#1E3A8A`, primary `#1D4ED8`; dark primary `#93C5FD`. The final values are
    whatever passes `cornerTheme.test.ts`, which measures white text on the band.
  - **Background pattern:** a new `MotifId`, `'nodes'` (dots joined by lines), drawn by `Band`. If a new
    pattern turns out to cost more than it is worth, fall back to an existing one and record that here.
- **`constants/glyphs.ts`**: a new drawing, `skills` (a lightbulb with linked nodes), on the 24 grid with a
  1.75 stroke, outline plus an 18% tint.
- **`app/curriculum/skills/_layout.tsx`** wraps the Stack in `<CornerThemeProvider corner="skills">`.
- Corner code takes its colours from `useColors()`, never `palette`. Text on a `colors.primary` fill uses
  `colors.primaryForeground`.

### Screens

| File | What |
| --- | --- |
| `app/curriculum/skills/_layout.tsx` | the corner's colours (`CornerThemeProvider`) |
| `app/curriculum/skills/index.tsx` | the shelf: chips, `CornerGrid`, cards (`useSurface`, `PressableScale`) |
| `app/curriculum/skills/[routineId].tsx` | present mode: prep panel, board view, show answer, share |
| `components/skills/AiSolutionCard.tsx` | the numbered steps; marks the wrong step and shows the fix after «أظهر الإجابة» |
| `services/skillsLinks.ts` | `skillsRoutinePath(id)`, `skillsShareUrl(id)` and `resolveSkillParam(param)` (untrusted URL input to a routine, or `null`, like `resolveLabParam`), mirroring `services/labLinks.ts` |

**UI strings** (titles, chips, buttons, the empty and not-found lines, the honesty label) are `skills*` keys in
`services/i18n.ts`. The routine text itself lives in the JSON.

### «ما الجديد»

One entry in `WHATS_NEW` (`services/whatsNew.ts`):
- `id`: `skills-corner`
- `roles`: `['teacher']`
- `route`: `/curriculum/skills`
- dated the day the PR merges

It needs no `toolId`: this is a corner, not a tool in `toolCatalog.ts`.

## Testing

**New: `lib/curriculum/src/__tests__/skills.test.ts`**
- Ids are unique, kebab-case, and the set of shipped ids is pinned, so a rename fails.
- Every `SKILL_IDS` skill has at least two routines.
- Every routine has at least one maths example and at least one chemistry example.
- Every `lessonId` resolves to a real lesson, and `subjectId` equals that lesson's subject.
- Arabic and English arrays have the same length (steps, say, levels).
- Every text field is non-empty, steps number 3–6, and `minutes` is between 3 and 20.
- `aiSolution` appears on every `find-ai-mistake` example and on no other routine.
  `wrongStep` is in range, and `fixAr`/`fixEn` are non-empty and differ from the wrong step.
- No text contains «تم التحقق», and no object carries a `check` or `verified` key.
- `resolveSkillParam` (in `services/skillsLinks.ts`) returns `null` for unknown, empty and malicious input.

**New: `artifacts/mobile/services/__tests__/skillsLinks.test.ts`**
- The path and share URL shapes, and that every shipped routine's path resolves back.

**Existing tests that cover the new corner without edits** (or with the one-line addition each expects):
- `cornerTheme.test.ts`: contrast on the band, no global `palette` in the corner, the provider only in a corner
  `_layout.tsx`
- `glyphs.test.ts`: the new drawing is used
- `iconSystem.test.ts`: icon sizes on the scale, no emoji ticks or crosses
- `whatsNew.test.ts`: keys, date, and a route the `teacher` role may open
- `routeGating.test.ts`: `/curriculum/skills` matched by the existing prefix

**Checked by hand** with `pnpm run dev:mobile:web`:
- phone and desktop widths, light and dark, RTL and English
- the maths steps' digits and operators in a browser
- present mode on a projector-sized window

## Out of scope for v1

- Student self-practice and anything that records student work
- AI-generated or lesson-adapted routines (later: a «نشاط تفكير» generator, which, like every activity format,
  would live in two places: `activityBlueprints.ts` and `prompts.ts`)
- Linking a routine from Today or from the lesson the teacher is preparing
- Progress tracking or "used in class" marks
- Subjects beyond maths and chemistry, and grades beyond 10
- An «أكاديمية إقرأ» lesson about the corner

## Risks

- **A wrong answer key in a fixed routine reaches every teacher at once.** Mitigation: the owner's review
  before merge. Content is data in one JSON file, so a fix is a one-line edit shipped over the air.
- **A "planted mistake" that is accidentally correct, or a second, unplanted mistake.** Mitigation: Claude
  works each solution through step by step, and the owner reviews; the test can only check the structure.
- **An over-confident "AI-era" claim in the copy.** Mitigation: «لماذا الآن؟» says what the skill does for a
  student; it does not quote statistics.
