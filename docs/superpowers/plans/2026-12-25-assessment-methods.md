# Assessment Methods («طرق التقويم») Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new teacher tool that turns one lesson objective plus one of five assessment methods into a single printable sheet (a task plus its scoring instrument), with PDF and Word export.

**Architecture:** A shared lib `lib/assessment-methods` holds one `METHODS` table, the sheet types and `validateSheet`. The offline generator (mobile) and the live prompt and route (API) both read that table, so the two paths cannot drift. The route validates and answers 502 on a bad reply; the app falls back to the offline sheet through `generateWithProvenance`. The request is always `contextSource: 'teacher'`, so nothing is pooled.

**Tech Stack:** TypeScript, pnpm workspace, Express (api-server), Expo / React Native + web (mobile), `node:test` with `--experimental-strip-types`, `docx` for Word.

**Spec:** `docs/superpowers/specs/2026-12-25-assessment-methods-design.md` (read its "Amendments after reading the code" section; it overrides the earlier text where they differ).

## Global Constraints

- Worktree `/home/user/wt-assess`, branch `claude/assessment-methods`. Never switch HEAD in `/home/user/Iqraa`. Never push; the controller asks the user first.
- No `sed -i` / `perl -pi` on source. Use Edit or Write. After each task check `git diff --cached --stat` shows no `Bin N -> M bytes` and `git diff --cached | grep -cP '\x00'` is 0.
- Stage named paths only (never `-A` or `.`). Commit messages end with:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY`
- Imports inside `lib/*/src` and in mobile tests carry the `.ts` extension.
- Banned wording (`i18nTerminology`): «طلاب» (use «طلبة»), bare «اقرأ» (use «اقرَأ» or avoid), "Iqraa"/"IQRA", "roster", "guardian", «رمز الصف», «منزلي», "please ". Tanwin goes on the letter before the alif (`ًا`, never `اً`). Never «تم التحقق» anywhere in this tool.
- Product name in copy: Iqrra / «إقرأ».
- Method ids are append-only: `observation`, `oral`, `performance`, `self-peer`, `exit-ticket`.
- Levels (instruments except checklist and answer key), in this order: «متقن»، «جيد»، «يحتاج تدريبًا»، «لم يبدأ بعد». The checklist uses «ظهر / لم يظهر».
- Request is always sent with `contextSource: 'teacher'` and `grounding` fields from `groundingRequestFields`; subject name is the lesson's own.
- Run these before finishing: root `pnpm run typecheck`; `cd artifacts/api-server && pnpm build && pnpm test`; `cd artifacts/mobile && pnpm test` (prints nothing for ~9 minutes; that is not a hang); `pnpm --filter @workspace/assessment-methods run test`.

Test commands used below (from the worktree root):

- lib: `pnpm --filter @workspace/assessment-methods run test`
- api single file: `cd artifacts/api-server && OPENAI_API_KEY=dummy node --experimental-strip-types --test src/lib/__tests__/<file>.test.ts`
- mobile single file: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<file>.test.ts`

## File Structure

| Path | Responsibility |
| --- | --- |
| `lib/assessment-methods/` (new) | `METHODS` table, `AssessmentSheet` types, `AssessmentMethodRequest`, `validateSheet`, `parseAssessmentRequest` |
| `artifacts/api-server/src/lib/assessmentMethodPrompt.ts` (new) | `assessmentMethodPromptAr/En(body)` built from the table |
| `artifacts/api-server/src/lib/generationShape.ts`, `generationKey.ts`, `artifactReportLabel.ts`, `routes/generate.ts` | new kind `assessment-method`, validation, key, route |
| `artifacts/mobile/services/ai/assessmentOffline.ts` (new) | pure offline generator `buildOfflineAssessmentSheet` |
| `artifacts/mobile/services/ai/{AIService,RemoteAIService,generators,aiProvenance}.ts` | `generateAssessmentMethod` wiring and provenance kind |
| `artifacts/mobile/services/{assessmentExport,assessmentDocx,assessmentSheetView}.ts` (new) | text/HTML export, Word table, preview rows |
| `artifacts/mobile/app/ai-tools/assessment-methods.tsx` (new) | the screen |
| catalog files | `constants/icons.ts`, `services/toolCatalog.ts`, `services/whatsNew.ts`, `services/appHelp.ts`, `services/locales/{ar,en}.ts`, `app/_layout.tsx` |
| `docs/status-log.md`, `STATUS.md` | write-up |

---

### Task 1: Shared lib `lib/assessment-methods` and its registration

**Files:**
- Create: `lib/assessment-methods/package.json`, `lib/assessment-methods/tsconfig.json`, `lib/assessment-methods/src/index.ts`, `lib/assessment-methods/src/__tests__/index.test.ts`, `lib/assessment-methods/src/__tests__/terminology.test.ts`
- Modify: root `tsconfig.json` (references), `artifacts/mobile/package.json`, `artifacts/api-server/package.json`, `.github/workflows/ci.yml` (~line 125-135), `pnpm-lock.yaml` (regenerated)

**Interfaces:**
- Produces (exact names later tasks import from `@workspace/assessment-methods`):
  `ASSESSMENT_METHOD_IDS`, `AssessmentMethodId`, `InstrumentKind`, `LEVELS`, `CHECK_LABELS`, `CountRange`, `MethodRow`, `METHODS`, `methodRow(id: string): MethodRow | undefined`, `usesLevels(kind: InstrumentKind): boolean`, `SheetItem`, `SheetCriterion`, `AssessmentSheet`, `AssessmentMethodRequest`, `validateSheet(sheet: unknown): string[]` (empty array = valid), `parseAssessmentRequest(raw: unknown): { ok: true; value: AssessmentMethodRequest } | { ok: false; error: string }`.

- [ ] **Step 1: Full install, then create package files**

Run `pnpm install` in `/home/user/wt-assess` (a full install; a filtered one leaves `lib/curriculum` without `@types/node`), then `pnpm exec tsc --build` at the root so later typechecks are not noisy.

`lib/assessment-methods/package.json`:
```json
{
  "name": "@workspace/assessment-methods",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "scripts": {
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "node --experimental-strip-types --test \"src/**/__tests__/**/*.test.ts\""
  },
  "devDependencies": { "@types/node": "catalog:" }
}
```
`lib/assessment-methods/tsconfig.json`:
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
    "types": ["node"]
  },
  "include": ["src/**/*.ts"]
}
```

- [ ] **Step 2: Register the lib**

Add `{ "path": "./lib/assessment-methods" }` to `references` in root `tsconfig.json`. Add `"@workspace/assessment-methods": "workspace:*"` to `dependencies` in `artifacts/mobile/package.json` and `artifacts/api-server/package.json` (next to `@workspace/exam-paper`). In `.github/workflows/ci.yml`, after the exam-paper step add:
```yaml
      - name: Test assessment-methods core
        run: pnpm --filter @workspace/assessment-methods run test
```
Run `pnpm install` again (not `--frozen-lockfile`) so `pnpm-lock.yaml` gains the importer block and the two link entries. Check `git diff pnpm-lock.yaml` touches only those.

- [ ] **Step 3: Write the failing tests**

