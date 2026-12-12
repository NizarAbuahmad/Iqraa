# «اقترح طريقة تدريس» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher picks a session goal and length and gets 2–3 evidence-based teaching methods for their lesson, each with steps, a source and a button that opens the existing lesson-plan / activity / worksheet generator already set to that method.

**Architecture:** One pure service (`services/teachingMethods.ts`) holds a fixed library of six methods and a deterministic selection rule — no model call, no network. A new screen reads the lesson from the route (`lessonId`, as every generator does), calls the service, and renders cards. Each card's button builds route params for a generator that already exists, so there is no new generator format and no API change.

**Tech Stack:** TypeScript, Expo / React Native (`artifacts/mobile`), `node --test` for the service, expo-router.

**Spec:** `docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md`

## Global Constraints

- Work in `artifacts/mobile`; branch `claude/practical-volta-iivlxz`. Never push to `main`.
- **No `sed -i` / `perl -pi` on source.** Use the Edit tool (files hold Arabic and `${...}`).
- Files loaded by `node --test` use **explicit `.ts` extensions** in relative imports and import nothing from `react-native` or `expo-*` at module scope.
- New tests live in `services/__tests__/*.test.ts` (the only mobile test glob).
- Brand: Arabic **«إقرأ»**, Latin **Iqrra** (two r's); never "Iqraa"/"Iqra" in copy.
- Arabic copy is read by hand before the PR; quiz/exam-style answer keys are not involved here.
- Colour comes from `CONCEPTS` / `useColors()`, never a literal in the screen and never `palette`. Text on a coloured fill is `textOn(fill)`; coloured text on a card is `readableOn(color, colors.card)`.
- Icons come from the scale (`ICON`, `ICON_DISPLAY`); no emoji as chrome.
- Every commit message ends with these two lines (blank line before them):
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01VikuhcHWSiU1ykDw3N1Rg2`
  Use `git commit -F - <<'EOF' … EOF`. `git add` named paths only, never `-A` or `.`.
- Copy says only what a source supports: «توصي به دراسة …», never "proved".
- Run from `artifacts/mobile` unless a step says otherwise: tests `pnpm test`; one file `node --test services/__tests__/teachingMethods.test.ts`; typecheck `pnpm run typecheck` at the repo root.

## Deviation from the spec (read first)

The spec says the screen shows the existing `LessonCard` with the grade/subject pickers. That card wraps `TopicSelector`, whose state (`useWideScope`, semester, book) is the heart of the 900-line generator screens. This tool only needs the lesson **to quote one outcome and to forward it**, and every entry point (Tools tab, chat "+", lesson bar) already passes `lessonId`/`topic`. So the screen **takes the lesson from the route** and, with none, still recommends methods (without the «لماذا تناسب هذا الدرس» line). Task 6 updates the spec to say so. A picker can be added later without touching the service.

## File Structure

| File | Responsibility |
| --- | --- |
| `services/teachingMethods.ts` (new) | The library, `suggestMethods`, `whyLine`, `openTarget`. Pure. |
| `services/__tests__/teachingMethods.test.ts` (new) | Pins the library, the selection rule, copy coverage, route targets |
| `services/i18n.ts` | Copy for six methods, the screen, the tool card, «ما الجديد» (ar + en) |
| `constants/icons.ts` | `teaching-methods` concept |
| `services/toolCatalog.ts` | A `BEFORE_CLASS` entry |
| `services/__tests__/toolCatalog.test.ts` | `OFFERED_TOOLS` gains the id |
| `services/whatsNew.ts` | Entry naming `toolId` |
| `app/ai-tools/teaching-methods.tsx` (new) | The screen |
| `app/_layout.tsx` | `Stack.Screen` for the route |

---

### Task 1: Verify the six sources (a gate, no code)

Nothing ships on a citation recalled from memory. This task replaces the spec's "candidate (unverified)" table with checked facts, and **cuts any method whose source cannot be confirmed**.

**Files:**
- Modify: `docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md` (the "Sources" table)

**Interfaces:**
- Produces: for each surviving method, a `cite` string (author, year, title or venue — exactly as found) and the date checked, used verbatim in Task 2's `source` fields.

- [ ] **Step 1: Look each source up**

For each row of the spec's Sources table run `WebSearch` (standard mode) and open the primary page (publisher, journal or the author's own page) with the `web-fetch` agent. Confirm: author(s), year, title, and that the source says what the method card will say. Candidate queries:
  - `Rosenshine "Principles of Instruction" American Educator 2012`
  - `Dunlosky 2013 "Improving Students' Learning With Effective Learning Techniques" Psychological Science in the Public Interest`
  - `Sweller Cooper 1985 "The use of worked examples as a substitute for problem solving in learning algebra"`
  - `Lyman 1981 think-pair-share "The responsive classroom discussion"`
  - `Aronson 1978 "The Jigsaw Classroom"`
  - `Kirschner Sweller Clark 2006 "Why minimal guidance during instruction does not work"`

- [ ] **Step 2: Record what was found**

Edit the spec's Sources table: replace the "Candidate source (unverified)" column with `Source (verified 2026-12-04)` holding the exact author/year/title found, and the URL of the page it was read on. For any row not confirmed, delete the method from the spec's six-method table too and note it under "Known limits". If fewer than five methods survive, **stop and tell the owner** — the selection rule needs at least five to cover all 12 goal × length combinations; Task 2's test would fail.

- [ ] **Step 3: Check the claims, not only the citations**

For each surviving method write one sentence (in the commit message body) of what its source supports. The method card steps in Task 2 must stay within it. Example: Dunlosky et al. rated practice testing and distributed practice "high utility"; they did not study jigsaw.

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md
git commit -F - <<'EOF'
docs: verify the sources for the teaching-methods library

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcHWSiU1ykDw3N1Rg2
EOF
```

---

### Task 2: The library, the selection rule and the copy

**Files:**
- Create: `artifacts/mobile/services/teachingMethods.ts`
- Create: `artifacts/mobile/services/__tests__/teachingMethods.test.ts`
- Modify: `artifacts/mobile/services/i18n.ts` (ar block after `toolParentMsgDesc` at ~line 888; en block after its `toolParentMsgDesc` at ~line 4832)

**Interfaces:**
- Produces (Tasks 4–5 rely on these exact names):
  - `METHOD_GOALS = ['newConcept','practice','review','apply'] as const`, type `MethodGoal`
  - `SESSION_MINUTES = [15, 25, 45] as const`
  - `LESSON_STYLE_IDS = ['direct','inquiry','collaborative'] as const`
  - `TEACHING_METHODS: readonly TeachingMethod[]`
  - `suggestMethods(goal: MethodGoal, minutes: number): TeachingMethod[]`
  - `whyLine(lessonId: string | undefined, lang: 'ar' | 'en'): string | null`
  - `openTarget(method: TeachingMethod, base: Record<string, string>): { pathname: string; params: Record<string, string> }`
  - `interface TeachingMethod { id: string; nameKey; stepsKey; whenNotKey: TranslationKey; fit: Record<MethodGoal, 0|1|2|3>; minMinutes: number; source: { cite: string; verifiedOn: string }; opens: MethodOpens }`

- [ ] **Step 1: Write the failing test**

Create `services/__tests__/teachingMethods.test.ts`:

```ts
// Pins the teaching-methods advisor: every method carries a checked source, the selection rule returns 2–3
// methods for every goal × length, a short session never gets a long method, and each "build" button points
// at a generator option that exists (docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LESSON_STYLE_IDS, METHOD_GOALS, SESSION_MINUTES, TEACHING_METHODS, openTarget, suggestMethods, whyLine,
} from '../teachingMethods.ts';
import { ACTIVITY_TYPE_IDS } from '../../constants/activityType.ts';
import { KB_LESSONS } from '../knowledgeBase.ts';
import { getT, type Lang } from '../i18n.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LANGS: Lang[] = ['ar', 'en'];

test('every method has a source and the date it was checked', () => {
  for (const m of TEACHING_METHODS) {
    assert.ok(m.source.cite.trim().length > 10, `${m.id}: cite`);
    assert.match(m.source.verifiedOn, /^\d{4}-\d{2}-\d{2}$/, `${m.id}: verifiedOn`);
  }
});

test('ids are unique and fits are 0-3', () => {
  assert.equal(new Set(TEACHING_METHODS.map(m => m.id)).size, TEACHING_METHODS.length);
  for (const m of TEACHING_METHODS) {
    for (const g of METHOD_GOALS) assert.ok([0, 1, 2, 3].includes(m.fit[g]), `${m.id}.${g}`);
  }
});

test('every goal × length returns two or three methods', () => {
  for (const g of METHOD_GOALS) {
    for (const minutes of SESSION_MINUTES) {
      const n = suggestMethods(g, minutes).length;
      assert.ok(n >= 2 && n <= 3, `${g} @ ${minutes} min returned ${n}`);
    }
  }
});

test('a method never appears in a session shorter than it needs', () => {
  for (const g of METHOD_GOALS) {
    for (const minutes of SESSION_MINUTES) {
      for (const m of suggestMethods(g, minutes)) assert.ok(m.minMinutes <= minutes, `${m.id} in ${minutes}`);
    }
  }
  const inFifteen = METHOD_GOALS.flatMap(g => suggestMethods(g, 15).map(m => m.id));
  assert.ok(!inFifteen.includes('jigsaw') && !inFifteen.includes('guided-inquiry'));
});

test('the same input always gives the same list, best fit first', () => {
  for (const g of METHOD_GOALS) {
    const a = suggestMethods(g, 45).map(m => m.id);
    assert.deepEqual(a, suggestMethods(g, 45).map(m => m.id));
    const fits = suggestMethods(g, 45).map(m => m.fit[g]);
    assert.deepEqual(fits, [...fits].sort((x, y) => y - x));
  }
});

test('LESSON_STYLE_IDS is the lesson-plan screen\'s own list, in its order', () => {
  const src = readFileSync(join(root, 'app', 'ai-tools', 'lesson-plan.tsx'), 'utf8');
  const m = /const STYLE_IDS = \[([^\]]+)\] as const/.exec(src);
  assert.ok(m, 'STYLE_IDS not found in lesson-plan.tsx');
  const ids = m[1]!.split(',').map(s => s.trim().replace(/['"]/g, ''));
  assert.deepEqual(ids, [...LESSON_STYLE_IDS]);
});

test('every "build" button names a real generator option, by index into the real list', () => {
  for (const m of TEACHING_METHODS) {
    const t = openTarget(m, { lessonId: 'L1', topic: 'x' });
    assert.equal(t.params.lessonId, 'L1');
    assert.equal(t.params.topic, 'x');
    if (m.opens.tool === 'lesson-plan') {
      assert.equal(t.pathname, '/ai-tools/lesson-plan');
      assert.equal(LESSON_STYLE_IDS[Number(t.params.styleIdx)], m.opens.style);
    } else if (m.opens.tool === 'activity') {
      assert.equal(t.pathname, '/ai-tools/activity');
      assert.equal(ACTIVITY_TYPE_IDS[Number(t.params.activityTypeIdx)], m.opens.activityType);
    } else {
      assert.equal(t.pathname, '/ai-tools/worksheet');
    }
  }
});

test('openTarget keeps the carried params and never mutates them', () => {
  const base = { lessonId: 'L1' };
  openTarget(TEACHING_METHODS[0]!, base);
  assert.deepEqual(base, { lessonId: 'L1' });
});

test('whyLine quotes the lesson\'s own outcome, or its key concept, and never invents one', () => {
  assert.equal(whyLine(undefined, 'ar'), null);
  assert.equal(whyLine('no-such-lesson', 'ar'), null);
  const withObjectives = KB_LESSONS.find(l => (l.objectivesAr ?? l.objectives ?? []).some(o => o.trim()));
  assert.ok(withObjectives, 'no lesson with objectives in the KB');
  const line = whyLine(withObjectives!.id, 'ar');
  assert.ok(line && (withObjectives!.objectivesAr ?? withObjectives!.objectives).some(o => o.trim() === line));
  const conceptOnly = KB_LESSONS.find(
    l => !(l.objectivesAr ?? l.objectives ?? []).some(o => o.trim()) && l.keyConceptsAr.some(c => c.trim()),
  );
  if (conceptOnly) assert.ok(conceptOnly.keyConceptsAr.some(c => c.trim() === whyLine(conceptOnly.id, 'ar')));
});

test('every method\'s copy exists in Arabic and English', () => {
  for (const lang of LANGS) {
    const t = getT(lang);
    for (const m of TEACHING_METHODS) {
      for (const key of [m.nameKey, m.stepsKey, m.whenNotKey]) {
        const text = t(key);
        assert.ok(text && text !== key, `${lang}: ${key} missing`);
      }
    }
  }
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `node --test services/__tests__/teachingMethods.test.ts`
Expected: FAIL — `Cannot find module '../teachingMethods.ts'`.

- [ ] **Step 3: Write the service**

Create `services/teachingMethods.ts`. Replace each `cite` with the exact wording verified in Task 1 and `verifiedOn` with the date it was checked:

```ts
/**
 * The teaching-methods advisor: a fixed library of methods and a deterministic rule that picks 2-3 of them for
 * a session goal and length (docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md).
 *
 * No model is called. A model invents plausible references; a fixed entry cannot. Each entry's `source` was
 * looked up and its date recorded (`verifiedOn`); an entry whose source cannot be confirmed does not belong here.
 *
 * Pure — no react-native import — so bare `node --test` can load it.
 */
import { ACTIVITY_TYPE_IDS, type ActivityTypeId } from '../constants/activityType.ts';
import { getLessonById } from './knowledgeBase.ts';
import type { TranslationKey } from './i18n.ts';

export const METHOD_GOALS = ['newConcept', 'practice', 'review', 'apply'] as const;
export type MethodGoal = typeof METHOD_GOALS[number];

export const SESSION_MINUTES = [15, 25, 45] as const;

/** The lesson-plan screen's own `STYLE_IDS`, in its order (a test reads the screen and compares). */
export const LESSON_STYLE_IDS = ['direct', 'inquiry', 'collaborative'] as const;
export type LessonStyleId = typeof LESSON_STYLE_IDS[number];

export type MethodOpens =
  | { tool: 'lesson-plan'; style: LessonStyleId }
  | { tool: 'activity'; activityType: ActivityTypeId }
  | { tool: 'worksheet' };

export interface TeachingMethod {
  id: string;
  nameKey: TranslationKey;
  stepsKey: TranslationKey;
  whenNotKey: TranslationKey;
  /** How well the method serves each goal, 0 (not at all) to 3 (what it is for). Our judgement, written down. */
  fit: Record<MethodGoal, 0 | 1 | 2 | 3>;
  /** The shortest session that holds it. */
  minMinutes: number;
  source: { cite: string; verifiedOn: string };
  opens: MethodOpens;
}

/** The order is the tie-break: same fit, earlier wins. Append, never reorder. */
export const TEACHING_METHODS: readonly TeachingMethod[] = [
  {
    id: 'direct-instruction',
    nameKey: 'tmDirectName', stepsKey: 'tmDirectSteps', whenNotKey: 'tmDirectWhenNot',
    fit: { newConcept: 3, practice: 1, review: 1, apply: 0 },
    minMinutes: 20,
    source: { cite: 'Rosenshine, B. (2012). Principles of Instruction. American Educator, 36(1).', verifiedOn: '2026-12-04' },
    opens: { tool: 'lesson-plan', style: 'direct' },
  },
  {
    id: 'worked-example',
    nameKey: 'tmWorkedName', stepsKey: 'tmWorkedSteps', whenNotKey: 'tmWorkedWhenNot',
    fit: { newConcept: 2, practice: 3, review: 1, apply: 1 },
    minMinutes: 15,
    source: { cite: 'Sweller, J. & Cooper, G. (1985). The use of worked examples as a substitute for problem solving in learning algebra. Cognition and Instruction, 2(1).', verifiedOn: '2026-12-04' },
    opens: { tool: 'worksheet' },
  },
  {
    id: 'retrieval-practice',
    nameKey: 'tmRetrievalName', stepsKey: 'tmRetrievalSteps', whenNotKey: 'tmRetrievalWhenNot',
    fit: { newConcept: 0, practice: 2, review: 3, apply: 1 },
    minMinutes: 10,
    source: { cite: 'Dunlosky, J. et al. (2013). Improving students\' learning with effective learning techniques. Psychological Science in the Public Interest, 14(1).', verifiedOn: '2026-12-04' },
    opens: { tool: 'worksheet' },
  },
  {
    id: 'think-pair-share',
    nameKey: 'tmTpsName', stepsKey: 'tmTpsSteps', whenNotKey: 'tmTpsWhenNot',
    fit: { newConcept: 1, practice: 1, review: 2, apply: 2 },
    minMinutes: 10,
    source: { cite: 'Lyman, F. (1981). The responsive classroom discussion. In A. S. Anderson (Ed.), Mainstreaming Digest.', verifiedOn: '2026-12-04' },
    opens: { tool: 'activity', activityType: 'discussion' },
  },
  {
    id: 'jigsaw',
    nameKey: 'tmJigsawName', stepsKey: 'tmJigsawSteps', whenNotKey: 'tmJigsawWhenNot',
    fit: { newConcept: 2, practice: 1, review: 1, apply: 3 },
    minMinutes: 35,
    source: { cite: 'Aronson, E. et al. (1978). The Jigsaw Classroom. Sage.', verifiedOn: '2026-12-04' },
    opens: { tool: 'activity', activityType: 'group' },
  },
  {
    id: 'guided-inquiry',
    nameKey: 'tmInquiryName', stepsKey: 'tmInquirySteps', whenNotKey: 'tmInquiryWhenNot',
    fit: { newConcept: 2, practice: 0, review: 0, apply: 3 },
    minMinutes: 35,
    source: { cite: 'Kirschner, P., Sweller, J. & Clark, R. (2006). Why minimal guidance during instruction does not work. Educational Psychologist, 41(2).', verifiedOn: '2026-12-04' },
    opens: { tool: 'lesson-plan', style: 'inquiry' },
  },
];

/**
 * 2-3 methods for a goal and a session length:
 * 1. drop methods the session cannot hold; 2. rank by fit for the goal, library order breaking ties (so the
 * same input always gives the same list); 3. keep those with fit >= 2, up to three; if that leaves fewer than
 * two, top up with fit-1 methods until there are two.
 */
export function suggestMethods(goal: MethodGoal, minutes: number): TeachingMethod[] {
  const ranked = TEACHING_METHODS
    .filter(m => m.minMinutes <= minutes)
    .map((m, order) => ({ m, order }))
    .sort((a, b) => b.m.fit[goal] - a.m.fit[goal] || a.order - b.order)
    .map(x => x.m);
  const strong = ranked.filter(m => m.fit[goal] >= 2).slice(0, 3);
  if (strong.length >= 2) return strong;
  const weak = ranked.filter(m => m.fit[goal] === 1);
  return [...strong, ...weak].slice(0, 2);
}

/**
 * One line of the lesson's own text to say why a method suits it: the first non-empty official outcome, else
 * the first key concept. Null with no lesson, an unknown lesson, or a lesson with neither — never a made-up line.
 */
export function whyLine(lessonId: string | undefined, lang: 'ar' | 'en'): string | null {
  if (!lessonId) return null;
  const lesson = getLessonById(lessonId);
  if (!lesson) return null;
  const objectives = (lang === 'ar' ? (lesson.objectivesAr?.length ? lesson.objectivesAr : lesson.objectives) : lesson.objectives) ?? [];
  const concepts = (lang === 'ar' ? lesson.keyConceptsAr : lesson.keyConceptsEn) ?? [];
  const first = [...objectives, ...concepts].map(s => s.trim()).find(Boolean);
  return first ?? null;
}

/**
 * The route and params that open the generator already set to this method. The lesson travels as the params
 * the caller already holds (`toolParamsFor`: `lessonId`, `topic`, picker indices); only the method's own
 * choice is added, as the INDEX into the real option list the receiving screen reads.
 */
export function openTarget(
  method: TeachingMethod,
  base: Record<string, string>,
): { pathname: string; params: Record<string, string> } {
  const o = method.opens;
  if (o.tool === 'lesson-plan') {
    return { pathname: '/ai-tools/lesson-plan', params: { ...base, styleIdx: String(LESSON_STYLE_IDS.indexOf(o.style)) } };
  }
  if (o.tool === 'activity') {
    return { pathname: '/ai-tools/activity', params: { ...base, activityTypeIdx: String(ACTIVITY_TYPE_IDS.indexOf(o.activityType)) } };
  }
  return { pathname: '/ai-tools/worksheet', params: { ...base } };
}
```

- [ ] **Step 4: Add the copy (Arabic and English)**

With the Edit tool, insert after the ar line `toolParentMsgDesc: 'صِغ رسالة واضحة لأولياء الأمور عن تقدّم الطالب أو الحصة.',` (add a trailing newline and these keys, same indentation):

```ts
    tmDirectName: 'التعليم المباشر المنظَّم',
    tmDirectSteps: 'راجع ما سبق في دقائق\nاعرض المفهوم الجديد بخطوات صغيرة\nحُلّ مثالاً معهم وهم يشاركون\nدعهم يتدرّبون وحدهم وأنت تتابع',
    tmDirectWhenNot: 'لا تناسب حصة الاكتشاف أو العمل الجماعي الطويل.',
    tmWorkedName: 'المثال المحلول ثم التدرّج',
    tmWorkedSteps: 'اعرض مسألة محلولة كاملة مع تفسير كل خطوة\nقدّم مسألة نصف محلولة ليُكملها الطالب\nاترك المسألة التالية له بالكامل',
    tmWorkedWhenNot: 'أقل فائدة لطالب أتقن المهارة أصلاً.',
    tmRetrievalName: 'ممارسة الاسترجاع',
    tmRetrievalSteps: 'اطلب منهم كتابة كل ما يتذكرونه دون النظر في الكتاب\nصحّح معهم وأضف ما نقص\nأعد السؤال نفسه بعد أيام',
    tmRetrievalWhenNot: 'لا تناسب مفهوماً جديداً لم يُشرح بعد.',
    tmTpsName: 'فكّر ثم ناقش ثم شارك',
    tmTpsSteps: 'اطرح سؤالاً يحتمل أكثر من جواب\nيفكّر كل طالب وحده دقيقة\nيناقش زميله\nتُعرض خلاصة الأزواج أمام الصف',
    tmTpsWhenNot: 'لا تناسب سؤالاً له جواب واحد مباشر.',
    tmJigsawName: 'طريقة الجيغسو',
    tmJigsawSteps: 'قسّم الدرس إلى أجزاء بعدد أعضاء المجموعة\nيتقن كل طالب جزءه مع من يحمل الجزء نفسه\nيعود ليشرحه لمجموعته\nاختبرهم بورقة فردية قصيرة',
    tmJigsawWhenNot: 'تحتاج حصة طويلة وأجزاء متقاربة في الصعوبة.',
    tmInquiryName: 'الاستقصاء الموجَّه',
    tmInquirySteps: 'اطرح سؤالاً أو حالة دون إعطاء القاعدة\nيجمع الطلبة أمثلة ويكتبون تخمينهم\nاضغط على التخمينات بالأسئلة\nسمِّ القاعدة بعد أن يستقر الصف على صياغتها',
    tmInquiryWhenNot: 'تحتاج حصة طويلة، ويجب أن يبقى توجيه المعلم حاضراً.',
```

and after the en line `toolParentMsgDesc: 'Draft a clear note to parents about progress or the lesson.',`:

```ts
    tmDirectName: 'Structured direct instruction',
    tmDirectSteps: 'Review what came before, briefly\nPresent the new idea in small steps\nSolve an example together, with them taking part\nLet them practise alone while you circulate',
    tmDirectWhenNot: 'Not for a discovery lesson or a long group task.',
    tmWorkedName: 'Worked example, then fading',
    tmWorkedSteps: 'Show a fully solved problem and explain each step\nGive a half-solved problem for the student to finish\nLeave the next problem entirely to them',
    tmWorkedWhenNot: 'Less useful for a student who already has the skill.',
    tmRetrievalName: 'Retrieval practice',
    tmRetrievalSteps: 'Ask them to write all they remember without looking at the book\nCheck it together and add what is missing\nAsk the same question again a few days later',
    tmRetrievalWhenNot: 'Not for a new idea that has not been taught yet.',
    tmTpsName: 'Think, pair, share',
    tmTpsSteps: 'Ask a question with more than one possible answer\nEach student thinks alone for a minute\nThey talk it over with a partner\nPairs report back to the class',
    tmTpsWhenNot: 'Not for a question with one direct answer.',
    tmJigsawName: 'Jigsaw',
    tmJigsawSteps: 'Split the lesson into as many parts as there are group members\nEach student masters one part with those holding the same part\nThey return and teach it to their group\nCheck with a short individual paper',
    tmJigsawWhenNot: 'Needs a long session and parts of similar difficulty.',
    tmInquiryName: 'Guided inquiry',
    tmInquirySteps: 'Pose a question or a case without giving the rule\nStudents collect examples and write a conjecture\nPress on the conjectures with questions\nName the rule once the class settles on a wording',
    tmInquiryWhenNot: 'Needs a long session, and the teacher\'s guidance must stay present.',
```

(The screen and tool-card strings are added in Tasks 4–5 next to their users.)

- [ ] **Step 5: Run the test to see it pass**

Run: `node --test services/__tests__/teachingMethods.test.ts`
Expected: all tests PASS. If `every method's copy exists` fails with `missing`, `getT` returns the key for an absent one: fix the copy, not the test. If `suggestMethods` fails a combination, the fit table, not the rule, is wrong: re-check Task 1 may have removed a method.

- [ ] **Step 6: Typecheck**

Run (repo root): `pnpm run typecheck`
Expected: no errors (the `TranslationKey` fields prove each key exists in the English table).

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/services/teachingMethods.ts artifacts/mobile/services/__tests__/teachingMethods.test.ts artifacts/mobile/services/i18n.ts
git commit -F - <<'EOF'
feat(mobile): teaching-methods library and selection rule

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcHWSiU1ykDw3N1Rg2
EOF
```

---

### Task 3: Read the Arabic copy

**Files:**
- Modify (only if the review finds something): `artifacts/mobile/services/i18n.ts`

- [ ] **Step 1: Review the Arabic**

Invoke the `anthropic-skills:arabic-copy-reviewer` skill on the six `tm*Name/Steps/WhenNot` Arabic strings. Check: a teacher reads it as an instruction to herself («اعرض…» is fine here — these are steps for the teacher, not the lesson-plan «دور المُعلم» column); the quoted source claims are not overstated; no «اقرأ» as the product name.

- [ ] **Step 2: Apply any fixes with the Edit tool, rerun**

Run: `node --test services/__tests__/teachingMethods.test.ts` → PASS.

- [ ] **Step 3: Commit only if something changed**

```bash
git add artifacts/mobile/services/i18n.ts
git commit -F - <<'EOF'
fix(mobile): polish teaching-method Arabic copy

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcHWSiU1ykDw3N1Rg2
EOF
```

---

### Task 4: The tool card, the concept and «ما الجديد»

**Files:**
- Modify: `artifacts/mobile/constants/icons.ts` (`CONCEPTS`, after `'lesson-flow'`)
- Modify: `artifacts/mobile/services/toolCatalog.ts` (`BEFORE_CLASS_ALL`, after the `lesson-plan` entry)
- Modify: `artifacts/mobile/services/__tests__/toolCatalog.test.ts` (`OFFERED_TOOLS`)
- Modify: `artifacts/mobile/services/whatsNew.ts` (top of `WHATS_NEW`)
- Modify: `artifacts/mobile/services/i18n.ts` (tool card + «ما الجديد» keys, ar and en)
- Modify: `artifacts/mobile/app/_layout.tsx` (a `Stack.Screen`)

**Interfaces:**
- Consumes: `ConceptId` is `keyof typeof CONCEPTS`; `look(concept)` in `toolCatalog.ts`.
- Produces: tool id `'teaching-methods'`, route `'/ai-tools/teaching-methods'`, concept id `'teaching-methods'` (Task 5 passes it to `ToolHeader`).

- [ ] **Step 1: Update the catalog test first (it fails)**

In `toolCatalog.test.ts` change `OFFERED_TOOLS`'s first line to:

```ts
  'slides', 'lesson-plan', 'teaching-methods',                              // before
```

Run: `node --test services/__tests__/toolCatalog.test.ts`
Expected: FAIL (the id is not in the catalog).

- [ ] **Step 2: Add the concept**

In `constants/icons.ts`, after the `'lesson-flow'` line:

```ts
  /** «اقترح طريقة تدريس»: a method suggested for a lesson. */
  'teaching-methods': { icon: 'bulb-outline', color: '#6B21A8' },
```

`iconSystem.test.ts` requires the colour to carry white text at 4.5:1, to sit CIEDE2000 ≥ 8 from every other Tools-tab colour on the light and the dark card, and not to be amber. Run it in Step 6; if the distance check fails, try these in order until it passes: `'#0C4A6E'`, `'#831843'`, `'#134E4A'`.

- [ ] **Step 3: Add the catalog entry**

Read `toolCatalog.ts` lines 69–133 and insert, directly after the `id: 'lesson-plan'` object inside `BEFORE_CLASS_ALL`:

```ts
  {
    id: 'teaching-methods',
    titleKey: 'toolTeachingMethodsTitle',
    descKey: 'toolTeachingMethodsDesc',
    ...look('teaching-methods'),
    route: '/ai-tools/teaching-methods',
  },
```

- [ ] **Step 4: Add the strings**

With the Edit tool: after the ar `whatsNewAcademyBody` line (~3385) and after the en one (~7228) add the «ما الجديد» keys, and after each language's `tmInquiryWhenNot` add the tool-card keys.

Arabic:

```ts
    toolTeachingMethodsTitle: 'اقترح طريقة تدريس',
    toolTeachingMethodsDesc: 'اختر هدف الحصة ومدتها، فتقترح عليك إقرأ طرقاً مثبتة بحثياً لدرسك.',
    whatsNewTeachingMethodsTitle: 'اقترح طريقة تدريس',
    whatsNewTeachingMethodsBody: 'اختر هدف الحصة ومدتها فتعرض لك إقرأ طريقتين أو ثلاثاً مع الخطوات والمصدر، وزرّ يبني الحصة بالطريقة التي اخترتها.',
```

English:

```ts
    toolTeachingMethodsTitle: 'Suggest a teaching method',
    toolTeachingMethodsDesc: 'Pick the session goal and length, and Iqrra suggests research-backed methods for your lesson.',
    whatsNewTeachingMethodsTitle: 'Suggest a teaching method',
    whatsNewTeachingMethodsBody: 'Pick the session goal and length and Iqrra shows two or three methods with the steps and the source, plus a button that builds the lesson with the one you choose.',
```

- [ ] **Step 5: The «ما الجديد» entry**

In `whatsNew.ts`, add at the top of `WHATS_NEW` (newest first), dated the day it merges (if the merge slips past 2026-12-04 change the date, never the `id`):

```ts
  {
    id: 'teaching-methods',
    date: '2026-12-04',
    roles: ['teacher'],
    titleKey: 'whatsNewTeachingMethodsTitle',
    bodyKey: 'whatsNewTeachingMethodsBody',
    route: '/ai-tools/teaching-methods',
    toolId: 'teaching-methods',
  },
```

- [ ] **Step 6: Register the route**

In `app/_layout.tsx`, after the `ai-tools/activity` line (~251):

```tsx
      <Stack.Screen name="ai-tools/teaching-methods" options={{ headerShown: false }} />
```

- [ ] **Step 7: Run the guards**

Run: `node --test services/__tests__/toolCatalog.test.ts services/__tests__/whatsNew.test.ts services/__tests__/iconSystem.test.ts services/__tests__/glyphs.test.ts services/__tests__/tourTargets.test.ts`
Expected: PASS. Also run `grep -rn "'parent-msg'" services app constants --include=*.ts --include=*.tsx` — any file listing every tool id that is not in the output above (a registry like `homeAiTools.ts`) needs the new id too; add it and rerun `pnpm test`.

- [ ] **Step 8: Commit**

```bash
git add artifacts/mobile/constants/icons.ts artifacts/mobile/services/toolCatalog.ts artifacts/mobile/services/__tests__/toolCatalog.test.ts artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/i18n.ts artifacts/mobile/app/_layout.tsx
git commit -F - <<'EOF'
feat(mobile): teaching-methods tool card, concept and what's-new entry

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcHWSiU1ykDw3N1Rg2
EOF
```

---

### Task 5: The screen

**Files:**
- Create: `artifacts/mobile/app/ai-tools/teaching-methods.tsx`
- Create: `artifacts/mobile/services/__tests__/teachingMethodsScreen.test.ts`
- Modify: `artifacts/mobile/services/i18n.ts` (screen strings, ar and en, after `tmInquiryWhenNot`)

**Interfaces:**
- Consumes: Task 2's `METHOD_GOALS`, `SESSION_MINUTES`, `suggestMethods`, `whyLine`, `openTarget`; `SegmentedControl({ label, options, index, onChange, accent })`; `ToolHeader({ topPad, isRTL, title, subtitle, concept, sourceBadge })`; `Button({ label, onPress, fill })`; `useSurface()`.

- [ ] **Step 1: Write the failing guard test**

Create `services/__tests__/teachingMethodsScreen.test.ts` — a source-reading guard like `generatorScreens.test.ts` (the runner cannot load a React Native screen):

```ts
// Pins the shape of the teaching-methods screen: it takes colour from the theme, builds its buttons from the
// service (never a hand-typed route), is teacher-only, and every string it shows exists in both languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isNonTeacherRoute } from '../routeGating.ts';
import { getT, type Lang } from '../i18n.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(root, 'app', 'ai-tools', 'teaching-methods.tsx'), 'utf8');

test('a student or parent is bounced from the screen', () => {
  assert.equal(isNonTeacherRoute('/ai-tools/teaching-methods'), true);
});

test('colour comes from the theme, never the global palette or a literal', () => {
  assert.doesNotMatch(src, /from '@\/constants\/colors'/);
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/);
});

