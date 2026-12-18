# The 14 px type floor, foundation PR: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the app's caption token to 14 px, replace the 11 px `micro` step with a 12 px `dense` step, and add two tests that stop the floor eroding (a ratchet on literal sizes under 14, and a line-height ratio check).

**Architecture:** `constants/theme.ts` is the one scale. Three source changes follow from it: the `TYPE.micro` → `TYPE.dense` rename (19 files), ten `lineHeight` raises (in 8 files) where the new sizes would sit too tight, and the scale test learning that 11 and 13 are legacy sizes. A new `typeFloor.test.ts` pins the result. Migration of the 759 remaining literals is NOT in this plan: it is area-by-area PRs afterwards (spec, "Migration PRs").

**Tech Stack:** TypeScript, `node --test` (no React Native transform: explicit `.ts` import extensions), Expo / React Native Web, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-06-type-floor-design.md`

## Global Constraints

- The floor is 14 px for text people read; `TYPE.dense` = 12 is the only smaller step, for badges, chart axes, counters and table cells.
- Font sizes are whole numbers (`typeScale.test.ts`); headings are Readex Pro; no half steps.
- Line-height ratio: ≥ 1.35 below 24 px, ≥ 1.25 from 24 to 47 px, ≥ 1.2 from 48 px up.
- No `sed -i` / `perl -pi` on source (CLAUDE.md): use the Edit tool, even for the rename. Check `git diff --numstat` for `-` (binary) lines before committing.
- `git add` named paths only, never `-A` or `.`. End commit messages with the two attribution lines in the session's system reminder (`Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: …`).
- No «ما الجديد» entry and no `app.json` `version` bump (JS and styling only, no native surface).
- Foundation PR touches: `constants/theme.ts`, 19 files for the rename, 8 files for the ten line heights, 2 edited test files (`planeGrid`, `designScale`), 1 new test file (`typeFloor`), the status log, and this plan and the spec. Nothing in `artifacts/api-server` or `lib/`, so a merge deploys the web bundle only.

---

### Task 1: Tokens, the `micro` → `dense` rename, and the scale test

**Files:**
- Modify: `artifacts/mobile/constants/theme.ts:13-24`
- Modify (rename `TYPE.micro` → `TYPE.dense`, every occurrence): `app/admin/users.tsx`, `app/admin/dashboard.tsx`, `app/play/lesson/[lessonId].tsx`, `app/(tabs)/school.tsx`, `components/AnswerReviewCard.tsx`, `components/admin/DailyActivityChart.tsx`, `components/studentReport/StudentReportSections.tsx`, `components/ui/LessonLibraryPicks.tsx`, `components/ui/SourceCredit.tsx`, `components/ui/FigureView.tsx`, `components/math/MathFormulaSheet.tsx`, `components/math/PlaneGrid.tsx`, `components/math/MathSketchpad.tsx`, `components/classroom/SolutionBlock.tsx`, `components/generator/LessonCard.tsx`, `components/generator/PaperPreview.tsx`, `components/publicGames/JordanMap.tsx`, `components/classes/MathPracticeSheet.tsx`, `components/classes/SkillsTab.tsx` (all under `artifacts/mobile/`)
- Test: `artifacts/mobile/services/__tests__/planeGrid.test.ts:17`
- Test: `artifacts/mobile/services/__tests__/designScale.test.ts:17,32`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `TYPE.dense` (12) and `TYPE.caption` (14) in `constants/theme.ts`; no `TYPE.micro`. Task 2's test imports `TYPE` from `'../../constants/theme.ts'` and relies on exactly these names.

All paths below are relative to `artifacts/mobile/` unless they start with `docs/`. Run commands from `artifacts/mobile/`.

- [ ] **Step 1: Take the "before" screenshots (nothing edited yet)**

The repo's screens harness stubs the API and needs no database. The earlier palette-PR shots live in the scratchpad; if they are gone, rebuild now, before any edit, so "before" is this commit.

```bash
ls /tmp/claude-0/s/863651709402/scratchpad/shots/light-phone-today.png 2>&1 | head -1
```
If that file exists, run `mkdir -p /tmp/claude-0/s/863651709402/scratchpad/shots-before && cp /tmp/claude-0/s/863651709402/scratchpad/shots/*.png /tmp/claude-0/s/863651709402/scratchpad/shots-before/` and go on. (Those were shot from the palette-adoption build; Today, Tools, Classes and the quiz generator are unchanged by the commits since.) If it does not exist:

```bash
cd artifacts/mobile && EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web
cd ../../e2e && (node serve.mjs > /dev/null 2>&1 &) ; sleep 2
ONLY=today,tools,classes,quiz-tool OUT=/tmp/claude-0/s/863651709402/scratchpad/shots-before node screens.mjs
```
Expected: 16 PNGs in `shots-before/` (`light|dark` × `phone|desktop` × four screens).

- [ ] **Step 2: Write the failing test edits (tests first)**

In `services/__tests__/planeGrid.test.ts`, line 17, change the pinned name:

```ts
  assert.match(src, /t\.value !== 0 && t\.px - 3 >= TYPE\.dense/);
```

In `services/__tests__/designScale.test.ts`, line 32, name 11 and 13 as legacy sizes (they are no longer steps, but 626 literals still use them and the new floor ratchet in Task 2 is what retires them):

```ts
// 11 and 13 left TYPE in the 14 px floor change (docs/superpowers/specs/2026-12-06-type-floor-design.md).
// ~626 literals still use them; typeFloor.test.ts ratchets those down, so they must not also count as
// "off the scale" here, or this ceiling would jump overnight.
const LEGACY_SIZES = [11, 13];
const typeSteps = new Set<number>([...Object.values(TYPE), ...LEGACY_SIZES]);
```

and lower the ceiling on line 17 (with 12 now a step the count falls from 324 to 191):

```ts
const CEILING = { fontSize: 191, borderRadius: 336, spacing: 1369, shadowColor: 8 };
```

- [ ] **Step 3: Run the two tests to verify they fail**

Run: `node --test services/__tests__/planeGrid.test.ts services/__tests__/designScale.test.ts 2>&1 | grep -E "^# (pass|fail)|^not ok"`
Expected: `planeGrid` FAILS (source still says `TYPE.micro`). `designScale` may pass or fail depending on whether `TYPE` has changed yet; at this point `TYPE` is unchanged, so the font-size test PASSES with ceiling 191 only if the count is ≤ 191, and it is 324 − 0, so it FAILS ("324 font sizes are off TYPE … ceiling 191").

- [ ] **Step 4: Change the tokens**

In `constants/theme.ts`, replace the comment on line 13 and the `TYPE` object (lines 13-24):

```ts
/**
 * Font sizes. Nothing people read is under 14: `caption` is 14. `dense` (12) is the one
 * smaller step, for badges, chart axes, counters and table cells, and nothing else.
 * Body is Almarai 15, captions 14, Readex labels 14.
 * (docs/superpowers/specs/2026-12-06-type-floor-design.md)
 */
