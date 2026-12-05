# Combined Teaching Styles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher can tick two teaching styles in the lesson-plan tool, in the two ways that hold together as one lesson (inquiry + direct, direct + collaborative), and get a plan whose phases follow each other without contradiction.

**Architecture:** A blend is a new value of the existing `teachingStyle` string (`discover-consolidate`, `teach-collaborate`), not a new field. A small shared lib (`lib/lesson-style`) owns the ids, the two blends and the chip-tapping rules. The offline path builds a blend from existing single-style blueprints plus one hand-written guided phase; the live path gets one hand-written clause per blend. Single styles are untouched.

**Tech Stack:** TypeScript, pnpm workspace, `node --test` (type stripping), Expo / React Native Web, Express API.

**Spec:** `docs/superpowers/specs/2026-12-04-combined-teaching-styles-design.md` (this plan departs from the first version of it in five places, listed next; the spec was updated to match in the same commit as this plan).

## Deviations from the spec (decided while reading the code)

1. **Wire format.** The spec added `teachingStyles: LessonStyleId[]` and kept `teachingStyle` as the first style. This plan instead puts the blend id in `teachingStyle` itself. Why: `teachingStyle` is already in the pool's strict key (`generationKey.ts` `STRICT_ONLY_FIELDS`), already falls back to `direct` when unknown on every reader (`lessonStyleKey`, `buildLessonStyleBlueprint`, `learnerRoles`, `styleOf`), and is already carried by every caller. The cost: an old server or app that does not know a blend id serves `direct`, not the blend's first style, and there is no 400 for an unsupported pair (the UI cannot send one, and the repo's convention for an unknown style is the `direct` fallback, pinned by `lessonStylePrompts.test.ts`).
2. **UI.** The spec said a chip that would make an unsupported pair is disabled. That deadlocks: with only «استقصائي» ticked, the last tick cannot be cleared, and «تعاوني» would be disabled, so the teacher could never reach it. Instead tapping such a chip **replaces** the selection (`toggleChip`), and a one-line hint says which pairs combine.
3. **Variants.** `ctx.variant === 1` builds collaborative as «one rich task, fixed roles», which has no four task cards for a blend to rely on. A blend always builds its reused fields from variant 0; a regenerate redraws only the style-blind sections.
4. **Known limits, recorded not fixed:** grade 1–3 plans (`firstGradePlan`) and wide-scope revision plans (`lessonPlanRevision.ts`) have their own per-style prose and use the blend's **first** style.
5. **Measuring.** There is no existing lesson-plan generation analytics event (searched `services/` and `app/`), so the spec's «extend the existing event» is not possible. Measuring blend use is a separate follow-up that needs an event name decided; it is not in this plan.

## Global Constraints

- Arabic is the product language; compute nothing here, but all new Arabic copy follows the existing plan voice: the teacher's text is first person, future («سأعرض… سأسأل…»); words spoken to students stay quoted in «» and imperative (`lessonPlanTeacherVoice.test.ts` fails a bare imperative).
- A single style must produce output **byte-for-byte identical** to today (every existing style test keeps passing untouched).
- Never `sed -i` / `perl -pi` on source; use the Edit tool. After each edit run `git diff --stat` and treat `Bin N -> M bytes` for a text file as corruption.
- Extensionless relative imports only work through esbuild: files loaded by `node --test` use explicit `.ts` extensions.
- Tests live inside the existing globs: api-server `src/**/__tests__/**/*.test.ts`, mobile `services/__tests__/**/*.test.ts`, the new lib `src/**/__tests__/**/*.test.ts` (with its own CI step, Task 1).
- The Latin product name in any copy is **Iqrra**; the Arabic brand is «إقرأ».
- Run before the PR: `pnpm run typecheck`; `cd artifacts/api-server && pnpm build && pnpm test`; `cd artifacts/mobile && pnpm test` (prints nothing until it finishes — not a hang); `pnpm --filter @workspace/lesson-style run test`.
- A user-visible change adds a «ما الجديد» entry (Task 7), dated the day it merges.
- No schema change, no native change: do **not** bump `app.json` `version`.
- Commits end with the attribution lines the session was given. Work on branch `claude/lucid-knuth-3omhyc`; never push to `main`.

---

### Task 1: `lib/lesson-style` package

**Files:**
- Create: `lib/lesson-style/package.json`
- Create: `lib/lesson-style/tsconfig.json`
- Create: `lib/lesson-style/src/index.ts`
- Create: `lib/lesson-style/src/__tests__/index.test.ts`
- Modify: `tsconfig.json` (root `references`)
- Modify: `artifacts/mobile/package.json`, `artifacts/api-server/package.json` (dependency)
- Modify: `.github/workflows/ci.yml` (a test step)
- Modify: `pnpm-lock.yaml` (by `pnpm install`)

**Interfaces:**
- Produces (exact, used by Tasks 2–6):
  - `LESSON_STYLE_IDS: readonly ['direct','inquiry','collaborative']`, `type LessonStyleId`
  - `LESSON_BLEND_IDS: readonly ['discover-consolidate','teach-collaborate']`, `type LessonBlendId`
  - `type TeachingStyleValue = LessonStyleId | LessonBlendId`
  - `BLEND_SEQUENCE: Readonly<Record<LessonBlendId, readonly [LessonStyleId, LessonStyleId]>>`
  - `isLessonStyleId(v: unknown): v is LessonStyleId`, `isLessonBlendId(v: unknown): v is LessonBlendId`
  - `teachingStyleOf(chips: readonly LessonStyleId[]): TeachingStyleValue | null`
  - `chipsOf(value: unknown): LessonStyleId[]` (unknown → `['direct']`)
  - `firstStyleOf(value: unknown): LessonStyleId`
  - `toggleChip(chips: readonly LessonStyleId[], id: LessonStyleId): LessonStyleId[]`

- [ ] **Step 1: Write the failing test**

Create `lib/lesson-style/src/__tests__/index.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLEND_SEQUENCE, LESSON_BLEND_IDS, LESSON_STYLE_IDS,
  chipsOf, firstStyleOf, isLessonBlendId, isLessonStyleId, teachingStyleOf, toggleChip,
} from '../index.ts';

describe('ids', () => {
  it('keeps the picker order: append, never insert', () => {
    assert.deepEqual([...LESSON_STYLE_IDS], ['direct', 'inquiry', 'collaborative']);
    assert.deepEqual([...LESSON_BLEND_IDS], ['discover-consolidate', 'teach-collaborate']);
  });
  it('recognises ids and nothing else', () => {
    assert.equal(isLessonStyleId('inquiry'), true);
    assert.equal(isLessonStyleId('discover-consolidate'), false);
    assert.equal(isLessonBlendId('teach-collaborate'), true);
    assert.equal(isLessonBlendId('direct'), false);
    assert.equal(isLessonBlendId(undefined), false);
  });
});

describe('teachingStyleOf', () => {
  it('a single chip is that style', () => {
    assert.equal(teachingStyleOf(['collaborative']), 'collaborative');
  });
  it('the two supported pairs, in either order', () => {
    assert.equal(teachingStyleOf(['inquiry', 'direct']), 'discover-consolidate');
    assert.equal(teachingStyleOf(['direct', 'inquiry']), 'discover-consolidate');
    assert.equal(teachingStyleOf(['direct', 'collaborative']), 'teach-collaborate');
    assert.equal(teachingStyleOf(['collaborative', 'direct']), 'teach-collaborate');
  });
  it('inquiry + collaborative and all three are not offered', () => {
    assert.equal(teachingStyleOf(['inquiry', 'collaborative']), null);
    assert.equal(teachingStyleOf(['direct', 'inquiry', 'collaborative']), null);
    assert.equal(teachingStyleOf([]), null);
  });
});

describe('chipsOf / firstStyleOf', () => {
  it('a blend shows its two chips in lesson order', () => {
    assert.deepEqual(chipsOf('discover-consolidate'), ['inquiry', 'direct']);
    assert.deepEqual(chipsOf('teach-collaborate'), ['direct', 'collaborative']);
    assert.deepEqual(BLEND_SEQUENCE['discover-consolidate'], ['inquiry', 'direct']);
  });
  it('an unknown or absent value reads as direct, as every reader already does', () => {
    assert.deepEqual(chipsOf('socratic-seminar'), ['direct']);
    assert.deepEqual(chipsOf(undefined), ['direct']);
    assert.equal(firstStyleOf('discover-consolidate'), 'inquiry');
    assert.equal(firstStyleOf('teach-collaborate'), 'direct');
    assert.equal(firstStyleOf('collaborative'), 'collaborative');
    assert.equal(firstStyleOf(null), 'direct');
  });
});

describe('toggleChip', () => {
  it('a chip that pairs with the single one joins it, in lesson order', () => {
    assert.deepEqual(toggleChip(['direct'], 'inquiry'), ['inquiry', 'direct']);
    assert.deepEqual(toggleChip(['direct'], 'collaborative'), ['direct', 'collaborative']);
    assert.deepEqual(toggleChip(['collaborative'], 'direct'), ['direct', 'collaborative']);
  });
  it('a chip that does not pair replaces the selection (no dead end)', () => {
    assert.deepEqual(toggleChip(['inquiry'], 'collaborative'), ['collaborative']);
    assert.deepEqual(toggleChip(['collaborative'], 'inquiry'), ['inquiry']);
  });
  it('tapping a ticked chip of a pair unticks it; the last tick stays', () => {
    assert.deepEqual(toggleChip(['inquiry', 'direct'], 'inquiry'), ['direct']);
    assert.deepEqual(toggleChip(['inquiry', 'direct'], 'direct'), ['inquiry']);
    assert.deepEqual(toggleChip(['direct'], 'direct'), ['direct']);
  });
  it('a third chip on a pair replaces the pair', () => {
    assert.deepEqual(toggleChip(['inquiry', 'direct'], 'collaborative'), ['collaborative']);
  });
  it('every result is a value teachingStyleOf accepts', () => {
    for (const start of [['direct'], ['inquiry'], ['collaborative'], ['inquiry', 'direct'], ['direct', 'collaborative']] as const) {
      for (const id of LESSON_STYLE_IDS) {
        assert.notEqual(teachingStyleOf(toggleChip(start, id)), null, `${start.join('+')} then ${id}`);
      }
    }
  });
});
```

- [ ] **Step 2: Create the package files (so the test can run) and watch it fail**

`lib/lesson-style/package.json`:

```json
{
  "name": "@workspace/lesson-style",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts"
  },
  "scripts": {
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "node --experimental-strip-types --test \"src/**/__tests__/**/*.test.ts\""
  },
  "devDependencies": {
    "@types/node": "catalog:"
  }
}
```

`lib/lesson-style/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "composite": true,
    "declarationMap": true,
    "emitDeclarationOnly": true,
    "outDir": "dist",
    "rootDir": ".",
    "allowImportingTsExtensions": true,
    "types": [
      "node"
    ]
  },
  "include": [
    "src/**/*.ts"
  ]
}
```

Run: `pnpm install` (links the new package and updates `pnpm-lock.yaml`), then `pnpm --filter @workspace/lesson-style run test`
Expected: FAIL (`Cannot find module '../index.ts'`).

- [ ] **Step 3: Write the implementation**

`lib/lesson-style/src/index.ts`:

```ts
/**
 * The teaching styles of a lesson plan, and the two ways two of them combine.
 *
 * `teachingStyle` on a lesson-plan request is one string. It is a single style
 * (`direct`, `inquiry`, `collaborative`) or a **blend** of two — a lesson that
 * runs one style and then the other. Only two blends are offered, because only
 * those two hold together as one lesson (see
 * `docs/superpowers/specs/2026-12-04-combined-teaching-styles-design.md`):
 *
 * | Blend | Runs | Why this order |
 * | --- | --- | --- |
 * | `discover-consolidate` | inquiry, then direct | explore first, then the teacher names the idea and students practise it |
 * | `teach-collaborate` | direct, then collaborative | teach first, then groups work with individual accountability |
 *
 * Inquiry + collaborative and all three are deliberately absent. The app and
 * the API both import this file, so the picker, the prompt and the offline
 * blueprints cannot disagree about which pairs exist.
 */
export const LESSON_STYLE_IDS = ['direct', 'inquiry', 'collaborative'] as const;
export type LessonStyleId = (typeof LESSON_STYLE_IDS)[number];

export const LESSON_BLEND_IDS = ['discover-consolidate', 'teach-collaborate'] as const;
export type LessonBlendId = (typeof LESSON_BLEND_IDS)[number];

/** Everything `teachingStyle` may hold on the wire. */
export type TeachingStyleValue = LessonStyleId | LessonBlendId;

/** The two styles of each blend, in the order the lesson runs them. */
export const BLEND_SEQUENCE: Readonly<Record<LessonBlendId, readonly [LessonStyleId, LessonStyleId]>> = {
  'discover-consolidate': ['inquiry', 'direct'],
  'teach-collaborate': ['direct', 'collaborative'],
};

export function isLessonStyleId(v: unknown): v is LessonStyleId {
  return typeof v === 'string' && (LESSON_STYLE_IDS as readonly string[]).includes(v);
}

export function isLessonBlendId(v: unknown): v is LessonBlendId {
  return typeof v === 'string' && (LESSON_BLEND_IDS as readonly string[]).includes(v);
}

/**
 * The value to send for the chips that are ticked: the style itself for one
 * chip, the blend for a supported pair, `null` for anything else.
 */
export function teachingStyleOf(chips: readonly LessonStyleId[]): TeachingStyleValue | null {
  const set = new Set(chips);
  if (set.size === 1) return [...set][0]!;
  if (set.size === 2) {
    for (const id of LESSON_BLEND_IDS) {
      const [a, b] = BLEND_SEQUENCE[id];
      if (set.has(a) && set.has(b)) return id;
    }
  }
  return null;
}

/**
 * The chips a value shows ticked, in the order the lesson runs them. Anything
 * unknown reads as `direct` — the fallback every reader of this string already has.
 */
export function chipsOf(value: unknown): LessonStyleId[] {
  if (isLessonBlendId(value)) return [...BLEND_SEQUENCE[value]];
  return isLessonStyleId(value) ? [value] : ['direct'];
}

/** For a surface that only knows single styles (grade 1–3 plans, revision plans). */
export function firstStyleOf(value: unknown): LessonStyleId {
  return chipsOf(value)[0]!;
}

/**
 * Tapping a chip.
 *
 * - A ticked chip of a pair is unticked; the last tick never goes.
 * - An unticked chip that pairs with the single ticked one joins it.
 * - Any other unticked chip **replaces** the selection. Disabling it instead
 *   would be a dead end: with only «استقصائي» ticked, which cannot be cleared,
 *   «تعاوني» would be unreachable.
 */
export function toggleChip(chips: readonly LessonStyleId[], id: LessonStyleId): LessonStyleId[] {
  if (chips.includes(id)) return chips.length > 1 ? chips.filter(c => c !== id) : [...chips];
  if (chips.length === 1) {
    const value = teachingStyleOf([chips[0]!, id]);
    if (value !== null) return chipsOf(value);
  }
  return [id];
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `pnpm --filter @workspace/lesson-style run test` — Expected: all pass.
Run: `pnpm --filter @workspace/lesson-style run typecheck` — Expected: no errors.

- [ ] **Step 5: Wire the package in**

Edit root `tsconfig.json`: after the `"./lib/exam-paper"` reference add

```json
    {
      "path": "./lib/lesson-style"
    },
```

Edit `artifacts/mobile/package.json` and `artifacts/api-server/package.json`: add `"@workspace/lesson-style": "workspace:*",` next to the other `@workspace/*` entries (alphabetical, after `@workspace/exam-paper`/`figure`).

Edit `.github/workflows/ci.yml`, after the `Test exam-paper core` step:

```yaml
      - name: Test lesson-style core
        run: pnpm --filter @workspace/lesson-style run test
```

Run: `pnpm install` then `pnpm run typecheck` — Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add lib/lesson-style tsconfig.json artifacts/mobile/package.json artifacts/api-server/package.json .github/workflows/ci.yml pnpm-lock.yaml
git diff --cached --stat
git commit -m "Add lib/lesson-style: teaching-style ids, the two blends, chip rules"
```

---

### Task 2: Offline blueprints for the two blends

**Files:**
- Modify: `artifacts/mobile/services/ai/lessonPlanBlueprints.ts`
- Test: `artifacts/mobile/services/__tests__/lessonPlanBlend.test.ts` (create)

**Interfaces:**
- Consumes: `BLEND_SEQUENCE`, `isLessonBlendId`, `type LessonBlendId`, `LESSON_STYLE_IDS`, `isLessonStyleId`, `type LessonStyleId` from `@workspace/lesson-style`.
- Produces: `buildLessonStyleBlueprint(style: string, ctx)` now also accepts a blend id and returns a `LessonStyleBlueprint` for it. `LESSON_STYLE_IDS`, `LessonStyleId`, `isLessonStyleId` stay exported from this file (re-exported from the lib).

The blend takes `mainActivity` from its first style; `independentPractice`, `assessment` and `differentiation` from its second; `materials` as the union; and a hand-written `guidedPractice`. It builds the reused fields from `variant: 0` (deviation 3).

- [ ] **Step 1: Write the failing test**

Create `artifacts/mobile/services/__tests__/lessonPlanBlend.test.ts`:

```ts
/**
 * The two blends are built from the single styles plus one hand-written guided
 * phase. What can go wrong is a reused field that leans on something the blend
 * never creates: collaborative's independent phase covers «all four cards» and
 * its guided phase swaps boards; inquiry's guided phase presses on conjectures.
 * Those only exist when the style's own main activity ran. These tests pin that
 * a blend never carries such a dangling reference.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildLessonStyleBlueprint } from '@/services/ai/lessonPlanBlueprints.ts';
import type { LessonStyleContext } from '@/services/ai/lessonPlanTypes.ts';
import { LESSON_BLEND_IDS, BLEND_SEQUENCE } from '@workspace/lesson-style';

const KINDS = ['calc', 'science', 'recitation', 'social', 'movement', 'making'] as const;
const PHASES = ['mainActivity', 'guidedPractice', 'independentPractice', 'assessment', 'differentiation'] as const;

const ctxFor = (lang: 'ar' | 'en', kind: (typeof KINDS)[number], variant = 0): LessonStyleContext => ({
  topic: lang === 'ar' ? 'قانون الجيوب' : 'Law of Sines',
  kb: null,
  lang,
  subject: lang === 'ar' ? 'الرياضيات' : 'Mathematics',
  duration: 45,
  kind,
  variant,
});

/** What only a collaborative main activity creates / what only an inquiry main activity creates. */
const COLLAB_ONLY = { ar: /البطاقات الأربع|أربع بطاقات|لوحيهما/, en: /all four|four task cards|swap boards/i };
const INQUIRY_ONLY = { ar: /تخمين/, en: /conjecture/i };

describe('blends are built, not composed blindly', () => {
  for (const lang of ['ar', 'en'] as const) {
    for (const kind of KINDS) {
      it(`${lang}/${kind}: discover-consolidate never mentions group cards or boards`, () => {
        const bp = buildLessonStyleBlueprint('discover-consolidate', ctxFor(lang, kind));
        for (const phase of PHASES) {
          assert.doesNotMatch(bp[phase], COLLAB_ONLY[lang], `${phase} leans on group cards the blend never creates`);
        }
      });

      it(`${lang}/${kind}: teach-collaborate never mentions conjectures, and its guided phase creates what the independent phase counts on`, () => {
        const bp = buildLessonStyleBlueprint('teach-collaborate', ctxFor(lang, kind));
        for (const phase of PHASES) {
          assert.doesNotMatch(bp[phase], INQUIRY_ONLY[lang], `${phase} leans on a conjecture the blend never asks for`);
        }
        // The independent sheet covers «all four cards»; the guided phase is where they are handed out.
        assert.match(bp.independentPractice, lang === 'ar' ? /البطاقات الأربع/ : /all four/i);
        assert.match(bp.guidedPractice, lang === 'ar' ? /أربع بطاقات/ : /four \*\*different\*\* task cards/);
      });
    }
  }
});

describe('blend structure', () => {
  for (const lang of ['ar', 'en'] as const) {
    it(`${lang}: the main, independent and assessment phases come from the right single styles`, () => {
      const ctx = ctxFor(lang, 'calc');
      for (const id of LESSON_BLEND_IDS) {
        const [first, second] = BLEND_SEQUENCE[id];
        const blend = buildLessonStyleBlueprint(id, ctx);
        const a = buildLessonStyleBlueprint(first, ctx);
        const b = buildLessonStyleBlueprint(second, ctx);
        assert.equal(blend.mainActivity, a.mainActivity, `${id}: main is ${first}'s`);
        assert.equal(blend.independentPractice, b.independentPractice, `${id}: independent is ${second}'s`);
        assert.equal(blend.assessment, b.assessment, `${id}: assessment follows independent`);
        assert.equal(blend.differentiation, b.differentiation, `${id}: differentiation follows independent`);
        assert.notEqual(blend.guidedPractice, a.guidedPractice);
        assert.notEqual(blend.guidedPractice, b.guidedPractice);
        assert.deepEqual(new Set(blend.materials), new Set([...a.materials, ...b.materials]));
      }
    });

    it(`${lang}: the two blends differ from each other and from every single style`, () => {
      const ctx = ctxFor(lang, 'calc');
      const all = ['direct', 'inquiry', 'collaborative', ...LESSON_BLEND_IDS].map(s => JSON.stringify(buildLessonStyleBlueprint(s, ctx)));
      assert.equal(new Set(all).size, all.length);
    });

    it(`${lang}: a regenerate (variant 1) does not break a blend`, () => {
      for (const id of LESSON_BLEND_IDS) {
        const v0 = buildLessonStyleBlueprint(id, ctxFor(lang, 'calc', 0));
        const v1 = buildLessonStyleBlueprint(id, ctxFor(lang, 'calc', 1));
        assert.deepEqual(v1, v0, 'a blend has one wording');
      }
    });

    it(`${lang}: the phases keep the single styles' time shares`, () => {
      // The blend must not take more of the period than a single style does.
      const share = (text: string) => text.match(/\((\d+)/)?.[1];
      const ctx = ctxFor(lang, 'calc');
      const single = buildLessonStyleBlueprint('collaborative', ctx);
      for (const id of LESSON_BLEND_IDS) {
        const blend = buildLessonStyleBlueprint(id, ctx);
        assert.equal(share(blend.guidedPractice), share(single.guidedPractice));
      }
    });
  }
});

describe('a blend teaches the way a teacher speaks', () => {
  it('ar: the new guided phases are first person, with the quoted student questions kept', () => {
    const dc = buildLessonStyleBlueprint('discover-consolidate', ctxFor('ar', 'calc')).guidedPractice;
    assert.match(dc, /سأعرض تخمينات المجموعات/);
    assert.match(dc, /«ماذا نفعل أولًا؟ ولماذا هذه الخطوة صحيحة؟»/);
    const tc = buildLessonStyleBlueprint('teach-collaborate', ctxFor('ar', 'calc')).guidedPractice;
    assert.match(tc, /سأوزّع على كل مجموعة أربع بطاقات/);
    assert.match(tc, /«هل أقنعك ردّهم؟ لماذا؟»/);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/lessonPlanBlend.test.ts`
(If the `@/` alias needs the project's runner flags, use `pnpm test` with the file filtered the way `package.json` `test` does.)
Expected: FAIL — a blend id falls back to `direct`, so «discover-consolidate» equals `direct`.

- [ ] **Step 3: Implement**

In `lessonPlanBlueprints.ts`:

(a) Replace the local id definitions with the lib's. Replace

```ts
export const LESSON_STYLE_IDS = ['direct', 'inquiry', 'collaborative'] as const;
export type LessonStyleId = typeof LESSON_STYLE_IDS[number];

export function isLessonStyleId(v: unknown): v is LessonStyleId {
  return typeof v === 'string' && (LESSON_STYLE_IDS as readonly string[]).includes(v);
}
```

with

```ts
import { BLEND_SEQUENCE, isLessonBlendId, isLessonStyleId, type LessonBlendId, type LessonStyleId } from '@workspace/lesson-style';
export { LESSON_STYLE_IDS, isLessonStyleId, type LessonStyleId } from '@workspace/lesson-style';
```

(b) Extract the card builders. In `collaborativeAr`, replace the `const cs = concepts(ctx, 4); const cards = …;` block with `const cards = collabCardsAr(ctx);` and add above it:

```ts
/** The four task cards of a collaborative activity — one per member of a group of four. */
function collabCardsAr(ctx: LessonStyleContext): string {
  const cs = concepts(ctx, 4);
  return cs.length >= 2
    ? cs.map((c, i) => `   بطاقة ${i + 1}: «${c}»`).join('\n')
    : `   بطاقة 1: تعريف ${ctx.topic} بمثال\n   بطاقة 2: خطوات التطبيق\n   بطاقة 3: خطأ شائع وكيف نتجنّبه\n   بطاقة 4: ربط الموضوع بموقف حياتي`;
}
```

and the same in `collaborativeEn` with:

```ts
function collabCardsEn(ctx: LessonStyleContext): string {
  const cs = concepts(ctx, 4);
  return cs.length >= 2
    ? cs.map((c, i) => `   Card ${i + 1}: "${c}"`).join('\n')
    : `   Card 1: define ${ctx.topic} with an example\n   Card 2: the steps to apply it\n   Card 3: a common error and how to avoid it\n   Card 4: link it to a real situation`;
}
```

(each builder then starts `const cards = collabCardsAr(ctx);` / `collabCardsEn(ctx);`). The output of the single styles must not change.

(c) Add the blend builders before the `// ─── Registry` comment:

```ts
// ─── Blends ──────────────────────────────────────────────────────────────────

/** «From conjecture to rule»: the teacher consolidates what the groups explored, then a shared example. */
function discoverConsolidateGuided(ctx: LessonStyleContext): string {
  const minutes = phaseMinutes(ctx, 0.22);
  if (ctx.lang === 'ar') {
    return `(${minutes}) – من التخمين إلى القاعدة:\n\n• سأعرض تخمينات المجموعات جنبًا إلى جنب وأسأل: «ما الذي يتفق فيه تخمينان؟ وأين يختلفان؟»\n• وسأقدّم حالة واحدة مصمّمة لتكسر تخمينًا شائعًا، وأدع المجموعة تعدّله بنفسها.\n• بعد أن يستقر الصف على صياغة، سأكتبها على السبورة وأسمّيها بالمصطلح (${term(ctx)}) — فالتسمية تأتي بعد الاستكشاف لا قبله.\n• ثم نحلّ معًا مثالًا واحدًا بهذه الصياغة، والطلبة يوجّهون كل خطوة: «ماذا نفعل أولًا؟ ولماذا هذه الخطوة صحيحة؟»\n• وسأصحّح المفاهيم الخاطئة فور ظهورها.`;
  }
  return `(${minutes}) – From conjecture to rule:\n\n• Post the groups' conjectures side by side and ask: "What do two of these agree on? Where do they differ?"\n• Offer one case built to break a common conjecture, and let the group revise it themselves.\n• Once the class settles on a wording, write it up and attach the formal term (${term(ctx)}) — naming comes after the exploring, not before.\n• Work one shared example with that wording, students directing each step: "What do we do first? Why is that step legal?"\n• Correct misconceptions the moment they surface.`;
}

/** Groups work on what was just taught, then critique each other's boards. */
function teachCollaborateGuided(ctx: LessonStyleContext): string {
  const minutes = phaseMinutes(ctx, 0.22);
  if (ctx.lang === 'ar') {
    return `(${minutes}) – تعلّم تعاوني بعد الشرح (مجموعات 3-4):\n\n1. سأوزّع على كل مجموعة أربع بطاقات مهمة **مختلفة** حول ما شرحناه للتو، بطاقة لكل فرد:\n${collabCardsAr(ctx)}\n2. يتقن كل فرد بطاقته ثم يشرحها لمجموعته (60 ثانية لكل فرد).\n3. تكتب المجموعة إجابة واحدة كاملة على اللوح — ولن أقبل إجابة ينقصها جزء.\n4. تتبادل كل مجموعتين لوحيهما وتكتبان على ورقة منفصلة: نقطة قوية واحدة، وسؤالًا واحدًا حقيقيًا، وتردّ كل مجموعة على سؤال الأخرى أمام الصف.\n5. دوري هنا إدارة الحوار لا تقديم الإجابة، وسأسأل: «هل أقنعك ردّهم؟ لماذا؟»`;
  }
  return `(${minutes}) – Collaborative learning after the explanation (groups of 3-4):\n\n1. Give each group four **different** task cards on what was just taught, one per member:\n${collabCardsEn(ctx)}\n2. Each member masters their card, then teaches it to the group (60 seconds each).\n3. The group writes one complete answer on its board — an answer missing a part is not accepted.\n4. Groups swap boards in pairs and write on a separate sheet one genuine strength and one genuine question; each group answers the other's question in front of the class.\n5. Your job here is to run the exchange, not to supply the answer: "Did their reply convince you? Why?"`;
}

const unique = (xs: string[]): string[] => [...new Set(xs)];

/**
 * A blend runs one style, then the other. Main activity is the first style's;
 * independent practice, assessment and differentiation are the second's (the
 * style that owns the independent phase owns how it is judged); the guided
 * phase is written for the blend, because it is where the hand-over happens.
 *
 * Built from variant 0 on purpose: variant 1 of collaborative is «one rich
 * task, fixed roles», which has no four cards for this blend to lean on.
 */
function blend(id: LessonBlendId, ctx: LessonStyleContext): LessonStyleBlueprint {
  const base: LessonStyleContext = { ...ctx, variant: 0 };
  const [first, second] = BLEND_SEQUENCE[id];
  const a = buildLessonStyleBlueprint(first, base);
  const b = buildLessonStyleBlueprint(second, base);
  return forKind({
    materials: unique([...a.materials, ...b.materials]),
    mainActivity: a.mainActivity,
    guidedPractice: id === 'discover-consolidate' ? discoverConsolidateGuided(base) : teachCollaborateGuided(base),
    independentPractice: b.independentPractice,
    assessment: b.assessment,
    differentiation: b.differentiation,
  }, ctx);
}
```

(d) At the top of `buildLessonStyleBlueprint`, before `const key: LessonStyleId = …`, add:

```ts
  if (isLessonBlendId(style)) return blend(style, ctx);
```

and update its doc comment's first sentence to «Phases for one teaching style, or for one of the two blends.»

- [ ] **Step 4: Run to verify it passes**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/lessonPlanBlend.test.ts services/__tests__/lessonPlanStyle.test.ts services/__tests__/lessonPlanVariants.test.ts services/__tests__/lessonPlanTeacherVoice.test.ts services/__tests__/lessonPlanKinds.test.ts`
Expected: all PASS. If a «dependency» test fails for a kind, the failing phase text is a real finding (a reused field leans on something the blend does not create): fix by changing which style owns that field in `blend()`, never by loosening the regex.

- [ ] **Step 5: Add the blends to the teacher-voice check**

Open `services/__tests__/lessonPlanTeacherVoice.test.ts`, find where it builds the single styles (it iterates `LESSON_STYLE_IDS`), and make it also iterate `LESSON_BLEND_IDS` from `@workspace/lesson-style`. Run it; Expected: PASS. If it flags a bare imperative in the new Arabic, rewrite that line in first person; do not exempt it.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/ai/lessonPlanBlueprints.ts artifacts/mobile/services/__tests__/lessonPlanBlend.test.ts artifacts/mobile/services/__tests__/lessonPlanTeacherVoice.test.ts
git diff --cached --stat
git commit -m "Offline lesson-plan blueprints for the two blended styles"
```

---

### Task 3: Carry the blend through the request types and the generators

**Files:**
- Modify: `artifacts/mobile/services/ai/AIService.ts:114`
- Modify: `artifacts/mobile/services/generatorRequests.ts:155`
- Modify: `artifacts/mobile/services/lessonPrep.ts:39`
- Modify: `artifacts/mobile/services/ai/generators.ts` (the two `firstGradePlan` calls, lines ~1394 and ~1475)
- Modify: `artifacts/mobile/services/ai/lessonPlanRevision.ts:60-62`
- Test: `artifacts/mobile/services/__tests__/lessonPlanBlend.test.ts` (extend)

**Interfaces:**
- Consumes: `TeachingStyleValue`, `firstStyleOf` from `@workspace/lesson-style`.
- Produces: `AIRequest.teachingStyle?: TeachingStyleValue`; `TeachingStyle` in `lessonPrep.ts` is now `TeachingStyleValue`.

- [ ] **Step 1: Write the failing test** — append to `lessonPlanBlend.test.ts`:

```ts
import { aiService } from '@/services/ai/generators.ts';
import type { AIRequest, LessonPlanOutput } from '@/services/ai/AIService.ts';

const REQ = { topic: 'قانون الجيوب', subject: 'الرياضيات', grade: 'الصف العاشر', language: 'arabic' as const, duration: 45 };

describe('a blend reaches the generator', () => {
  it('the offline lesson plan for a blend is not the plan of any single style', async () => {
    const plans = new Map<string, LessonPlanOutput>();
    for (const teachingStyle of ['direct', 'inquiry', 'collaborative', 'discover-consolidate', 'teach-collaborate'] as const) {
      plans.set(teachingStyle, await aiService.generateLessonPlan({ ...REQ, teachingStyle } as AIRequest));
    }
    const dc = plans.get('discover-consolidate')!;
    const tc = plans.get('teach-collaborate')!;
    assert.match(dc.mainActivity, /سؤال التحقيق/, 'discover-consolidate opens as inquiry');
    assert.doesNotMatch(dc.mainActivity, /أنا أفعل/);
    assert.match(tc.mainActivity, /أنا أفعل/, 'teach-collaborate opens as direct instruction');
    assert.match(tc.guidedPractice, /أربع بطاقات/);
    assert.notEqual(dc.guidedPractice, plans.get('inquiry')!.guidedPractice);
  });

  it('a grade 1 plan with a blend still builds, using the blend\'s first style', async () => {
    const plan = await aiService.generateLessonPlan({ ...REQ, grade: 'الصف الأول', teachingStyle: 'teach-collaborate' } as AIRequest);
    assert.ok(plan.mainActivity.length > 0);
  });
});
```

(`aiService.generateLessonPlan` is the method `lessonPlanStyle.test.ts` uses; if it is named differently there, use that name.)

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/lessonPlanBlend.test.ts`
Expected: FAIL on type (a blend is not a `teachingStyle`) or on the plan being the `direct` fallback.

- [ ] **Step 3: Implement**

`AIService.ts`: replace `teachingStyle?: 'direct' | 'inquiry' | 'collaborative';` with `teachingStyle?: TeachingStyleValue;` and add `import type { TeachingStyleValue } from '@workspace/lesson-style';` with the file's other imports.

`generatorRequests.ts`: replace `teachingStyle: 'direct' | 'inquiry' | 'collaborative';` with `teachingStyle: TeachingStyleValue;` and add the same type import.

`lessonPrep.ts:39`: replace `export type TeachingStyle = 'direct' | 'inquiry' | 'collaborative';` with

```ts
import type { TeachingStyleValue } from '@workspace/lesson-style';
/** What a lesson-plan request's `teachingStyle` may hold: a style, or one of the two blends. */
export type TeachingStyle = TeachingStyleValue;
```

`generators.ts`: add `import { firstStyleOf } from '@workspace/lesson-style';`, then change the two calls. The first:

```ts
      const g1 = firstGradePlan({ topic, kb: null, lang, kind, style, duration: dur, variant, customObjectives: req.objectives, grade: earlyDoc });
```
becomes
```ts
      const g1 = firstGradePlan({ topic, kb: null, lang, kind, style: firstStyleOf(style), duration: dur, variant, customObjectives: req.objectives, grade: earlyDoc });
```
and the second (`kb,` instead of `kb: null,`, `grade: earlyPlan`) the same way. Add above the first one the comment:
`// Grade 1–3 plans carry their own per-style prose and know no blend: a blend is read as its first style.`

`lessonPlanRevision.ts`: add `import { firstStyleOf } from '@workspace/lesson-style';` and replace the body of `styleOf`:

```ts
function styleOf(style: string): RevisionStyle {
  // A revision plan knows only the three single styles: a blend is read as its first.
  return firstStyleOf(style);
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/lessonPlanBlend.test.ts services/__tests__/lessonPlanRevision.test.ts services/__tests__/lessonPlanFirstGrade.test.ts services/__tests__/secondGradePlans.test.ts services/__tests__/thirdGradePlans.test.ts services/__tests__/lessonPrep.test.ts services/__tests__/generatorRequests.test.ts`
Expected: PASS. Then `pnpm run typecheck` from the repo root — Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/ai/AIService.ts artifacts/mobile/services/generatorRequests.ts artifacts/mobile/services/lessonPrep.ts artifacts/mobile/services/ai/generators.ts artifacts/mobile/services/ai/lessonPlanRevision.ts artifacts/mobile/services/__tests__/lessonPlanBlend.test.ts
git diff --cached --stat
git commit -m "Carry the blended teaching style through the lesson-plan request and generators"
```

---

### Task 4: The Ministry form's learner column for a blend

**Files:**
- Modify: `artifacts/mobile/services/ministryLearnerRoles.ts` (the `learnerRoles` function and the file header)
- Test: `artifacts/mobile/services/__tests__/ministryPlan.test.ts` (extend; it already has `describe('learnerRoles'…)` around line 157)

**Interfaces:**
- Consumes: `chipsOf` from `@workspace/lesson-style`.
- Produces: `learnerRoles({ lang, style, topic })` returns four lines for a blend: the first style's engage and explain stages, then the second style's extend and consolidate stages.

- [ ] **Step 1: Write the failing test** — append inside `ministryPlan.test.ts`:

```ts
describe('learnerRoles for a blend', () => {
  for (const lang of ['ar', 'en'] as const) {
    it(`${lang}: engage and explain are the first style's, extend and consolidate the second's`, () => {
      const dc = learnerRoles({ lang, style: 'discover-consolidate', topic: 'T' });
      const inquiry = learnerRoles({ lang, style: 'inquiry', topic: 'T' });
      const direct = learnerRoles({ lang, style: 'direct', topic: 'T' });
      assert.deepEqual(dc, [inquiry[0], inquiry[1], direct[2], direct[3]]);

      const tc = learnerRoles({ lang, style: 'teach-collaborate', topic: 'T' });
      const collaborative = learnerRoles({ lang, style: 'collaborative', topic: 'T' });
      assert.deepEqual(tc, [direct[0], direct[1], collaborative[2], collaborative[3]]);
    });
  }

  it('a single style and an unknown one are unchanged', () => {
    assert.deepEqual(learnerRoles({ lang: 'en', style: 'socratic-seminar' }), learnerRoles({ lang: 'en', style: 'direct' }));
    assert.equal(learnerRoles({ lang: 'ar', style: 'inquiry' }).length, 4);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/ministryPlan.test.ts`
Expected: FAIL — a blend reads as `direct`, so `dc` equals `direct`.

- [ ] **Step 3: Implement**

In `ministryLearnerRoles.ts` replace the file header sentence «Pure, no imports: loadable by `node --test`.» with «Pure; its one import is a pure workspace library, so `node --test` loads it.» and add `import { chipsOf } from '@workspace/lesson-style';` below the header comment. Replace the `learnerRoles` function with:

```ts
/**
 * The learner's role for each of the form's four stages, in form order.
 *
 * A blend runs one style and then the other, and the four stages are in order,
 * so it takes its first style's engage and explain stages and its second style's
 * extend and consolidate stages.
 */
export function learnerRoles(ctx: LearnerRoleContext): string[] {
  const topic = ctx.topic?.trim() || (ctx.lang === 'ar' ? 'الدرس' : 'the lesson');
  const table = ctx.lang === 'ar' ? AR(topic) : EN(topic);
  const chips = chipsOf(ctx.style);
  const first = chips[0]!;
  const second = chips[1];
  if (second === undefined) return [...table[first]];
  return [table[first][0], table[first][1], table[second][2], table[second][3]];
}
```

Update the doc line on `LearnerRoleContext.style` to: `` `direct` | `inquiry` | `collaborative`, or one of the two blends; anything else reads as `direct`. ``

- [ ] **Step 4: Run to verify it passes**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/ministryPlan.test.ts` — Expected: PASS (the existing `learnerRoles` tests included).

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/ministryLearnerRoles.ts artifacts/mobile/services/__tests__/ministryPlan.test.ts
git diff --cached --stat
git commit -m "Ministry form learner column for the blended styles"
```

---

### Task 5: The live prompt for a blend

**Files:**
- Modify: `artifacts/api-server/src/lib/prompts.ts` (`LESSON_STYLE_RULES_AR/EN`, `lessonStyleKey`, `lessonStyleClauseAr/En`, lines ~200-250)
- Test: `artifacts/api-server/src/lib/__tests__/lessonStylePrompts.test.ts` (extend)
- Test: `artifacts/api-server/src/lib/__tests__/generationKey.test.ts` (extend)

**Interfaces:**
- Consumes: `isLessonBlendId`, `type TeachingStyleValue` from `@workspace/lesson-style`.
- Produces: `lessonStyleClauseAr(b)` / `lessonStyleClauseEn(b)` return a hand-written clause for `b.teachingStyle` ∈ blend ids. For single styles the output is unchanged.

- [ ] **Step 1: Write the failing tests**

Append to `lessonStylePrompts.test.ts`:

```ts
describe("a blended style has its own clause", () => {
  const BLENDS = ["discover-consolidate", "teach-collaborate"] as const;

  for (const [name, build] of [["ar", lessonPlanPromptAr], ["en", lessonPlanPromptEn]] as const) {
    it(`${name}: both blends and the three styles all produce different prompts`, () => {
      const prompts = [...STYLES, ...BLENDS].map(teachingStyle => build({ ...base, teachingStyle }));
      assert.equal(new Set(prompts).size, prompts.length);
    });
  }

  it("discover-consolidate: inquiry opens, the teacher consolidates, no group cards", () => {
    const ar = lessonStyleClauseAr({ teachingStyle: "discover-consolidate" });
    assert.match(ar, /استقصاء ثم تثبيت مباشر/);
    assert.match(ar, /ممنوع: أن تبدأ الحصة بتعريف القاعدة/);
    assert.match(ar, /احلّوا معًا مثالًا واحدًا/);
    const en = lessonStyleClauseEn({ teachingStyle: "discover-consolidate" });
    assert.match(en, /Forbidden: opening the lesson by stating the rule/);
    assert.match(en, /one shared example/);
  });

  it("teach-collaborate: direct first, then four cards, then an individual sheet", () => {
    const ar = lessonStyleClauseAr({ teachingStyle: "teach-collaborate" });
    assert.match(ar, /شرح مباشر ثم تعلّم تعاوني/);
    assert.match(ar, /أربع بطاقات مهام \*\*مختلفة\*\*/);
    assert.match(ar, /مساءلة فردية \*\*بعد\*\* العمل الجماعي/);
    const en = lessonStyleClauseEn({ teachingStyle: "teach-collaborate" });
    assert.match(en, /four \*\*different\*\* task cards/);
    assert.match(en, /Individual accountability \*\*after\*\* the group work/);
  });

  it("both clauses still say they govern every field of the plan", () => {
    for (const teachingStyle of BLENDS) {
      assert.match(lessonStyleClauseAr({ teachingStyle }), /في كل حقول الخطة/);
      assert.match(lessonStyleClauseEn({ teachingStyle }), /across EVERY field of the plan/);
    }
  });

  it("a single style's clause is byte-for-byte what it was", () => {
    assert.match(lessonStyleClauseEn({ teachingStyle: "inquiry" }), /^Teaching style: inquiry\nThe structure this style requires/);
    assert.match(lessonStyleClauseAr({ teachingStyle: "collaborative" }), /^أسلوب التدريس: تعاوني\n/);
  });
});
```

Append to `generationKey.test.ts` (inside the file's top-level, using its existing `keys` helper):

```ts
describe("a blended teaching style is its own pool key", () => {
  it("never shares a strict key with either of its styles", () => {
    const base = { topic: "قانون الجيوب", subject: "الرياضيات", grade: "العاشر" };
    const strict = (teachingStyle: string) => generationKeys("lesson-plan", "gpt-5.4-mini", { ...base, teachingStyle }).strictKey;
    const all = ["direct", "inquiry", "collaborative", "discover-consolidate", "teach-collaborate"].map(strict);
    assert.equal(new Set(all).size, all.length);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/lib/__tests__/lessonStylePrompts.test.ts src/lib/__tests__/generationKey.test.ts`
Expected: the prompt tests FAIL (a blend falls back to `direct`); the key test may already PASS (`teachingStyle` is in `STRICT_ONLY_FIELDS`) — keep it: it pins that.

- [ ] **Step 3: Implement**

In `prompts.ts` add near the other imports `import { isLessonBlendId } from "@workspace/lesson-style";`.

Add the blend rules into the two records (after the `collaborative:` entry in each, before the closing `};`):

In `LESSON_STYLE_RULES_AR`:

```ts
  "discover-consolidate": `أسلوب مركّب: استقصاء ثم تثبيت مباشر. تسير الحصة بهذا التسلسل ولا تحيد عنه:
- "mainActivity": استقصاء. اطرح سؤال التحقيق دون إعطاء القاعدة، ويستكشف الطلبة أمثلة أو بيانات في مجموعات صغيرة ويكتبون **تخمينهم** للقاعدة.
- "guidedPractice": من التخمين إلى القاعدة. اضغط على التخمينات («ما دليلك؟»)، وقدّم حالة تكسر تخمينًا شائعًا، ثم اكتب الصياغة التي استقر عليها الصف وسمِّ المصطلح، ثم احلّوا معًا مثالًا واحدًا يوجّه الطلبة كل خطوة فيه.
- "independentPractice": تدريب فردي صامت على تمارين محددة بعد أن سُمّيت القاعدة («أنت تفعل»)، دون اكتشاف جديد.
- "assessment": بعد التسمية — صحة التطبيق وسلامة الخطوات.
ممنوع: أن تبدأ الحصة بتعريف القاعدة أو باسم المصطلح. وممنوع ذكر بطاقات مهام أو ألواح مجموعات أو نقد متبادل بين المجموعات.`,
  "teach-collaborate": `أسلوب مركّب: شرح مباشر ثم تعلّم تعاوني. تسير الحصة بهذا التسلسل ولا تحيد عنه:
- "mainActivity": شرح مباشر بأمثلة محلولة كاملة («أنا أفعل»)، ولا يعمل الطلبة في مجموعات بعد.
- "guidedPractice": تعلّم تعاوني في مجموعات 3-4: أربع بطاقات مهام **مختلفة** حول ما شُرح للتو، بطاقة لكل فرد، يشرح كل فرد بطاقته لمجموعته، وتكتب المجموعة إجابة واحدة كاملة على لوح، ثم تتبادل كل مجموعتين لوحيهما وتكتبان نقطة قوة وسؤالًا حقيقيًا. دورك إدارة الحوار لا تقديم الإجابة.
- "independentPractice": مساءلة فردية **بعد** العمل الجماعي: ورقة قصيرة يجيب عنها كل طالب وحده وتغطي البطاقات الأربع كلها.
- "assessment": يُقيَّم الفرد الذي سُحب رقمه، لا أفضل أفراد المجموعة.
ممنوع: أي عبارة تمنع النقاش بين الطلبة في "guidedPractice"، وممنوع إخفاء القاعدة عنهم — القاعدة تُشرح أولًا في هذا الأسلوب.`,
```

In `LESSON_STYLE_RULES_EN`:

```ts
  "discover-consolidate": `Blended style: inquiry, then direct consolidation. The lesson runs in this order and does not depart from it:
- "mainActivity": inquiry. Pose the investigation question WITHOUT giving the rule; students explore examples or data in small groups and write their **conjecture** of the rule.
- "guidedPractice": from conjecture to rule. Press on the conjectures ("What is your evidence?"), offer a case built to break a common one, then write up the wording the class settled on and name the term, then work one shared example with students directing each step.
- "independentPractice": silent individual practice on assigned exercises after the rule has been named ("you do"), with no new discovery.
- "assessment": after the naming — correct application and sound steps.
Forbidden: opening the lesson by stating the rule or naming the term. Also forbidden: task cards, group boards or group-to-group critique.`,
  "teach-collaborate": `Blended style: direct instruction, then collaborative learning. The lesson runs in this order and does not depart from it:
- "mainActivity": direct instruction with fully worked examples ("I do"); students do not work in groups yet.
- "guidedPractice": collaborative learning in groups of 3-4: four **different** task cards on what was just taught, one per member; each member teaches their card to the group; the group writes one complete answer on a board; then groups swap boards in pairs and write one strength and one genuine question. Your job is to run the exchange, not to supply the answer.
- "independentPractice": Individual accountability **after** the group work: a short sheet each student answers alone, covering all four cards.
- "assessment": grade the student whose number was drawn, not the group's strongest member.
Forbidden: any phrase that bans discussion between students in "guidedPractice", and hiding the rule from them — in this style the rule is taught first.`,
```

Replace `lessonStyleKey`:

```ts
function lessonStyleKey(b: any): string {
  const st = b.teachingStyle;
  return st === "inquiry" || st === "collaborative" || isLessonBlendId(st) ? st : "direct";
}
```

In `lessonStyleClauseAr`, replace the `label` line with:

```ts
  const label: Record<string, string> = {
    direct: "مباشر", inquiry: "استقصائي", collaborative: "تعاوني",
    "discover-consolidate": "استقصاء ثم تثبيت مباشر", "teach-collaborate": "شرح مباشر ثم تعلّم تعاوني",
  };
```

In `lessonStyleClauseEn`, replace `return \`Teaching style: ${key}` with

```ts
  const name = isLessonBlendId(key) ? { "discover-consolidate": "inquiry, then direct consolidation", "teach-collaborate": "direct instruction, then collaborative learning" }[key] : key;
  return `Teaching style: ${name}
```

(the next two template lines stay as they are).

- [ ] **Step 4: Run to verify it passes**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/lib/__tests__/lessonStylePrompts.test.ts src/lib/__tests__/generationKey.test.ts src/lib/__tests__/lessonKindPrompts.test.ts src/lib/__tests__/revision.test.ts` — Expected: PASS, including the existing «unknown style falls back to direct» test.
Then `pnpm build && pnpm test` in `artifacts/api-server` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/lib/prompts.ts artifacts/api-server/src/lib/__tests__/lessonStylePrompts.test.ts artifacts/api-server/src/lib/__tests__/generationKey.test.ts
git diff --cached --stat
git commit -m "Live lesson-plan prompt: a hand-written clause for each blended style"
```

---

### Task 6: The picker — one shared helper, then the two screens

**Files:**
- Create: `artifacts/mobile/services/lessonStyleChoice.ts`
- Create: `artifacts/mobile/services/__tests__/lessonStyleChoice.test.ts`
- Modify: `artifacts/mobile/app/ai-tools/lesson-plan.tsx`
- Modify: `artifacts/mobile/components/ui/LessonPrepPanel.tsx`
- Modify: `artifacts/mobile/services/i18n.ts` (ar ~line 1307, en ~line 5220)
- Modify: `artifacts/mobile/services/__tests__/generatorScreens.test.ts` (lines 617, 755; add pins)

**Interfaces:**
- Produces (`services/lessonStyleChoice.ts`):
  - `interface StyleChoice { styleIdx: number; blend: LessonBlendId | null }`
  - `choiceValue(c: StyleChoice): TeachingStyleValue`
  - `choiceChips(c: StyleChoice): LessonStyleId[]`
  - `tapChip(c: StyleChoice, id: LessonStyleId): StyleChoice`
- Consumes: the lib from Task 1.

The screens keep their saved state names (`styleIdx` stays the index of the first chip, so every old route URL and saved plan still opens) and gain `blend` / the route param `styleBlend`.

- [ ] **Step 1: Write the failing test for the helper**

`artifacts/mobile/services/__tests__/lessonStyleChoice.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { choiceChips, choiceValue, tapChip, type StyleChoice } from '../lessonStyleChoice.ts';
import { LESSON_STYLE_IDS } from '@workspace/lesson-style';

describe('the saved choice', () => {
  it('a plain index is that single style, exactly as before', () => {
    assert.equal(choiceValue({ styleIdx: 0, blend: null }), 'direct');
    assert.equal(choiceValue({ styleIdx: 1, blend: null }), 'inquiry');
    assert.equal(choiceValue({ styleIdx: 2, blend: null }), 'collaborative');
  });
  it('a blend wins over the index, and shows its two chips in lesson order', () => {
    const c: StyleChoice = { styleIdx: 1, blend: 'discover-consolidate' };
    assert.equal(choiceValue(c), 'discover-consolidate');
    assert.deepEqual(choiceChips(c), ['inquiry', 'direct']);
  });
  it('an out-of-range index reads as direct', () => {
    assert.equal(choiceValue({ styleIdx: 9, blend: null }), 'direct');
  });
});

describe('tapping a chip', () => {
  it('direct, then inquiry: the first style of the blend becomes styleIdx', () => {
    assert.deepEqual(tapChip({ styleIdx: 0, blend: null }, 'inquiry'), { styleIdx: 1, blend: 'discover-consolidate' });
  });
  it('direct, then collaborative', () => {
    assert.deepEqual(tapChip({ styleIdx: 0, blend: null }, 'collaborative'), { styleIdx: 0, blend: 'teach-collaborate' });
  });
  it('unticking one of a pair leaves the other as a plain style', () => {
    assert.deepEqual(tapChip({ styleIdx: 1, blend: 'discover-consolidate' }, 'inquiry'), { styleIdx: 0, blend: null });
  });
  it('inquiry, then collaborative: replaces (no dead end)', () => {
    assert.deepEqual(tapChip({ styleIdx: 1, blend: null }, 'collaborative'), { styleIdx: 2, blend: null });
  });
  it('the last tick stays', () => {
    assert.deepEqual(tapChip({ styleIdx: 0, blend: null }, 'direct'), { styleIdx: 0, blend: null });
  });
});

describe('the lesson-plan screen keeps its own list in the lib\'s order', () => {
  it('STYLE_IDS in the screen is the lib list', () => {
    const screen = readFileSync(new URL('../../app/ai-tools/lesson-plan.tsx', import.meta.url), 'utf8');
    assert.match(screen, /const STYLE_IDS = \['direct', 'inquiry', 'collaborative'\] as const;/);
    assert.deepEqual([...LESSON_STYLE_IDS], ['direct', 'inquiry', 'collaborative']);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/lessonStyleChoice.test.ts` — Expected: FAIL (`Cannot find module '../lessonStyleChoice.ts'`).

- [ ] **Step 3: Implement the helper**

`artifacts/mobile/services/lessonStyleChoice.ts`:

```ts
/**
 * What the teacher has ticked for a lesson plan's teaching style, as the two
 * values the screens save.
 *
 * `styleIdx` is the position in `LESSON_STYLE_IDS`, kept exactly as it always
 * was so every old route URL and saved plan still opens; for a blend it is the
 * blend's FIRST style. `blend` is set only when two styles are ticked. Both the
 * lesson-plan screen and the lesson-prep panel use this, so they cannot drift.
 *
 * Pure and import-light: `node --test` loads it.
 */
import {
  LESSON_STYLE_IDS, chipsOf, isLessonBlendId, teachingStyleOf, toggleChip,
  type LessonBlendId, type LessonStyleId, type TeachingStyleValue,
} from '@workspace/lesson-style';

export interface StyleChoice {
  styleIdx: number;
  blend: LessonBlendId | null;
}

/** The `teachingStyle` to send. */
export function choiceValue(c: StyleChoice): TeachingStyleValue {
  return c.blend ?? LESSON_STYLE_IDS[c.styleIdx] ?? 'direct';
}

/** The chips that are ticked, in lesson order. */
export function choiceChips(c: StyleChoice): LessonStyleId[] {
  return chipsOf(choiceValue(c));
}

/** The choice after the teacher taps a chip. */
export function tapChip(c: StyleChoice, id: LessonStyleId): StyleChoice {
  const value = teachingStyleOf(toggleChip(choiceChips(c), id)) ?? 'direct';
  return {
    styleIdx: LESSON_STYLE_IDS.indexOf(chipsOf(value)[0]!),
    blend: isLessonBlendId(value) ? value : null,
  };
}
```

Run the test again — Expected: PASS.

- [ ] **Step 4: i18n strings** (Edit tool, one edit per language)

After `teachingStyleCollaborative: 'التعلم التعاوني',` (ar) add:

```ts
    teachingStyleHint: 'يمكنك الجمع بين التعلم الاستقصائي والتعليم المباشر، أو بين التعليم المباشر والتعلم التعاوني.',
    teachingStyleSequence: 'تسلسل الحصة',
```

After `teachingStyleCollaborative: 'Collaborative',` (en) add:

```ts
    teachingStyleHint: 'You can combine Inquiry-Based with Direct instruction, or Direct instruction with Collaborative.',
    teachingStyleSequence: 'Lesson sequence',
```

- [ ] **Step 5: The lesson-plan screen** (`app/ai-tools/lesson-plan.tsx`, Edit tool; every `old` below is unique in the file)

1. Imports — next to `import { SegmentedControl } from '@/components/generator/SegmentedControl';` add:

```ts
import { ChipGroup } from '@/components/generator/ChipGroup';
import { choiceChips, choiceValue, tapChip } from '@/services/lessonStyleChoice';
import { isLessonBlendId, type LessonBlendId, type LessonStyleId } from '@workspace/lesson-style';
```

2. Route params: replace `durationIdx?: string; styleIdx?: string; objectives?: string;` with `durationIdx?: string; styleIdx?: string; styleBlend?: string; objectives?: string;`.

3. State — after `const [styleIdx, setStyleIdx] = useState(readIndexParam(params.styleIdx, STYLE_IDS.length, 0));` add:

```ts
  // Two styles ticked: the blend. `styleIdx` above stays the first chip, so an old URL opens as it always did.
  const [blend, setBlend] = useState<LessonBlendId | null>(isLessonBlendId(params.styleBlend) ? params.styleBlend : null);
  const styleChoice = { styleIdx, blend };
  const styleChips = choiceChips(styleChoice);
  const onTapStyle = (id: LessonStyleId) => {
    const next = tapChip(styleChoice, id);
    setStyleIdx(next.styleIdx);
    setBlend(next.blend);
  };
  const styleSummary = styleChips.map(id => styleLabels[STYLE_IDS.indexOf(id)]!).join(' + ');
```

(`styleLabels` is defined earlier at line ~127; if this block lands before it, move the block below it.)

4. Request: replace `      teachingStyle: STYLE_IDS[styleIdx],` with `      teachingStyle: choiceValue(styleChoice),`.

5. Ministry export: replace `          style: STYLE_IDS[styleIdx],` with `          style: choiceValue(styleChoice),`.

6. Saved form state: replace `      durationIdx, styleIdx, objectives, adaptations,` with

```ts
      durationIdx, styleIdx, objectives, adaptations,
      styleBlend: blend ?? '',
```

7. Summary and footer: replace `level: styleLabels[styleIdx] }` with `level: styleSummary }` and `footer={[durationLabels[durationIdx]!, styleLabels[styleIdx]!]}` with `footer={[durationLabels[durationIdx]!, styleSummary]}`.

8. The control — replace the line
`      <SegmentedControl label={t('teachingStyleLabel')} options={styleLabels} index={styleIdx} onChange={setStyleIdx} accent={ACCENT} />`
with:

```tsx
      {/* Three labels, and up to two ticked: a multi-select. A pair that does not hold together as one lesson replaces the selection (`tapChip`). */}
      <ChipGroup
        label={t('teachingStyleLabel')}
        options={STYLE_IDS.map((id, i) => ({ id, label: styleLabels[i]! }))}
        selected={new Set<LessonStyleId>(styleChips)}
        min={1}
        onToggle={onTapStyle}
        accent={ACCENT}
      />
      <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20, textAlign: isRTL ? 'right' : 'left' }}>
        {styleChips.length > 1
          ? `${t('teachingStyleSequence')}: ${styleChips.map(id => styleLabels[STYLE_IDS.indexOf(id)]!).join(isRTL ? ' ← ' : ' → ')}`
          : t('teachingStyleHint')}
      </Text>
```

(`TYPE` and `Text` are already imported in this file.)

- [ ] **Step 6: The lesson-prep panel** (`components/ui/LessonPrepPanel.tsx`)

1. Imports: add `import { choiceChips, choiceValue, tapChip } from '@/services/lessonStyleChoice'; import { isLessonBlendId, LESSON_STYLE_IDS, type LessonBlendId } from '@workspace/lesson-style';`.
2. Replace `const STYLE_IDS: TeachingStyle[] = ['direct', 'inquiry', 'collaborative'];` with `const STYLE_IDS = LESSON_STYLE_IDS;` and remove `type TeachingStyle,` from the import at line ~39 if nothing else uses it (typecheck tells you).
3. After `const [styleIdx, setStyleIdx] = useState(0);` add `const [blend, setBlend] = useState<LessonBlendId | null>(null);` and `const styleChoice = { styleIdx, blend };`.
4. Replace `teachingStyle: STYLE_IDS[styleIdx],` with `teachingStyle: choiceValue(styleChoice),`.
5. In the saved `formState` (after `styleIdx,`) add `styleBlend: blend ?? '',`; in the `router.push` params (after `styleIdx: String(styleIdx),`) add `styleBlend: blend ?? '',`.
6. The chips (`selected={i === styleIdx}` / `onPress={() => setStyleIdx(i)}`) become:

```tsx
                selected={choiceChips(styleChoice).includes(STYLE_IDS[i]!)}
                ...
                onPress={() => { const next = tapChip(styleChoice, STYLE_IDS[i]!); setStyleIdx(next.styleIdx); setBlend(next.blend); }}
```

(keep the chip's other props as they are). Remove the now-unused `isLessonBlendId` import if the typecheck flags it.

- [ ] **Step 7: Update the pinned screen tests deliberately** (`generatorScreens.test.ts`)

Replace the assertion on line 617
`assert.match(lessonPlanCode, /<SegmentedControl label=\{t\('teachingStyleLabel'\)\} options=\{styleLabels\} index=\{styleIdx\} onChange=\{setStyleIdx\}/);`
with:

```ts
  // Three labels and up to two ticked: a multi-select over the same ids in the same order, not a segmented control.
  assert.match(lessonPlanCode, /<ChipGroup\s+label=\{t\('teachingStyleLabel'\)\}\s+options=\{STYLE_IDS\.map\(\(id, i\) => \(\{ id, label: styleLabels\[i\]! \}\)\)\}/);
  assert.match(lessonPlanCode, /min=\{1\}\s+onToggle=\{onTapStyle\}/);
  assert.match(lessonPlanCode, /const \[blend, setBlend\] = useState<LessonBlendId \| null>\(isLessonBlendId\(params\.styleBlend\)/);
  assert.match(lessonPlanCode, /styleBlend: blend \?\? '',/);
```

and rename the enclosing test's title to `'duration is a segmented control and teaching style a chip choice, over the same arrays and indices'`. Replace line 755's `level: styleLabels\[styleIdx\]` pattern with `level: styleSummary`:

```ts
  assert.match(lessonPlanCode, /summaryLine\(\{ minutes: DURATION_VALUES\[durationIdx\], sections: planSections\.length, level: styleSummary \}, uiLang\)/);
```

Keep line 609's `durationIdx, styleIdx, objectives, adaptations,` pin: the edit above leaves that line intact.

- [ ] **Step 8: Run**

Run: `pnpm run typecheck` (repo root) — Expected: no errors.
Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/generatorScreens.test.ts services/__tests__/lessonStyleChoice.test.ts` — Expected: PASS.

- [ ] **Step 9: Look at it** (CLAUDE.md: layout is "only convention", check it in a browser)

Run `pnpm run dev:mobile:web` (API on :8080 with `AI_LIVE_MODE=false`), open `/ai-tools/lesson-plan` and check with Playwright, phone and desktop width, light and dark, Arabic RTL and English: (a) three chips, one ticked; (b) tap «التعليم المباشر» → «التعلم الاستقصائي» becomes a pair and the line reads «تسلسل الحصة: التعلم الاستقصائي ← التعليم المباشر» with the arrow pointing the reading direction; (c) tap «التعلم التعاوني» with inquiry ticked → it replaces; (d) generate offline: the plan's main activity opens with the investigation question; (e) the preview footer lists both labels. Screenshot at `deviceScaleFactor: 2` for the PR. Do not use the Claude desktop Browser pane for modal behaviour.

- [ ] **Step 10: Commit**

```bash
git add artifacts/mobile/services/lessonStyleChoice.ts artifacts/mobile/services/__tests__/lessonStyleChoice.test.ts artifacts/mobile/app/ai-tools/lesson-plan.tsx artifacts/mobile/components/ui/LessonPrepPanel.tsx artifacts/mobile/services/i18n.ts artifacts/mobile/services/__tests__/generatorScreens.test.ts
git diff --cached --stat
git commit -m "Lesson-plan picker: tick two teaching styles that hold together as one lesson"
```

---

### Task 7: «ما الجديد» entry

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts` (top of `WHATS_NEW`)
- Modify: `artifacts/mobile/services/i18n.ts` (ar ~line 3384, en ~line 7227)
- Test: `artifacts/mobile/services/__tests__/whatsNew.test.ts` (runs unchanged; it checks keys, date and route)

- [ ] **Step 1: Add the entry.** As the first element of `WHATS_NEW` (it is newest-first):

```ts
  {
    id: 'blended-teaching-styles',
    // The Amman day this merges. Edit it if the merge is on another day; a later day stays hidden until it comes.
    date: '2026-12-04',
    roles: ['teacher'],
    titleKey: 'whatsNewBlendedStylesTitle',
    bodyKey: 'whatsNewBlendedStylesBody',
    route: '/ai-tools/lesson-plan',
  },
```

- [ ] **Step 2: Add the strings.** After `whatsNewAcademyBody` in the Arabic dictionary:

```ts
    whatsNewBlendedStylesTitle: 'اجمع بين أسلوبين في خطة الدرس',
    whatsNewBlendedStylesBody: 'في أداة خطة الدرس، اختر التعلم الاستقصائي مع التعليم المباشر، أو التعليم المباشر مع التعلم التعاوني، فتحصل على حصة واحدة تتسلسل مراحلها دون تناقض.',
```

and in the English one:

```ts
    whatsNewBlendedStylesTitle: 'Combine two teaching styles in a lesson plan',
    whatsNewBlendedStylesBody: 'In the Lesson Plan tool, pair Inquiry-Based with Direct instruction, or Direct instruction with Collaborative, and get one lesson whose phases follow each other without contradicting.',
```

- [ ] **Step 3: Run** `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/whatsNew.test.ts` — Expected: PASS. If it fails on the route, read the test's rule for which routes a `teacher` may open and use the lesson-plan route the existing tool entries use.

- [ ] **Step 4: Commit**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/i18n.ts
git diff --cached --stat
git commit -m "What's new: combine two teaching styles in a lesson plan"
```

---

### Task 8: Spec update, whole-suite verification, PR

**Files:**
- Modify: `docs/superpowers/specs/2026-12-04-combined-teaching-styles-design.md`
- Modify: `docs/status-log.md` (a write-up at the TOP)

- [ ] **Step 1: Check the spec still matches what was built.** The spec's *Data*, *UI*, *Tests*, *Rollout and measuring* and *Risks* sections were already rewritten in the planning commit to say what this plan's "Deviations" section says (blend id in `teachingStyle`, no 400, replace-on-unsupported chips with a hint, variant 0 only, grades 1–3 and revision plans use the first style, measuring deferred). Re-read them against the finished code and fix any line the implementation made untrue.

- [ ] **Step 2: Status log.** Add an entry at the top of `docs/status-log.md` titled «Combined teaching styles» (what was built; what was verified and how; known limits: grade 1–3 and revision plans use the first style, regenerate does not vary a blend's wording, no usage measurement yet; the Arabic of the two guided phases was reviewed by the author against a checklist and still needs a native teacher's read). Do not touch `STATUS.md` unless a line in it stopped being true.

- [ ] **Step 3: Run everything CI runs.**

```bash
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm --filter @workspace/lesson-style run test
pnpm --filter @workspace/api-server run build && pnpm --filter @workspace/api-server run test
pnpm --filter @workspace/mobile run test
pnpm --filter @workspace/exam-paper run test
```

Expected: all green. Report anything red with its output; do not skip a failing test.

- [ ] **Step 4: Read the real output.** Generate one plan per blend offline in Arabic and read it end to end (CLAUDE.md: a model's Arabic reads fluently either way; the offline Arabic here is hand-written, so read it): the main activity, the guided phase, the independent phase and the assessment must follow each other with no reference to something that did not happen. Paste both plans into the PR body.

- [ ] **Step 5: Push and update the PR.** `git push`, then update draft PR [#1589](https://github.com/NizarAbuahmad/Iqraa/pull/1589)'s title to «Combine two teaching styles in a lesson plan» and its body: what shipped, the five deviations, the screenshots, the pasted plans, the known limits, «needs a native teacher's read of the Arabic», and a «ما الجديد» line. It stays a draft until the Arabic has been read by a teacher.

---

## Self-review

**Spec coverage.** Two named blends (Tasks 1–2) ✓; one style unchanged (every task's tests keep the existing suites; Task 5 byte-for-byte test) ✓; no new offline prose beyond the two guided phases, with the dependency guard (Task 2) ✓; data: blend in `teachingStyle`, pool key automatic and pinned (Task 5), `styleIdx` kept and `styleBlend` appended (Task 6) ✓ — **changed from the spec, listed under Deviations**; shared lib with by-reference single source (Task 1; the app's local `STYLE_IDS` is pinned equal in Task 6) ✓; both paths move together: live clause (Task 5), offline (Task 2), the other readers — Ministry roles (Task 4), `LessonPrepPanel` / `generatorRequests` / `lessonPrep` / generators / revision (Tasks 3, 6) ✓; UI: multi-select with sequence line, replace-not-disable (Task 6) ✓ — **changed**; tests listed in the spec incl. `generatorScreens.test.ts` pins (Task 6) and `whatsNew` (Task 7) ✓; rollout: «ما الجديد», no version bump (Task 7, Global Constraints) ✓; measuring: not buildable as specified — deferred (Deviation 5); open items: 45-minute fit is held by the time-share test (Task 2) and still needs a teacher's judgement; Arabic review recorded in Task 8; saved-plan style storage and `cqv/batch.ts` / `chatArtifacts.ts` / `scripts/pregenerate.ts` read `teachingStyle` only as a pass-through string (they compile unchanged against the widened type; typecheck in Task 3 confirms).

**Placeholder scan.** No TBD/TODO. Two steps depend on a name I did not open (Task 3 step 1: the `aiService` method name; Task 2 step 5: how the teacher-voice test lists styles) — each says what to match to and where to look.

**Type consistency.** `TeachingStyleValue`, `LessonBlendId`, `LessonStyleId`, `BLEND_SEQUENCE`, `chipsOf`, `firstStyleOf`, `teachingStyleOf`, `toggleChip`, `choiceValue`, `choiceChips`, `tapChip`, `StyleChoice` are spelled identically in every task that uses them; `blend` / `styleBlend` is the state name and route param in both screens.