test('buttons are built by the service, not by a hand-typed route', () => {
  assert.match(src, /openTarget\(/);
  assert.doesNotMatch(src, /\/ai-tools\/(lesson-plan|activity|worksheet)/);
});

test('every tm* string the screen uses exists in Arabic and English', () => {
  const keys = [...new Set([...src.matchAll(/t\('(tm[A-Za-z]+)'\)/g)].map(m => m[1]!))];
  assert.ok(keys.length >= 10, `only ${keys.length} tm keys found`);
  for (const lang of ['ar', 'en'] as Lang[]) {
    const t = getT(lang);
    for (const k of keys) assert.ok(t(k as never) && t(k as never) !== k, `${lang}: ${k}`);
  }
});

test('the radio groups and the button keep a 44-point target', () => {
  assert.match(src, /SegmentedControl/);
  assert.match(src, /minHeight: 44/);
});
```

Run: `node --test services/__tests__/teachingMethodsScreen.test.ts`
Expected: FAIL (`ENOENT` — the screen does not exist).

- [ ] **Step 2: Add the screen strings**

With the Edit tool, after the ar and en `tmInquiryWhenNot` lines:

Arabic:

```ts
    tmSubtitle: 'طرق تدريس مثبتة بحثياً تناسب درسك',
    tmGoalLabel: 'هدف الحصة',
    tmGoalNew: 'مفهوم جديد',
    tmGoalPractice: 'تدريب وإتقان',
    tmGoalReview: 'مراجعة واسترجاع',
    tmGoalApply: 'تطبيق وحل مشكلة',
    tmMinutesLabel: 'مدة الحصة',
    tmSuggest: 'اقترح',
    tmWhy: 'لماذا تناسب هذا الدرس',
    tmWhenNot: 'متى لا تناسب',
    tmSource: 'المصدر',
    tmBuild: 'ابنِ الحصة بهذه الطريقة',
    tmNoLesson: 'لم تختر درساً بعد، فهذه اقتراحات عامة. افتح الأداة من درسك لتظهر لك صلتها به.',
    tmCaveat: 'الاقتراح يعتمد على هدف الحصة ومدتها فقط، ولا يعرف صفّك.',
    tmResultsTitle: 'الطرق المقترحة',
```

English:

```ts
    tmSubtitle: 'Research-backed teaching methods for your lesson',
    tmGoalLabel: 'Session goal',
    tmGoalNew: 'New concept',
    tmGoalPractice: 'Practice and mastery',
    tmGoalReview: 'Review and recall',
    tmGoalApply: 'Apply and solve problems',
    tmMinutesLabel: 'Session length',
    tmSuggest: 'Suggest',
    tmWhy: 'Why it suits this lesson',
    tmWhenNot: 'When it does not fit',
    tmSource: 'Source',
    tmBuild: 'Build the lesson with this method',
    tmNoLesson: 'No lesson picked yet, so these are general suggestions. Open the tool from your lesson to see how they connect to it.',
    tmCaveat: 'The suggestion uses only the session goal and length; it does not know your class.',
    tmResultsTitle: 'Suggested methods',
```

`toolTeachingMethodsTitle` (Task 4) is the screen title. The `min` key already exists.

- [ ] **Step 3: Write the screen**

Create `app/ai-tools/teaching-methods.tsx`:

```tsx
/**
 * «اقترح طريقة تدريس» — pick a session goal and length, get 2-3 methods from a fixed, sourced library
 * (`services/teachingMethods.ts`), each with a button that opens a generator already set to that method.
 * Nothing here calls a model; the lesson arrives as `lessonId`/`topic` route params like every generator's.
 * Design: docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md.
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { SPACE, TYPE } from '@/constants/theme';
import { conceptOf } from '@/constants/icons';
import { ToolHeader } from '@/components/ui/ToolHeader';
import { Button } from '@/components/ui/Button';
import { useSurface } from '@/components/ui/Surface';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { readableOn } from '@/services/readableColor';
import { trackEvent } from '@/services/analytics';
import {
  METHOD_GOALS, SESSION_MINUTES, openTarget, suggestMethods, whyLine,
  type MethodGoal, type TeachingMethod,
} from '@/services/teachingMethods';

const GOAL_KEY = {
  newConcept: 'tmGoalNew',
  practice: 'tmGoalPractice',
  review: 'tmGoalReview',
  apply: 'tmGoalApply',
} as const satisfies Record<MethodGoal, string>;

export default function TeachingMethodsScreen() {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const topPad = insets.top + (insets.top === 0 ? 16 : 0);
  const surface = useSurface();
  const params = useLocalSearchParams<{ lessonId?: string; topic?: string; gradeIdx?: string; subjectIdx?: string }>();

  const accent = conceptOf('teaching-methods').color;
  const ink = readableOn(accent, colors.card);
  const align = isRTL ? 'right' : 'left';

  const [goalIdx, setGoalIdx] = useState(0);
  const [minutesIdx, setMinutesIdx] = useState(SESSION_MINUTES.length - 1);
  const [shown, setShown] = useState<TeachingMethod[] | null>(null);

  const goalLabels = METHOD_GOALS.map(g => t(GOAL_KEY[g]));
  const minuteLabels = SESSION_MINUTES.map(m => `${m} ${t('min')}`);

  // Only what the caller carried: a lesson is a KB id, never re-derived from a title.
  const base: Record<string, string> = {};
  for (const k of ['lessonId', 'topic', 'gradeIdx', 'subjectIdx'] as const) {
    const v = params[k];
    if (typeof v === 'string' && v) base[k] = v;
  }
  const why = whyLine(base.lessonId, lang === 'en' ? 'en' : 'ar');

  const suggest = () => {
    const goal = METHOD_GOALS[goalIdx]!;
    const minutes = SESSION_MINUTES[minutesIdx]!;
    setShown(suggestMethods(goal, minutes));
    trackEvent('teaching_methods_suggested', { goal, minutes, hasLesson: !!base.lessonId });
  };

  const build = (method: TeachingMethod) => {
    trackEvent('teaching_method_built', { method: method.id, opens: method.opens.tool });
    const target = openTarget(method, base);
    router.push({ pathname: target.pathname as any, params: target.params });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 60, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        <ToolHeader
          topPad={topPad}
          isRTL={isRTL}
          title={t('toolTeachingMethodsTitle')}
          subtitle={t('tmSubtitle')}
          concept="teaching-methods"
          sourceBadge={false}
        />

        <View style={styles.body}>
          {base.topic ? (
            <View style={[surface, styles.card]}>
              <Text style={[styles.lessonTitle, { color: colors.foreground, textAlign: align }]} numberOfLines={2}>
                {base.topic}
              </Text>
            </View>
          ) : (
            <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('tmNoLesson')}</Text>
          )}

          <SegmentedControl label={t('tmGoalLabel')} options={goalLabels} index={goalIdx} onChange={setGoalIdx} accent={accent} />
          <SegmentedControl label={t('tmMinutesLabel')} options={minuteLabels} index={minutesIdx} onChange={setMinutesIdx} accent={accent} />

          <Button label={t('tmSuggest')} onPress={suggest} fill={accent} fullWidth />

          {shown ? (
            <View style={styles.results}>
              <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign: align }]}>{t('tmResultsTitle')}</Text>
              {shown.map(method => (
                <View key={method.id} style={[surface, styles.card]}>
                  <Text style={[styles.methodName, { color: ink, textAlign: align }]}>{t(method.nameKey)}</Text>
                  <Text style={[styles.steps, { color: colors.foreground, textAlign: align }]}>{t(method.stepsKey)}</Text>

                  {why ? (
                    <View style={styles.block}>
                      <Text style={[styles.blockLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('tmWhy')}</Text>
                      <Text style={[styles.blockText, { color: colors.foreground, textAlign: align }]}>{why}</Text>
                    </View>
                  ) : null}

                  <View style={styles.block}>
                    <Text style={[styles.blockLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('tmWhenNot')}</Text>
                    <Text style={[styles.blockText, { color: colors.foreground, textAlign: align }]}>{t(method.whenNotKey)}</Text>
                  </View>

                  <View style={styles.block}>
                    <Text style={[styles.blockLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('tmSource')}</Text>
                    {/* Citations are Latin text inside Arabic copy: keep their own direction. */}
                    <Text style={[styles.cite, { color: colors.mutedForeground }]}>{method.source.cite}</Text>
                  </View>

                  <Button label={t('tmBuild')} onPress={() => build(method)} fill={accent} fullWidth />
                </View>
              ))}
              <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('tmCaveat')}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 20, gap: SPACE.lg },
  card: { padding: SPACE.lg, gap: SPACE.md, minHeight: 44 },
  results: { gap: SPACE.lg },
  lessonTitle: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  sectionTitle: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  methodName: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  steps: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 26 },
  block: { gap: SPACE.xxs },
  blockLabel: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption },
  blockText: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body },
  cite: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: 'left', writingDirection: 'ltr' },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
});
```

If the typechecker rejects a token (`TYPE.body`, `SPACE.xxs`, `isRTL` on the language context, an `analytics` event name type), open `constants/theme.ts`, `context/LanguageContext.tsx` or `services/analytics.ts` and use the name that exists there — the shape above follows `parent-message.tsx` and `LessonCard.tsx`, which use these same tokens.

- [ ] **Step 4: Run the guard and the typecheck**

Run: `node --test services/__tests__/teachingMethodsScreen.test.ts`
Expected: PASS (all five).
Run (repo root): `pnpm run typecheck`
Expected: no errors.

- [ ] **Step 5: Run the screen**

Run (repo root): `pnpm run dev:mobile:web`, open the app signed in as a teacher, Tools tab → «اقترح طريقة تدريس». With Playwright (`e2e/` setup, not the desktop Browser pane): check phone width and desktop width, light and dark, Arabic (RTL) and English. Confirm: the default is «مفهوم جديد» and 45; «اقترح» shows 3 cards; switching to 15 min removes the jigsaw and inquiry cards; each source line is left-to-right and readable; the button on the «الجيغسو» card opens the activity screen with the «جماعي» type selected; on «التعليم المباشر» it opens the lesson plan with «التعليم المباشر» selected; opened from a lesson, a «لماذا تناسب هذا الدرس» line quotes that lesson's outcome. Say in the PR which of these you actually saw.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/app/ai-tools/teaching-methods.tsx artifacts/mobile/services/__tests__/teachingMethodsScreen.test.ts artifacts/mobile/services/i18n.ts
git commit -F - <<'EOF'
feat(mobile): teaching-methods screen

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcHWSiU1ykDw3N1Rg2
EOF
```

