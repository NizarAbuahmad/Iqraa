# «ركن المهارات» (Skills Corner) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a sixth library corner, «ركن المهارات». It holds 12 fixed thinking routines for skills students need now that AI is everywhere. Teachers run them in class: a shelf screen to pick one, and a present mode to show on the board.

**Architecture:**
- **Content** lives in `lib/curriculum` as a pure data module plus a JSON file, the same layout as the Science Lab (`lab.ts` + `data/lab_items.json`). A validator reports structural problems, and a content test pins them.
- **The corner** is one new row in `constants/corners.ts`, plus a layout that applies the corner's colours, a shelf screen and a present-mode screen under `app/curriculum/skills/`. All of these copy the Lab's screens.
- **No API, database, AI or migration change.** It ships with a normal app update.

**Tech Stack:** TypeScript, Expo Router / React Native (+ web), `node --test` for pure modules, pnpm workspaces.

**Spec:** `docs/superpowers/specs/2026-12-04-skills-corner-design.md`

## Global Constraints

- Corner id `skills`, route `/curriculum/skills`, **appended** to `CORNER_IDS`, never inserted.
- Colours (contrast already measured against `cornerTheme.test.ts`'s rules; every pair passes 4.5:1):
  - light: hero `#1E3A8A`, primary `#1D4ED8`, secondary `#EFF4FC`, selected `#E1EAFA`
  - dark: hero `#1E3A8A`, primary `#93C5FD`, secondary `#14244A`, selected `#1E3366`
- Six skills: `check-ai`, `ask-well`, `honest-ai`, `critical`, `creative`, `communicate`.
- v1 subjects: `mathematics`, `chemistry`. Every routine has at least one example in each.
- An example names its lesson by `kbl-*` id, never by title, and its `subjectId` equals that lesson's subject.
- The lead routine's id is `find-ai-mistake`. Only its examples carry `aiSolution`, with exactly one `wrongStep`.
- **Honesty:** no string in the content contains «تم التحقق», and no object carries a `check` or `verified` key. The practice solution is labelled «حلّ تدريبي بأسلوب الذكاء الاصطناعي — كتبته إقرأ للتدريب».
- **Maths display:** maths is written inline in Latin (`2^(x+1) = 32`) and drawn with `MathParagraph` (`components/ui/MathParagraph.tsx`), as worksheets and slides already do. Counters and minutes take Arabic digits at display time with `toArabicDigits` (`services/labFormat.ts`).
- **The library tile is for teachers only** (`isTeacherRole`). The route stays open to every role through the existing `/curriculum` prefix.
- **Colours** come from `useColors()`, never `palette`. Text on a `colors.primary` fill uses `colors.primaryForeground`.
- **Icons:** `<Ionicons size>` is one of 14/16/20/24. No ✓ ✕ ⚠ 💡 ✅ ❌ characters in `.tsx` chrome.
- **Tap targets:** every button is at least 44 points tall.
- **Editing rules (CLAUDE.md):**
  - No `sed -i` or `perl -pi` on source; use the Edit tool.
  - `git add` named paths only.
  - Teacher-facing step text is first person, future tense («سأعرض…»). Words spoken to students are quoted in «».
- **Product name in copy:** «إقرأ» / "Iqrra".

**Commands used throughout:**
- curriculum, one file: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/skills.test.ts`
- mobile, one file: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/<file>.test.ts`
- typecheck: `pnpm run typecheck` (repo root)

---

## File map

| File | Status | Responsibility |
| --- | --- | --- |
| `lib/curriculum/src/skills.ts` | create | types, `SKILL_ROUTINES`, lookup, filter, validator |
| `lib/curriculum/src/data/skills_routines.json` | create | the 12 routines (content only) |
| `lib/curriculum/src/__tests__/skills.test.ts` | create | validator unit tests and shipped-content tests |
| `lib/curriculum/package.json` | modify | export `./skills` |
| `artifacts/mobile/services/skillsLinks.ts` | create | route, share URL, untrusted-param resolve |
| `artifacts/mobile/services/skillsLabels.ts` | create | skill/group → i18n key and icon; local digits |
| `artifacts/mobile/services/__tests__/skillsLinks.test.ts` | create | links and labels |
| `artifacts/mobile/constants/corners.ts` | modify | `skills` corner row, `nodes` motif id |
| `artifacts/mobile/components/corners/CornerMotif.tsx` | modify | draw `nodes` |
| `artifacts/mobile/constants/glyphs.ts` | modify | `skills` drawing |
| `artifacts/mobile/app/curriculum/skills/_layout.tsx` | create | the corner's colours (`CornerThemeProvider`) |
| `artifacts/mobile/app/curriculum/skills/index.tsx` | create | shelf |
| `artifacts/mobile/app/curriculum/skills/[routineId].tsx` | create | present mode |
| `artifacts/mobile/components/skills/AiSolutionCard.tsx` | create | numbered steps, wrong step and fix |
| `artifacts/mobile/services/i18n.ts` | modify | `skills*`, `skill*` and «ما الجديد» keys (ar + en) |
| `artifacts/mobile/app/curriculum/resources.tsx` | modify | teacher-only library tile |
| `artifacts/mobile/services/whatsNew.ts` | modify | `skills-corner` entry |
| `artifacts/mobile/services/__tests__/cornerTheme.test.ts` | modify | six corners; skills tile |
| `artifacts/mobile/services/__tests__/glyphs.test.ts` | modify | twenty-one drawings |
| `docs/status-log.md`, the spec | modify | write-up; record two small deviations |

---

### Task 1: Content module, validator, and the lead routine

**Files:**
- Create: `lib/curriculum/src/skills.ts`
- Create: `lib/curriculum/src/data/skills_routines.json`
- Create: `lib/curriculum/src/__tests__/skills.test.ts`
- Modify: `lib/curriculum/package.json` (`exports`)

**Interfaces:**
- Produces (exact names, used by Tasks 2–6):
  - `SKILL_IDS`, `SkillId`, `GROUP_MODES`, `GroupMode`, `SKILLS_SUBJECT_IDS`, `FIND_AI_MISTAKE_ID`
  - `AiSolution`, `SkillExample`, `SkillRoutine`
  - `SKILL_ROUTINES: SkillRoutine[]`
  - `getSkillRoutine(id: string): SkillRoutine | undefined`
  - `filterSkillRoutines(f?: { skill?: SkillId; subjectId?: string }, routines?): SkillRoutine[]`
  - `validateSkillRoutines(routines?): string[]`
  - all imported from `@workspace/curriculum/skills`

- [ ] **Step 1: Write the failing test.** Create `lib/curriculum/src/__tests__/skills.test.ts`:

```ts
/**
 * The Skills Corner's routines (`skills.ts`). Spec:
 * docs/superpowers/specs/2026-12-04-skills-corner-design.md
 *
 * Guards: every example names a lesson by id, and that lesson exists in the
 * example's own subject (a lesson title does not identify a lesson). Exactly one
 * planted mistake per practice solution. Nothing claims to be verified: no
 * verifier ever sees this content.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  FIND_AI_MISTAKE_ID,
  SKILL_IDS,
  SKILL_ROUTINES,
  filterSkillRoutines,
  getSkillRoutine,
  validateSkillRoutines,
  type SkillRoutine,
} from '../skills.ts';
import { lessonKbId } from '../curriculumIds.ts';

interface CatalogFile { units: Array<{ lessons: Array<{ id: string }> }> }

const FILES = [
  { file: 'iqra_curriculum_g10_math_sem1.json', subject: 'math', semester: 1, subjectId: 'mathematics' },
  { file: 'iqra_curriculum_g10_math_sem2.json', subject: 'math', semester: 2, subjectId: 'mathematics' },
  { file: 'iqra_curriculum_g10_chem_sem1.json', subject: 'chem', semester: 1, subjectId: 'chemistry' },
  { file: 'iqra_curriculum_g10_chem_sem2.json', subject: 'chem', semester: 2, subjectId: 'chemistry' },
] as const;

/** kbl id → app subject id, for every grade 10 maths and chemistry lesson. */
function lessonSubjects(): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of FILES) {
    const cat = JSON.parse(readFileSync(new URL(`../data/${f.file}`, import.meta.url), 'utf8')) as CatalogFile;
    for (const unit of cat.units) {
      for (const lesson of unit.lessons) {
        out.set(lessonKbId({ gradeId: 'grade-10', subject: f.subject, semester: f.semester }, lesson.id), f.subjectId);
      }
    }
  }
  return out;
}

/** A valid routine to mutate in the validator tests. */
function good(over: Partial<SkillRoutine> = {}): SkillRoutine {
  return {
    id: 'odd-one-out',
    skill: 'critical',
    minutes: 8,
    group: 'pairs',
    titleAr: 'عنوان', titleEn: 'Title',
    purposeAr: 'هدف', purposeEn: 'Purpose',
    whyNowAr: 'لماذا', whyNowEn: 'Why',
    stepsAr: ['أ', 'ب', 'ج'], stepsEn: ['a', 'b', 'c'],
    sayAr: ['قل'], sayEn: ['Say'],
    levelsAr: ['١', '٢', '٣'], levelsEn: ['1', '2', '3'],
    examples: [
      { lessonId: 'kbl-math-s2-nccd-u5_l1', subjectId: 'mathematics', promptAr: 'س', promptEn: 'q', answerAr: 'ج', answerEn: 'a' },
      { lessonId: 'kbl-chem-s1-nccd-u3_l1', subjectId: 'chemistry', promptAr: 'س', promptEn: 'q', answerAr: 'ج', answerEn: 'a' },
    ],
    ...over,
  };
}

const solution = { stepsAr: ['١', '٢', '٣'], stepsEn: ['1', '2', '3'], wrongStep: 2, fixAr: 'تصحيح', fixEn: 'fix' };

describe('validateSkillRoutines', () => {
  it('accepts a well-formed routine', () => {
    assert.deepEqual(validateSkillRoutines([good()]), []);
  });

  it('reports a duplicate id and a non-kebab id', () => {
    const errs = validateSkillRoutines([good(), good(), good({ id: 'Bad Id' })]);
    assert.ok(errs.some(e => e.includes('duplicate id')));
    assert.ok(errs.some(e => e.includes('not kebab-case')));
  });

  it('reports an unknown skill, group, and out-of-range minutes', () => {
    const errs = validateSkillRoutines([
      good({ id: 'a', skill: 'nope' as never }),
      good({ id: 'b', group: 'crowd' as never }),
      good({ id: 'c', minutes: 45 }),
    ]);
    assert.ok(errs.some(e => e.startsWith('a:') && e.includes('skill')));
    assert.ok(errs.some(e => e.startsWith('b:') && e.includes('group')));
    assert.ok(errs.some(e => e.startsWith('c:') && e.includes('minutes')));
  });

  it('reports steps outside 3–6 and languages that disagree in length', () => {
    const errs = validateSkillRoutines([
      good({ id: 'a', stepsAr: ['x', 'y'], stepsEn: ['x', 'y'] }),
      good({ id: 'b', sayAr: ['x', 'y'], sayEn: ['x'] }),
    ]);
    assert.ok(errs.some(e => e.startsWith('a:') && e.includes('steps')));
    assert.ok(errs.some(e => e.startsWith('b:') && e.includes('say')));
  });

  it('reports a blank text field anywhere', () => {
    const errs = validateSkillRoutines([good({ purposeEn: '  ' })]);
    assert.ok(errs.some(e => e.includes('blank')));
  });

  it('needs an example in each v1 subject, each naming a kbl-* lesson', () => {
    const r = good();
    const errs = validateSkillRoutines([
      good({ id: 'a', examples: [r.examples[0]!, r.examples[0]!] }),
      good({ id: 'b', examples: [{ ...r.examples[0]!, lessonId: 'قانون الجيوب' }, r.examples[1]!] }),
    ]);
    assert.ok(errs.some(e => e.startsWith('a:') && e.includes('chemistry')));
    assert.ok(errs.some(e => e.startsWith('b:') && e.includes('kbl-')));
  });

  it('puts aiSolution on find-ai-mistake examples only, with one in-range wrong step and a real fix', () => {
    const r = good();
    const withSol = (wrongStep: number, fixAr = 'تصحيح') => r.examples.map(e => ({ ...e, aiSolution: { ...solution, wrongStep, fixAr } }));
    assert.deepEqual(validateSkillRoutines([good({ id: FIND_AI_MISTAKE_ID, skill: 'check-ai', examples: withSol(1) })]), []);
    const errs = validateSkillRoutines([
      good({ id: FIND_AI_MISTAKE_ID, skill: 'check-ai' }),                   // missing
      good({ id: 'other', examples: withSol(1) }),                           // not allowed
      good({ id: 'x1', examples: withSol(7) }),                              // out of range (and not allowed)
    ]);
    assert.ok(errs.some(e => e.startsWith(`${FIND_AI_MISTAKE_ID}:`) && e.includes('no aiSolution')));
    assert.ok(errs.some(e => e.startsWith('other:') && e.includes('only find-ai-mistake')));
    const sameAsWrong = validateSkillRoutines([good({ id: FIND_AI_MISTAKE_ID, skill: 'check-ai', examples: withSol(0, '١') })]);
    assert.ok(sameAsWrong.some(e => e.includes('fix repeats the wrong step')));
    const outOfRange = validateSkillRoutines([good({ id: FIND_AI_MISTAKE_ID, skill: 'check-ai', examples: withSol(3) })]);
    assert.ok(outOfRange.some(e => e.includes('wrongStep')));
  });

  it('refuses any claim of verification', () => {
    const r = good();
    const errs = validateSkillRoutines([
      good({ id: 'a', purposeAr: 'تم التحقق من هذا' }),
      good({ id: 'b', examples: [{ ...r.examples[0]!, verified: true } as never, r.examples[1]!] }),
    ]);
    assert.ok(errs.some(e => e.startsWith('a:') && e.includes('تم التحقق')));
    assert.ok(errs.some(e => e.startsWith('b:') && e.includes('verified')));
  });
});

describe('the shipped routines', () => {
  it('are structurally valid', () => {
    assert.deepEqual(validateSkillRoutines(), []);
  });

  it('name lessons that exist, in the example\'s own subject', () => {
    const lessons = lessonSubjects();
    for (const r of SKILL_ROUTINES) {
      for (const ex of r.examples) {
        const subject = lessons.get(ex.lessonId);
        assert.ok(subject, `${r.id}: ${ex.lessonId} is not a grade 10 maths/chemistry lesson`);
        assert.equal(subject, ex.subjectId, `${r.id}: ${ex.lessonId} is ${subject}, filed as ${ex.subjectId}`);
      }
    }
  });

  it('lead with find-ai-mistake, which has four examples', () => {
    assert.equal(SKILL_ROUTINES[0]?.id, FIND_AI_MISTAKE_ID);
    assert.equal(getSkillRoutine(FIND_AI_MISTAKE_ID)?.examples.length, 4);
  });
});

describe('lookups', () => {
  it('finds a routine by id and returns undefined otherwise', () => {
    assert.equal(getSkillRoutine(FIND_AI_MISTAKE_ID)?.skill, 'check-ai');
    assert.equal(getSkillRoutine('nope'), undefined);
    assert.equal(getSkillRoutine(''), undefined);
  });

  it('filters by skill and by subject', () => {
    const routines = [good({ id: 'a' }), good({ id: 'b', skill: 'creative', examples: [good().examples[0]!] })];
    assert.deepEqual(filterSkillRoutines({ skill: 'creative' }, routines).map(r => r.id), ['b']);
    assert.deepEqual(filterSkillRoutines({ subjectId: 'chemistry' }, routines).map(r => r.id), ['a']);
    assert.deepEqual(filterSkillRoutines({}, routines).map(r => r.id), ['a', 'b']);
  });

  it('knows six skills', () => {
    assert.deepEqual([...SKILL_IDS], ['check-ai', 'ask-well', 'honest-ai', 'critical', 'creative', 'communicate']);
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/skills.test.ts`
Expected: FAIL with `Cannot find module '…/skills.ts'`.

- [ ] **Step 3: Create `lib/curriculum/src/skills.ts`**

```ts
/**
 * «ركن المهارات» — the Skills Corner: short thinking routines a teacher runs in
 * class, for the skills students need now that AI writes and solves for them.
 * Spec: docs/superpowers/specs/2026-12-04-skills-corner-design.md
 *
 * Fixed, hand-written content (no model writes it). Every example names its
 * lesson by `kbl-*` id, never by title, and is filed under that lesson's own
 * subject (checked in skills.test.ts against the catalog).
 *
 * `find-ai-mistake` examples carry a practice solution with exactly one planted
 * mistake. It is labelled on screen as Iqrra's practice text, never as real model
 * output, and nothing here may claim «تم التحقق»: no verifier ever sees it.
 *
 * Maths is written inline in latin («2^(x+1) = 32») and drawn by MathParagraph.
 */
import raw from './data/skills_routines.json' with { type: 'json' };

export const SKILL_IDS = ['check-ai', 'ask-well', 'honest-ai', 'critical', 'creative', 'communicate'] as const;
export type SkillId = (typeof SKILL_IDS)[number];

export const GROUP_MODES = ['individual', 'pairs', 'groups', 'class'] as const;
export type GroupMode = (typeof GROUP_MODES)[number];

/** The subjects v1 covers. Every routine has at least one example in each. */
export const SKILLS_SUBJECT_IDS = ['mathematics', 'chemistry'] as const;

/** The lead routine; the only one whose examples carry `aiSolution`. */
export const FIND_AI_MISTAKE_ID = 'find-ai-mistake';

export interface AiSolution {
  /** 3–6 steps, the same count in both languages. */
  stepsAr: string[];
  stepsEn: string[];
  /** 0-based: the first step that does not follow. Every step before it is right. */
  wrongStep: number;
  /** The corrected step. */
  fixAr: string;
  fixEn: string;
}

export interface SkillExample {
  /** `kbl-*` lesson id — never a title. */
  lessonId: string;
  /** One of `SKILLS_SUBJECT_IDS`, and the lesson's own subject. */
  subjectId: string;
  /** What the board shows. Lines split on \n. */
  promptAr: string;
  promptEn: string;
  /** Hidden until «أظهر الإجابة». */
  answerAr: string;
  answerEn: string;
  aiSolution?: AiSolution;
}

export interface SkillRoutine {
  /** Stable slug: the present-mode URL. Never renamed once shipped. */
  id: string;
  skill: SkillId;
  minutes: number;
  group: GroupMode;
  titleAr: string;
  titleEn: string;
  purposeAr: string;
  purposeEn: string;
  /** «لماذا الآن؟» — what the skill does for a student now AI exists. */
  whyNowAr: string;
  whyNowEn: string;
  /** 3–6, the teacher's own voice («سأعرض…»). */
  stepsAr: string[];
  stepsEn: string[];
  /** Lines to read to the class. */
  sayAr: string[];
  sayEn: string[];
  /** «بداية» / «في الطريق» / «متمكّن». */
  levelsAr: [string, string, string];
  levelsEn: [string, string, string];
  examples: SkillExample[];
}

export const SKILL_ROUTINES: SkillRoutine[] = raw.routines as unknown as SkillRoutine[];

export function getSkillRoutine(id: string): SkillRoutine | undefined {
  if (!id) return undefined;
  return SKILL_ROUTINES.find(r => r.id === id);
}

export interface SkillFilter {
  skill?: SkillId;
  /** Keeps a routine with at least one example in this subject. */
  subjectId?: string;
}

export function filterSkillRoutines(f: SkillFilter = {}, routines: readonly SkillRoutine[] = SKILL_ROUTINES): SkillRoutine[] {
  return routines.filter(
    r => (!f.skill || r.skill === f.skill) && (!f.subjectId || r.examples.some(e => e.subjectId === f.subjectId)),
  );
}

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERIFIED_AR = 'تم التحقق';
const FORBIDDEN_KEYS = new Set(['check', 'verified']);

function allStrings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) allStrings(x, out);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) allStrings(x, out);
  return out;
}

function allKeys(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) for (const x of v) allKeys(x, out);
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      out.push(k);
      allKeys(x, out);
    }
  }
  return out;
}

/**
 * Structural problems, as messages prefixed with the routine id. Same posture as
 * `validateLabItems`: this reports, the test decides. Whether a lesson exists in
 * its subject needs the catalog, so that check lives in skills.test.ts.
 */
export function validateSkillRoutines(routines: readonly SkillRoutine[] = SKILL_ROUTINES): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const r of routines) {
    const err = (m: string) => errors.push(`${r.id}: ${m}`);
    if (seen.has(r.id)) err('duplicate id');
    seen.add(r.id);
    if (!KEBAB.test(r.id)) err('id is not kebab-case');
    if (!(SKILL_IDS as readonly string[]).includes(r.skill)) err(`unknown skill "${r.skill}"`);
    if (!(GROUP_MODES as readonly string[]).includes(r.group)) err(`unknown group "${r.group}"`);
    if (!Number.isInteger(r.minutes) || r.minutes < 3 || r.minutes > 20) err(`minutes ${r.minutes} is not 3–20`);

    for (const s of allStrings(r)) {
      if (!s.trim()) { err('blank text field'); break; }
    }
    if (allStrings(r).some(s => s.includes(VERIFIED_AR))) err(`text says «${VERIFIED_AR}»`);
    for (const k of allKeys(r)) if (FORBIDDEN_KEYS.has(k)) err(`carries a "${k}" key`);

    if (r.stepsAr.length < 3 || r.stepsAr.length > 6) err(`steps: ${r.stepsAr.length}, need 3–6`);
    if (r.stepsAr.length !== r.stepsEn.length) err('steps: Arabic and English differ in length');
    if (r.sayAr.length < 1 || r.sayAr.length !== r.sayEn.length) err('say: need ≥1, same length in both languages');
    if (r.levelsAr.length !== 3 || r.levelsEn.length !== 3) err('levels: need exactly three in each language');

    if (r.examples.length < 2) err('needs at least two examples');
    for (const subjectId of SKILLS_SUBJECT_IDS) {
      if (!r.examples.some(e => e.subjectId === subjectId)) err(`no ${subjectId} example`);
    }
    r.examples.forEach((e, i) => {
      if (!e.lessonId.startsWith('kbl-')) err(`example ${i}: "${e.lessonId}" is not a kbl-* lesson id`);
      if (!(SKILLS_SUBJECT_IDS as readonly string[]).includes(e.subjectId)) err(`example ${i}: subject "${e.subjectId}" is not a v1 subject`);
      const sol = e.aiSolution;
      if (r.id === FIND_AI_MISTAKE_ID && !sol) err(`example ${i}: no aiSolution`);
      if (r.id !== FIND_AI_MISTAKE_ID && sol) err(`example ${i}: aiSolution is for only ${FIND_AI_MISTAKE_ID}`);
      if (sol) {
        if (sol.stepsAr.length < 3 || sol.stepsAr.length > 6) err(`example ${i}: solution has ${sol.stepsAr.length} steps, need 3–6`);
        if (sol.stepsAr.length !== sol.stepsEn.length) err(`example ${i}: solution steps differ in length between languages`);
        if (!Number.isInteger(sol.wrongStep) || sol.wrongStep < 0 || sol.wrongStep >= sol.stepsAr.length) {
          err(`example ${i}: wrongStep ${sol.wrongStep} is out of range`);
        } else if (sol.fixAr.trim() === sol.stepsAr[sol.wrongStep]!.trim()) {
          err(`example ${i}: fix repeats the wrong step`);
        }
      }
    });
  }
  return errors;
}
```

- [ ] **Step 4: Create `lib/curriculum/src/data/skills_routines.json` with the lead routine.** The JSON must stay valid; quotes inside text use «», never `"`.

```json
{
  "routines": [
    {
      "id": "find-ai-mistake",
      "skill": "check-ai",
      "minutes": 10,
      "group": "pairs",
      "titleAr": "اكتشف خطأ الذكاء الاصطناعي",
      "titleEn": "Find the AI's mistake",
      "purposeAr": "يقرأ الطلاب حلًّا مرتّبًا يبدو واثقًا، فيجدون فيه الخطأ الوحيد ويصححونه.",
      "purposeEn": "Students read a neat, confident-looking solution, find its one mistake and fix it.",
      "whyNowAr": "الذكاء الاصطناعي يكتب حلولًا مرتّبة وواثقة حتى حين تكون خاطئة. الطالب الذي يتحقق من كل خطوة لا تخدعه الثقة.",
      "whyNowEn": "AI writes neat, confident solutions even when they are wrong. A student who checks every step is not fooled by confidence.",
      "stepsAr": [
        "سأعرض المسألة والحل على اللوح، وأقرأ المسألة مع الطلاب.",
        "سأطلب من كل زوج أن يفحص الخطوات واحدة واحدة، ويضع إشارة عند الخطوة الخاطئة.",
        "سأسأل زوجين أو ثلاثة: أيّ خطوة؟ ولماذا؟",
        "سأُظهر الإجابة، ثم نصحح الخطوة معًا ونكمل الحل."
      ],
      "stepsEn": [
        "I will put the problem and solution on the board and read the problem with the class.",
        "I will ask each pair to check the steps one by one and mark the wrong step.",
        "I will ask two or three pairs: which step, and why?",
        "I will show the answer, then we fix the step together and finish the solution."
      ],
      "sayAr": [
        "«هذا الحل مكتوب بأسلوب يشبه الذكاء الاصطناعي، وفيه خطأ واحد فقط. من يجده أولًا؟»",
        "«لا تكتفِ بأن الحل مرتّب: تحقّق من كل خطوة بنفسك.»"
      ],
      "sayEn": [
        "“This solution is written the way an AI writes, and it has exactly one mistake. Who finds it first?”",
        "“Neat is not the same as right: check every step yourself.”"
      ],
      "levelsAr": [
        "يشعر أن في الحل خطأً لكنه لا يحدد مكانه.",
        "يحدد الخطوة الخاطئة لكنه لا يشرح السبب.",
        "يحدد الخطوة، ويشرح السبب، ويكتب التصحيح، ويتحقق من الجواب النهائي."
      ],
      "levelsEn": [
        "Senses something is wrong but cannot say where.",
        "Finds the wrong step but cannot explain why.",
        "Finds the step, explains why, writes the fix and checks the final answer."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s1-nccd-u1_l4",
          "subjectId": "mathematics",
          "promptAr": "حلّ المعادلة: 2^(x+1) = 32",
          "promptEn": "Solve: 2^(x+1) = 32",
          "aiSolution": {
            "stepsAr": [
              "نكتب 32 قوةً للأساس 2: 32 = 2^5",
              "إذن: 2^(x+1) = 2^5",
              "الأساسان متساويان، فالأسّان متساويان: x + 1 = 5",
              "إذن: x = 6"
            ],
            "stepsEn": [
              "Write 32 as a power of 2: 32 = 2^5",
              "So: 2^(x+1) = 2^5",
              "Equal bases, so equal exponents: x + 1 = 5",
              "So: x = 6"
            ],
            "wrongStep": 3,
            "fixAr": "x = 5 - 1 = 4",
            "fixEn": "x = 5 - 1 = 4"
          },
          "answerAr": "الخطأ في الخطوة 4: من x + 1 = 5 نطرح 1 من الطرفين، لكن الحل أضاف 1. الصحيح x = 4، والتحقق: 2^(4+1) = 2^5 = 32.",
          "answerEn": "The mistake is in step 4: from x + 1 = 5 we subtract 1 from both sides, but the solution added 1. The answer is x = 4. Check: 2^(4+1) = 2^5 = 32."
        },
        {
          "lessonId": "kbl-math-s2-nccd-u6_l2",
          "subjectId": "mathematics",
          "promptAr": "إذا كان f(x) = x^3 - 4x فجد f'(2)",
          "promptEn": "If f(x) = x^3 - 4x, find f'(2)",
          "aiSolution": {
            "stepsAr": [
              "نشتق: f'(x) = 3x^2 - 4",
              "نعوّض x = 2: f'(2) = 3(2)^2 - 4",
              "نحسب: f'(2) = 36 - 4",
              "إذن: f'(2) = 32"
            ],
            "stepsEn": [
              "Differentiate: f'(x) = 3x^2 - 4",
              "Substitute x = 2: f'(2) = 3(2)^2 - 4",
              "Work it out: f'(2) = 36 - 4",
              "So: f'(2) = 32"
            ],
            "wrongStep": 2,
            "fixAr": "f'(2) = 3(4) - 4 = 12 - 4",
            "fixEn": "f'(2) = 3(4) - 4 = 12 - 4"
          },
          "answerAr": "الخطأ في الخطوة 3: رُبِّع حاصل ضرب 3 في 2 بدل تربيع 2 وحده. الأسّ يُحسب قبل الضرب: 3(2)^2 = 3 × 4 = 12. والخطوة 4 خاطئة لأنها بُنيت على الخطوة 3. الجواب الصحيح f'(2) = 8.",
          "answerEn": "The mistake is in step 3: it squared 3 × 2 instead of squaring 2 alone. Powers come before multiplication: 3(2)^2 = 3 × 4 = 12. Step 4 is wrong because it builds on step 3. The answer is f'(2) = 8."
        },
        {
          "lessonId": "kbl-chem-s2-nccd-u4_l2",
          "subjectId": "chemistry",
          "promptAr": "كم مولًا في 36 غ من الماء H2O؟ (الكتل الذرية: H = 1 ، O = 16)",
          "promptEn": "How many moles are in 36 g of water, H2O? (Atomic masses: H = 1, O = 16)",
          "aiSolution": {
            "stepsAr": [
              "الكتل الذرية: H = 1 و O = 16",
              "الكتلة المولية للماء: 1 + 16 = 17 غ/مول",
              "عدد المولات = الكتلة ÷ الكتلة المولية = 36 ÷ 17",
              "إذن عدد المولات ≈ 2.1 مول"
            ],
            "stepsEn": [
              "Atomic masses: H = 1 and O = 16",
              "Molar mass of water: 1 + 16 = 17 g/mol",
              "Moles = mass ÷ molar mass = 36 ÷ 17",
              "So moles ≈ 2.1 mol"
            ],
            "wrongStep": 1,
            "fixAr": "الكتلة المولية للماء: 2 × 1 + 16 = 18 غ/مول",
            "fixEn": "Molar mass of water: 2 × 1 + 16 = 18 g/mol"
          },
          "answerAr": "الخطأ في الخطوة 2: في جزيء الماء ذرّتا هيدروجين لا ذرة واحدة. الكتلة المولية 18 غ/مول، وعدد المولات = 36 ÷ 18 = 2 مول.",
          "answerEn": "The mistake is in step 2: a water molecule has two hydrogen atoms, not one. The molar mass is 18 g/mol, so moles = 36 ÷ 18 = 2 mol."
        },
        {
          "lessonId": "kbl-chem-s2-nccd-u4_l1",
          "subjectId": "chemistry",
          "promptAr": "وازن المعادلة: H2 + O2 → H2O",
          "promptEn": "Balance the equation: H2 + O2 → H2O",
          "aiSolution": {
            "stepsAr": [
              "نعدّ ذرات الأكسجين: 2 في المتفاعلات و1 في النواتج",
              "نضع 2 أمام الماء: H2 + O2 → 2H2O",
              "الآن عدد ذرات الأكسجين 2 في الطرفين",
              "إذن المعادلة موزونة: H2 + O2 → 2H2O"
            ],
            "stepsEn": [
              "Count oxygen atoms: 2 in the reactants, 1 in the products",
              "Put 2 in front of water: H2 + O2 → 2H2O",
              "Now there are 2 oxygen atoms on each side",
              "So the equation is balanced: H2 + O2 → 2H2O"
            ],
            "wrongStep": 3,
            "fixAr": "نضع 2 أمام الهيدروجين: 2H2 + O2 → 2H2O",
            "fixEn": "Put 2 in front of hydrogen: 2H2 + O2 → 2H2O"
          },
          "answerAr": "الخطأ في الخطوة 4: الأكسجين موزون، لكن الهيدروجين ليس كذلك: ذرتان في المتفاعلات و4 ذرات في النواتج. المعادلة الموزونة: 2H2 + O2 → 2H2O.",
          "answerEn": "The mistake is in step 4: oxygen balances, but hydrogen does not: 2 atoms in the reactants and 4 in the products. The balanced equation is 2H2 + O2 → 2H2O."
        }
      ]
    }
  ]
}
```

- [ ] **Step 5: Export the module.** In `lib/curriculum/package.json`, add one line after `"./lab": "./src/lab.ts",`:

```json
    "./skills": "./src/skills.ts",
```

- [ ] **Step 6: Run the test; it passes**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/skills.test.ts`
Expected: PASS, every test.

- [ ] **Step 7: Typecheck the package**

Run: `cd lib/curriculum && pnpm run typecheck`
Expected: no errors. If `resolveJsonModule` complains, compare with how `lab.ts` imports its JSON (same `with { type: 'json' }` form). Copy, don't change tsconfig.

- [ ] **Step 8: Commit**

```bash
git add lib/curriculum/src/skills.ts lib/curriculum/src/data/skills_routines.json lib/curriculum/src/__tests__/skills.test.ts lib/curriculum/package.json
git commit -m "feat(curriculum): Skills Corner content module and the find-the-AI's-mistake routine"
```

---

### Task 2: The other eleven routines

**Files:**
- Modify: `lib/curriculum/src/data/skills_routines.json` (append to `routines`)
- Modify: `lib/curriculum/src/__tests__/skills.test.ts` (two shipped-content tests)

**Interfaces:**
- Consumes: Task 1's types and validator.
- Produces: the pinned id list below. Task 3's link tests resolve `odd-one-out`.

- [ ] **Step 1: Add the failing shipped-content tests.** Inside `describe('the shipped routines', …)` in `skills.test.ts`:

```ts
  it('ship exactly these ids, in shelf order (an id is a URL: never rename one)', () => {
    assert.deepEqual(SKILL_ROUTINES.map(r => r.id), [
      'find-ai-mistake', 'does-it-make-sense',
      'vague-to-clear', 'five-questions',
      'help-or-replace', 'share-and-cite',
      'odd-one-out', 'claim-evidence',
      'answer-to-question', 'change-one-thing',
      'explain-younger', 'think-pair-share',
    ]);
  });

  it('give every skill at least two routines', () => {
    for (const skill of SKILL_IDS) {
      assert.ok(SKILL_ROUTINES.filter(r => r.skill === skill).length >= 2, `${skill} has fewer than two routines`);
    }
  });
```

- [ ] **Step 2: Run; both fail**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/skills.test.ts`
Expected: FAIL — `ship exactly these ids` (only one id), `give every skill at least two routines` (`check-ai has fewer…`).

- [ ] **Step 3: Append these eleven objects to `routines`**, after `find-ai-mistake`, in this order. Remember the comma after the closing `}` of `find-ai-mistake`.

```json
    {
      "id": "does-it-make-sense",
      "skill": "check-ai",
      "minutes": 8,
      "group": "individual",
      "titleAr": "هل الجواب معقول؟",
      "titleEn": "Does the answer make sense?",
      "purposeAr": "يقدّر الطلاب الجواب قبل الحساب، ليحكموا هل جواب الذكاء الاصطناعي معقول.",
      "purposeEn": "Students estimate before calculating, to judge whether an AI's answer makes sense.",
      "whyNowAr": "الجواب الدقيق المظهر قد يكون خاطئًا بلا أي إشارة. تقدير سريع للحجم والوحدة يكشف كثيرًا من الأخطاء في ثوانٍ.",
      "whyNowEn": "An answer can look precise and still be wrong, with no warning. A quick estimate of size and unit catches many mistakes in seconds.",
      "stepsAr": [
        "سأعرض السؤال وجواب الذكاء الاصطناعي دون الحل.",
        "سأمنح الطلاب دقيقة ليقدّروا الجواب بلا آلة حاسبة: أكبر أم أصغر؟ وبأي وحدة؟",
        "سأسأل: هل الجواب المعروض معقول؟ ولماذا؟",
        "سأُظهر الإجابة، ونقارن التقدير بالحساب الصحيح."
      ],
      "stepsEn": [
        "I will show the question and the AI's answer, without the working.",
        "I will give students a minute to estimate without a calculator: bigger or smaller, and in what unit?",
        "I will ask: does the answer shown make sense, and why?",
        "I will show the answer, and we compare the estimate with the correct calculation."
      ],
      "sayAr": [
        "«قبل أن تحسب: كم تتوقع الجواب تقريبًا؟»",
        "«الجواب الذي يبدو دقيقًا ليس بالضرورة صحيحًا.»"
      ],
      "sayEn": [
        "“Before you calculate: roughly what do you expect?”",
        "“An answer that looks precise is not necessarily right.”"
      ],
      "levelsAr": [
        "يقبل الجواب لأنه مكتوب بثقة.",
        "يشك في الجواب لكنه لا يعطي سببًا عدديًا.",
        "يقدّر حدًّا للجواب، ويبيّن به أن الجواب المعروض غير ممكن."
      ],
      "levelsEn": [
        "Accepts the answer because it is stated confidently.",
        "Doubts the answer but gives no numerical reason.",
        "Estimates a bound and uses it to show the answer shown is impossible."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s1-nccd-u4_l4",
          "subjectId": "mathematics",
          "promptAr": "مثلث فيه ضلعان طولاهما 6 سم و8 سم، والزاوية بينهما 30°. قال الذكاء الاصطناعي إن مساحته 48 سم². هل هذا معقول؟",
          "promptEn": "A triangle has two sides of 6 cm and 8 cm with a 30° angle between them. An AI said its area is 48 cm². Does that make sense?",
          "answerAr": "غير معقول. أكبر مساحة ممكنة لضلعين طولاهما 6 و8 تكون حين تكون الزاوية بينهما قائمة: (1/2) × 6 × 8 = 24 سم². المساحة الصحيحة: (1/2) × 6 × 8 × sin 30° = 12 سم².",
          "answerEn": "No. The largest possible area for sides 6 and 8 is when the angle between them is a right angle: (1/2) × 6 × 8 = 24 cm². The correct area is (1/2) × 6 × 8 × sin 30° = 12 cm²."
        },
        {
          "lessonId": "kbl-chem-s2-nccd-u4_l2",
          "subjectId": "chemistry",
          "promptAr": "الكتلة المولية لكلوريد الصوديوم NaCl تساوي 58.5 غ/مول. قال الذكاء الاصطناعي إن كتلة 0.5 مول منه تساوي 117 غ. هل هذا معقول؟",
          "promptEn": "The molar mass of sodium chloride, NaCl, is 58.5 g/mol. An AI said 0.5 mol of it has a mass of 117 g. Does that make sense?",
          "answerAr": "غير معقول. نصف مول كتلته أقل من كتلة مول كامل (58.5 غ). الصحيح: 0.5 × 58.5 = 29.25 غ. الجواب المعروض ضرب في 2 بدل أن يضرب في 0.5.",
          "answerEn": "No. Half a mole must weigh less than a whole mole (58.5 g). The correct mass is 0.5 × 58.5 = 29.25 g. The answer shown multiplied by 2 instead of by 0.5."
        }
      ]
    },
    {
      "id": "vague-to-clear",
      "skill": "ask-well",
      "minutes": 10,
      "group": "pairs",
      "titleAr": "من سؤال غامض إلى سؤال واضح",
      "titleEn": "From a vague question to a clear one",
      "purposeAr": "يحوّل الطلاب سؤالًا غامضًا إلى سؤال واضح يحدد المستوى والمطلوب وشكل الإجابة.",
      "purposeEn": "Students turn a vague question into a clear one that states the level, the exact task and the form of answer.",
      "whyNowAr": "جودة ما تحصل عليه من الذكاء الاصطناعي، أو من معلم، تبدأ بجودة سؤالك. السؤال الواضح يوفر الوقت ويقلل الإجابات الخاطئة.",
      "whyNowEn": "What you get from an AI, or from a teacher, starts with how well you ask. A clear question saves time and gets fewer wrong answers.",
      "stepsAr": [
        "سأعرض السؤال الغامض.",
        "سأطلب من كل زوج أن يسأل: ما الذي ينقص هذا السؤال؟ المستوى؟ المطلوب بدقة؟ شكل الإجابة؟",
        "سيعيد كل زوج كتابة السؤال في سطرين.",
        "سأعرض سؤالين أو ثلاثة من الطلاب، ثم أُظهر النموذج ونقارن."
      ],
      "stepsEn": [
        "I will show the vague question.",
        "I will ask each pair: what is this question missing? The level? The exact task? The form of the answer?",
        "Each pair will rewrite the question in two lines.",
        "I will show two or three of the students' questions, then the model one, and we compare."
      ],
      "sayAr": [
        "«تخيّل أن من يقرأ سؤالك لا يعرف شيئًا عنك ولا عن درسك. ماذا يحتاج أن يعرف؟»",
        "«اطلب ما يساعدك على التعلم، لا الجواب الجاهز فقط.»"
      ],
      "sayEn": [
        "“Imagine whoever reads your question knows nothing about you or your lesson. What do they need to know?”",
        "“Ask for what helps you learn, not just a ready-made answer.”"
      ],
      "levelsAr": [
        "يضيف كلمات لكن السؤال يبقى عامًا.",
        "يحدد المطلوب لكنه ينسى المستوى أو شكل الإجابة.",
        "يذكر المستوى والمطلوب بدقة وشكل الإجابة، ويطلب خطوات أو تدريبًا لا الجواب وحده."
      ],
      "levelsEn": [
        "Adds words, but the question stays general.",
        "States the task but forgets the level or the form of answer.",
        "States the level, the exact task and the form of answer, and asks for steps or practice, not just the answer."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s1-nccd-u4_l3",
          "subjectId": "mathematics",
          "promptAr": "السؤال الغامض: «اشرح لي قانون جيب التمام.»",
          "promptEn": "The vague question: “Explain the law of cosines.”",
          "answerAr": "نموذج: «أنا طالب في الصف العاشر. اشرح لي متى أستخدم قانون جيب التمام لإيجاد ضلع في مثلث أعرف فيه ضلعين والزاوية بينهما، بمثال محلول خطوة بخطوة، ثم أعطني مسألة مشابهة أحلها بنفسي دون أن تعطيني حلها.»",
          "answerEn": "Model: “I am a grade 10 student. Explain when I use the law of cosines to find a side of a triangle when I know two sides and the angle between them, with one example worked step by step. Then give me a similar problem to solve myself, without its solution.”"
        },
        {
          "lessonId": "kbl-chem-s2-nccd-u5_l1",
          "subjectId": "chemistry",
          "promptAr": "السؤال الغامض: «ما هو التفاعل الماص؟»",
          "promptEn": "The vague question: “What is an endothermic reaction?”",
          "answerAr": "نموذج: «أنا طالب في الصف العاشر أدرس تغيرات الطاقة في التفاعلات الكيميائية. ما الفرق بين التفاعل الماص للحرارة والتفاعل الطارد لها؟ أعطني مثالًا من الحياة اليومية لكل منهما، وسؤالين أختبر بهما فهمي.»",
          "answerEn": "Model: “I am a grade 10 student learning about energy changes in chemical reactions. What is the difference between an endothermic and an exothermic reaction? Give me an everyday example of each, and two questions to test my understanding.”"
        }
      ]
    },
    {
      "id": "five-questions",
      "skill": "ask-well",
      "minutes": 10,
      "group": "groups",
      "titleAr": "اسأل خمسة أسئلة",
      "titleEn": "Ask five questions",
      "purposeAr": "يطرح الطلاب خمسة أسئلة مختلفة عن موقف قبل أن يبحثوا عن أي جواب.",
      "purposeEn": "Students ask five different questions about a situation before looking for any answer.",
      "whyNowAr": "حين يصبح الجواب متاحًا بضغطة زر، تصبح المهارة النادرة أن تعرف ماذا تسأل. السؤال الجيد يقود التعلم.",
      "whyNowEn": "When any answer is one tap away, the rare skill is knowing what to ask. A good question drives learning.",
      "stepsAr": [
        "سأعرض الموقف دون شرح.",
        "ستكتب كل مجموعة خمسة أسئلة مختلفة خلال ثلاث دقائق، دون أن تجيب عنها.",
        "ستختار كل مجموعة أقوى سؤال لديها وتشرح لماذا اختارته.",
        "سأُظهر أمثلة على أسئلة قوية، ونقرر معًا أيّ سؤال نبحث عنه أولًا."
      ],
      "stepsEn": [
        "I will show the situation without explaining it.",
        "Each group will write five different questions in three minutes, without answering them.",
        "Each group will pick its strongest question and say why.",
        "I will show examples of strong questions, and we decide together which one to look into first."
      ],
      "sayAr": [
        "«لا نجيب الآن، نسأل فقط. كل سؤال مقبول.»",
        "«أيّ سؤال لو عرفنا جوابه لفهمنا الموقف أكثر؟»"
      ],
      "sayEn": [
        "“We are not answering now, only asking. Every question counts.”",
        "“Which question, if we knew its answer, would help us understand most?”"
      ],
      "levelsAr": [
        "يكتب أسئلة عن الحقائق فقط: ما؟ كم؟",
        "يكتب أسئلة متنوعة لكنه لا يميّز أقواها.",
        "يكتب أسئلة سببية وتنبؤية (لماذا؟ ماذا لو؟) ويبرر اختيار أقواها."
      ],
      "levelsEn": [
        "Asks only factual questions: what? how many?",
        "Asks varied questions but cannot tell which is strongest.",
        "Asks why and what-if questions, and justifies choosing the strongest."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s2-nccd-u8_l1",
          "subjectId": "mathematics",
          "promptAr": "لوحة انتشار تربط عدد ساعات الدراسة بعلامة الاختبار لعشرين طالبًا. النقاط تتجه إلى الأعلى عمومًا، وفيها طالب درس ساعة واحدة وحصل على علامة عالية.",
          "promptEn": "A scatter plot links hours of study to test marks for twenty students. The points generally rise, and one student studied for one hour and got a high mark.",
          "answerAr": "أمثلة على أسئلة قوية: هل تعني العلاقة أن الدراسة هي سبب ارتفاع العلامة؟ ما الذي يفسر الطالب الذي درس قليلًا وحصل على علامة عالية؟ هل تستمر العلاقة لو درس طالب 10 ساعات يوميًا؟ كيف جُمعت البيانات؟ هل عشرون طالبًا عدد كافٍ لنستنتج؟",
          "answerEn": "Strong questions, for example: does the pattern mean studying causes higher marks? What explains the student who studied little and scored high? Would the pattern hold if someone studied 10 hours a day? How was the data collected? Are twenty students enough to conclude anything?"
        },
        {
          "lessonId": "kbl-chem-s2-nccd-u5_l1",
          "subjectId": "chemistry",
          "promptAr": "عند الضغط على كيس الكمادة الباردة الفورية يبرد الكيس خلال ثوانٍ، مع أنه لم يوضع في ثلاجة.",
          "promptEn": "When you squeeze an instant cold pack, it turns cold within seconds, though it was never in a fridge.",
          "answerAr": "أمثلة على أسئلة قوية: إلى أين تذهب الحرارة؟ ما المادة داخل الكيس؟ هل هذا تغير ماص أم طارد للحرارة، وكيف نعرف؟ ماذا يحدث لو استُخدم ماء أسخن؟ هل يمكن صنع كيس يسخن بالطريقة نفسها؟",
          "answerEn": "Strong questions, for example: where does the heat go? What is inside the pack? Is this endothermic or exothermic, and how do we know? What happens with warmer water? Could a pack heat up the same way?"
        }
      ]
    },
    {
      "id": "help-or-replace",
      "skill": "honest-ai",
      "minutes": 10,
      "group": "groups",
      "titleAr": "ساعدني أم أدّى عنّي؟",
      "titleEn": "Did it help me, or do it for me?",
      "purposeAr": "يفرّق الطلاب بين استخدام للذكاء الاصطناعي يساعدهم على التعلم، واستخدام يؤدي العمل نيابة عنهم.",
      "purposeEn": "Students tell apart AI use that helps them learn from AI use that does the work for them.",
      "whyNowAr": "الأداة نفسها قد تبني فهمك أو تُفرغه. السؤال المهم ليس: هل استخدمتها؟ بل: ماذا تعلّمت أنت؟",
      "whyNowEn": "The same tool can build your understanding or hollow it out. The question is not whether you used it, but what you learned.",
      "stepsAr": [
        "سأعرض الموقفين.",
        "ستقرر كل مجموعة لكل موقف: ساعده أم أدّى عنه؟ وتكتب سببًا واحدًا.",
        "سأطلب من المجموعات أن تقترح طريقة تحوّل الموقف الذي أدّى العمل إلى موقف يساعد على التعلم.",
        "سأُظهر الإجابة، ونتفق على قاعدة للصف."
      ],
      "stepsEn": [
        "I will show the two situations.",
        "Each group will decide for each one: did it help, or do the work? And write one reason.",
        "I will ask groups to suggest how the situation where the AI did the work could become one that helps learning.",
        "I will show the answer, and we agree a rule for the class."
      ],
      "sayAr": [
        "«اسأل نفسك: لو أُغلق الجهاز الآن، هل أستطيع أن أفعلها وحدي؟»"
      ],
      "sayEn": [
        "“Ask yourself: if the device switched off now, could I do this on my own?”"
      ],
      "levelsAr": [
        "يحكم على الموقف دون سبب.",
        "يحكم ويذكر سببًا عامًا مثل «هذا غش».",
        "يحكم، ويشرح أثر الموقف على التعلم، ويقترح استخدامًا أفضل."
      ],
      "levelsEn": [
        "Judges the situation without a reason.",
        "Judges and gives a general reason, such as “that's cheating”.",
        "Judges, explains the effect on learning, and suggests a better use."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s2-nccd-u5_l2",
          "subjectId": "mathematics",
          "promptAr": "الموقف الأول: صوّر سامي واجب قسمة كثيرات الحدود كاملًا، وطلب من الذكاء الاصطناعي حلّه، ونسخ الحل.\nالموقف الثاني: لم تفهم ليلى خطوة في القسمة الطويلة، فطلبت شرح تلك الخطوة وحدها، ثم حلّت بقية الأسئلة بنفسها.",
          "promptEn": "Situation 1: Sami photographed his whole polynomial-division homework, asked an AI to solve it, and copied the solution.\nSituation 2: Layla did not understand one step of long division, asked for that step alone to be explained, then solved the rest herself.",
          "answerAr": "الأول أدّى عنه: سلّم سامي حلًّا لا يستطيع إعادته، ولن يعرف أين يخطئ في الاختبار. الثاني ساعدها: سدّت ليلى فجوة واحدة وتدربت بنفسها. الأفضل لسامي: أن يحل أولًا، ثم يطلب من الأداة فحص حلّه أو شرح الخطوة التي علق فيها.",
          "answerEn": "The first did the work for him: Sami handed in a solution he cannot redo, and will not know where he goes wrong in the test. The second helped her: Layla filled one gap and practised herself. Better for Sami: solve first, then ask the tool to check his work or explain the step he got stuck on."
        },
        {
          "lessonId": "kbl-chem-s1-nccd-u3_l1",
          "subjectId": "chemistry",
          "promptAr": "الموقف الأول: طلبت رنا من الذكاء الاصطناعي أن يكتب تقرير تجربة الروابط الكيميائية كاملًا.\nالموقف الثاني: طلب عمر من الذكاء الاصطناعي أن يطرح عليه أسئلة عن الرابطة الأيونية والتساهمية قبل الاختبار، وأجاب عنها بنفسه.",
          "promptEn": "Situation 1: Rana asked an AI to write her whole lab report on chemical bonds.\nSituation 2: Omar asked an AI to quiz him on ionic and covalent bonds before the test, and answered the questions himself.",
          "answerAr": "الأول أدّى عنها: التقرير يصف تجربة لم تكتب رنا ملاحظاتها بنفسها، وقد يحتوي معلومات لم تتحقق منها. الثاني ساعده: استخدم عمر الأداة مدرّبًا يختبره. الأفضل لرنا: أن تكتب ملاحظاتها ونتائجها بنفسها، ثم تطلب ملاحظات على وضوح التقرير.",
          "answerEn": "The first did the work for her: the report describes an experiment whose observations Rana did not write, and may contain facts she never checked. The second helped him: Omar used the tool as a coach that tests him. Better for Rana: write her own observations and results, then ask for feedback on how clear the report is."
        }
      ]
    },
    {
      "id": "share-and-cite",
      "skill": "honest-ai",
      "minutes": 8,
      "group": "class",
      "titleAr": "ماذا أشارك وكيف أذكر؟",
      "titleEn": "What do I share, and how do I say I used AI?",
      "purposeAr": "يتعلم الطلاب ما يصح مشاركته مع أداة ذكاء اصطناعي، وكيف يذكرون أنهم استخدموها.",
      "purposeEn": "Students learn what is safe to share with an AI tool, and how to say they used one.",
      "whyNowAr": "ما تكتبه لأداة ذكاء اصطناعي قد يُحفظ ويُستخدم. والأمانة في ذكر المساعدة جزء من الأمانة العلمية.",
      "whyNowEn": "What you type into an AI tool may be stored and used. Being honest about help you had is part of academic honesty.",
      "stepsAr": [
        "سأعرض الموقف والخيارات.",
        "سيصوّت الطلاب على كل خيار: أشاركه أم لا؟",
        "سنناقش الخيارات التي اختلف عليها الطلاب.",
        "سأُظهر الإجابة، ونكتب معًا جملة نموذجية نذكر بها استخدام الأداة."
      ],
      "stepsEn": [
        "I will show the situation and the options.",
        "Students will vote on each option: share it or not?",
        "We will discuss the options the class disagreed on.",
        "I will show the answer, and we write together a model sentence for saying we used the tool."
      ],
      "sayAr": [
        "«قبل أن تكتب لأي أداة: هل يمانع صاحب هذه المعلومة أن يراها غريب؟»",
        "«اذكر ما ساعدتك فيه الأداة، كما تذكر الكتاب الذي رجعت إليه.»"
      ],
      "sayEn": [
        "“Before you type into any tool: would the owner of this information mind a stranger seeing it?”",
        "“Say what the tool helped you with, as you would name a book you used.”"
      ],
      "levelsAr": [
        "يشارك كل شيء أو يرفض كل شيء.",
        "يميّز المعلومات الشخصية الواضحة، لكنه لا يعرف كيف يذكر الاستخدام.",
        "يشارك المسألة وحدها، ويكتب جملة واضحة تذكر ما ساعدته فيه الأداة."
      ],
      "levelsEn": [
        "Shares everything, or refuses everything.",
        "Spots obvious personal information but does not know how to state the use.",
        "Shares only the problem, and writes a clear sentence saying what the tool helped with."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s2-nccd-u8_l4",
          "subjectId": "mathematics",
          "promptAr": "تريد هبة أن تسأل أداة ذكاء اصطناعي عن مسألة احتمالات في واجبها. أيّ هذه تشاركه؟\nاسمها الكامل واسم مدرستها\nنص المسألة\nصورة لوجهها مع الدفتر\nكلمة مرور منصة المدرسة",
          "promptEn": "Hiba wants to ask an AI tool about a probability problem in her homework. Which of these should she share?\nHer full name and school\nThe text of the problem\nA photo of her face with her notebook\nHer school platform password",
          "answerAr": "تشارك نص المسألة فقط. الاسم والمدرسة والصورة وكلمة المرور معلومات شخصية لا تحتاجها الأداة. وتكتب في واجبها مثلًا: «استعنت بأداة ذكاء اصطناعي لفهم الفرق بين الحوادث المتنافية وغير المتنافية، وحللت المسائل بنفسي.»",
          "answerEn": "Only the text of the problem. Her name, school, photo and password are personal and the tool does not need them. In her homework she writes, for example: “I used an AI tool to understand the difference between mutually exclusive and non-exclusive events, and solved the problems myself.”"
        },
        {
          "lessonId": "kbl-chem-s1-nccd-u1_l1",
          "subjectId": "chemistry",
          "promptAr": "يكتب يوسف تقريرًا عن نموذج بور لذرة الهيدروجين، واستخدم أداة ذكاء اصطناعي لتلخيص فكرة مستويات الطاقة. ماذا يفعل قبل أن يسلّم التقرير؟",
          "promptEn": "Yousef is writing a report on the Bohr model of the hydrogen atom, and used an AI tool to summarise the idea of energy levels. What should he do before handing it in?",
          "answerAr": "يتحقق من كل معلومة أخذها من الأداة بمقارنتها بكتاب الكيمياء، لأن الأداة قد تخطئ بثقة. ويكتب في التقرير: «استعنت بأداة ذكاء اصطناعي لتلخيص فكرة مستويات الطاقة، وتحققت من المعلومات من كتاب الكيمياء.»",
          "answerEn": "Check every fact he took from the tool against the chemistry textbook, because the tool can be confidently wrong. And write in the report: “I used an AI tool to summarise the idea of energy levels, and checked the information against the chemistry textbook.”"
        }
      ]
    },
    {
      "id": "odd-one-out",
      "skill": "critical",
      "minutes": 8,
      "group": "pairs",
      "titleAr": "أيّها لا ينتمي؟",
      "titleEn": "Which one doesn't belong?",
      "purposeAr": "يقارن الطلاب أربعة عناصر ويختارون أحدها مختلفًا، ثم يدافعون عن اختيارهم بمعيار واضح.",
      "purposeEn": "Students compare four items, pick the odd one out, and defend the choice with a clear criterion.",
      "whyNowAr": "الذكاء الاصطناعي يعطي جوابًا واحدًا عادةً. التفكير الناقد أن ترى أكثر من زاوية، وأن تبرر حكمك بمعيار.",
      "whyNowEn": "An AI usually gives one answer. Critical thinking means seeing more than one angle and backing your judgement with a criterion.",
      "stepsAr": [
        "سأعرض العناصر الأربعة.",
        "سيختار كل زوج عنصرًا لا ينتمي، ويكتب السبب في جملة.",
        "سأجمع الاختيارات المختلفة على اللوح، ونسأل: هل كل سبب صحيح؟",
        "سأُظهر الإجابة، وأؤكد أن أكثر من جواب يمكن الدفاع عنه."
      ],
      "stepsEn": [
        "I will show the four items.",
        "Each pair will pick the one that doesn't belong and write the reason in one sentence.",
        "I will collect the different choices on the board, and we ask: is each reason right?",
        "I will show the answer, and stress that more than one answer can be defended."
      ],
      "sayAr": [
        "«لا يوجد جواب واحد صحيح. المهم: ما معيارك؟»",
        "«من وجد سببًا لعنصر غير الذي اختاره أغلبنا؟»"
      ],
      "sayEn": [
        "“There is no single right answer. What matters is your criterion.”",
        "“Who found a reason for a different item from the one most of us chose?”"
      ],
      "levelsAr": [
        "يختار عنصرًا دون سبب.",
        "يختار ويذكر سببًا سطحيًا، مثل «شكله مختلف».",
        "يختار بمعيار من الدرس، ويجد معيارًا ثانيًا لعنصر آخر."
      ],
      "levelsEn": [
        "Picks an item without a reason.",
        "Picks and gives a surface reason, such as “it looks different”.",
        "Picks by a criterion from the lesson, and finds a second criterion for another item."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s2-nccd-u5_l1",
          "subjectId": "mathematics",
          "promptAr": "أيّها لا ينتمي؟\nf(x) = x^2 + 3x\ng(x) = 2x^3 - 1\nh(x) = √x + 1\nk(x) = 5",
          "promptEn": "Which one doesn't belong?\nf(x) = x^2 + 3x\ng(x) = 2x^3 - 1\nh(x) = √x + 1\nk(x) = 5",
          "answerAr": "h(x) لا ينتمي لأنه ليس كثير حدود: أسّ x فيه كسري (1/2). ويمكن الدفاع عن k(x): هو الوحيد الثابت، ودرجته صفر. ويمكن الدفاع عن g(x): هو الوحيد من الدرجة الثالثة.",
          "answerEn": "h(x) doesn't belong because it is not a polynomial: its power of x is a fraction (1/2). k(x) can be defended too: it is the only constant, of degree zero. So can g(x): it is the only one of degree three."
        },
        {
          "lessonId": "kbl-chem-s1-nccd-u3_l1",
          "subjectId": "chemistry",
          "promptAr": "أيّها لا ينتمي؟\nNaCl\nMgO\nH2O\nKBr",
          "promptEn": "Which one doesn't belong?\nNaCl\nMgO\nH2O\nKBr",
          "answerAr": "H2O لا ينتمي لأن روابطه تساهمية، والبقية مركبات أيونية. ويمكن الدفاع عن MgO: هو الوحيد الذي شحنة أيوناته ثنائية (Mg²⁺ و O²⁻).",
          "answerEn": "H2O doesn't belong because its bonds are covalent; the others are ionic compounds. MgO can be defended too: it is the only one whose ions carry a charge of 2 (Mg²⁺ and O²⁻)."
        }
      ]
    },
    {
      "id": "claim-evidence",
      "skill": "critical",
      "minutes": 12,
      "group": "pairs",
      "titleAr": "ادّعاء ودليل وتفسير",
      "titleEn": "Claim, evidence, reasoning",
      "purposeAr": "يحكم الطلاب على ادعاء بالدليل والتفسير، لا بالانطباع.",
      "purposeEn": "Students judge a claim by evidence and reasoning, not by impression.",
      "whyNowAr": "الذكاء الاصطناعي والإنترنت مليئان بادعاءات تبدو مقنعة. التفكير الناقد أن تسأل: ما الدليل؟ وهل يدعم الادعاء فعلًا؟",
      "whyNowEn": "AI and the internet are full of claims that sound convincing. Critical thinking asks: what is the evidence, and does it really support the claim?",
      "stepsAr": [
        "سأعرض الادعاء وأسأل: من يوافق؟ ومن يخالف؟",
        "سيكتب كل زوج: حكمنا، ودليلنا من الدرس، وتفسيرنا لكيف يدعم الدليل الحكم.",
        "سيعرض زوجان رأيين مختلفين.",
        "سأُظهر الإجابة ونقارن الأدلة."
      ],
      "stepsEn": [
        "I will show the claim and ask: who agrees, who disagrees?",
        "Each pair will write: our judgement, our evidence from the lesson, and our reasoning for how the evidence supports it.",
        "Two pairs with different views will present.",
        "I will show the answer and we compare the evidence."
      ],
      "sayAr": [
        "«عبارة ‹أشعر أنه صحيح› ليست دليلًا. ما الذي في الدرس يثبت ذلك؟»"
      ],
      "sayEn": [
        "“‘I feel it's right’ is not evidence. What in the lesson shows it?”"
      ],
      "levelsAr": [
        "يحكم دون دليل.",
        "يحكم ويذكر دليلًا، لكنه لا يربطه بالحكم.",
        "يحكم، ويذكر دليلًا صحيحًا، ويشرح كيف يدعم الدليل الحكم."
      ],
      "levelsEn": [
        "Judges without evidence.",
        "Judges and gives evidence, but does not link it to the judgement.",
        "Judges, gives correct evidence, and explains how it supports the judgement."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s2-nccd-u8_l5",
          "subjectId": "mathematics",
          "promptAr": "الادعاء: «رُميت قطعة نقد منتظمة فظهر الشعار 5 مرات متتالية، إذن ظهور الكتابة في الرمية السادسة أرجح.»",
          "promptEn": "The claim: “A fair coin came up heads 5 times in a row, so tails is more likely on the sixth toss.”",
          "answerAr": "الادعاء خاطئ. الدليل: رميات قطعة النقد حوادث مستقلة، فنتيجة رمية لا تتأثر بما قبلها. التفسير: احتمال ظهور الكتابة في الرمية السادسة يبقى 1/2 مهما كانت النتائج السابقة.",
          "answerEn": "The claim is false. Evidence: coin tosses are independent events, so one toss is not affected by those before it. Reasoning: the probability of tails on the sixth toss stays 1/2, whatever came before."
        },
        {
          "lessonId": "kbl-chem-s1-nccd-u2_l2",
          "subjectId": "chemistry",
          "promptAr": "الادعاء: «يزداد نصف القطر الذري كلما اتجهنا يمينًا في الدورة الواحدة، لأن عدد الإلكترونات يزداد.»",
          "promptEn": "The claim: “Atomic radius increases as we move right across a period, because the number of electrons increases.”",
          "answerAr": "الادعاء خاطئ. الدليل: يقل نصف القطر الذري عبر الدورة من اليسار إلى اليمين. التفسير: تُضاف الإلكترونات إلى المستوى الرئيس نفسه، بينما تزداد الشحنة الموجبة للنواة، فتجذب الإلكترونات أكثر ويصغر حجم الذرة.",
          "answerEn": "The claim is false. Evidence: atomic radius decreases across a period from left to right. Reasoning: the electrons are added to the same main energy level while the nuclear charge grows, so the electrons are pulled in harder and the atom gets smaller."
        }
      ]
    },
    {
      "id": "answer-to-question",
      "skill": "creative",
      "minutes": 10,
      "group": "individual",
      "titleAr": "أعطيتك الجواب، اكتب السؤال",
      "titleEn": "Here's the answer: write the question",
      "purposeAr": "يُعطى الطلاب جوابًا، ويؤلفون أكبر عدد من الأسئلة المختلفة التي جوابها هذا الجواب.",
      "purposeEn": "Students are given an answer and write as many different questions as they can that lead to it.",
      "whyNowAr": "حين يستطيع الذكاء الاصطناعي حل أي سؤال، تصبح القدرة على تأليف أسئلة جديدة مهارة إبداعية نادرة.",
      "whyNowEn": "When an AI can solve any question, being able to invent new questions becomes a rare creative skill.",
      "stepsAr": [
        "سأعرض الجواب.",
        "سيكتب كل طالب خلال أربع دقائق أكبر عدد ممكن من الأسئلة التي جوابها هذا الجواب.",
        "سيتبادل الطلاب الأسئلة، ويتحقق كل منهم من أسئلة زميله.",
        "سأُظهر أمثلة، وأسأل: أيّ سؤال هو الأغرب والأصح في الوقت نفسه؟"
      ],
      "stepsEn": [
        "I will show the answer.",
        "Each student will write, in four minutes, as many questions as they can whose answer this is.",
        "Students will swap and check each other's questions.",
        "I will show examples, and ask: which question is the most unusual and still correct?"
      ],
      "sayAr": [
        "«كلما كان سؤالك أبعد عن المألوف وبقي صحيحًا، كان أفضل.»"
      ],
      "sayEn": [
        "“The further your question is from the usual, while still correct, the better.”"
      ],
      "levelsAr": [
        "يكتب سؤالًا أو سؤالين متشابهين.",
        "يكتب أسئلة صحيحة من نوع واحد.",
        "يكتب أسئلة صحيحة متنوعة، بعضها من دروس أو مواقف حياتية مختلفة."
      ],
      "levelsEn": [
        "Writes one or two similar questions.",
        "Writes correct questions, all of one kind.",
        "Writes varied correct questions, some from other lessons or from everyday life."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s1-nccd-u3_l1",
          "subjectId": "mathematics",
          "promptAr": "الجواب: 0.5",
          "promptEn": "The answer: 0.5",
          "answerAr": "أمثلة: ما قيمة sin 30°؟ ما قيمة cos 60°؟ ما احتمال ظهور الشعار عند رمي قطعة نقد منتظمة؟ ما حل المعادلة 4x - 2 = 0؟ ما ميل المستقيم المار بالنقطتين (0, 0) و(2, 1)؟",
          "answerEn": "For example: what is sin 30°? What is cos 60°? What is the probability of heads on a fair coin? What solves 4x - 2 = 0? What is the slope of the line through (0, 0) and (2, 1)?"
        },
        {
          "lessonId": "kbl-chem-s2-nccd-u4_l2",
          "subjectId": "chemistry",
          "promptAr": "الجواب: 2 مول",
          "promptEn": "The answer: 2 mol",
          "answerAr": "أمثلة: كم مولًا في 36 غ من الماء H2O؟ كم مولًا من ذرات الهيدروجين في مول واحد من H2O؟ كم مولًا من H2 تلزم لتكوين 2 مول من H2O في التفاعل 2H2 + O2 → 2H2O؟ كم مولًا في 88 غ من CO2، إذا كانت كتلته المولية 44 غ/مول؟",
          "answerEn": "For example: how many moles are in 36 g of water, H2O? How many moles of hydrogen atoms are in one mole of H2O? How many moles of H2 make 2 mol of H2O in 2H2 + O2 → 2H2O? How many moles are in 88 g of CO2, whose molar mass is 44 g/mol?"
        }
      ]
    },
    {
      "id": "change-one-thing",
      "skill": "creative",
      "minutes": 12,
      "group": "groups",
      "titleAr": "غيّر شيئًا واحدًا",
      "titleEn": "Change one thing",
      "purposeAr": "يغيّر الطلاب شرطًا واحدًا في مسألة محلولة، ويتنبؤون بأثره قبل أن يحسبوا.",
      "purposeEn": "Students change one condition in a solved problem and predict its effect before calculating.",
      "whyNowAr": "الإبداع في العلوم يبدأ بسؤال «ماذا لو؟». تغيير شرط واحد يكشف لماذا يعمل الحل، لا كيف يُحسب فقط.",
      "whyNowEn": "Creativity in science starts with “what if?”. Changing one condition shows why a solution works, not only how to compute it.",
      "stepsAr": [
        "سأعرض المسألة وحلها.",
        "ستقترح كل مجموعة تغييرًا واحدًا في المسألة، وتتنبأ: هل يكبر الجواب أم يصغر؟ ولماذا؟",
        "ستحسب كل مجموعة جواب المسألة الجديدة وتقارنه بتنبئها.",
        "سأُظهر الإجابة لتغيير واحد مقترح، ونناقش أيّ التغييرات كان أكثر إثارة."
      ],
      "stepsEn": [
        "I will show the problem and its solution.",
        "Each group will propose one change and predict: will the answer grow or shrink, and why?",
        "Each group will work out the new answer and compare it with its prediction.",
        "I will show the answer for one suggested change, and we discuss which changes were most interesting."
      ],
      "sayAr": [
        "«ماذا لو؟ غيّر شيئًا واحدًا فقط، وتنبأ قبل أن تحسب.»"
      ],
      "sayEn": [
        "“What if? Change just one thing, and predict before you calculate.”"
      ],
      "levelsAr": [
        "يغيّر رقمًا دون أن يتنبأ.",
        "يتنبأ ويحسب، لكنه لا يفسر الفرق.",
        "يختار تغييرًا يغيّر فكرة الحل، ويتنبأ ويحسب ويفسر الفرق."
      ],
      "levelsEn": [
        "Changes a number without predicting.",
        "Predicts and calculates, but does not explain the difference.",
        "Chooses a change that changes the idea of the solution, predicts, calculates and explains the difference."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s2-nccd-u6_l3",
          "subjectId": "mathematics",
          "promptAr": "مع مزارع 40 م من السياج ليحيط حقلًا مستطيلًا. أكبر مساحة ممكنة 100 م²، حين يكون الحقل مربعًا طول ضلعه 10 م.\nغيّر شيئًا واحدًا: ماذا لو كان أحد أضلاع الحقل جدارًا لا يحتاج سياجًا؟",
          "promptEn": "A farmer has 40 m of fencing for a rectangular field. The largest area is 100 m², when the field is a 10 m square.\nChange one thing: what if one side of the field is a wall that needs no fence?",
          "answerAr": "إذا كان العرض x فالطول 40 - 2x، والمساحة A = x(40 - 2x). أكبر قيمة عند x = 10، فالأبعاد 10 م × 20 م والمساحة 200 م²، أي ضعف المساحة السابقة. لم يعد المربع هو الأفضل، لأن الجدار وفّر ضلعًا كاملًا.",
          "answerEn": "If the width is x, the length is 40 - 2x and the area is A = x(40 - 2x). It is largest at x = 10, so the field is 10 m × 20 m with area 200 m², double the old area. The square is no longer best, because the wall saves a whole side."
        },
        {
          "lessonId": "kbl-chem-s2-nccd-u4_l3",
          "subjectId": "chemistry",
          "promptAr": "في التفاعل 2H2 + O2 → 2H2O: من 4 مول H2 مع كمية وافرة من O2 ينتج 4 مول H2O.\nغيّر شيئًا واحدًا: ماذا لو توافر 1 مول فقط من O2؟",
          "promptEn": "In 2H2 + O2 → 2H2O: 4 mol of H2 with plenty of O2 makes 4 mol of H2O.\nChange one thing: what if only 1 mol of O2 is available?",
          "answerAr": "يصبح O2 هو المادة المحددة: 1 مول O2 يتفاعل مع 2 مول H2 فقط، وينتج 2 مول H2O، ويبقى 2 مول H2 دون تفاعل. كشف التغيير أن كمية الناتج تحددها المادة التي تنفد أولًا.",
          "answerEn": "O2 becomes the limiting reactant: 1 mol of O2 reacts with only 2 mol of H2 and makes 2 mol of H2O, leaving 2 mol of H2 unreacted. The change shows that the amount of product is set by whichever reactant runs out first."
        }
      ]
    },
    {
      "id": "explain-younger",
      "skill": "communicate",
      "minutes": 10,
      "group": "pairs",
      "titleAr": "اشرحها لطالب أصغر في دقيقة",
      "titleEn": "Explain it to a younger student in a minute",
      "purposeAr": "يشرح الطالب فكرة من الدرس لطالب أصغر خلال دقيقة، ويقيّم زميله وضوح الشرح.",
      "purposeEn": "A student explains an idea from the lesson to a younger student in one minute, and a partner judges how clear it was.",
      "whyNowAr": "يستطيع الذكاء الاصطناعي أن يشرح، لكن أن تشرح أنت بكلماتك يثبت أنك فهمت، ويبني مهارة التواصل التي يحتاجها كل عمل.",
      "whyNowEn": "An AI can explain, but explaining in your own words proves you understood, and builds the communication every job needs.",
      "stepsAr": [
        "سأعرض الفكرة المطلوب شرحها.",
        "سيحضّر كل طالب شرحًا مدته دقيقة واحدة، بلا مصطلحات صعبة، ومع مثال من الحياة.",
        "سيشرح كل طالب لزميله خلال دقيقة، ثم يقول الزميل: ما الذي فهمته؟ وما الذي لم يتضح؟",
        "سأطلب من طالبين أن يشرحا للصف، ثم أُظهر النموذج."
      ],
      "stepsEn": [
        "I will show the idea to be explained.",
        "Each student will prepare a one-minute explanation, with no hard terms and one everyday example.",
        "Each student explains to a partner in a minute; the partner then says what they understood and what was unclear.",
        "I will ask two students to explain to the class, then show the model."
      ],
      "sayAr": [
        "«تخيّل أنك تشرح لأخيك في الصف السادس: لا مصطلحات، ومثال واحد من الحياة.»",
        "«أيها المستمع: أعد الفكرة بكلماتك. إن لم تستطع، فالشرح يحتاج تعديلًا.»"
      ],
      "sayEn": [
        "“Imagine explaining to your brother in grade 6: no jargon, one everyday example.”",
        "“Listener: say the idea back in your own words. If you can't, the explanation needs work.”"
      ],
      "levelsAr": [
        "يكرر تعريف الكتاب بمصطلحاته.",
        "يبسّط الفكرة لكن دون مثال، أو يتجاوز الدقيقة.",
        "يشرح بوضوح في دقيقة، بمثال من الحياة، ويستطيع المستمع إعادة الفكرة."
      ],
      "levelsEn": [
        "Repeats the textbook definition in its own terms.",
        "Simplifies but gives no example, or runs over the minute.",
        "Explains clearly in a minute with an everyday example, and the listener can say it back."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s2-nccd-u6_l1",
          "subjectId": "mathematics",
          "promptAr": "اشرح لطالب في الصف السادس: ماذا يعني ميل المنحنى عند نقطة؟",
          "promptEn": "Explain to a grade 6 student: what does the slope of a curve at a point mean?",
          "answerAr": "نموذج: «تخيّل أنك تمشي على طريق جبلي. في بعض الأماكن يكون الطريق شديد الصعود، وفي أماكن أخرى شبه مستوٍ. ميل المنحنى عند نقطة هو مقدار صعود الطريق في المكان الذي تقف فيه بالضبط، لا في الطريق كله.»",
          "answerEn": "Model: “Imagine walking on a mountain road. In some places it climbs steeply, in others it is almost flat. The slope of the curve at a point is how steep the road is exactly where you are standing, not along the whole road.”"
        },
        {
          "lessonId": "kbl-chem-s1-nccd-u1_l1",
          "subjectId": "chemistry",
          "promptAr": "اشرح لطالب في الصف السادس: لماذا يعطي كل عنصر عند تسخينه ضوءًا بألوان خاصة به؟",
          "promptEn": "Explain to a grade 6 student: why does each element give off light in its own colours when heated?",
          "answerAr": "نموذج: «الإلكترونات في الذرة تقف على درجات سلّم محددة. حين نسخّن الذرة تقفز الإلكترونات إلى درجات أعلى، ثم تعود وتطلق ضوءًا. المسافات بين الدرجات تختلف من عنصر لآخر، لذلك يطلق كل عنصر ألوانًا خاصة به، كأنها بصمته.»",
          "answerEn": "Model: “Electrons in an atom stand on the steps of a ladder. Heat the atom and they jump to higher steps, then drop back and give off light. The gaps between steps differ from element to element, so each element gives off its own colours, like a fingerprint.”"
        }
      ]
    },
    {
      "id": "think-pair-share",
      "skill": "communicate",
      "minutes": 12,
      "group": "pairs",
      "titleAr": "فكّر، ناقش، شارك",
      "titleEn": "Think, pair, share",
      "purposeAr": "يفكر الطلاب في سؤال وحدهم، ثم يتناقشون في أزواج بأدوار محددة، ثم يشاركون الصف.",
      "purposeEn": "Students think about a question alone, discuss it in pairs with set roles, then share with the class.",
      "whyNowAr": "العمل مع الآخرين والاختلاف معهم باحترام مهارتان لا يستطيع الذكاء الاصطناعي أن يؤديهما عنك، ويطلبهما كل مكان عمل.",
      "whyNowEn": "Working with others and disagreeing respectfully are skills an AI cannot do for you, and every workplace asks for them.",
      "stepsAr": [
        "سأعرض السؤال، وأمنح دقيقة تفكير فردي صامت.",
        "سيتناقش كل زوج دقيقتين: أحدهما يشرح والآخر يسأل «كيف عرفت؟»، ثم يتبادلان الدورين.",
        "سيتفق كل زوج على جواب واحد، أو يسجل نقطة الخلاف بينهما.",
        "سأطلب من أزواج مختلفة أن تشارك، ثم أُظهر الإجابة."
      ],
      "stepsEn": [
        "I will show the question and give one minute of silent thinking.",
        "Each pair discusses for two minutes: one explains, the other asks “how do you know?”, then they swap.",
        "Each pair agrees one answer, or writes down where they disagree.",
        "I will ask different pairs to share, then show the answer."
      ],
      "sayAr": [
        "«اختلف مع الفكرة لا مع الشخص: ‹أرى الأمر بطريقة أخرى لأن…›»",
        "«اسأل زميلك: كيف عرفت؟»"
      ],
      "sayEn": [
        "“Disagree with the idea, not the person: ‘I see it differently because…’”",
        "“Ask your partner: how do you know?”"
      ],
      "levelsAr": [
        "يشارك رأيه ولا يستمع لزميله.",
        "يستمع ويسأل، لكنه لا يعدّل رأيه ولا يبرره.",
        "يستمع ويسأل ويبرر، ويعدّل رأيه أو يدافع عنه بدليل، ويعرض جواب الزوج بوضوح."
      ],
      "levelsEn": [
        "Shares a view but does not listen.",
        "Listens and asks, but neither changes nor justifies the view.",
        "Listens, asks and justifies; changes or defends the view with evidence; presents the pair's answer clearly."
      ],
      "examples": [
        {
          "lessonId": "kbl-math-s2-nccd-u7_l2",
          "subjectId": "mathematics",
          "promptAr": "هل يمكن أن يكون ناتج جمع متجهين غير صفريين صفرًا؟ متى؟",
          "promptEn": "Can two non-zero vectors add up to zero? When?",
          "answerAr": "نعم، حين يتساوى المتجهان في المقدار ويتعاكسان في الاتجاه، مثل u = ⟨3, -2⟩ و v = ⟨-3, 2⟩، فيكون u + v = ⟨0, 0⟩.",
          "answerEn": "Yes, when they have equal magnitude and opposite directions, such as u = ⟨3, -2⟩ and v = ⟨-3, 2⟩, so u + v = ⟨0, 0⟩."
        },
        {
          "lessonId": "kbl-chem-s2-nccd-u5_l2",
          "subjectId": "chemistry",
          "promptAr": "لماذا نشعر بالبرودة حين نخرج من البحر، حتى في يوم حار؟",
          "promptEn": "Why do we feel cold when we come out of the sea, even on a hot day?",
          "answerAr": "لأن الماء على الجلد يتبخر، والتبخر يمتص الطاقة الحرارية من الجلد، فتنخفض حرارته ونشعر بالبرودة. التبخر تحوّل ماص للطاقة.",
          "answerEn": "Because the water on the skin evaporates, and evaporation absorbs heat energy from the skin, so it cools and we feel cold. Evaporation absorbs energy."
        }
      ]
    }
```

Quotes nested inside «…» use ‹…›, never a straight `"`, or the JSON breaks. Check that it parses: run `node -e "JSON.parse(require('fs').readFileSync('lib/curriculum/src/data/skills_routines.json','utf8'))"` from the repo root. Expected: no output.

- [ ] **Step 4: Run the curriculum test; it passes**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/skills.test.ts`
Expected: PASS. If `name lessons that exist` fails, the id in the message is mistyped. The lessons used are all in the grade 10 catalogs: maths `u1_l4 u3_l1 u4_l3 u4_l4` (s1) and `u5_l1 u5_l2 u6_l1 u6_l2 u6_l3 u7_l2 u8_l1 u8_l4 u8_l5` (s2); chemistry `u1_l1 u2_l2 u3_l1` (s1) and `u4_l1 u4_l2 u4_l3 u5_l1 u5_l2` (s2).

- [ ] **Step 5: Check the answers by hand.** Tests cannot do this. Re-derive each of these and fix the JSON if any disagrees:
  - `2^(4+1) = 32`
  - `f'(x) = 3x^2 - 4`, `f'(2) = 8`
  - `36 ÷ 18 = 2`, and `36 ÷ 17 ≈ 2.12`
  - `2H2 + O2 → 2H2O` balances: H 4 = 4, O 2 = 2
  - `½·6·8·sin30° = 12`, and the maximum `½·6·8 = 24`
  - `0.5 × 58.5 = 29.25`, and `58.5 × 2 = 117`
  - `4x − 2 = 0 → x = 0.5`
  - slope through `(0,0)` and `(2,1)` is `0.5`
  - `88 ÷ 44 = 2`
  - `A = x(40 − 2x)`: `A' = 40 − 4x = 0 → x = 10`, `A = 200`
  - with 1 mol O2: 2 mol H2 react, 2 mol H2O form, 2 mol H2 remain
  - `⟨3,−2⟩ + ⟨−3,2⟩ = ⟨0,0⟩`

- [ ] **Step 6: Full curriculum suite and verify**

Run: `cd lib/curriculum && pnpm test && pnpm run verify`
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add lib/curriculum/src/data/skills_routines.json lib/curriculum/src/__tests__/skills.test.ts
git commit -m "feat(curriculum): the eleven other Skills Corner routines, with maths and chemistry examples"
```

---

### Task 3: Links and labels (pure mobile services)

**Files:**
- Create: `artifacts/mobile/services/skillsLinks.ts`
- Create: `artifacts/mobile/services/skillsLabels.ts`
- Create: `artifacts/mobile/services/__tests__/skillsLinks.test.ts`
- Modify: `artifacts/mobile/services/i18n.ts` (the keys `skillsLabels.ts` names; this task adds all `skills*`/`skill*` keys used anywhere)

**Interfaces:**
- Consumes: `getSkillRoutine`, `SkillRoutine`, `SkillId`, `GroupMode` from `@workspace/curriculum/skills`.
- Produces:
  - `SKILLS_ROUTE = '/curriculum/skills'`
  - `skillsRoutinePath(id: string): string`
  - `skillsShareUrl(id: string): string`
  - `resolveSkillParam(param: string | string[] | undefined): SkillRoutine | null`
  - `SKILL_LABEL: Record<SkillId, TranslationKey>`
  - `SKILL_ICON: Record<SkillId, IoniconName>`
  - `GROUP_LABEL: Record<GroupMode, TranslationKey>`
  - `LEVEL_LABEL: readonly [TranslationKey, TranslationKey, TranslationKey]`
  - `localDigits(s: string, lang: 'ar' | 'en'): string`

- [ ] **Step 1: Write the failing test** `artifacts/mobile/services/__tests__/skillsLinks.test.ts`:

```ts
/**
 * Skills Corner routes and labels. A present-mode URL is shareable, so the
 * param is untrusted: it resolves to a known routine or to nothing.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { SKILL_IDS, SKILL_ROUTINES } from '@workspace/curriculum/skills';
import { SKILLS_ROUTE, resolveSkillParam, skillsRoutinePath, skillsShareUrl } from '../skillsLinks.ts';
import { GROUP_LABEL, LEVEL_LABEL, SKILL_ICON, SKILL_LABEL, localDigits } from '../skillsLabels.ts';

describe('skills routes', () => {
  it('builds the present-mode path, encoding unsafe ids', () => {
    assert.equal(SKILLS_ROUTE, '/curriculum/skills');
    assert.equal(skillsRoutinePath('odd-one-out'), '/curriculum/skills/odd-one-out');
    assert.equal(skillsRoutinePath('a b/c'), '/curriculum/skills/a%20b%2Fc');
  });

  it('shares the live site, never a dev or app-scheme link', () => {
    assert.equal(skillsShareUrl('odd-one-out'), 'https://app.iqrra.com/curriculum/skills/odd-one-out');
    assert.doesNotMatch(skillsShareUrl('odd-one-out'), /localhost|^mobile:/);
  });

  it('resolves every shipped routine from its own path', () => {
    for (const r of SKILL_ROUTINES) {
      const id = decodeURIComponent(skillsRoutinePath(r.id).slice(SKILLS_ROUTE.length + 1));
      assert.equal(resolveSkillParam(id)?.id, r.id);
    }
  });

  it('returns null for unknown, empty, missing and hostile params', () => {
    assert.equal(resolveSkillParam('nope'), null);
    assert.equal(resolveSkillParam(''), null);
    assert.equal(resolveSkillParam(undefined), null);
    assert.equal(resolveSkillParam([]), null);
    assert.equal(resolveSkillParam('__proto__'), null);
    assert.equal(resolveSkillParam('../lab'), null);
    assert.equal(resolveSkillParam(['odd-one-out', 'x'])?.id, 'odd-one-out');
  });
});

describe('skills labels', () => {
  it('label and draw every skill, group and level', () => {
    for (const s of SKILL_IDS) {
      assert.ok(SKILL_LABEL[s], `${s} label`);
      assert.ok(SKILL_ICON[s], `${s} icon`);
    }
    for (const g of ['individual', 'pairs', 'groups', 'class'] as const) assert.ok(GROUP_LABEL[g], g);
    assert.equal(LEVEL_LABEL.length, 3);
  });

  it('turns digits Arabic for Arabic only', () => {
    assert.equal(localDigits('2 / 4', 'ar'), '٢ / ٤');
    assert.equal(localDigits('2 / 4', 'en'), '2 / 4');
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/skillsLinks.test.ts`
Expected: FAIL, `Cannot find module '…/skillsLinks.ts'`.

- [ ] **Step 3: Create `artifacts/mobile/services/skillsLinks.ts`**

```ts
/**
 * Routes for the Skills Corner («ركن المهارات»), mirroring `labLinks.ts`. A
 * present-mode URL is shareable, so the id in the route param is untrusted: it
 * resolves to a known routine or to null, never to a guess.
 */
import { getSkillRoutine, type SkillRoutine } from '@workspace/curriculum/skills';
import { PROD_ORIGIN } from './siteOrigin.ts';

export const SKILLS_ROUTE = '/curriculum/skills';

export function skillsRoutinePath(id: string): string {
  return `${SKILLS_ROUTE}/${encodeURIComponent(id)}`;
}

/** Built from the production origin, like `labShareUrl` (see its note). */
export function skillsShareUrl(id: string): string {
  return `${PROD_ORIGIN}${skillsRoutinePath(id)}`;
}

export function resolveSkillParam(param: string | string[] | undefined): SkillRoutine | null {
  const id = Array.isArray(param) ? param[0] : param;
  if (!id) return null;
  return getSkillRoutine(id) ?? null;
}
```

- [ ] **Step 4: Create `artifacts/mobile/services/skillsLabels.ts`**

```ts
/**
 * What the Skills Corner shows for a skill, a group size and a success level.
 * Pure: no react-native import, so `node --test` can load it.
 */
import type { GroupMode, SkillId } from '@workspace/curriculum/skills';
import type { TranslationKey } from './i18n.ts';
import { toArabicDigits } from './labFormat.ts';

type IoniconName =
  | 'search-outline'
  | 'help-circle-outline'
  | 'shield-checkmark-outline'
  | 'git-compare-outline'
  | 'color-palette-outline'
  | 'people-outline';

export const SKILL_LABEL: Record<SkillId, TranslationKey> = {
  'check-ai': 'skillCheckAi',
  'ask-well': 'skillAskWell',
  'honest-ai': 'skillHonestAi',
  critical: 'skillCritical',
  creative: 'skillCreative',
  communicate: 'skillCommunicate',
};

export const SKILL_ICON: Record<SkillId, IoniconName> = {
  'check-ai': 'search-outline',
  'ask-well': 'help-circle-outline',
  'honest-ai': 'shield-checkmark-outline',
  critical: 'git-compare-outline',
  creative: 'color-palette-outline',
  communicate: 'people-outline',
};

export const GROUP_LABEL: Record<GroupMode, TranslationKey> = {
  individual: 'skillsGroupIndividual',
  pairs: 'skillsGroupPairs',
  groups: 'skillsGroupGroups',
  class: 'skillsGroupClass',
};

export const LEVEL_LABEL = ['skillsLevel1', 'skillsLevel2', 'skillsLevel3'] as const satisfies readonly TranslationKey[];

/** Digits in the reader's script. Display only. */
export function localDigits(s: string, lang: 'ar' | 'en'): string {
  return lang === 'ar' ? toArabicDigits(s) : s;
}
```

- [ ] **Step 5: Add every i18n key the corner uses** to `services/i18n.ts`. Arabic goes after `labNotFound` in the Arabic block (around line 361). English goes after `labNotFound` in the English block (around line 4321).

Arabic:

```ts
    // «ركن المهارات» — the Skills Corner: thinking routines for the age of AI.
    skillsTitle: 'ركن المهارات',
    skillsEntryHint: 'مهارات عصر الذكاء الاصطناعي',
    skillsIntro: 'أنشطة قصيرة تشغّلها في الحصة، تبني مهارات يحتاجها الطالب في عصر الذكاء الاصطناعي.',
    skillsAllSkills: 'كل المهارات',
    skillsAllSubjects: 'كل المواد',
    skillCheckAi: 'تحقّق من الذكاء الاصطناعي',
    skillAskWell: 'اسأل جيدًا',
    skillHonestAi: 'استخدمه بأمانة',
    skillCritical: 'التفكير الناقد',
    skillCreative: 'التفكير الإبداعي',
    skillCommunicate: 'التواصل والتعاون',
    skillsGroupIndividual: 'فردي',
    skillsGroupPairs: 'أزواج',
    skillsGroupGroups: 'مجموعات',
    skillsGroupClass: 'الصف كاملًا',
    skillsMinutes: (n: number) => (n <= 10 ? `${n} دقائق` : `${n} دقيقة`),
    skillsEmpty: 'لا توجد أنشطة مطابقة.',
    skillsNotFound: 'لم نجد هذا النشاط. ربما حُذف الرابط أو تغيّر.',
    skillsPrepTitle: 'تحضير المعلم',
    skillsPurpose: 'الهدف',
    skillsWhyNow: 'لماذا الآن؟',
    skillsSteps: 'الخطوات',
    skillsSay: 'ماذا أقول',
    skillsLevels: 'كيف أعرف أنه نجح؟',
    skillsLevel1: 'بداية',
    skillsLevel2: 'في الطريق',
    skillsLevel3: 'متمكّن',
    skillsExampleOf: (i: number, n: number) => `مثال ${i} من ${n}`,
    skillsPrev: 'السابق',
    skillsNext: 'التالي',
    skillsShowAnswer: 'أظهر الإجابة',
    skillsHideAnswer: 'أخفِ الإجابة',
    skillsAiLabel: 'حلّ تدريبي بأسلوب الذكاء الاصطناعي — كتبته إقرأ للتدريب',
    skillsWrongStep: 'هنا الخطأ',
    skillsFix: 'التصحيح',
```

English:

```ts
    // The Skills Corner: thinking routines for the age of AI.
    skillsTitle: 'Skills Corner',
    skillsEntryHint: 'Skills for the age of AI',
    skillsIntro: 'Short routines to run in class that build the skills students need in the age of AI.',
    skillsAllSkills: 'All skills',
    skillsAllSubjects: 'All subjects',
    skillCheckAi: 'Check the AI',
    skillAskWell: 'Ask well',
    skillHonestAi: 'Use AI honestly',
    skillCritical: 'Critical thinking',
    skillCreative: 'Creative thinking',
    skillCommunicate: 'Communication & collaboration',
    skillsGroupIndividual: 'Individual',
    skillsGroupPairs: 'Pairs',
    skillsGroupGroups: 'Groups',
    skillsGroupClass: 'Whole class',
    skillsMinutes: (n: number) => `${n} min`,
    skillsEmpty: 'No routines match.',
    skillsNotFound: 'We could not find this routine. The link may have been removed or changed.',
    skillsPrepTitle: 'Teacher prep',
    skillsPurpose: 'Purpose',
    skillsWhyNow: 'Why now?',
    skillsSteps: 'Steps',
    skillsSay: 'What to say',
    skillsLevels: 'How do I know it worked?',
    skillsLevel1: 'Beginning',
    skillsLevel2: 'Developing',
    skillsLevel3: 'Secure',
    skillsExampleOf: (i: number, n: number) => `Example ${i} of ${n}`,
    skillsPrev: 'Previous',
    skillsNext: 'Next',
    skillsShowAnswer: 'Show answer',
    skillsHideAnswer: 'Hide answer',
    skillsAiLabel: 'A practice solution in the style of AI — written by Iqrra for practice',
    skillsWrongStep: 'The mistake is here',
    skillsFix: 'The fix',
```

- [ ] **Step 6: Run the test; it passes.** Then run the i18n parity test, if the suite has one:

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/skillsLinks.test.ts`
Expected: PASS.
Run: `cd artifacts/mobile && ls services/__tests__ | grep -i i18n` and run each file listed the same way. Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/services/skillsLinks.ts artifacts/mobile/services/skillsLabels.ts artifacts/mobile/services/__tests__/skillsLinks.test.ts artifacts/mobile/services/i18n.ts
git commit -m "feat(mobile): Skills Corner links, labels and copy"
```

---

### Task 4: The corner and its shelf

**Files:**
- Modify: `artifacts/mobile/constants/corners.ts`
- Modify: `artifacts/mobile/components/corners/CornerMotif.tsx`
- Modify: `artifacts/mobile/constants/glyphs.ts`
- Modify: `artifacts/mobile/services/__tests__/cornerTheme.test.ts`
- Modify: `artifacts/mobile/services/__tests__/glyphs.test.ts`
- Create: `artifacts/mobile/app/curriculum/skills/_layout.tsx`
- Create: `artifacts/mobile/app/curriculum/skills/index.tsx`

**Interfaces:**
- Consumes: Task 1 (`SKILL_IDS`, `SKILLS_SUBJECT_IDS`, `filterSkillRoutines`, `SkillId`, `SkillRoutine`); Task 3 (`skillsRoutinePath`, `SKILL_LABEL`, `SKILL_ICON`, `GROUP_LABEL`, `localDigits`, the `skills*` keys).
- Produces: `CornerId` includes `'skills'`; `MotifId` includes `'nodes'`; `GlyphId` includes `'skills'`; the route `/curriculum/skills`.

- [ ] **Step 1: Make the tests expect the sixth corner (failing first).**
  - In `services/__tests__/cornerTheme.test.ts`, change the first test:

```ts
test('six corners, in library order', () => {
  assert.deepEqual([...CORNER_IDS], ['math', 'english', 'lab', 'quran', 'play', 'skills']);
  for (const id of CORNER_IDS) assert.equal(CORNERS[id].id, id);
});
```

  - In `services/__tests__/glyphs.test.ts`, replace the set test:

```ts
test('the set is the twenty-one that were approved', () => {
  assert.deepEqual([...ids].sort(), [
    'activity', 'ask', 'challenge', 'classes', 'english', 'evaluations', 'games', 'homework', 'lab',
    'lesson-plan', 'library', 'math', 'messages', 'profile', 'quiz', 'quran', 'skills', 'slides', 'today', 'tools', 'worksheet',
  ]);
  assert.equal(GLYPH_VIEWBOX, 24);
  assert.equal(GLYPH_STROKE, 1.75);
});
```

  - Also edit the file's top comment to say the twenty-first drawing (the Skills Corner's) was added 2026-12-04.

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/cornerTheme.test.ts services/__tests__/glyphs.test.ts`
Expected: FAIL on `six corners` and `twenty-one`.

- [ ] **Step 2: Add the corner row.** In `constants/corners.ts`:
  - `export type CornerId = 'math' | 'english' | 'lab' | 'quran' | 'play' | 'skills';`
  - `export type MotifId = 'grid' | 'bubbles' | 'hex' | 'stars' | 'confetti' | 'leaf' | 'nodes';`
  - Add after `play` inside `CORNERS`:

```ts
  // Spec: docs/superpowers/specs/2026-12-04-skills-corner-design.md — deep blue,
  // apart from brand teal, from amber («now») and from the other corners' hues.
  skills: {
    id: 'skills', route: '/curriculum/skills', icon: 'bulb-outline', drawing: 'skills', motif: 'nodes', motifOpacity: 0.14, glyph: '؟',
    light: light('#1E3A8A', '#1D4ED8', '#EFF4FC', '#E1EAFA'),
    dark: dark('#1E3A8A', '#93C5FD', '#14244A', '#1E3366'),
  },
```

  - `export const CORNER_IDS = ['math', 'english', 'lab', 'quran', 'play', 'skills'] as const satisfies readonly CornerId[];`

- [ ] **Step 3: Draw the `nodes` motif.** In `components/corners/CornerMotif.tsx`, add this entry to `MOTIFS` after `leaf`:

```tsx
  // Ideas joined up: dots linked by lines, for the Skills Corner.
  nodes: id => (
    <>
      <Defs>
        <Pattern id={id} width={96} height={96} patternUnits="userSpaceOnUse">
          <Path d="M12 18L46 34L30 70L76 58L84 20Z M46 34L76 58" fill="none" stroke="#fff" strokeWidth={1.2} />
          <G fill="#fff">
            <Circle cx={12} cy={18} r={3} />
            <Circle cx={46} cy={34} r={3.5} />
            <Circle cx={30} cy={70} r={3} />
            <Circle cx={76} cy={58} r={3.5} />
            <Circle cx={84} cy={20} r={2.5} />
          </G>
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </>
  ),
```

- [ ] **Step 4: Draw the `skills` glyph.**
  - In `constants/glyphs.ts`, add after `games` inside `GLYPHS`:

```ts
  // A lightbulb holding three linked ideas — the Skills Corner (2026-12-04).
  skills: {
    parts: [
      { el: 'path', role: 'tinted', d: 'M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z' },
      { el: 'path', d: 'M9.5 19h5M10.5 21.5h3' },
      { el: 'path', d: 'M10 8.5l2 3.2 2-3.2' },
      { el: 'circle', role: 'solid', cx: 10, cy: 8.5, r: 0.9 },
      { el: 'circle', role: 'solid', cx: 14, cy: 8.5, r: 0.9 },
      { el: 'circle', role: 'solid', cx: 12, cy: 11.7, r: 0.9 },
    ],
  },
```

  - Update the file's top comment: "twenty-one drawings … the six corners …".

- [ ] **Step 5: Create the layout** `app/curriculum/skills/_layout.tsx`:

```tsx
import { Stack } from 'expo-router';
import { CornerThemeProvider } from '@/context/CornerTheme';

/** Every screen under /curriculum/skills takes the Skills Corner's hue (constants/corners.ts). */
export default function SkillsCornerLayout() {
  return (
    <CornerThemeProvider corner="skills">
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </CornerThemeProvider>
  );
}
```

- [ ] **Step 6: Create the shelf** `app/curriculum/skills/index.tsx`:

```tsx
/**
 * «ركن المهارات» — the Skills Corner shelf: thinking routines for the age of AI,
 * filterable by skill and subject. Spec:
 * docs/superpowers/specs/2026-12-04-skills-corner-design.md
 *
 * The library shows its tile to teachers; the route is open to every role by
 * the `/curriculum` prefix, and nothing in a routine is private.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { SKILL_IDS, SKILLS_SUBJECT_IDS, filterSkillRoutines, type SkillId, type SkillRoutine } from '@workspace/curriculum/skills';
import { SUBJECTS } from '@workspace/curriculum';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { skillsRoutinePath } from '@/services/skillsLinks';
import { GROUP_LABEL, SKILL_ICON, SKILL_LABEL, localDigits } from '@/services/skillsLabels';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { CornerGrid } from '@/components/corners/CornerGrid';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import type { TranslationKey } from '@/services/i18n';

type Colors = ReturnType<typeof useColors>;
type TFn = (key: TranslationKey, ...args: any[]) => string;

function RoutineCard({ routine, colors, isRTL, lang, t }: { routine: SkillRoutine; colors: Colors; isRTL: boolean; lang: 'ar' | 'en'; t: TFn }) {
  const surface = useSurface();
  const ar = lang === 'ar';
  const align = isRTL ? 'right' : 'left';
  const meta = [t(SKILL_LABEL[routine.skill]), localDigits(t('skillsMinutes', routine.minutes), lang), t(GROUP_LABEL[routine.group])].join(' · ');
  return (
    <PressableScale
      onPress={() => {
        Haptics.selectionAsync();
        router.push(skillsRoutinePath(routine.id) as never);
      }}
      accessibilityRole="button"
      style={[styles.card, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.secondary }]}>
        <Ionicons name={SKILL_ICON[routine.skill]} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, { color: colors.foreground, textAlign: align, fontFamily: 'ReadexPro_600SemiBold' }]}>
          {ar ? routine.titleAr : routine.titleEn}
        </Text>
        <Text style={[styles.meta, { color: colors.primary, textAlign: align, fontFamily: 'ReadexPro_500Medium' }]}>{meta}</Text>
        <Text numberOfLines={2} style={[styles.purpose, { color: colors.mutedForeground, textAlign: align, fontFamily: 'Almarai_400Regular' }]}>
          {ar ? routine.purposeAr : routine.purposeEn}
        </Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </PressableScale>
  );
}

function Chip({ label, on, onPress, colors }: { label: string; on: boolean; onPress: () => void; colors: Colors }) {
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      aria-selected={on}
      style={[styles.chip, { backgroundColor: on ? colors.primary : colors.muted }]}
    >
      <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export default function SkillsShelfScreen() {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const [skill, setSkill] = useState<SkillId | null>(null);
  const [subjectId, setSubjectId] = useState<string | null>(null);

  const shown = filterSkillRoutines({ skill: skill ?? undefined, subjectId: subjectId ?? undefined });
  const subjectName = (id: string) => {
    const s = SUBJECTS.find(x => x.id === id);
    return s ? (lang === 'ar' ? s.nameAr : s.name) : id;
  };
  const row = { flexDirection: isRTL ? 'row-reverse' : 'row' } as const;

  return (
    <CornerFrame title={t('skillsTitle')} subtitle={t('skillsIntro')}>
      <View style={[styles.chips, row]}>
        <Chip colors={colors} label={t('skillsAllSkills')} on={skill === null} onPress={() => setSkill(null)} />
        {SKILL_IDS.map(id => (
          <Chip colors={colors} key={id} label={t(SKILL_LABEL[id])} on={skill === id} onPress={() => setSkill(id)} />
        ))}
      </View>
      <View style={[styles.chips, row]}>
        <Chip colors={colors} label={t('skillsAllSubjects')} on={subjectId === null} onPress={() => setSubjectId(null)} />
        {SKILLS_SUBJECT_IDS.map(id => (
          <Chip colors={colors} key={id} label={subjectName(id)} on={subjectId === id} onPress={() => setSubjectId(id)} />
        ))}
      </View>

      {shown.length === 0 ? (
        <Text style={[styles.empty, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('skillsEmpty')}</Text>
      ) : (
        <CornerGrid>
          {shown.map(r => (
            <RoutineCard key={r.id} routine={r} colors={colors} isRTL={isRTL} lang={lang as 'ar' | 'en'} t={t} />
          ))}
        </CornerGrid>
      )}
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  chips: { flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  chip: { paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', borderRadius: 999 },
  card: { flexGrow: 1, alignItems: 'center', gap: 12, padding: 14 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15 },
  meta: { fontSize: 12, marginTop: 2 },
  purpose: { fontSize: 13, marginTop: 4 },
  empty: { textAlign: 'center', padding: 32 },
});
```

- [ ] **Step 7: Run the corner, glyph and icon tests; they pass**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/cornerTheme.test.ts services/__tests__/glyphs.test.ts services/__tests__/iconSystem.test.ts services/__tests__/celebration.test.ts`
Expected: PASS. If a contrast assertion names a `skills` pair, the colour in Step 2 was mistyped: compare it with Global Constraints. **Do not adjust the test.**

- [ ] **Step 8: Typecheck**

Run: `pnpm run typecheck` (repo root)
Expected: no errors. `Record<MotifId, …>` in `CornerMotif.tsx` and `Record<CornerId, Corner>` are exhaustive, so a missing entry shows up here.

- [ ] **Step 9: Commit**

```bash
git add artifacts/mobile/constants/corners.ts artifacts/mobile/components/corners/CornerMotif.tsx artifacts/mobile/constants/glyphs.ts artifacts/mobile/services/__tests__/cornerTheme.test.ts artifacts/mobile/services/__tests__/glyphs.test.ts artifacts/mobile/app/curriculum/skills/_layout.tsx artifacts/mobile/app/curriculum/skills/index.tsx
git commit -m "feat(mobile): the Skills Corner — corner identity, drawing and shelf"
```

---

### Task 5: Present mode

**Files:**
- Create: `artifacts/mobile/components/skills/AiSolutionCard.tsx`
- Create: `artifacts/mobile/app/curriculum/skills/[routineId].tsx`

**Interfaces:**
- Consumes: `AiSolution`, `SkillRoutine` (Task 1); `resolveSkillParam`, `skillsShareUrl`, `LEVEL_LABEL`, `SKILL_LABEL`, `GROUP_LABEL`, `localDigits` (Task 3); `MathParagraph` (`components/ui/MathParagraph.tsx`, props `{ text, style, isRTL?, containerStyle? }`); `getLessonById` (`services/knowledgeBase`); `copyToClipboard` (`services/share`); `CornerFrame`; `useSurface`.
- Produces: the screen at `/curriculum/skills/[routineId]`.

- [ ] **Step 1: Create `components/skills/AiSolutionCard.tsx`**

```tsx
/**
 * The practice solution of a «اكتشف خطأ الذكاء الاصطناعي» example: numbered
 * steps, labelled honestly as Iqrra's practice text. Once the answer is shown,
 * the wrong step is marked and the fix sits under it. Never shows «تم التحقق».
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AiSolution } from '@workspace/curriculum/skills';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { MathParagraph } from '@/components/ui/MathParagraph';
import { localDigits } from '@/services/skillsLabels';

export function AiSolutionCard({ solution, revealed }: { solution: AiSolution; revealed: boolean }) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const ar = lang === 'ar';
  const steps = ar ? solution.stepsAr : solution.stepsEn;
  const row = { flexDirection: isRTL ? 'row-reverse' : 'row' } as const;
  const align = isRTL ? 'right' : 'left';
  const body = { fontSize: 18, color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align } as const;

  return (
    <View style={[styles.box, { borderColor: colors.border, backgroundColor: colors.muted }]}>
      <View style={[styles.label, row]}>
        <Ionicons name="information-circle" size={16} color={colors.mutedForeground} />
        <Text style={{ flex: 1, color: colors.mutedForeground, fontSize: 12, fontFamily: 'ReadexPro_500Medium', textAlign: align }}>
          {t('skillsAiLabel')}
        </Text>
      </View>
      {steps.map((step, i) => {
        const wrong = revealed && i === solution.wrongStep;
        return (
          <View key={i}>
            <View style={[styles.step, row, wrong && { borderColor: colors.destructive, borderWidth: 2 }]}>
              <Text style={[styles.num, { color: colors.primary, fontFamily: 'ReadexPro_700Bold' }]}>{localDigits(String(i + 1), lang as 'ar' | 'en')}</Text>
              <MathParagraph text={step} style={body} isRTL={isRTL} containerStyle={{ flex: 1 }} />
            </View>
            {wrong ? (
              <View style={[styles.note, row]}>
                <Ionicons name="alert-circle" size={16} color={colors.destructive} />
                <Text style={{ color: colors.destructive, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{t('skillsWrongStep')}</Text>
              </View>
            ) : null}
            {wrong ? (
              <View style={[styles.fix, row]}>
                <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                <Text style={{ color: colors.success, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{t('skillsFix')}</Text>
                <MathParagraph text={ar ? solution.fixAr : solution.fixEn} style={body} isRTL={isRTL} containerStyle={{ flex: 1 }} />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  label: { alignItems: 'center', gap: 6 },
  step: { alignItems: 'flex-start', gap: 10, padding: 8, borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  num: { fontSize: 16, minWidth: 20, textAlign: 'center' },
  note: { alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  fix: { alignItems: 'flex-start', gap: 6, paddingHorizontal: 8, paddingTop: 4 },
});
```

- [ ] **Step 2: Create `app/curriculum/skills/[routineId].tsx`**

```tsx
/**
 * Present mode — one Skills Corner routine, for the projector. A prep panel for
 * the teacher (purpose, why now, steps, what to say, success levels) and a board
 * that shows one example at a time, with the answer hidden until asked for.
 *
 * The id in the URL is shareable and untrusted: it resolves through
 * `resolveSkillParam`, or the screen says it could not find the routine.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { getLessonById } from '@/services/knowledgeBase';
import { copyToClipboard } from '@/services/share';
import { resolveSkillParam, skillsShareUrl } from '@/services/skillsLinks';
import { GROUP_LABEL, LEVEL_LABEL, SKILL_LABEL, localDigits } from '@/services/skillsLabels';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { MathParagraph } from '@/components/ui/MathParagraph';
import { useSurface } from '@/components/ui/Surface';
import { AiSolutionCard } from '@/components/skills/AiSolutionCard';

export default function SkillRoutineScreen() {
  const { routineId } = useLocalSearchParams<{ routineId: string }>();
  const colors = useColors();
  const surface = useSurface();
  const { t, lang, isRTL } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [prepOpen, setPrepOpen] = useState(true);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const routine = resolveSkillParam(routineId);
  if (!routine) {
    return (
      <CornerFrame title={t('skillsTitle')}>
        <Text style={[styles.missing, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('skillsNotFound')}</Text>
      </CornerFrame>
    );
  }

  const l = lang as 'ar' | 'en';
  const ar = l === 'ar';
  const align = isRTL ? 'right' : 'left';
  const row = { flexDirection: isRTL ? 'row-reverse' : 'row' } as const;
  const count = routine.examples.length;
  const at = Math.min(index, count - 1);
  const example = routine.examples[at]!;
  const lesson = getLessonById(example.lessonId);
  const lessonTitle = lesson ? (ar ? lesson.titleAr : lesson.titleEn) : '';
  const go = (next: number) => {
    setIndex(next);
    setRevealed(false);
  };
  const subtitle = [t(SKILL_LABEL[routine.skill]), localDigits(t('skillsMinutes', routine.minutes), l), t(GROUP_LABEL[routine.group])].join(' · ');
  const body = { fontSize: 15, color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align } as const;
  const heading = [styles.heading, { color: colors.primary, textAlign: align, fontFamily: 'ReadexPro_600SemiBold' }];

  const copyLink = async () => {
    try {
      await copyToClipboard(skillsShareUrl(routine.id));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be refused (insecure origin, permissions): the button simply does not confirm.
    }
  };

  const list = (items: string[], numbered: boolean) =>
    items.map((s, i) => (
      <View key={i} style={[styles.listRow, row]}>
        <Text style={[styles.bullet, { color: colors.primary, fontFamily: 'ReadexPro_600SemiBold' }]}>
          {numbered ? localDigits(String(i + 1), l) : '•'}
        </Text>
        <Text style={[body, { flex: 1 }]}>{s}</Text>
      </View>
    ));

  return (
    <CornerFrame title={ar ? routine.titleAr : routine.titleEn} subtitle={subtitle}>
      <View style={[styles.actions, row]}>
        <Pressable onPress={copyLink} accessibilityRole="button" style={[styles.pill, row, { backgroundColor: colors.muted }]}>
          <Ionicons name={copied ? 'checkmark' : 'link-outline'} size={16} color={colors.foreground} />
          <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
            {copied ? t('labLinkCopied') : t('labCopyLink')}
          </Text>
        </Pressable>
      </View>

      {/* Teacher prep */}
      <View style={[styles.panel, surface]}>
        <Pressable
          onPress={() => setPrepOpen(o => !o)}
          accessibilityRole="button"
          aria-expanded={prepOpen}
          style={[styles.panelHead, row]}
        >
          <Text style={[heading, { flex: 1 }]}>{t('skillsPrepTitle')}</Text>
          <Ionicons name={prepOpen ? 'chevron-up' : 'chevron-down'} size={20} color={colors.mutedForeground} />
        </Pressable>
        {prepOpen ? (
          <View style={{ gap: 6 }}>
            <Text style={heading}>{t('skillsPurpose')}</Text>
            <Text style={body}>{ar ? routine.purposeAr : routine.purposeEn}</Text>
            <Text style={heading}>{t('skillsWhyNow')}</Text>
            <Text style={body}>{ar ? routine.whyNowAr : routine.whyNowEn}</Text>
            <Text style={heading}>{t('skillsSteps')}</Text>
            {list(ar ? routine.stepsAr : routine.stepsEn, true)}
            <Text style={heading}>{t('skillsSay')}</Text>
            {list(ar ? routine.sayAr : routine.sayEn, false)}
            <Text style={heading}>{t('skillsLevels')}</Text>
            {(ar ? routine.levelsAr : routine.levelsEn).map((s, i) => (
              <View key={i} style={[styles.listRow, row]}>
                <Text style={[styles.level, { color: colors.primary, fontFamily: 'ReadexPro_600SemiBold' }]}>{t(LEVEL_LABEL[i]!)}</Text>
                <Text style={[body, { flex: 1 }]}>{s}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {/* The board */}
      <View style={[styles.panel, surface]}>
        <Text style={[styles.counter, { color: colors.mutedForeground, textAlign: align, fontFamily: 'ReadexPro_500Medium' }]}>
          {localDigits(t('skillsExampleOf', at + 1, count), l)}
          {lessonTitle ? ` · ${lessonTitle}` : ''}
        </Text>
        <MathParagraph
          text={ar ? example.promptAr : example.promptEn}
          style={{ fontSize: 22, color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }}
          isRTL={isRTL}
        />
        {example.aiSolution ? <AiSolutionCard solution={example.aiSolution} revealed={revealed} /> : null}

        <Pressable
          onPress={() => setRevealed(r => !r)}
          accessibilityRole="button"
          aria-expanded={revealed}
          style={[styles.reveal, { backgroundColor: colors.primary }]}
        >
          <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 15 }}>
            {revealed ? t('skillsHideAnswer') : t('skillsShowAnswer')}
          </Text>
        </Pressable>
        {revealed ? (
          <View style={[styles.answer, { backgroundColor: colors.secondary }]}>
            <MathParagraph text={ar ? example.answerAr : example.answerEn} style={{ ...body, fontSize: 17 }} isRTL={isRTL} />
          </View>
        ) : null}

        <View style={[styles.nav, row]}>
          <Pressable
            onPress={() => go(at - 1)}
            disabled={at === 0}
            accessibilityRole="button"
            style={[styles.pill, row, { backgroundColor: colors.muted, opacity: at === 0 ? 0.4 : 1 }]}
          >
            <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={16} color={colors.foreground} />
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium' }}>{t('skillsPrev')}</Text>
          </Pressable>
          <Pressable
            onPress={() => go(at + 1)}
            disabled={at === count - 1}
            accessibilityRole="button"
            style={[styles.pill, row, { backgroundColor: colors.muted, opacity: at === count - 1 ? 0.4 : 1 }]}
          >
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium' }}>{t('skillsNext')}</Text>
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.foreground} />
          </Pressable>
        </View>
      </View>
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  missing: { textAlign: 'center', padding: 32 },
  actions: { paddingHorizontal: 16, paddingTop: 12 },
  pill: { alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 44, borderRadius: 999 },
  panel: { marginHorizontal: 16, marginTop: 12, padding: 16, gap: 10, borderRadius: 16 },
  panelHead: { alignItems: 'center', minHeight: 44 },
  heading: { fontSize: 14, marginTop: 6 },
  listRow: { gap: 8, alignItems: 'flex-start' },
  bullet: { minWidth: 18, textAlign: 'center', fontSize: 15 },
  level: { minWidth: 72, fontSize: 13 },
  counter: { fontSize: 13 },
  reveal: { alignSelf: 'center', paddingHorizontal: 22, minHeight: 44, justifyContent: 'center', borderRadius: 999 },
  answer: { padding: 14, borderRadius: 12 },
  nav: { justifyContent: 'space-between', marginTop: 4 },
});
```

- [ ] **Step 3: Typecheck**

Run: `pnpm run typecheck`
Expected: no errors.
- If `getLessonById`'s return type lacks `titleAr`/`titleEn`, read how `app/curriculum/lab/[itemId].tsx` uses it (it reads the same two fields) and match that.
- If `useSurface` sets a border width while `styles.panel` doesn't, nothing to do: the surface owns its border.

- [ ] **Step 4: Run the structural tests that scan screens**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/cornerTheme.test.ts services/__tests__/iconSystem.test.ts services/__tests__/glyphs.test.ts services/__tests__/designScale.test.ts services/__tests__/statusBar.test.ts`
Expected: PASS. A failure names the file and the rule; fix the screen, not the test.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/skills/AiSolutionCard.tsx "artifacts/mobile/app/curriculum/skills/[routineId].tsx"
git commit -m "feat(mobile): Skills Corner present mode with the practice-solution card"
```

---

### Task 6: Library tile and «ما الجديد»

**Files:**
- Modify: `artifacts/mobile/app/curriculum/resources.tsx` (the `front` array, about line 671)
- Modify: `artifacts/mobile/services/__tests__/cornerTheme.test.ts` (tile list)
- Modify: `artifacts/mobile/services/whatsNew.ts`
- Modify: `artifacts/mobile/services/i18n.ts` (two keys in each language)

**Interfaces:**
- Consumes: `cornerTile('skills')`, `isTeacher` (already declared in the same component, about line 430: confirm with `grep -n "const isTeacher" app/curriculum/resources.tsx`), and the `skillsTitle` / `skillsEntryHint` keys.

- [ ] **Step 1: Failing test.** In `cornerTheme.test.ts`, in `the library tiles take each corner its own colour and pattern`, change the loop list:

```ts
  for (const id of ['english', 'lab', 'math', 'quran', 'skills'] as const) {
```

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/cornerTheme.test.ts`
Expected: FAIL, `skills tile does not wear its corner`.

- [ ] **Step 2: Add the tile** in `resources.tsx`, right after the Quran tile's closing `: []),` and before the `isStudent || isParent` tile:

```tsx
    // «ركن المهارات»: routines a teacher runs in class, so the tile is a teacher's.
    // The route itself is open to every role by the /curriculum prefix (nothing in it is private).
    ...(isTeacher
      ? [{
          key: 'skills', icon: 'bulb-outline' as const, title: t('skillsTitle'), desc: t('skillsEntryHint'), ...cornerTile('skills'),
          go: () => router.push('/curriculum/skills' as never),
        }]
      : []),
```

- [ ] **Step 3: Add the «ما الجديد» entry.** At the top of `WHATS_NEW` in `services/whatsNew.ts`, above `academy`:

```ts
  {
    id: 'skills-corner',
    date: '2026-12-05',
    roles: ['teacher'],
    titleKey: 'whatsNewSkillsTitle',
    bodyKey: 'whatsNewSkillsBody',
    route: '/curriculum/skills',
  },
```

**`date` must be the Amman day the PR merges.** Before merging, change `2026-12-05` to that day. A later day stays hidden until it comes.

Add the keys to `services/i18n.ts` next to `whatsNewAcademyTitle`/`Body`, in each language.

Arabic:

```ts
    whatsNewSkillsTitle: 'ركن المهارات: مهارات عصر الذكاء الاصطناعي',
    whatsNewSkillsBody: 'أنشطة قصيرة للحصة تبني مهارات يحتاجها الطالب اليوم: التحقق من إجابات الذكاء الاصطناعي، وطرح سؤال واضح، والتفكير الناقد والإبداعي، والتواصل. ابدأ بـ«اكتشف خطأ الذكاء الاصطناعي». تجده في «المكتبة» ← «ركن المهارات».',
```

English:

```ts
    whatsNewSkillsTitle: 'Skills Corner: skills for the age of AI',
    whatsNewSkillsBody: 'Short classroom routines that build the skills students need today: checking AI answers, asking a clear question, critical and creative thinking, and communication. Start with "Find the AI\'s mistake". It is in Library → Skills Corner.',
```

- [ ] **Step 4: Run the tests; they pass**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/cornerTheme.test.ts services/__tests__/whatsNew.test.ts services/__tests__/routeGating.test.ts`
Expected: PASS. If `whatsNew.test.ts` rejects the route for `teacher`, read its message: `/curriculum` is open to teachers, so a failure means a typo in the route.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/app/curriculum/resources.tsx artifacts/mobile/services/__tests__/cornerTheme.test.ts artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/i18n.ts
git commit -m "feat(mobile): Skills Corner library tile for teachers and its «ما الجديد» entry"
```

---

### Task 7: Docs, full checks, and a browser look

**Files:**
- Modify: `docs/status-log.md` (new entry at the **top**)
- Modify: `docs/superpowers/specs/2026-12-04-skills-corner-design.md` (status line and two deviations)

- [ ] **Step 1: Record the two deviations in the spec.**
  - Status line: `**Status: approved by the owner; built on claude/cool-volta-quy3s2.**`
  - In *Maths display*: replace the `forceLtr` / `displayLtr` / `entriesToSegments` sentence with: "Steps and answers are drawn with `MathParagraph` (`components/ui/MathParagraph.tsx`), which worksheets and slides already use, so maths reads the same as everywhere else. Counters and minutes take Arabic digits through `toArabicDigits`."
  - In *Architecture → Data*: move `resolveSkillParam` from the `lib/curriculum` exports to `services/skillsLinks.ts`, returning `null` like `resolveLabParam`.

- [ ] **Step 2: Add the write-up** to the top of `docs/status-log.md`, under the file's title line, in the format of the entry below it:

```markdown
## «ركن المهارات» — the Skills Corner (2026-12-04)

**What:** a sixth library corner, for teachers (`/curriculum/skills`). It holds 12 fixed thinking routines across six skills for the age of AI: check the AI, ask well, use AI honestly, critical thinking, creative thinking, communication & collaboration. Each routine has a prep panel, at least one Grade 10 maths and one chemistry example, and an answer hidden until shown. The lead routine, «اكتشف خطأ الذكاء الاصطناعي», shows a practice solution with one planted mistake, labelled as Iqrra's practice text and never «تم التحقق». Spec: `docs/superpowers/specs/2026-12-04-skills-corner-design.md`; plan: `docs/superpowers/plans/2026-12-04-skills-corner.md`.

**Where:** `lib/curriculum/src/skills.ts` + `data/skills_routines.json`; `app/curriculum/skills/`; `components/skills/AiSolutionCard.tsx`; `services/skillsLinks.ts`, `skillsLabels.ts`; a `skills` row in `constants/corners.ts` (deep blue, `nodes` motif, a new `skills` drawing).

**Verified:**
- `skills.test.ts`: structure, lessons resolve in their own subject, one wrong step per practice solution, no verification claim.
- `skillsLinks.test.ts`, plus the existing corner, glyph, icon and «ما الجديد» tests.
- Typecheck.
- Checked by hand in a browser: phone and desktop widths, light and dark, Arabic and English.

**Not verified / limits:**
- Tests check the content's shape, not whether the maths and chemistry are right. Every answer was worked by hand, and the owner reviews the Arabic and the subject content before merge.
- No AI, no API and no student progress.
- The route is reachable by any role, but the tile shows only for teachers.
```

- [ ] **Step 3: Run what CI runs**

```bash
pnpm run typecheck
```

```bash
cd lib/curriculum && pnpm test && pnpm run verify
```

```bash
cd artifacts/mobile && pnpm test
```

```bash
cd artifacts/api-server && pnpm build && pnpm test
```

Expected: all green. The mobile suite prints nothing until it finishes (minutes); that is not a hang. The api-server run is unaffected by this change but is part of CI; run it anyway.

- [ ] **Step 4: Look at it in a browser.** Start the web app: `pnpm run dev:mobile:web` (repo root). Do **not** set `CI=1`.
  - Sign in as a throwaway teacher; `LOCAL_SETUP.md` explains how.
  - Open the library and check the «ركن المهارات» tile shows. Then open `/curriculum/skills`.
  - With Playwright, screenshot these at `deviceScaleFactor: 1`:
    - the shelf at 390×844 and 1280×800, light and dark, Arabic and English
    - `/curriculum/skills/find-ai-mistake` with the answer hidden and shown, on examples 1–4
  - Check each:
    - The band is deep blue with the nodes pattern.
    - Chips filter.
    - Maths steps read in order: «2^(x+1) = 2^5» is not reversed; `f'(2) = 3(2)^2 - 4` is intact.
    - The wrong step turns red and the fix appears under it.
    - Prev/next resets the answer.
    - A bad id (`/curriculum/skills/nope`) shows «لم نجد هذا النشاط…».
  - Also open a student account's library and check there is **no** skills tile.
  - If any maths line scrambles, record it in the status-log entry's *limits*, with the routine and example. Do not hand-patch the content into a different form without telling the owner.

- [ ] **Step 5: Commit**

```bash
git add docs/status-log.md docs/superpowers/specs/2026-12-04-skills-corner-design.md
git commit -m "docs: Skills Corner write-up; record its maths-display and link-helper choices"
```

- [ ] **Step 6: Push and update the PR.** Push to `claude/cool-volta-quy3s2`. Then update the PR description:
  - what shipped
  - the «ما الجديد» date to fix at merge
  - the owner's content review as a merge condition

**Merge conditions:** CI is green, and the owner has reviewed the routine text and answers.