`lib/assessment-methods/src/__tests__/index.test.ts`:
```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSESSMENT_METHOD_IDS, METHODS, LEVELS, methodRow, usesLevels, validateSheet, parseAssessmentRequest,
  type AssessmentSheet, type MethodRow,
} from '../index.ts';

/** A minimal valid sheet for a row, built at the row's lower counts. */
function sampleSheet(row: MethodRow): AssessmentSheet {
  const levelled = usesLevels(row.instrument);
  return {
    methodId: row.id,
    task: {
      title: 'عنوان',
      teacherNote: 'ملاحظة',
      items: Array.from({ length: row.items.min }, (_, i) => ({
        text: `بند ${i + 1}`,
        ...(row.itemsHaveAnswers ? { modelAnswer: `إجابة ${i + 1}` } : {}),
      })),
    },
    instrument: {
      kind: row.instrument,
      criteria: Array.from({ length: row.criteria.min }, (_, i) => ({
        text: `معيار ${i + 1}`,
        ...(levelled ? { levels: LEVELS.map((l) => `${l.ar} ${i + 1}`) } : {}),
      })),
      ...(row.needsReteach ? { reteach: 'أعيد تدريس هذا الجزء' } : {}),
    },
  };
}

describe('method table', () => {
  it('pins the ids in order (append only)', () => {
    assert.deepEqual([...ASSESSMENT_METHOD_IDS], ['observation', 'oral', 'performance', 'self-peer', 'exit-ticket']);
    assert.deepEqual(METHODS.map((m) => m.id), [...ASSESSMENT_METHOD_IDS]);
  });
  it('every row has every field, in both languages', () => {
    for (const m of METHODS) {
      for (const k of ['ar', 'en', 'descAr', 'descEn', 'taskHeadingAr', 'taskHeadingEn', 'instrumentHeadingAr', 'instrumentHeadingEn'] as const) {
        assert.ok(m[k].trim().length > 0, `${m.id}.${k} is empty`);
      }
      assert.ok(m.items.min >= 1 && m.items.max >= m.items.min, `${m.id} items range`);
      assert.ok(m.criteria.max >= m.criteria.min, `${m.id} criteria range`);
    }
  });
  it('four levels, in the agreed order', () => {
    assert.deepEqual(LEVELS.map((l) => l.ar), ['متقن', 'جيد', 'يحتاج تدريبًا', 'لم يبدأ بعد']);
  });
  it('exit ticket has no criteria and needs a reteach line; oral and exit ticket carry answers', () => {
    const exit = methodRow('exit-ticket')!;
    assert.equal(exit.criteria.max, 0);
    assert.equal(exit.needsReteach, true);
    assert.equal(methodRow('oral')!.itemsHaveAnswers, true);
    assert.equal(exit.itemsHaveAnswers, true);
    assert.equal(methodRow('observation')!.instrument, 'checklist');
  });
  it('methodRow is undefined for an unknown id', () => {
    assert.equal(methodRow('portfolio'), undefined);
  });
});

describe('validateSheet', () => {
  for (const row of METHODS) {
    it(`${row.id}: accepts a sheet at the lower counts and at the upper counts`, () => {
      assert.deepEqual(validateSheet(sampleSheet(row)), []);
      const big = sampleSheet(row);
      big.task.items = Array.from({ length: row.items.max }, (_, i) => ({ text: `بند ${i}`, ...(row.itemsHaveAnswers ? { modelAnswer: 'ج' } : {}) }));
      assert.deepEqual(validateSheet(big), []);
    });
    it(`${row.id}: rejects too few and too many items`, () => {
      const few = sampleSheet(row);
      few.task.items = few.task.items.slice(0, row.items.min - 1);
      assert.ok(validateSheet(few).length > 0);
      const many = sampleSheet(row);
      many.task.items = Array.from({ length: row.items.max + 1 }, (_, i) => ({ text: `بند ${i}`, ...(row.itemsHaveAnswers ? { modelAnswer: 'ج' } : {}) }));
      assert.ok(validateSheet(many).length > 0);
    });
    it(`${row.id}: rejects the wrong instrument kind`, () => {
      const s = sampleSheet(row);
      s.instrument.kind = row.instrument === 'rubric' ? 'checklist' : 'rubric';
      assert.ok(validateSheet(s).some((p) => /kind/.test(p)));
    });
  }
  it('rejects a levelled criterion that lacks one of the four descriptors', () => {
    const s = sampleSheet(methodRow('performance')!);
    s.instrument.criteria[0]!.levels = ['أ', 'ب', 'ج'];
    assert.ok(validateSheet(s).some((p) => /levels/.test(p)));
  });
  it('rejects a missing model answer on oral', () => {
    const s = sampleSheet(methodRow('oral')!);
    delete s.task.items[0]!.modelAnswer;
    assert.ok(validateSheet(s).some((p) => /modelAnswer/.test(p)));
  });
  it('rejects an exit ticket without a reteach line, and a checklist that carries levels', () => {
    const e = sampleSheet(methodRow('exit-ticket')!);
    delete e.instrument.reteach;
    assert.ok(validateSheet(e).some((p) => /reteach/.test(p)));
    const c = sampleSheet(methodRow('observation')!);
    c.instrument.criteria[0]!.levels = ['a', 'b', 'c', 'd'];
    assert.ok(validateSheet(c).some((p) => /levels/.test(p)));
  });
  it('rejects non-objects, unknown methods and empty text', () => {
    assert.ok(validateSheet(null).length > 0);
    assert.ok(validateSheet({ methodId: 'portfolio' }).length > 0);
    const s = sampleSheet(methodRow('observation')!);
    s.task.items[0]!.text = '  ';
    assert.ok(validateSheet(s).length > 0);
  });
});

describe('parseAssessmentRequest', () => {
  const ok = { methodId: 'oral', subject: 'الرياضيات', grade: 'الصف العاشر', topic: 'قانون الجيوب', objectives: ['يحلّ مثلثات'], language: 'arabic' };
  it('accepts a good request and trims objectives', () => {
    const r = parseAssessmentRequest({ ...ok, objectives: ['  يحلّ مثلثات  '] });
    assert.equal(r.ok, true);
    if (r.ok) assert.deepEqual(r.value.objectives, ['يحلّ مثلثات']);
  });
  it('rejects an unknown method, no objective, three objectives, an over-long one', () => {
    assert.equal(parseAssessmentRequest({ ...ok, methodId: 'portfolio' }).ok, false);
    assert.equal(parseAssessmentRequest({ ...ok, objectives: [] }).ok, false);
    assert.equal(parseAssessmentRequest({ ...ok, objectives: ['a', 'b', 'c'] }).ok, false);
    assert.equal(parseAssessmentRequest({ ...ok, objectives: ['x'.repeat(401)] }).ok, false);
    assert.equal(parseAssessmentRequest({ ...ok, topic: '' }).ok, false);
  });
  it('defaults language to arabic and forces contextSource teacher', () => {
    const r = parseAssessmentRequest({ ...ok, language: undefined, contextSource: 'curriculum' });
    assert.equal(r.ok, true);
    if (r.ok) { assert.equal(r.value.language, 'arabic'); assert.equal(r.value.contextSource, 'teacher'); }
  });
});
```
`lib/assessment-methods/src/__tests__/terminology.test.ts`:
```ts
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS, LEVELS, CHECK_LABELS } from '../index.ts';

// Mirrors the ban list in artifacts/mobile/services/__tests__/i18nTerminology.test.ts,
// which only scans the locale tables, not this lib.
const BANNED: { term: string; exact?: boolean }[] = [
  { term: 'طلاب' }, { term: 'اقرأ', exact: true }, { term: 'رمز الصف' }, { term: 'منزلي' },
  { term: 'تم التحقق' }, { term: 'Iqraa', exact: true }, { term: 'IQRA', exact: true },
  { term: 'roster' }, { term: 'guardian' }, { term: 'please ' }, { term: 'اً' },
];

it('the lib text avoids every banned term', () => {
  const text = JSON.stringify({ METHODS, LEVELS, CHECK_LABELS });
  for (const b of BANNED) {
    const hit = b.exact ? text.includes(b.term) : text.toLowerCase().includes(b.term.toLowerCase());
    assert.equal(hit, false, `banned term "${b.term}" appears in lib/assessment-methods`);
  }
});
```

- [ ] **Step 4: Run to verify they fail**

Run: `pnpm --filter @workspace/assessment-methods run test`
Expected: FAIL (cannot find `../index.ts`).

- [ ] **Step 5: Implement `lib/assessment-methods/src/index.ts`**