export const TYPE = {
  dense: 12,
  caption: 14,
  label: 14,
  body: 15,
  bodyLg: 17,
  title: 20,
  headline: 24,
  display: 28,
  hero: 32,
} as const;
```

- [ ] **Step 5: Rename `TYPE.micro` in every file, with the Edit tool**

For each of the 19 files listed under **Files** (the list above has 19 paths: 4 under `app/`, 15 under `components/`), use the Edit tool with `replace_all: true`, `old_string: TYPE.micro`, `new_string: TYPE.dense`. (Not `sed`: CLAUDE.md forbids it on source.) Then check nothing is left and nothing else moved:

```bash
grep -rn "TYPE\.micro\|\.micro\b" --include=*.ts --include=*.tsx app components constants services hooks context | grep -v node_modules
git diff --numstat | awk '$1=="-"'
git diff --numstat | awk '{a+=$1;d+=$2} END{print "added",a,"deleted",d}'
```
Expected: the first prints nothing; the second prints nothing (no binary lines); the third prints `added` and `deleted` equal, and the whole diff so far is the 19 renamed files plus `theme.ts` and the two tests.

- [ ] **Step 6: Run the two tests to verify they pass, then typecheck**

Run: `node --test services/__tests__/planeGrid.test.ts services/__tests__/designScale.test.ts services/__tests__/typeScale.test.ts 2>&1 | grep -E "^# (pass|fail)|^not ok"`
Expected: `# fail 0`.