---

### Task 6: Full checks, spec and log, PR

**Files:**
- Modify: `docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md` (screen description, status line)
- Modify: `docs/status-log.md` (a write-up at the TOP)

- [ ] **Step 1: Run what CI runs**

```bash
pnpm run typecheck
cd artifacts/mobile && pnpm test
cd ../api-server && pnpm build && pnpm test
```

Expected: all pass. (The api-server and the curriculum/verifier suites are untouched by this change; run them anyway, as the repo requires before a PR.) A failure unrelated to this change: show it red on `main` too before calling it unrelated.

- [ ] **Step 2: Update the spec**

In the spec's «What the teacher sees» replace the three-control table's «Lesson» row with: "Lesson — not a picker: it arrives as `lessonId`/`topic` route params from the Tools tab, the chat menu or the lesson bar (the screen shows the title, or a note that these are general suggestions when none was carried)". Set the status line to "Built on `claude/practical-volta-iivlxz`."

- [ ] **Step 3: Write the log entry**

Add at the top of `docs/status-log.md`, in the log's existing heading style, an entry «اقترح طريقة تدريس — teaching-methods advisor»: what was built; what was verified (the tests above, the browser pass of Task 5 Step 5, exactly which parts); what was not (no teacher has used it; the fit scores are judgement, not measured; which sources were confirmed and which method, if any, was cut); known limits (goal and length only, no class model; lesson not pickable inside the screen; out-of-classroom forms not covered).