```ts
export const ASSESSMENT_METHOD_IDS = ['observation', 'oral', 'performance', 'self-peer', 'exit-ticket'] as const;
export type AssessmentMethodId = (typeof ASSESSMENT_METHOD_IDS)[number];

export type InstrumentKind = 'checklist' | 'rating-scale' | 'rubric' | 'criteria-grid' | 'answer-key';

/** Performance levels, best first. The checklist and the answer key do not use them. */
export const LEVELS = [
  { id: 'mastered', ar: 'متقن', en: 'Mastered' },
  { id: 'good', ar: 'جيد', en: 'Good' },
  { id: 'needs-practice', ar: 'يحتاج تدريبًا', en: 'Needs practice' },
  { id: 'not-started', ar: 'لم يبدأ بعد', en: 'Not started yet' },
] as const;

/** The checklist's two columns. */
export const CHECK_LABELS = { ar: ['ظهر', 'لم يظهر'], en: ['Observed', 'Not observed'] } as const;

export interface CountRange { min: number; max: number }

export interface MethodRow {
  id: AssessmentMethodId;
  ar: string; en: string;
  descAr: string; descEn: string;
  /** How many task items a sheet carries. */
  items: CountRange;
  /** Oral and exit-ticket items carry a model answer. */
  itemsHaveAnswers: boolean;
  instrument: InstrumentKind;
  /** Criteria in the instrument; {0,0} for the answer key. */
  criteria: CountRange;
  /** The exit ticket closes with a «ما الذي أعيد تدريسه؟» line. */
  needsReteach: boolean;
  taskHeadingAr: string; taskHeadingEn: string;
  instrumentHeadingAr: string; instrumentHeadingEn: string;
}

export const METHODS: readonly MethodRow[] = [
  {
    id: 'observation', ar: 'الملاحظة', en: 'Observation',
    descAr: 'ما الذي أراقبه أثناء الحصة، مع قائمة رصد', descEn: 'What to watch for in the lesson, with a checklist',
    items: { min: 3, max: 5 }, itemsHaveAnswers: false,
    instrument: 'checklist', criteria: { min: 5, max: 8 }, needsReteach: false,
    taskHeadingAr: 'ما الذي ألاحظه', taskHeadingEn: 'What I will watch for',
    instrumentHeadingAr: 'قائمة الرصد', instrumentHeadingEn: 'Observation checklist',
  },
  {
    id: 'oral', ar: 'التواصل الشفهي', en: 'Oral communication',
    descAr: 'أسئلة شفهية مع إجاباتها النموذجية وسلم تقدير', descEn: 'Probing questions with model answers and a rating scale',
    items: { min: 5, max: 8 }, itemsHaveAnswers: true,
    instrument: 'rating-scale', criteria: { min: 3, max: 5 }, needsReteach: false,
    taskHeadingAr: 'أسئلة شفهية', taskHeadingEn: 'Oral questions',
    instrumentHeadingAr: 'سلم التقدير', instrumentHeadingEn: 'Rating scale',
  },
  {
    id: 'performance', ar: 'المهمة الأدائية', en: 'Performance task',
    descAr: 'مهمة قصيرة تقيس المهارة، مع سلم تقدير لفظي', descEn: 'A short task for the skill, with an analytic rubric',
    items: { min: 3, max: 6 }, itemsHaveAnswers: false,
    instrument: 'rubric', criteria: { min: 4, max: 6 }, needsReteach: false,
    taskHeadingAr: 'المهمة الأدائية', taskHeadingEn: 'The task',
    instrumentHeadingAr: 'سلم التقدير اللفظي', instrumentHeadingEn: 'Analytic rubric',
  },
  {
    id: 'self-peer', ar: 'التقويم الذاتي وتقويم الأقران', en: 'Self and peer assessment',
    descAr: 'بطاقة تأمل للطلبة مع جدول معايير بسيط', descEn: 'A reflection card for students with a simple criteria grid',
    items: { min: 3, max: 5 }, itemsHaveAnswers: false,
    instrument: 'criteria-grid', criteria: { min: 4, max: 6 }, needsReteach: false,
    taskHeadingAr: 'بطاقة التأمل', taskHeadingEn: 'Reflection card',
    instrumentHeadingAr: 'جدول المعايير', instrumentHeadingEn: 'Criteria grid',
  },
  {
    id: 'exit-ticket', ar: 'بطاقة الخروج', en: 'Exit ticket',
    descAr: 'سؤالان أو ثلاثة في نهاية الحصة، مع المفتاح وما يُعاد تدريسه', descEn: 'Two or three closing questions with a key and what to reteach',
    items: { min: 2, max: 3 }, itemsHaveAnswers: true,
    instrument: 'answer-key', criteria: { min: 0, max: 0 }, needsReteach: true,
    taskHeadingAr: 'بطاقة الخروج', taskHeadingEn: 'Exit ticket',
    instrumentHeadingAr: 'المفتاح وما أعيد تدريسه', instrumentHeadingEn: 'Key and what to reteach',
  },
];

export function methodRow(id: string): MethodRow | undefined {
  return METHODS.find((m) => m.id === id);
}

export function usesLevels(kind: InstrumentKind): boolean {
  return kind === 'rating-scale' || kind === 'rubric' || kind === 'criteria-grid';
}

export interface SheetItem { text: string; modelAnswer?: string }
export interface SheetCriterion {
  text: string;
  /** Four descriptors in LEVELS order; only for levelled instruments. */
  levels?: string[];
}
export interface AssessmentSheet {
  methodId: AssessmentMethodId;
  task: { title: string; teacherNote: string; items: SheetItem[] };
  instrument: { kind: InstrumentKind; criteria: SheetCriterion[]; reteach?: string };
}

/** What the app sends and the API accepts. `contextSource` is always 'teacher' so nothing is pooled. */
export interface AssessmentMethodRequest {
  methodId: AssessmentMethodId;
  subject: string;
  grade: string;
  topic: string;
  /** One or two objectives (curriculum or typed). */
  objectives: string[];
  language: 'arabic' | 'english';
  /** Optional wording level, a grade label; omitted = the lesson's own grade. */
  gradeLevel?: string;
  additionalContext?: string;
  lessonId?: string;
  unitId?: string;
  scope?: unknown;
  bookFigureCount?: number;
  grounding?: 'none';
  contextSource: 'teacher';
  regenerate?: boolean;
}

const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** Returns problems; an empty array means the sheet is usable. */
export function validateSheet(sheet: unknown): string[] {
  const out: string[] = [];
  if (!sheet || typeof sheet !== 'object') return ['sheet is not an object'];
  const s = sheet as Partial<AssessmentSheet>;
  const row = typeof s.methodId === 'string' ? methodRow(s.methodId) : undefined;
  if (!row) return ['unknown methodId'];
  const task = s.task;
  const ins = s.instrument;
  if (!task || typeof task !== 'object') return ['task missing'];
  if (!ins || typeof ins !== 'object') return ['instrument missing'];
  if (!nonEmpty(task.title)) out.push('task.title empty');
  if (!nonEmpty(task.teacherNote)) out.push('task.teacherNote empty');
  const items = Array.isArray(task.items) ? task.items : [];
  if (items.length < row.items.min || items.length > row.items.max) {
    out.push(`task.items count ${items.length} outside ${row.items.min}-${row.items.max}`);
  }
  items.forEach((it, i) => {
    if (!nonEmpty(it?.text)) out.push(`task.items[${i}].text empty`);
    if (row.itemsHaveAnswers && !nonEmpty(it?.modelAnswer)) out.push(`task.items[${i}].modelAnswer empty`);
  });
  if (ins.kind !== row.instrument) out.push(`instrument.kind ${String(ins.kind)} should be ${row.instrument}`);
  const criteria = Array.isArray(ins.criteria) ? ins.criteria : [];
  if (criteria.length < row.criteria.min || criteria.length > row.criteria.max) {
    out.push(`instrument.criteria count ${criteria.length} outside ${row.criteria.min}-${row.criteria.max}`);
  }
  const levelled = usesLevels(row.instrument);
  criteria.forEach((c, i) => {
    if (!nonEmpty(c?.text)) out.push(`instrument.criteria[${i}].text empty`);
    if (levelled) {
      const ok = Array.isArray(c?.levels) && c.levels.length === LEVELS.length && c.levels.every(nonEmpty);
      if (!ok) out.push(`instrument.criteria[${i}].levels must hold ${LEVELS.length} descriptors`);
    } else if (c?.levels !== undefined) {
      out.push(`instrument.criteria[${i}].levels not allowed for ${row.instrument}`);
    }
  });
  if (row.needsReteach && !nonEmpty(ins.reteach)) out.push('instrument.reteach empty');
  return out;
}

export function parseAssessmentRequest(
  raw: unknown,
): { ok: true; value: AssessmentMethodRequest } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'body is not an object' };
  const b = raw as Record<string, unknown>;
  if (typeof b.methodId !== 'string' || !methodRow(b.methodId)) return { ok: false, error: 'unknown methodId' };
  for (const k of ['subject', 'grade', 'topic'] as const) {
    if (!nonEmpty(b[k])) return { ok: false, error: `${k} is required` };
  }
  const objectives = Array.isArray(b.objectives) ? b.objectives.filter(nonEmpty).map((o) => o.trim()) : [];
  if (objectives.length < 1 || objectives.length > 2) return { ok: false, error: 'give one or two objectives' };
  if (objectives.some((o) => o.length > 400)) return { ok: false, error: 'an objective is over 400 characters' };
  const language = b.language === 'english' ? 'english' : 'arabic';
  return {
    ok: true,
    value: {
      methodId: b.methodId as AssessmentMethodId,
      subject: (b.subject as string).trim(),
      grade: (b.grade as string).trim(),
      topic: (b.topic as string).trim(),
      objectives,
      language,
      ...(nonEmpty(b.gradeLevel) ? { gradeLevel: b.gradeLevel.trim() } : {}),
      ...(typeof b.additionalContext === 'string' ? { additionalContext: b.additionalContext } : {}),
      ...(typeof b.lessonId === 'string' ? { lessonId: b.lessonId } : {}),
      ...(typeof b.unitId === 'string' ? { unitId: b.unitId } : {}),
      ...(b.scope !== undefined ? { scope: b.scope } : {}),
      ...(typeof b.bookFigureCount === 'number' ? { bookFigureCount: b.bookFigureCount } : {}),
      ...(b.grounding === 'none' ? { grounding: 'none' as const } : {}),
      contextSource: 'teacher',
      ...(b.regenerate === true ? { regenerate: true } : {}),
    },
  };
}
```

- [ ] **Step 6: Run to verify they pass, then typecheck the lib**

Run: `pnpm --filter @workspace/assessment-methods run test && pnpm --filter @workspace/assessment-methods run typecheck`
Expected: all pass, no type errors.

- [ ] **Step 7: Commit**

```bash
git add lib/assessment-methods tsconfig.json artifacts/mobile/package.json artifacts/api-server/package.json .github/workflows/ci.yml pnpm-lock.yaml
git diff --cached --stat
git commit -m "Add assessment-methods lib: method table, sheet types, validator

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 2: API: kind, validation, key, prompt, route

**Files:**
- Create: `artifacts/api-server/src/lib/assessmentMethodPrompt.ts`, `artifacts/api-server/src/lib/__tests__/assessmentMethodPrompt.test.ts`
- Modify: `artifacts/api-server/src/lib/generationShape.ts` (kind ~33-44, `REQUIRED_FIELDS`, `assertUsableGeneration` ~122), `artifacts/api-server/src/lib/generationKey.ts` (`shared`, `FIRST_GRADE_KINDS` ~33), `artifacts/api-server/src/lib/artifactReportLabel.ts` (`KIND_LABELS`), `artifacts/api-server/src/lib/firstGrade.ts` (if its `kind` parameter is a closed union), `artifacts/api-server/src/routes/generate.ts` (new handler after `/generate/activity`, ~line 868), `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts` (~line 359), tests `lib/__tests__/generationShape.test.ts`, `lib/__tests__/generationKey.test.ts`, new `routes/__tests__/assessmentMethodRoute.test.ts`

**Interfaces:**
- Consumes: `METHODS`, `methodRow`, `LEVELS`, `CHECK_LABELS`, `validateSheet`, `parseAssessmentRequest`, `AssessmentMethodRequest` from `@workspace/assessment-methods`.
- Produces: `assessmentMethodPromptAr(b: AssessmentBody): string`, `assessmentMethodPromptEn(b: AssessmentBody): string` where `type AssessmentBody = AssessmentMethodRequest & Record<string, unknown>`; kind string `"assessment-method"`; route `POST /generate/assessment-method` returning `{ methodId, task, instrument, sources?, ... }` (the sheet plus meta).

- [ ] **Step 1: Write the failing prompt test**

`artifacts/api-server/src/lib/__tests__/assessmentMethodPrompt.test.ts`:
```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { METHODS, LEVELS } from "@workspace/assessment-methods";
import { assessmentMethodPromptAr, assessmentMethodPromptEn } from "../assessmentMethodPrompt.ts";

const base = {
  subject: "الرياضيات", grade: "الصف العاشر", topic: "قانون الجيوب",
  objectives: ["يحلّ مثلثًا باستخدام قانون الجيوب"], language: "arabic" as const, contextSource: "teacher" as const,
};