Run: `cd ../.. && pnpm run typecheck; echo exit=$?`
Expected: `exit=0` (a leftover `TYPE.micro` would be a TS error here).

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/constants/theme.ts artifacts/mobile/services/__tests__/planeGrid.test.ts artifacts/mobile/services/__tests__/designScale.test.ts \
  artifacts/mobile/app/admin/users.tsx artifacts/mobile/app/admin/dashboard.tsx "artifacts/mobile/app/play/lesson/[lessonId].tsx" "artifacts/mobile/app/(tabs)/school.tsx" \
  artifacts/mobile/components/AnswerReviewCard.tsx artifacts/mobile/components/admin/DailyActivityChart.tsx artifacts/mobile/components/studentReport/StudentReportSections.tsx \
  artifacts/mobile/components/ui/LessonLibraryPicks.tsx artifacts/mobile/components/ui/SourceCredit.tsx artifacts/mobile/components/ui/FigureView.tsx \
  artifacts/mobile/components/math/MathFormulaSheet.tsx artifacts/mobile/components/math/PlaneGrid.tsx artifacts/mobile/components/math/MathSketchpad.tsx \
  artifacts/mobile/components/classroom/SolutionBlock.tsx artifacts/mobile/components/generator/LessonCard.tsx artifacts/mobile/components/generator/PaperPreview.tsx \
  artifacts/mobile/components/publicGames/JordanMap.tsx artifacts/mobile/components/classes/MathPracticeSheet.tsx artifacts/mobile/components/classes/SkillsTab.tsx
git diff --cached --stat | tail -1
git commit -m "Type scale: caption 14, micro becomes dense 12

TYPE.caption 13 -> 14; TYPE.micro (11) -> TYPE.dense (12), 19 files renamed.
designScale names 11 and 13 as legacy sizes and its ceiling falls 324 -> 191.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcW6UxcP5hVoJaYBMS"
```

---

### Task 2: The floor ratchet, the line-height ratio test and the ten line-height fixes

**Files:**
- Create: `artifacts/mobile/services/__tests__/typeFloor.test.ts`
- Modify (line heights), all under `artifacts/mobile/`: `app/(tabs)/school.tsx:591`, `app/admin/insights.tsx:92`, `app/admin/users.tsx:244` and `:289`, `components/ExamStatusChip.tsx:35`, `components/admin/DailyActivityChart.tsx:118`, `components/generator/DockedAction.tsx:144-145`, `components/lab/LabVectorAddition.tsx:167`, `components/ui/MessageBubble.tsx:194`

**Interfaces:**
- Consumes: `TYPE` from `constants/theme.ts` with `dense: 12` and `caption: 14` and no `micro` (Task 1).
- Produces: `services/__tests__/typeFloor.test.ts` with `UNDER_14_CEILING = 759`, which every migration PR lowers.

Run commands from `artifacts/mobile/`.

- [ ] **Step 1: Write the failing test**

Create `services/__tests__/typeFloor.test.ts`:

```ts
// The 14 px type floor (docs/superpowers/specs/2026-12-06-type-floor-design.md).
// Three guards: the scale itself, a ratchet on literal sizes under 14, and a line-height ratio
// so a size raised to 14 does not sit under an 18 px line (Arabic diacritics clip first).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TYPE } from '../../constants/theme.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function* tsx(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== 'dev') yield* tsx(p);
    } else if (name.endsWith('.tsx')) yield p;
  }
}