- [ ] **Step 4: Commit and push**

```bash
git add docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md docs/status-log.md
git commit -F - <<'EOF'
docs: teaching-methods advisor write-up and spec update

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcHWSiU1ykDw3N1Rg2
EOF
git push -u origin claude/practical-volta-iivlxz
```

- [ ] **Step 5: Update the PR**

PR #1587 is already open as a draft. Edit its title to `feat(mobile): «اقترح طريقة تدريس» — teaching-methods advisor` and its body (Summary; what was verified and what was not; the «ما الجديد» entry added; "mobile only, no schema, no API"; the deviation from the spec). Keep it a draft until the owner has used the screen. End the body with the two attribution lines.

Do **not** merge. After merge the web bundle deploys and the app publishes to `preview`; the `production` channel stays the owner's manual step.

## Self-review

- **Spec coverage:** library + selection rule → Task 2; sources verified → Task 1; build buttons → Task 2 (`openTarget`) and Task 5; tool card, concept, «ما الجديد» + `toolId` → Task 4; tests → Tasks 2, 4, 5; arabic review → Task 3; shipping/PR → Task 6. The spec's «LessonCard» is a recorded deviation, not a gap.
- **Placeholders:** none. The `cite` strings are the six verified in Task 1, which the engineer must substitute; Task 1 blocks Task 2.
- **Types:** `suggestMethods(goal, minutes)`, `whyLine(lessonId, lang)`, `openTarget(method, base)` and the `tm*` keys are spelled the same in Tasks 2, 4 and 5.