for (const [name, fn] of [["ar", assessmentMethodPromptAr], ["en", assessmentMethodPromptEn]] as const) {
  describe(`assessment method prompt (${name})`, () => {
    it("every method gives a different prompt", () => {
      const prompts = METHODS.map((m) => fn({ ...base, methodId: m.id }));
      assert.equal(new Set(prompts).size, METHODS.length);
    });
    for (const m of METHODS) {
      it(`${m.id}: names the row's counts, instrument kind and JSON keys`, () => {
        const p = fn({ ...base, methodId: m.id });
        assert.match(p, new RegExp(`${m.items.min}\\D+${m.items.max}`), "item range");
        assert.ok(p.includes(m.instrument), "instrument kind");
        assert.ok(p.includes('"task"') && p.includes('"instrument"'), "reply shape");
        assert.ok(p.includes(base.objectives[0]!), "objective");
        if (m.itemsHaveAnswers) assert.ok(p.includes("modelAnswer"));
        if (m.needsReteach) assert.ok(p.includes("reteach"));
        if (m.criteria.max > 0) assert.match(p, new RegExp(`${m.criteria.min}\\D+${m.criteria.max}`), "criteria range");
      });
    }
    it("levelled methods name all four levels; the checklist names none", () => {
      const rubric = fn({ ...base, methodId: "performance" });
      for (const l of LEVELS) assert.ok(rubric.includes(name === "ar" ? l.ar : l.en), l.id);
      const check = fn({ ...base, methodId: "observation" });
      assert.ok(!check.includes(name === "ar" ? LEVELS[0].ar : LEVELS[0].en));
    });
    it("lists two objectives when given two, and a wording level when given", () => {
      const p = fn({ ...base, methodId: "oral", objectives: ["هدف أول", "هدف ثان"], gradeLevel: "الصف الثالث" });
      assert.ok(p.includes("هدف أول") && p.includes("هدف ثان") && p.includes("الصف الثالث"));
    });
  });
}
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/api-server && OPENAI_API_KEY=dummy node --experimental-strip-types --test src/lib/__tests__/assessmentMethodPrompt.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement the prompt builder**