const FILES = ['app', 'components']
  .flatMap(d => [...tsx(join(root, d))])
  .map(f => ({ path: relative(root, f), src: readFileSync(f, 'utf8') }));

/**
 * Literal `fontSize` values under 14 in app/ and components/. This only falls: each migration PR
 * (Today and tabs, generators, Classes and exams, the rest) moves its area's literals to
 * TYPE.caption or TYPE.dense and lowers this number in the same PR.
 */
const UNDER_14_CEILING = 759;

test('TYPE: caption is 14, dense is 12, nothing is smaller and there is no micro', () => {
  assert.equal(TYPE.caption, 14);
  assert.equal(TYPE.dense, 12);
  assert.ok(!('micro' in TYPE), 'TYPE.micro was replaced by TYPE.dense');
  assert.ok(Math.min(...Object.values(TYPE)) >= 12, 'a TYPE step under 12');
});

test('literal font sizes under 14 do not grow', () => {
  let n = 0;
  const perFile: [string, number][] = [];
  for (const { path, src } of FILES) {
    let c = 0;
    for (const m of src.matchAll(/fontSize: ?(\d+)\b/g)) if (Number(m[1]) < 14) c++;
    if (c) perFile.push([path, c]);
    n += c;
  }
  perFile.sort((a, b) => b[1] - a[1]);
  assert.ok(
    n <= UNDER_14_CEILING,
    `${n} literal font sizes are under 14 (ceiling ${UNDER_14_CEILING}). Use TYPE.caption (14) for text people read, ` +
      `TYPE.dense (12) for badges, axes, counters and table cells. Most: ${perFile.slice(0, 5).map(([f, c]) => `${f} ${c}`).join(', ')}`,
  );
});

/** Minimum lineHeight / fontSize. Reading text needs room for Arabic marks; headings and numerals sit tighter. */
const minRatio = (size: number): number => (size >= 48 ? 1.2 : size >= 24 ? 1.25 : 1.35);

test('a style with a font size and a line height keeps the line height readable', () => {
  const sizes = TYPE as Record<string, number>;
  const bad: string[] = [];
  for (const { path, src } of FILES) {
    // The innermost { … } is one style: it holds one text's fontSize and lineHeight, even over several lines.
    for (const obj of src.matchAll(/\{[^{}]*\}/g)) {
      const size = obj[0].match(/fontSize: ?(?:(\d+)\b|TYPE\.(\w+))/);
      const line = obj[0].match(/lineHeight: ?(\d+)\b/);
      if (!size || !line) continue;
      const px = size[1] ? Number(size[1]) : sizes[size[2]!];
      if (!px) continue;
      if (Number(line[1]) / px < minRatio(px)) {
        const at = src.slice(0, obj.index).split('\n').length;
        bad.push(`${path}:${at} fontSize ${px} lineHeight ${line[1]} (needs ≥ ${Math.ceil(px * minRatio(px))})`);
      }
    }
  }
  assert.deepEqual(bad, []);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test services/__tests__/typeFloor.test.ts 2>&1 | grep -E "^# (pass|fail)|^not ok|lineHeight"`
Expected: `# pass 2`, `# fail 1`: the shape test and the ratchet pass; the line-height test FAILS listing exactly 10 sites: `app/(tabs)/school.tsx:591`, `app/admin/insights.tsx:92`, `app/admin/users.tsx:244`, `app/admin/users.tsx:289`, `components/ExamStatusChip.tsx:35`, `components/admin/DailyActivityChart.tsx:118`, `components/generator/DockedAction.tsx:144`, `components/generator/DockedAction.tsx:145`, `components/lab/LabVectorAddition.tsx:167`, `components/ui/MessageBubble.tsx:194`.
If the ratchet fails with a count above 759, `main` gained literals since this plan was written: re-measure (`UNDER_14_CEILING` should equal the count on the base commit before your edits) and set it to that number, never higher than the base's.

- [ ] **Step 3: Raise the ten line heights (Edit tool; read the container first)**

None of these containers has a fixed height (checked 2026-12-06: `dayTile` and the chip have padding only, the docked button has `minHeight: 50`, the 44 × 44 step button holds a 32 px line). Re-check each with a look at its style before editing. One edit each:

1. `app/(tabs)/school.tsx` line 591: `fontSize: TYPE.title, lineHeight: 26 }}>{parts?.day ?? ''}` → `fontSize: TYPE.title, lineHeight: 28 }}>{parts?.day ?? ''}`
2. `app/admin/insights.tsx` line 92: `fontSize: TYPE.caption, lineHeight: 18, textAlign: align }}>{text}</Text>` → `fontSize: TYPE.caption, lineHeight: 20, textAlign: align }}>{text}</Text>`
3. `app/admin/users.tsx` line 244, include the next line so the match is unique: old
   `fontSize: TYPE.caption, lineHeight: 18, textAlign: align }}>` + newline + `            {cohort === 'returning'` → same with `lineHeight: 20`.
4. `app/admin/users.tsx` line 289: old `<Text numberOfLines={1} style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 18, textAlign: align }}>` → same with `lineHeight: 20`.
5. `components/ExamStatusChip.tsx` line 35: `fontSize: TYPE.caption, lineHeight: 18 }}>{t(key)}` → `fontSize: TYPE.caption, lineHeight: 20 }}>{t(key)}`
6. `components/admin/DailyActivityChart.tsx` line 118: `fontSize: TYPE.dense, lineHeight: 16 }` → `fontSize: TYPE.dense, lineHeight: 17 }`
7. `components/generator/DockedAction.tsx` line 144: `fontSize: TYPE.bodyLg, lineHeight: 22,` → `fontSize: TYPE.bodyLg, lineHeight: 24,`
8. `components/generator/DockedAction.tsx` line 145: `fontSize: TYPE.label, lineHeight: 18,` → `fontSize: TYPE.label, lineHeight: 20,`
9. `components/lab/LabVectorAddition.tsx` line 167: `stepText: { fontSize: 24, lineHeight: 28 }` → `stepText: { fontSize: 24, lineHeight: 32 }`
10. `components/ui/MessageBubble.tsx` line 194: `senderLine: { fontSize: TYPE.caption, lineHeight: 18, marginBottom: 4,` → `senderLine: { fontSize: TYPE.caption, lineHeight: 20, marginBottom: 4,`

If an `old_string` is not unique in its file, extend it with the line above.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test services/__tests__/typeFloor.test.ts services/__tests__/designScale.test.ts services/__tests__/typeScale.test.ts 2>&1 | grep -E "^# (pass|fail)|^not ok"`
Expected: `# fail 0`.

Then check the edits are pure: `git diff --numstat | awk '$1=="-"'` prints nothing; `git diff -U0 | grep -E '^[-+][^-+]' | grep -c .` is 20 (ten lines removed, ten added, DockedAction's two lines counted separately).

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/__tests__/typeFloor.test.ts "artifacts/mobile/app/(tabs)/school.tsx" artifacts/mobile/app/admin/insights.tsx artifacts/mobile/app/admin/users.tsx \
  artifacts/mobile/components/ExamStatusChip.tsx artifacts/mobile/components/admin/DailyActivityChart.tsx artifacts/mobile/components/generator/DockedAction.tsx \
  artifacts/mobile/components/lab/LabVectorAddition.tsx artifacts/mobile/components/ui/MessageBubble.tsx
git diff --cached --stat | tail -1
git commit -m "Type floor: ratchet on sizes under 14 and a line-height ratio test

typeFloor.test.ts pins the scale (caption 14, dense 12), a ceiling of 759
literal sizes under 14 that only falls, and lineHeight/fontSize >= 1.35 below
24 px, 1.25 below 48, 1.2 above. Ten line heights raised to meet it.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcW6UxcP5hVoJaYBMS"
```

---

### Task 3: Verify, look, document, open the PR

**Files:**
- Modify: `docs/status-log.md` (new entry at the TOP, directly under the header)
- No other source changes expected; fix only what verification finds.

**Interfaces:**
- Consumes: Tasks 1-2 committed on the branch.
- Produces: a draft PR; the status-log entry «The type floor: caption 14, dense 12 (2026-12-06)».

Run commands from the repo root unless stated.

- [ ] **Step 1: Full typecheck and mobile suite**

```bash
pnpm run typecheck; echo "typecheck exit=$?"
cd artifacts/mobile && pnpm test > /tmp/claude-0/s/863651709402/scratchpad/mobile-test.log 2>&1; echo "mobile exit=$?"
grep -E "^# (tests|pass|fail|skipped)" /tmp/claude-0/s/863651709402/scratchpad/mobile-test.log; grep -E "^not ok" /tmp/claude-0/s/863651709402/scratchpad/mobile-test.log | head
```
Expected: both exit 0, `# fail 0`. (The suite prints nothing until it finishes, which takes minutes: that is not a hang.) If anything fails, find the root cause; a test that pins the old 13 or 11 is updated with the reason, never skipped.

- [ ] **Step 2: Build the web bundle and check its size**

```bash
cd artifacts/mobile && EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web > /tmp/claude-0/s/863651709402/scratchpad/build-web.log 2>&1; echo "build exit=$?"
node scripts/check-web-bundle-size.mjs 2>&1 | tail -1
```
Expected: `build exit=0`, then `check-web-bundle-size: ok`.

- [ ] **Step 3: Take the "after" screenshots and compare with the "before" set**

```bash
cd e2e && (node serve.mjs > /dev/null 2>&1 &) ; sleep 2
mkdir -p /tmp/claude-0/s/863651709402/scratchpad/shots-after
ONLY=today,tools,classes,quiz-tool OUT=/tmp/claude-0/s/863651709402/scratchpad/shots-after node screens.mjs
```
Open at least these pairs from `shots-before/` and `shots-after/` with the Read tool: `light-phone-today`, `dark-phone-today`, `light-phone-quiz-tool`, `dark-phone-classes`, `light-desktop-today`. Look for: a caption or chip that now wraps or clips, a tile whose text no longer fits, the Today «جاهزية الدرس» rows, the generator's summary line, a badge that grew past its pill. Note anything seen; a clip is fixed by letting the container grow (`minHeight`), never by shrinking the text. If a screen cannot be judged from the shots, say so in the PR.

- [ ] **Step 4: Write the status-log entry at the TOP of `docs/status-log.md`**

Insert directly under the header, above the newest entry, a section titled `## The type floor: caption 14, dense 12 (2026-12-06)` with: **What** (the tokens, the 19-file rename, the 10 line heights, the three guards), **Measured** (759 literals under 14 remain, ceiling 759; designScale off-scale ceiling 324 → 191), **Verified** (exact test counts from Step 1, build and bundle size from Step 2, which screens were looked at in Step 3 and what was seen), **Not verified** (any screen not looked at; native devices; Android font scale), and **What is next** (the four migration PRs, in the spec's order). State only what Steps 1-3 showed.

- [ ] **Step 5: Commit, push, open the draft PR**

```bash
git add docs/status-log.md
git commit -m "Status log: the type floor foundation

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcW6UxcP5hVoJaYBMS"
git push -u origin claude/friendly-archimedes-dlp04o
```
Then create a DRAFT PR against `main` (title `The type floor, foundation: caption 14, dense 12, ratchet tests`) whose body gives: what changed, the measured numbers, the verification from Steps 1-3 (honestly, including what was not seen), "no «ما الجديد» and no version bump: JS and styling only", and that the deploy touches the web bundle only. Subscribe to the PR. Do not merge without the user asking.