Read `activityPromptAr` (prompts.ts ~1018) and `firstGradeClauseAr/En` (`lib/firstGrade.ts`) first, then create `artifacts/api-server/src/lib/assessmentMethodPrompt.ts`. It must: import from `@workspace/assessment-methods` and `./firstGrade.ts`; export the two functions; build each prompt from `methodRow(b.methodId)`; include the book context block when `b.additionalContext` is present (same label as activity: «سياق الكتاب المدرسي:» / "Textbook context:"); append `firstGradeClauseAr/En(b, "assessment-method")` (widen that function's `kind` parameter type, and add the kind to its internal lookup, so grades 1-3 get the speaking line; add a case to its test). Reply shape is stated as JSON text:

```ts
import { LEVELS, CHECK_LABELS, methodRow, usesLevels, type AssessmentMethodRequest } from "@workspace/assessment-methods";
import { firstGradeClauseAr, firstGradeClauseEn } from "./firstGrade.ts";

export type AssessmentBody = AssessmentMethodRequest & Record<string, unknown>;

function range(r: { min: number; max: number }): string { return `${r.min}-${r.max}`; }

function replyShape(b: AssessmentBody): string {
  const row = methodRow(b.methodId)!;
  const item = row.itemsHaveAnswers ? '{ "text": "...", "modelAnswer": "..." }' : '{ "text": "..." }';
  const crit = usesLevels(row.instrument) ? '{ "text": "...", "levels": ["...", "...", "...", "..."] }' : '{ "text": "..." }';
  return `{
  "task": { "title": "...", "teacherNote": "...", "items": [${item}] },
  "instrument": { "kind": "${row.instrument}", "criteria": [${row.criteria.max > 0 ? crit : ""}]${row.needsReteach ? ', "reteach": "..."' : ""} }
}`;
}

export function assessmentMethodPromptAr(b: AssessmentBody): string {
  const row = methodRow(b.methodId)!;
  const objectives = b.objectives.map((o, i) => `${i + 1}. ${o}`).join("\n");
  const levels = usesLevels(row.instrument)
    ? `لكل معيار أربعة أوصاف بالترتيب نفسه: ${LEVELS.map((l) => `«${l.ar}»`).join("، ")}.`
    : row.instrument === "checklist"
      ? `القائمة بعمودين فقط: «${CHECK_LABELS.ar[0]}» و«${CHECK_LABELS.ar[1]}»، فلا تضع أوصاف مستويات.`
      : "";
  return `صمّم ورقة تقويم بطريقة «${row.ar}» (${row.descAr}) لمادة ${b.subject} للصف ${b.grade} حول درس "${b.topic}".
الأهداف المراد قياسها:
${objectives}
${b.gradeLevel ? `اكتب بلغة تناسب ${b.gradeLevel}.` : ""}
${b.additionalContext ? `\nسياق الكتاب المدرسي:\n${b.additionalContext}\n` : ""}
المطلوب:
- "${row.taskHeadingAr}": ${range(row.items)} بنود${row.itemsHaveAnswers ? "، لكل بند إجابة نموذجية في modelAnswer" : ""}، وعنوان وملاحظة قصيرة للمعلم/ـة.
- "${row.instrumentHeadingAr}" من النوع ${row.instrument}${row.criteria.max > 0 ? ` بعدد معايير ${range(row.criteria)}` : ""}. ${levels}${row.needsReteach ? ' وأضف في reteach سطرًا واحدًا بعنوان «ما الذي أعيد تدريسه؟» يربط الأخطاء الشائعة بما يُعاد شرحه.' : ""}
- كل ما يخص الطلبة بصيغة «الطالب/ة» أو «الطلبة»، وبلا ادعاء بأن المحتوى معتمد أو تم التحقق منه.
- لا تستعمل أي تنسيق Markdown.${firstGradeClauseAr(b, "assessment-method")}

أعد JSON فقط بهذا الشكل (بالعربية):
${replyShape(b)}`;
}

export function assessmentMethodPromptEn(b: AssessmentBody): string {
  const row = methodRow(b.methodId)!;
  const objectives = b.objectives.map((o, i) => `${i + 1}. ${o}`).join("\n");
  const levels = usesLevels(row.instrument)
    ? `Give each criterion four descriptors in this order: ${LEVELS.map((l) => `"${l.en}"`).join(", ")}.`
    : row.instrument === "checklist"
      ? `The checklist has two columns only, "${CHECK_LABELS.en[0]}" and "${CHECK_LABELS.en[1]}", so write no level descriptors.`
      : "";
  return `Design an assessment sheet using the "${row.en}" method (${row.descEn}) for ${b.subject}, ${b.grade}, lesson "${b.topic}".
Objectives to measure:
${objectives}
${b.gradeLevel ? `Write at the level of ${b.gradeLevel}.` : ""}
${b.additionalContext ? `\nTextbook context:\n${b.additionalContext}\n` : ""}
Required:
- "${row.taskHeadingEn}": ${range(row.items)} items${row.itemsHaveAnswers ? ", each with a model answer in modelAnswer" : ""}, plus a title and a short teacher note.
- "${row.instrumentHeadingEn}" of kind ${row.instrument}${row.criteria.max > 0 ? ` with ${range(row.criteria)} criteria` : ""}. ${levels}${row.needsReteach ? ' Add one line in reteach headed "What to reteach" linking common mistakes to what to explain again.' : ""}
- Do not claim the content is official or verified.
- No Markdown.${firstGradeClauseEn(b, "assessment-method")}

Return JSON only, in this shape (in English):
${replyShape(b)}`;
}
```
Adjust the two `firstGradeClause*` calls to the real signature you read. The prompt tests above must pass, including the regex for ranges (`3-5` matches `3\D+5`).

- [ ] **Step 4: Run to verify it passes**

Run the Step 2 command. Expected: PASS.

- [ ] **Step 5: Kind, validation and key (tests first)**

Add to `lib/__tests__/generationShape.test.ts`:
```ts
it("assessment-method: rejects a sheet that fails validateSheet, accepts a good one", () => {
  const good = {
    task: { title: "ت", teacherNote: "م", items: [{ text: "أ" }, { text: "ب" }, { text: "ج" }] },
    instrument: { kind: "checklist", criteria: [1, 2, 3, 4, 5].map((n) => ({ text: `م${n}` })) },
  };
  assert.doesNotThrow(() => assertUsableGeneration("assessment-method", good, { methodId: "observation" }));
  const bad = { ...good, instrument: { kind: "rubric", criteria: [] } };
  assert.throws(() => assertUsableGeneration("assessment-method", bad, { methodId: "observation" }));
  assert.throws(() => assertUsableGeneration("assessment-method", { task: good.task }, { methodId: "observation" }));
});
```
Add to `lib/__tests__/generationKey.test.ts`:
```ts
it("assessment-method: two methods for one lesson never share a key", () => {
  const body = { subject: "الرياضيات", grade: "10", topic: "قانون الجيوب", language: "arabic", objectives: ["هدف"], contextSource: "teacher" };
  const a = generationKeys("assessment-method", "gpt-5.4-mini", { ...body, methodId: "oral" });
  const b = generationKeys("assessment-method", "gpt-5.4-mini", { ...body, methodId: "exit-ticket" });
  assert.notEqual(a.coarseKey, b.coarseKey);
  assert.notEqual(a.strictKey, b.strictKey);
  assert.equal(a.shareable, false);
});
```
Run both: expected FAIL. Then implement: add `"assessment-method"` to `GenerationKind` and `REQUIRED_FIELDS["assessment-method"] = ["task", "instrument"]` in `generationShape.ts`; at the end of `assertUsableGeneration`, for that kind call `validateSheet({ ...(parsed as object), methodId: body?.methodId })` and throw `UnusableGenerationError` (mirror the existing throw's constructor arguments) with the problems joined. In `generationKey.ts` add `methodId: normalizeValue(body.methodId)` to `shared` (comment: one method must never be served as another) and add `"assessment-method"` to `FIRST_GRADE_KINDS`. Add a `KIND_LABELS["assessment-method"]` entry ("Assessment method") in `artifactReportLabel.ts`. Re-run both tests: PASS. Also run `generationShape` and `generationKey` whole files to see no regressions.

- [ ] **Step 6: Route (pure parts first, then a source-scan test)**

Create `routes/__tests__/assessmentMethodRoute.test.ts` modelled on `worksheetRemedialRoute.test.ts` (extract the handler text between `generateRouter.post("/generate/assessment-method"` and the next `generateRouter.post(`):
```ts
import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
function handler(): string {
  const source = readFileSync(path.resolve(here, "../generate.ts"), "utf8");
  const start = source.indexOf('generateRouter.post("/generate/assessment-method"');
  assert.ok(start >= 0, "route missing");
  const rest = source.slice(start + 1);
  const next = rest.indexOf("generateRouter.post(");
  return next >= 0 ? source.slice(start, start + 1 + next) : source.slice(start);
}
it("parses the request before spending anything", () => assert.match(handler(), /parseAssessmentRequest\(req\.body\)/));
it("answers 400 on a bad request", () => assert.match(handler(), /status\(400\)/));
it("forces contextSource teacher so nothing is pooled", () => assert.match(handler(), /contextSource: "teacher"/));
it("uses its own kind and prompts, and returns the method id", () => {
  const h = handler();
  assert.match(h, /kind: "assessment-method"/);
  assert.match(h, /assessmentMethodPromptAr/);
  assert.match(h, /assessmentMethodPromptEn/);
  assert.match(h, /methodId/);
});
it("reports errors through respondAiError", () => assert.match(handler(), /respondAiError\(err, res, "generate assessment method"\)/));
```
Run: FAIL. Add the handler after `/generate/activity` in `generate.ts`:
```ts
generateRouter.post("/generate/assessment-method", async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseAssessmentRequest(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: "invalid_request", detail: parsed.error });
      return;
    }
    const isAr = parsed.value.language !== "english";
    const { body, grounding } = withGrounding({ ...req.body, ...parsed.value, contextSource: "teacher" }, isAr);
    const prompt = isAr ? assessmentMethodPromptAr(body) : assessmentMethodPromptEn(body);
    const result = await generateContent({
      kind: "assessment-method", systemPrompt: systemPrompt(isAr, { hasBookFigures: hasBookFigures(body) }), userPrompt: prompt,
      maxCompletionTokens: GENERATION_TOKENS, body, isAr, userId: req.user?.id,
    });
    res.json(withMeta({ ...result, methodId: parsed.value.methodId }, grounding));
  } catch (err) {
    respondAiError(err, res, "generate assessment method");
  }
});
```
Import `parseAssessmentRequest` and the two prompt functions at the top. Add `"/generate/assessment-method"` to the 401 list in `mountOrder.test.ts` (match its existing entry format). Re-run the route test: PASS.

- [ ] **Step 7: Build and full api-server tests**

Run: `cd artifacts/api-server && pnpm build && pnpm test`
Expected: all pass, 0 skipped beyond the repo's usual; the mountOrder suite runs against the new bundle.

- [ ] **Step 8: Commit**

```bash
git add artifacts/api-server/src/lib/assessmentMethodPrompt.ts artifacts/api-server/src/lib/__tests__/assessmentMethodPrompt.test.ts artifacts/api-server/src/lib/generationShape.ts artifacts/api-server/src/lib/generationKey.ts artifacts/api-server/src/lib/artifactReportLabel.ts artifacts/api-server/src/lib/firstGrade.ts artifacts/api-server/src/lib/__tests__/generationShape.test.ts artifacts/api-server/src/lib/__tests__/generationKey.test.ts artifacts/api-server/src/routes/generate.ts artifacts/api-server/src/routes/__tests__/assessmentMethodRoute.test.ts artifacts/api-server/src/routes/__tests__/mountOrder.test.ts
git diff --cached --stat
git commit -m "API: assessment-method generation route, prompt, validation and key

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```
(Add any other file you had to touch, by name, to the `git add`.)

---

### Task 3: Mobile: offline generator and service wiring

**Files:**
- Create: `artifacts/mobile/services/ai/assessmentOffline.ts`, `artifacts/mobile/services/__tests__/assessmentOffline.test.ts`
- Modify: `artifacts/mobile/services/ai/AIService.ts` (abstract method near line 881, re-export types), `artifacts/mobile/services/ai/RemoteAIService.ts` (near line 166), `artifacts/mobile/services/ai/generators.ts` (`MockAIService`, near line 2156), `artifacts/mobile/services/ai/aiProvenance.ts` (`AiGenerationKind`, line 44), `artifacts/mobile/services/generatorRequests.ts` (new `buildAssessmentMethodRequest`), tests `aiProvenance` (existing test file for kinds, find it) and a new `services/__tests__/assessmentRequest.test.ts`

**Interfaces:**
- Consumes: `AssessmentMethodRequest`, `AssessmentSheet`, `METHODS`, `LEVELS`, `validateSheet`, `usesLevels` from `@workspace/assessment-methods`; `groundingRequestFields` (`services/kbContext.ts:405`); `generateWithProvenance` (`aiProvenance.ts:255`).
- Produces: `buildOfflineAssessmentSheet(req: AssessmentMethodRequest, variant?: number): AssessmentSheet`; `AIService.generateAssessmentMethod(req: AssessmentMethodRequest, opts?: GenerateOptions): Promise<AssessmentSheet>`; `buildAssessmentMethodRequest(form: AssessmentMethodForm, grounding): AssessmentMethodRequest` with `interface AssessmentMethodForm { methodId: AssessmentMethodId; gradeName: string; subjectName: string; topic: string; objectives: string[]; lang: 'arabic' | 'english'; gradeLevel?: string; regenerate?: boolean }`.

- [ ] **Step 1: Write the failing offline tests**

`artifacts/mobile/services/__tests__/assessmentOffline.test.ts`:
```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS, LEVELS, validateSheet, usesLevels, type AssessmentMethodRequest } from '@workspace/assessment-methods';
import { buildOfflineAssessmentSheet } from '@/services/ai/assessmentOffline.ts';

const BASE = {
  subject: 'الرياضيات', grade: 'الصف العاشر', topic: 'قانون الجيوب',
  objectives: ['يحلّ مثلثًا باستخدام قانون الجيوب'], contextSource: 'teacher' as const,
};
const req = (methodId: AssessmentMethodRequest['methodId'], language: 'arabic' | 'english', extra: Partial<AssessmentMethodRequest> = {}): AssessmentMethodRequest =>
  ({ ...BASE, methodId, language, ...extra });

describe('offline assessment sheets', () => {
  for (const m of METHODS) for (const language of ['arabic', 'english'] as const) {
    it(`${m.id} / ${language}: passes the shared validator`, () => {
      for (const variant of [0, 1, 2]) {
        const sheet = buildOfflineAssessmentSheet(req(m.id, language), variant);
        assert.deepEqual(validateSheet(sheet), [], `variant ${variant}`);
        assert.equal(sheet.methodId, m.id);
        assert.equal(sheet.instrument.kind, m.instrument);
      }
    });
  }
  it('every method differs from every other on task and instrument text', () => {
    const sheets = METHODS.map((m) => buildOfflineAssessmentSheet(req(m.id, 'arabic')));
    assert.equal(new Set(sheets.map((s) => JSON.stringify(s.task))).size, METHODS.length);
    assert.equal(new Set(sheets.map((s) => JSON.stringify(s.instrument))).size, METHODS.length);
  });
  it('the objective text reaches the sheet', () => {
    const s = buildOfflineAssessmentSheet(req('performance', 'arabic'));
    assert.ok(JSON.stringify(s).includes('قانون الجيوب') || JSON.stringify(s).includes('يحلّ مثلثًا'));
  });
  it('two objectives are both used', () => {
    const s = buildOfflineAssessmentSheet(req('oral', 'arabic', { objectives: ['هدف أول مميز', 'هدف ثان مميز'] }));
    const text = JSON.stringify(s);
    assert.ok(text.includes('هدف أول مميز') && text.includes('هدف ثان مميز'));
  });
  it('checklist has no levels; levelled kinds carry four descriptors per criterion', () => {
    for (const m of METHODS) {
      const s = buildOfflineAssessmentSheet(req(m.id, 'arabic'));
      for (const c of s.instrument.criteria) {
        if (usesLevels(m.instrument)) assert.equal(c.levels?.length, LEVELS.length);
        else assert.equal(c.levels, undefined);
      }
    }
  });
  it('a first-grade request uses the plain wording variant (shorter items)', () => {
    const plain = buildOfflineAssessmentSheet(req('oral', 'arabic', { grade: 'الصف الأول' }));
    const normal = buildOfflineAssessmentSheet(req('oral', 'arabic'));
    assert.ok(plain.task.items[0]!.text.length < normal.task.items[0]!.text.length);
  });
  it('banned wording never appears', () => {
    for (const m of METHODS) for (const language of ['arabic', 'english'] as const) {
      const text = JSON.stringify(buildOfflineAssessmentSheet(req(m.id, language)));
      for (const bad of ['طلاب', 'تم التحقق', 'منزلي', 'اً']) assert.ok(!text.includes(bad), `${m.id}/${language}: ${bad}`);
    }
  });
});
```
Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/assessmentOffline.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 2: Implement the offline generator**

Create `artifacts/mobile/services/ai/assessmentOffline.ts`. It is pure (no `react-native`, no `expo-*` imports), uses `.ts` import extensions, and has this shape:

```ts
import { LEVELS, CHECK_LABELS, methodRow, usesLevels, type AssessmentMethodRequest, type AssessmentSheet, type SheetCriterion, type SheetItem } from '@workspace/assessment-methods';

const EARLY = /الأول|الثاني|الثالث|grade 1\b|grade 2\b|grade 3\b|first grade|second grade|third grade/i;
const isEarly = (grade: string) => EARLY.test(grade);

/** The objective(s) as one phrase: "a" or "a، و b". */
function phrase(objectives: string[], ar: boolean): string {
  return objectives.length > 1 ? objectives.join(ar ? '، و' : '; and ') : (objectives[0] ?? '');
}
const pick = <T,>(list: readonly T[], variant: number, offset = 0): T => list[(variant + offset) % list.length]!;
```
Then, per method and language, build `SheetItem[]` and `SheetCriterion[]` from small template arrays where `${o}` is `phrase(...)`. Rules (each is pinned by the tests above):
1. The item count is the row's `items.min + (variant % (max - min + 1))`; take that many from a template list at least as long as `items.max` (write at least `items.max` templates per method and language). The criteria count likewise from `criteria.min..max`, with at least `criteria.max` criterion templates.
2. Arabic templates use «الطالب/ة» or «الطلبة», first person future for the teacher's note («سأراقب…»), and interpolate the objective in at least the title or the first item. Examples to follow for tone and length (write the rest in the same register):
   - observation items: «هل يبدأ الطالب/ة العمل على هدف: ${o} دون تذكير؟»، «ما الأخطاء المتكررة أثناء العمل على: ${o}؟»; criteria (noun phrases, ticks only): «يبدأ المهمة دون تذكير»، «يستخدم المصطلحات الصحيحة»، «يشرح خطواته لزميله».
   - oral items with answers: question «اشرح بكلماتك: ${o}.» with `modelAnswer` «إجابة جيدة تذكر الفكرة الأساسية للدرس وتعطي مثالًا واحدًا على الأقل.» (generic, never a claimed fact); criteria «دقة المحتوى»، «وضوح العبارة»، «استخدام المصطلحات».
   - performance items (task steps): «مهمة قصيرة: طبّق ما تعلمته في ${o}.»، «وثّق خطواتك.»، «اعرض النتيجة على زميل.»; criteria «صحة التنفيذ»، «تنظيم الخطوات»، «استخدام المصطلحات»، «تفسير النتيجة».
   - self-peer items: «ما الذي أتقنته اليوم في: ${o}؟»، «ما الذي ما زال صعبًا عليّ؟»; criteria «فهمت الفكرة»، «أستطيع شرحها لغيري»، «أنجزت المهمة بنفسي»، «طلبت المساعدة عند الحاجة».
   - exit-ticket items with answers: «اكتب جملة تلخّص: ${o}.» + generic `modelAnswer`; `reteach` «أعيد تدريس: ${o} إذا أخطأ أكثر من ثلث الطلبة في السؤال الأول.»
3. Levelled criteria get `levels` built from the criterion text `c`: `[`${c}: ينفّذه بإتقان ودون مساعدة`, `${c}: ينفّذه بمساعدة بسيطة`, `${c}: ينفّذه جزئيًا ويحتاج توجيهًا`, `${c}: لم يبدأ به بعد`]` (English: `performs it fully and independently`, `with little help`, `partly, with guidance`, `has not started`). The checklist's criteria have no `levels`; the answer key has no criteria.
4. The early-grade variant (grades 1-3 in Arabic or English, see `isEarly`) uses a second, shorter template list so the oral item text is shorter than the normal one; keep the same counts.
5. English templates mirror the Arabic ones (same counts, same kinds).
6. Return `{ methodId, task: { title, teacherNote, items }, instrument: { kind: row.instrument, criteria, ...(row.needsReteach ? { reteach } : {}) } }` where `title` is `${row.ar} — ${o}` (Arabic) or `${row.en}: ${o}` (English).

Make the tests pass without weakening them. Run the Step 1 command; expected PASS.

- [ ] **Step 3: Service wiring, with tests**

In `aiProvenance.ts` add `'assessment-method'` to `AiGenerationKind` (find the test that enumerates kinds, if any, and extend it). In `AIService.ts` add `abstract generateAssessmentMethod(req: AssessmentMethodRequest, opts?: GenerateOptions): Promise<AssessmentSheet>;` and import the types from `@workspace/assessment-methods`. In `generators.ts` `MockAIService` add:
```ts
async generateAssessmentMethod(req: AssessmentMethodRequest): Promise<AssessmentSheet> {
  await this.delay();
  return buildOfflineAssessmentSheet(req, nextAssessmentVariant(req));
}
```
with `nextAssessmentVariant` following the existing `nextActivityVariant` (read it; it advances a per-key counter so a regenerate differs). In `RemoteAIService.ts`:
```ts
async generateAssessmentMethod(req: AssessmentMethodRequest, opts?: GenerateOptions): Promise<AssessmentSheet> {
  return generateWithProvenance(
    'assessment-method',
    () => postJSON<AssessmentSheet>('/generate/assessment-method', req, opts, DOCUMENT_TIMEOUT_MS),
    () => this.fallback.generateAssessmentMethod(req),
  );
}
```
A live reply must pass `validateSheet` on the client too: wrap the live branch so an invalid reply throws and falls back (add `.then((s) => { const p = validateSheet(s); if (p.length) throw new Error(`assessment sheet invalid: ${p[0]}`); return s; })`). In `generatorRequests.ts` add `buildAssessmentMethodRequest` (read `buildActivityRequest` at ~line 291 and copy its grounding handling):
```ts
export interface AssessmentMethodForm {
  methodId: AssessmentMethodId; gradeName: string; subjectName: string; topic: string;
  objectives: string[]; lang: 'arabic' | 'english'; gradeLevel?: string; regenerate?: boolean;
}
export function buildAssessmentMethodRequest(form: AssessmentMethodForm, grounding: GeneratorGrounding): AssessmentMethodRequest {
  return {
    methodId: form.methodId, subject: form.subjectName, grade: form.gradeName, topic: form.topic,
    objectives: form.objectives, language: form.lang,
    ...(form.gradeLevel ? { gradeLevel: form.gradeLevel } : {}),
    ...groundingRequestFields(grounding),
    contextSource: 'teacher',
    ...(form.regenerate ? { regenerate: true } : {}),
  };
}
```
(Use the real grounding type name from the file.) Add `services/__tests__/assessmentRequest.test.ts` asserting: `contextSource` is `'teacher'` whatever the grounding; the lesson's own subject name is passed through (a chemistry form yields `subject: 'الكيمياء'`, never maths); `objectives` and `methodId` carry through; `gradeLevel` appears only when set; and the output passes the lib's `parseAssessmentRequest`. Also add a test that `mockAi.generateAssessmentMethod` (import `aiService` from `generators.ts` as `activityBlueprints.test.ts` does) returns a valid sheet for all five methods and differs between two calls when `regenerate` is set.

- [ ] **Step 4: Run, then typecheck**

Run the new mobile test files (single-file command above), then `pnpm run typecheck` at the root. Expected: pass, no errors (an unimplemented abstract method in another `AIService` subclass is a type error: implement or delegate there too).

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/ai/assessmentOffline.ts artifacts/mobile/services/__tests__/assessmentOffline.test.ts artifacts/mobile/services/__tests__/assessmentRequest.test.ts artifacts/mobile/services/ai/AIService.ts artifacts/mobile/services/ai/RemoteAIService.ts artifacts/mobile/services/ai/generators.ts artifacts/mobile/services/ai/aiProvenance.ts artifacts/mobile/services/generatorRequests.ts
git diff --cached --stat
git commit -m "Mobile: offline assessment sheets, request builder and service wiring

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 4: Exports: text, print HTML, Word table, preview rows

**Files:**
- Create: `artifacts/mobile/services/assessmentExport.ts` (`formatAssessmentText`, `buildAssessmentHTML`), `artifacts/mobile/services/assessmentDocx.ts` (`buildAssessmentDocx`), `artifacts/mobile/services/assessmentSheetView.ts` (`assessmentPreviewRows`, `assessmentSummary`, `assessmentExportTitle`), matching tests under `services/__tests__/`
- Modify: `artifacts/mobile/services/exportHtml.ts` (`DOC_ACCENT` ~line 80: add `'assessment-methods'`; export `htmlBase`'s needed pieces if it is module-private: prefer adding `buildAssessmentHTML` inside `exportHtml.ts` and re-exporting from `assessmentExport.ts`), `artifacts/mobile/services/share.ts` (re-export the three builders, as it does for activity, lines ~37-46)

**Interfaces:**
- Consumes: `AssessmentSheet`, `methodRow`, `LEVELS`, `CHECK_LABELS`, `usesLevels` from the lib; `PrintStyle` from `services/printStyle.ts`; `docx` passed in as an argument (as `quizDocx.ts` does).
- Produces: `formatAssessmentText(sheet: AssessmentSheet, title: string, meta: { subject: string; grade: string }, isAr: boolean): string`; `buildAssessmentHTML(sheet, title, meta, isAr, style?: PrintStyle): string`; `buildAssessmentDocx(sheet, title, meta, isAr, docx: typeof Docx): Docx.Document`; `assessmentPreviewRows(sheet, isAr): { n: number; tag: string }[]`; `assessmentSummary(methodId, objectives, isAr): string`; `assessmentExportTitle(methodId, topic, isAr): string`.

- [ ] **Step 1: Write the failing tests**

`services/__tests__/assessmentExport.test.ts` builds one sheet per method with the offline generator (Task 3) and asserts, for both languages:
- `formatAssessmentText` contains the method's task heading and instrument heading, every item text and (for oral and exit ticket) every model answer; the checklist text contains «ظهر» and «لم يظهر» and none of the four level names; a levelled text contains all four level names; the exit-ticket text contains the reteach line.
- `buildAssessmentHTML` is a full HTML document (`<!DOCTYPE html`, `dir="rtl"` when Arabic), contains a `<table` with a header row of `1 + (levels ? 4 : 2)` columns for the levelled / checklist kinds, escapes `<` and `&` in a sheet whose item text contains `<b>&`, and with `style: 'ink'` includes the INK rules (assert the `printStyleCss('ink')` output is a substring of the HTML).
- `buildAssessmentDocx` using `await import('docx')`: `Packer.toBuffer(doc)` resolves with a non-empty buffer for every method and language, and the document body contains a `Table` for every method except the exit ticket (inspect `doc` via `Packer.toBuffer` then unzip is too heavy; instead assert the builder calls `new docx.Table` by passing a recording wrapper `{ ...docx, Table: class extends docx.Table { constructor(o: any){ super(o); tables.push(o); } } }` and checking `tables.length` and that the rubric's table `visuallyRightToLeft === isAr`).
`services/__tests__/assessmentSheetView.test.ts` asserts: preview rows number from 1 and carry the item text (tag = `modelAnswer ? 'Q' : ''`-style short tag); `assessmentSummary` mentions the method label and the objective count; `assessmentExportTitle` is non-empty and contains the topic.
Run them: expected FAIL (modules missing).

- [ ] **Step 2: Implement**

Follow `quizDocx.ts` (~lines 33, 108-148) and `buildQuizHTML` (`exportHtml.ts:612-752`) exactly for helper names and the Arabic `ComplexScript` size/bold props. Concretely:
- Text: heading line per block, numbered items, then the instrument as lines (`criterion — level1 | level2 | …` for levelled, `☐`-free plain «- » bullets for the checklist; never emoji ticks).
- HTML: add `'assessment-methods': CONCEPTS['assessment-methods'].color` to `DOC_ACCENT`; `buildAssessmentHTML` composes `htmlBase(content, isAr, title, 'assessment-methods', style)` with the task as an `<ol>` and the instrument as `<table class="marks-table">` (reuse that class so `INK` already styles it); checklist columns are the two `CHECK_LABELS`, levelled columns are the four `LEVELS` names; an empty last cell gives the teacher room to tick.
- Word: a `Table` with `columnWidths`, `visuallyRightToLeft: isAr`, `TableLayoutType.FIXED`, header row with `tableHeader: true`; criteria text column wider than the level columns; the exit ticket renders its key as paragraphs plus the reteach line. `docx` is a parameter so the file loads under `node --test`.
- Re-export the three builders from `share.ts` beside `buildActivityHTML` etc. (`share.ts` is not loadable under `node --test`, so the tests import the builder files directly).
Run the tests: PASS.

- [ ] **Step 3: Typecheck and commit**

Run `pnpm run typecheck`. Then:
```bash
git add artifacts/mobile/services/assessmentExport.ts artifacts/mobile/services/assessmentDocx.ts artifacts/mobile/services/assessmentSheetView.ts artifacts/mobile/services/exportHtml.ts artifacts/mobile/services/share.ts artifacts/mobile/services/__tests__/assessmentExport.test.ts artifacts/mobile/services/__tests__/assessmentSheetView.test.ts
git diff --cached --stat
git commit -m "Mobile: assessment sheet text, print HTML, Word table and preview rows

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```
(If `assessmentExport.ts` holds only re-exports, say so in its header comment and keep the real builders where Step 2 put them.)

---

### Task 5: Catalog, concept, copy, «ما الجديد», help and routing (no screen yet)

**Files:**
- Modify: `artifacts/mobile/constants/icons.ts` (`CONCEPTS`), `artifacts/mobile/services/toolCatalog.ts` (`AFTER_CLASS_ALL`), `artifacts/mobile/services/whatsNew.ts`, `artifacts/mobile/services/appHelp.ts` (`TOOL_KEYWORDS`), `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/app/_layout.tsx` (~line 254), tests `toolCatalog.test.ts` (`OFFERED_TOOLS`), `appHelp.test.ts` (one pin), `usageAreas` (optional map entry)
- Create: `artifacts/mobile/app/ai-tools/assessment-methods.tsx` as a **stub** exporting a default component that renders `null`, so route-existence tests pass until Task 6 replaces it.

**Interfaces:**
- Produces: concept id and tool id `assessment-methods` (route `/ai-tools/assessment-methods`); locale keys `toolAssessmentMethodsTitle`, `toolAssessmentMethodsDesc`, `whatsNewAssessmentMethodsTitle`, `whatsNewAssessmentMethodsBody`, plus screen keys listed in Task 6.

- [ ] **Step 1: Concept with no glyph, colour by test**

Add to `CONCEPTS` in `constants/icons.ts` (next to `'teaching-methods'`):
```ts
  /** «طرق التقويم»: a method-matched assessment sheet. No drawn glyph, like teaching-methods. */
  'assessment-methods': { icon: 'clipboard-outline', color: '#7C2D12' },
```
Run `iconSystem.test.ts` (single-file command). If the colour fails (white contrast < 4.5, ΔE < 8 on the tools tab or < 7 anywhere, or amber), try in order `#134E4A`, `#6B21A8`, `#1E3A8A`, `#831843` until it passes, and keep the first that passes. Do not edit the test's thresholds or the other concepts' colours.

- [ ] **Step 2: Catalog entry and copy**

Append to `AFTER_CLASS_ALL` in `toolCatalog.ts` (after `quiz`, no `chatMenu`, no `hidden`):
```ts
  { id: 'assessment-methods', titleKey: 'toolAssessmentMethodsTitle', descKey: 'toolAssessmentMethodsDesc', ...look('assessment-methods'), route: '/ai-tools/assessment-methods' },
```
Add the four keys to both locale files. Arabic: title «طرق التقويم»; desc «اختر طريقة تقويم تناسب درسك (ملاحظة، أسئلة شفهية، مهمة أدائية، تقويم ذاتي، بطاقة خروج) واحصل على ورقة جاهزة للطباعة مع أداة التقدير.»; what's-new title «طرق التقويم: ورقة جاهزة لكل طريقة»; body «اختر الدرس وطريقة التقويم، وسنجهّز لك المهمة وأداة التقدير (قائمة رصد أو سلم تقدير)، وتصدّرها PDF أو Word وتعدّلها كما تشاء.» English equivalents. Do not use «تم التحقق», and no tanwin-on-alif spelling.
Edit `OFFERED_TOOLS` in `toolCatalog.test.ts` to include `'assessment-methods'` right after `'quiz'`... in the position the catalog array actually yields (run the test and put it where `ALL_TOOLS.map(t => t.id)` places it).

- [ ] **Step 3: «ما الجديد», help, layout, stub screen**

Insert above `question-figures-charts-classes` in `whatsNew.ts`:
```ts
  {
    id: 'assessment-methods',
    date: '2026-12-25',
    roles: ['teacher'],
    titleKey: 'whatsNewAssessmentMethodsTitle',
    bodyKey: 'whatsNewAssessmentMethodsBody',
    route: '/ai-tools/assessment-methods',
    toolId: 'assessment-methods',
  },
```
(The date must not be later than the merge day; if the merge will be earlier than 2026-12-25 the entry stays hidden until it comes, which is fine.) Add to `TOOL_KEYWORDS` in `appHelp.ts`: `'assessment-methods': ['طريقه تقويم', 'طرق التقويم', 'اساليب التقويم', 'اداه تقدير', 'سلم تقدير', 'قائمه رصد', 'بطاقه خروج', 'assessment method', 'assessment methods', 'rubric', 'checklist', 'exit ticket']` (keywords are normalised: hamza folded, «ال» dropped, ta marbuta written as ه; match the style of the existing entries). Add one pin to `appHelp.test.ts`: `top('كيف أعمل سلم تقدير') === 'tool:assessment-methods'` and one that «اختبار قصير» still resolves to `tool:quiz` and «تقييمات» to `tool:evaluations` (read the nearby tests at ~674 and ~1059 and keep them passing; if a keyword steals a query, remove that keyword). Add `<Stack.Screen name="ai-tools/assessment-methods" options={{ headerShown: false }} />` after the teaching-methods line in `app/_layout.tsx`. Create the stub screen file.

- [ ] **Step 4: Run the catalog-side suites**

Run, each as a single file: `toolCatalog.test.ts`, `iconSystem.test.ts`, `glyphs.test.ts`, `whatsNew.test.ts`, `appHelp.test.ts`, `i18nTerminology.test.ts`, `generatorScreens.test.ts`. Expected: all pass. `whatsNew.test.ts` checks the route resolves to a file (the stub satisfies it), `toolId` is in the catalog, and roles include `teacher`.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/constants/icons.ts artifacts/mobile/services/toolCatalog.ts artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/appHelp.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/app/_layout.tsx artifacts/mobile/app/ai-tools/assessment-methods.tsx artifacts/mobile/services/__tests__/toolCatalog.test.ts artifacts/mobile/services/__tests__/appHelp.test.ts
git diff --cached --stat
git commit -m "Catalog the assessment-methods tool: concept, card, what's new, help, route

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 6: The screen

**Files:**
- Modify: `artifacts/mobile/app/ai-tools/assessment-methods.tsx` (replace the stub), `artifacts/mobile/services/locales/{ar,en}.ts` (screen keys), `artifacts/mobile/hooks` file holding `useGeneratorExport` (only if `ensureSaved` / `buildSlidesHTML` are required there: make them optional with a test)
- Create: `artifacts/mobile/services/__tests__/assessmentMethodsScreen.test.ts` (source-scan test, like `teachingMethodsScreen.test.ts`)

**Interfaces:**
- Consumes: everything from Tasks 1, 3 and 4; `ToolHeader`, `LessonCard`, `ChipGroup`, `Stepper`, `DockedAction`, `PaperPreview`, `GeneratorLayout`, `GenerationStatus`, `AiFallbackNotice`, `ExportMenu`, `Toast`, `usePickedLesson`, `resolveGeneratorGrounding`, `curriculumObjectivesFor` (`services/kbContext.ts:77`), `usePrintStyle`, `useGeneratorExport`.
- Produces: the screen at `/ai-tools/assessment-methods`.

- [ ] **Step 1: Write the failing source-scan test**

`assessmentMethodsScreen.test.ts` reads the screen source with `readFileSync` and asserts (mirror `teachingMethodsScreen.test.ts` and the quiz checks in `generatorScreens.test.ts`):
- imports `ASSESSMENT_METHOD_IDS`/`METHODS` from `@workspace/assessment-methods`, builds the request with `buildAssessmentMethodRequest`, and calls `aiService.generateAssessmentMethod`;
- grounds with `resolveGeneratorGrounding(` passing `lessonId: pickedLesson.lessonId` and `scope: kbScope`, and reads objectives through `curriculumObjectivesFor`;
- `TopicSelector` is inside `LessonCard` and not conditional; the method picker is a `ChipGroup` with `single`; objectives a `ChipGroup` (multi-select, capped at two in code: the source contains `MAX_OBJECTIVES = 2`);
- the free-text box exists and Generate is disabled when no objective and no text (source contains the `objectiveCount === 0` guard);
- it never imports `palette` or `GeneratorResultActions` or `GeneratorSaveBar`; never contains a hand-written hex colour; `ToolHeader` has `concept="assessment-methods"`;
- it passes `printStyle` to `ExportMenu` and uses `usePrintStyle`;
- it renders `AiFallbackNotice kinds={['assessment-method']}`.
Run: FAIL (stub).

- [ ] **Step 2: Build the screen**

Start from `app/ai-tools/teaching-methods.tsx` (188 lines, the smallest current screen) and `activity.tsx` (see its state skeleton and generate handler). Required behaviour:
- State: `gradeIdx`, `subjectIdx`, `topic` (seeded from params/`lessonId` exactly as activity does), `methodIdx` (index into `ASSESSMENT_METHOD_IDS`, default 0, read with `readIndexParam`), `pickedObjectives: Set<string>` (ids are the objective strings' indexes), `typedObjective`, `levelIdx` (0 = «مثل صف الدرس» then the grade list from `getPickerGrades()`; append only), `loading`, `result: AssessmentSheet | null`, `error`, `cancelled`, an `AbortController` ref with `useAbortOnUnmount`.
- Objectives: from `resolveGeneratorGrounding(topic, lang, { scope: kbScope, lessonId: pickedLesson.lessonId })` take `grounding.lesson` and `curriculumObjectivesFor(lesson)`; show each as a `ChipGroup` option (id = index as string, label = the text, truncated visually not in data); `MAX_OBJECTIVES = 2` enforced in `onToggle` (a third tap replaces nothing: it is ignored and shows the hint). If the list is empty, hide the chips and show only the text box. The final `objectives` array is the ticked chips' text plus the trimmed typed text (if any), cut to two (typed text wins the second slot only when fewer than two are ticked).
- Generate is disabled until `objectiveCount >= 1`; the hint says why. On press: guard `groundedSubjectConflict` and `scopeWithoutCurriculum` exactly as activity does, `setLoading(true)`, `await nextFrame()`, then `aiService.generateAssessmentMethod(buildAssessmentMethodRequest({...}, grounding), { signal })`. Restore the previous result on failure, like activity.
- Result view (local component `AssessmentSheetView`): task heading, teacher note, numbered items (model answers in a lighter style, labelled «الإجابة النموذجية»), then the instrument: a table for levelled kinds (criterion column plus four level columns), the two-column checklist for observation, and the key plus the reteach line for the exit ticket. Items and criteria text are editable in place (`TextInput` with `multiline`; edits update local state only). Use `useColors()` and `conceptOf('assessment-methods').color` as accent, `readableOn(ACCENT, colors.card)` for accent text, `textOn` on solid fills; no `palette`, no hex.
- Preview side panel via `PaperPreview` using `assessmentPreviewRows` and `assessmentSummary`.
- Actions row (own, small): export (opens `ExportMenu` with `onPDF`, `onWord`, `onCopy`, `onShare` text, and `printStyle={{ value, onChange }}`), and «إعادة التوليد» (regenerate, sets `regenerate: true`). No save, no report button.
- `useGeneratorExport`: read its definition. If `ensureSaved` and `buildSlidesHTML` are required, make both optional in the hook (skip the share-link and slides entries when absent) with a test in the hook's existing test file or a new one, and pass `buildWord: (docx) => buildAssessmentDocx(result, title, meta, isAr, docx)`, `buildHTML: (…, style) => buildAssessmentHTML(result, title, meta, isAr, style)`, `formatText: formatAssessmentText`. Hide the slides button.
- Screen copy goes through `getT` with new locale keys, added to both locale files (suggested set, extend as needed): `assessmentMethodsTitle` «طرق التقويم», `assessmentMethodsBadge`, `assessmentMethodLabel` «طريقة التقويم», `assessmentObjectivesLabel` «ما الذي تريد قياسه؟», `assessmentObjectivesHint` «اختر هدفًا أو هدفين، أو اكتب هدفك»، `assessmentObjectiveTyped` «أو اكتب هدفك», `assessmentLevelLabel` «مستوى الصياغة (اختياري)», `assessmentSameGrade` «مثل صف الدرس», `assessmentNeedObjective` «اختر هدفًا أو اكتب واحدًا أولًا», `assessmentModelAnswer` «الإجابة النموذجية», `assessmentTaskNote` «ملاحظة للمعلم/ـة», `assessmentDraftNote` «هذه الورقة مسودة تراجعها قبل الاستعمال; لم تُعتمد من الوزارة», `assessmentGenerate` «جهّز الورقة», `assessmentRegenerate` «ولّد من جديد». Arabic copy follows the terminology rules; English equivalents mirror them.
- `contextSource` is always `'teacher'` through the builder; declare it again in a comment at the call site: private by design, nothing pooled in v1.

- [ ] **Step 3: Run the screen test and the shared generator pins**

Run `assessmentMethodsScreen.test.ts`, `generatorScreens.test.ts`, `iconSystem.test.ts`, `statusBar.test.ts`, `cornerTheme.test.ts`, `designScale.test.ts`, `i18nTerminology.test.ts`, and the export-hook test if you changed the hook. Expected: all pass.

- [ ] **Step 4: Typecheck**

Run `pnpm run typecheck` at the root. Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/app/ai-tools/assessment-methods.tsx artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/__tests__/assessmentMethodsScreen.test.ts
git diff --cached --stat
git commit -m "Assessment methods screen: method, objectives, sheet view, export

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```
(Add the hook file and its test by name if you changed them.)

---

### Task 7: Documentation, full verification and browser check

**Files:**
- Modify: `docs/status-log.md` (new entry at the TOP), `STATUS.md` only if a line there stops being true
- Create: none committed; scratch scripts live in the scratchpad

- [ ] **Step 1: Full suites**

Run, in order, and record the exact counts:
1. `pnpm run typecheck`
2. `pnpm --filter @workspace/assessment-methods run test`
3. `cd artifacts/api-server && pnpm build && pnpm test`
4. `cd artifacts/mobile && pnpm test` (silent for ~9 minutes)
Expected: 0 failures. Any failure is fixed by the task that owns the area (not by weakening a test).

- [ ] **Step 2: Browser check**

Start the API bundle against the throwaway Postgres (see the controller's notes; env set inline only, `AI_LIVE_MODE=false`) and `EXPO_PUBLIC_DEMO_MODE=true pnpm exec expo start --web --port 8081` (never `CI=1`). With Playwright and `/usr/bin/google-chrome --no-sandbox`, as a throwaway teacher at 390×844 and at desktop width: open the Tools tab and confirm the card and its «جديد» badge; open the tool; pick a lesson with objectives and one without (free-text only path); generate each of the five methods; export Word (open the file's XML, confirm a table) and PDF HTML in black-and-white; check Arabic RTL dark and English light screenshots; confirm Generate is disabled with no objective. Stop only the processes you started.

- [ ] **Step 3: Read one sheet per method in Arabic**

From the offline generator (and the live path only if the user supplies a key and a cost cap), print one Arabic sheet per method and read each: fluent, no claim of verification or Ministry approval, questions and model answers make sense, wording passes the terminology rules. Note any weak template and fix it in `assessmentOffline.ts` with a test.

- [ ] **Step 4: Status-log entry**

Add at the top of `docs/status-log.md` an entry titled «Assessment methods (2026-12-25)» in the log's existing style: what was built (the lib, route, offline generator, screen, exports, catalog entries), what was and was not verified (the exact test counts from Step 1, the browser check with what was and was not viewed, no live AI run), and known limits (no save, no pool or report button, objectives missing for many grade 1-6 lessons, templates are generic offline, Word table only for levelled kinds' instruments, drafts not Ministry-aligned). Update `STATUS.md` only if a line there is now wrong.

- [ ] **Step 5: Commit**

```bash
git add docs/status-log.md STATUS.md
git diff --cached --stat
git commit -m "Status log: assessment methods

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```
(Omit `STATUS.md` from `git add` if it did not change.) The controller then asks the user for a push say-so before pushing `claude/assessment-methods` and opening a draft PR.
