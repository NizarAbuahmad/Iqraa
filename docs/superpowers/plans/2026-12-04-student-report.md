# The whole-student report (التقرير الشامل للطالب) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher-only report per student that shows marks, per-lesson understanding and five teacher-rated whole-learner skills side by side, with a class rating grid and a printable PDF.

**Architecture:** Two small additive tables hold only what is new (skill ratings and a per-semester note). Everything else is computed on read from exams, mastery overrides, practice, games and homework by pure functions. One new router serves four routes; one shared package, `lib/student-report`, holds the skills list, level wording, semester rule and the response types so the API and the app cannot drift.

**Tech Stack:** TypeScript, Express + drizzle-orm + Postgres (api-server, `lib/db`), Expo / React Native Web (mobile), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-04-student-report-design.md`

## Global Constraints

Copied from the spec and CLAUDE.md. Every task includes these.

- **Teacher only in phase 1.** No student or parent route reads the two new tables. No push or message mentions a rating.
- **Never merge the three lenses into one number.** No overall score, average or ranking.
- **Five skills, keys exactly:** `communication`, `teamwork`, `leadership`, `responsibility`, `creative_problem_solving`. **Four levels:** 1 «يحتاج إلى دعم», 2 «في تقدّم», 3 «متمكّن», 4 «متميّز». **Unrated is the absence of a row**, printed «لم يُقيَّم بعد», never a default.
- **Note** is plain text, at most **600** characters.
- **Semester** is `1` or `2`. Semester 1 runs 1 September to 31 January, semester 2 runs 1 February to 30 June; July and August fall in semester 2. Computed on the **Asia/Amman calendar day** (a fixed UTC+3), never UTC. It applies to the marks lens, the ratings, the note and the responsibility hint. It does **not** apply to understanding.
- **Understanding:** latest marked attempt per lesson wins; fewer than 2 questions of evidence is «أدلة غير كافية», never a level; a provisional paper is held back; an archived exam still counts; lessons come from an objective's `lessonId`, never from a title; practice and games are supporting counts only.
- **Authorization on every route, in this order:** `findLiveClass`, then live roster member of that class owned by this teacher, and every refusal is the **same 404**. Writes validate skill, level (1 to 4 or `null`) and semester (1 or 2); anything else is a 400.
- **Brand:** the Latin product name is **Iqrra** (two r's), the Arabic brand is **«إقرأ»** in any copy.
- **No `sed -i` / `perl -pi` on source.** Use the Edit tool. Check `git diff --stat` for any `Bin N -> M bytes` line.
- **Relative imports loaded directly by `node --test` need an explicit `.ts` extension.**
- **A router mounted without a path prefix must not install bare middleware.** Guards go on each route.
- **Schema changes are migrations only.** Never `push`. Both migrations here are purely additive, so no `destructive-migration: ok` is needed.
- **Tests go inside the existing globs:** api-server `src/**/__tests__/**/*.test.ts`; mobile `services/__tests__/**/*.test.ts` only (a mobile test elsewhere never runs, and a mobile test cannot import anything that pulls in `react-native` or `expo-*`).
- **Commits** end with the two attribution lines given for this session. **PRs are drafts.**
- **No file under `.env`** is ever read or printed.

## Decisions made while planning (not in the spec; the owner should see them)

1. **Semester marks are aggregated:** the report's marks lens sums earned and total marks across the semester's marked, non-provisional attempts and takes the level from the default level scale's bands on that sum. Per-attempt demotion rules are not re-applied across papers. The per-exam list is shown beneath so a teacher can see what the sum rests on.
2. **A mastery override is its own state.** A lesson with a `mastery_overrides` row shows «تجاوز المعلّم» with the computed evidence beside it. The report does not invent a level for it.
3. **An override on a lesson with no exam evidence is not listed in phase 1** (it would have no title to show). Recorded as a known limit.
4. **The record route is not refactored.** The spec said the report would reuse its loading code through a shared module. The record route has no test today, so changing it is a risk with no safety net; the report gets its own ~40-line evidence query in `lib/studentReportData.ts` instead. The record route is untouched.
5. **New routes live in a new router file,** `routes/studentReport.ts`, not in `roster.ts` (already ~1,900 lines). Each route carries its own guards.
6. **The level wording for understanding reuses the app's existing `LEVEL_LABEL`** in `services/exportText.ts` (exported in PR 2), so «متمكّن» means one thing on the results screen and in this report.

## Branching

The session's branch is `claude/peaceful-curie-srtvl2`. The three PRs go out one after another from it: PR 1 carries the spec and this plan as well. When a PR merges, restart the branch under the same name from the latest `main` (the session's git rules cover this) before starting the next. Each PR is a draft.

## File Structure

**PR 1 — API**

| File | Responsibility |
| --- | --- |
| `lib/student-report/package.json`, `tsconfig.json` | New workspace package |
| `lib/student-report/src/index.ts` | Skills, levels, semester rule, body parsers, response types |
| `lib/student-report/src/__tests__/index.test.ts` | Pins all of the above |
| `lib/db/src/schema/studentReport.ts` | `student_skill_ratings`, `student_report_notes` |
| `lib/db/src/schema/index.ts` | Export the new schema file |
| `lib/db/migrations/0034_*.sql` (+ meta) | Generated, then RLS appended by hand |
| `lib/db/src/__tests__/rlsCoverage.test.ts` | Classify the two tables as PROTECTED |
| `artifacts/api-server/src/lib/studentReport.ts` | Pure: `marksForSemester`, `understandingForLessons`, `responsibilityHint` |
| `artifacts/api-server/src/lib/__tests__/studentReport.test.ts` | Tests for the pure module |
| `artifacts/api-server/src/lib/studentReportData.ts` | DB loaders and writers |
| `artifacts/api-server/src/routes/studentReport.ts` | The four routes |
| `artifacts/api-server/src/routes/index.ts` | Mount the router |
| `artifacts/api-server/src/routes/__tests__/studentReport.db.test.ts` | Route tests against a real database |
| `artifacts/api-server/package.json`, `artifacts/mobile/package.json`, root `tsconfig.json` | Wire the new package |
| `docs/status-log.md` | Write-up at the top |

**PR 2 — the app screens**

| File | Responsibility |
| --- | --- |
| `artifacts/mobile/services/studentReportView.ts` | Pure view helpers (cell labels, hint and evidence lines, optimistic update) |
| `artifacts/mobile/services/__tests__/studentReportView.test.ts` | Tests |
| `artifacts/mobile/services/studentReport.ts` | The four API calls |
| `artifacts/mobile/services/i18n.ts` | New strings, in both `ar` and `en` |
| `artifacts/mobile/services/exportText.ts` | `export` the existing `LEVEL_LABEL` |
| `artifacts/mobile/components/classes/SkillsTab.tsx` | The class grid |
| `artifacts/mobile/components/studentReport/*.tsx` | The three sections on the student page |
| `artifacts/mobile/app/classes/[id]/index.tsx` | Fifth tab |
| `artifacts/mobile/app/classes/[id]/student/[studentId].tsx` | Mount the sections |
| `artifacts/mobile/services/whatsNew.ts` | «ما الجديد» entry |

**PR 3 — the PDF**

| File | Responsibility |
| --- | --- |
| `artifacts/mobile/services/exportHtml.ts` | `buildStudentReportHTML` |
| `artifacts/mobile/services/__tests__/studentReportExport.test.ts` | Tests |
| `artifacts/mobile/app/classes/[id]/student/[studentId].tsx` | «تصدير PDF» button |

---

# PR 1 — the API

### Task 1: The shared package `lib/student-report`

**Files:**
- Create: `lib/student-report/package.json`, `lib/student-report/tsconfig.json`, `lib/student-report/src/index.ts`
- Test: `lib/student-report/src/__tests__/index.test.ts`
- Modify: root `tsconfig.json`, `artifacts/api-server/package.json`, `artifacts/mobile/package.json`

**Interfaces:**
- Produces (everything later tasks import from `@workspace/student-report`):
  `SKILL_KEYS`, `SkillKey`, `SKILL_LABELS`, `SKILL_LEVELS`, `SkillLevel`, `SKILL_LEVEL_LABELS`, `UNRATED_LABEL`, `REPORT_NOTE_MAX`, `SEMESTERS`, `Semester`, `COMPETENCY_ORDER`, `COMPETENCY_LABELS`, `isSkillKey(v)`, `isSemester(v)`, `nextSkillLevel(cur)`, `ammanDayOf(d)`, `semesterOf(d)`, `parseSemesterParam(v, now)`, `parseRatingBody(body)`, `parseNoteBody(body)`, and the response types `LevelName`, `ResponsibilityHint`, `ReportMarks`, `ReportLesson`, `StudentReport`, `SkillGrid`.

- [ ] **Step 1: Create the package files**

`lib/student-report/package.json`:

```json
{
  "name": "@workspace/student-report",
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

`lib/student-report/tsconfig.json`:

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

- [ ] **Step 2: Wire the package in**

Edit root `tsconfig.json`: add `{ "path": "./lib/student-report" }` to `references`, after the `exam-paper` entry.
Edit `artifacts/api-server/package.json` and `artifacts/mobile/package.json`: add `"@workspace/student-report": "workspace:*"` to `dependencies`, directly after the existing `"@workspace/exam-paper": "workspace:*"` line.
Run: `pnpm install`
Expected: completes; `pnpm-lock.yaml` gains an importer entry for the package.

- [ ] **Step 3: Write the failing test**

`lib/student-report/src/__tests__/index.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  COMPETENCY_LABELS,
  COMPETENCY_ORDER,
  REPORT_NOTE_MAX,
  SKILL_KEYS,
  SKILL_LABELS,
  SKILL_LEVELS,
  SKILL_LEVEL_LABELS,
  UNRATED_LABEL,
  ammanDayOf,
  isSemester,
  isSkillKey,
  nextSkillLevel,
  parseNoteBody,
  parseRatingBody,
  parseSemesterParam,
  semesterOf,
} from '../index.ts';

describe('the five skills and four levels', () => {
  it('are exactly the spec list, in order', () => {
    assert.deepEqual([...SKILL_KEYS], [
      'communication', 'teamwork', 'leadership', 'responsibility', 'creative_problem_solving',
    ]);
    assert.deepEqual([...SKILL_LEVELS], [1, 2, 3, 4]);
  });

  it('carry the agreed Arabic wording', () => {
    assert.equal(SKILL_LABELS.communication.ar, 'التواصل');
    assert.equal(SKILL_LABELS.teamwork.ar, 'العمل الجماعي');
    assert.equal(SKILL_LABELS.leadership.ar, 'القيادة والمبادرة');
    assert.equal(SKILL_LABELS.responsibility.ar, 'تحمّل المسؤولية والالتزام');
    assert.equal(SKILL_LABELS.creative_problem_solving.ar, 'التفكير الإبداعي وحل المشكلات');
    assert.deepEqual(SKILL_LEVELS.map(l => SKILL_LEVEL_LABELS[l].ar), ['يحتاج إلى دعم', 'في تقدّم', 'متمكّن', 'متميّز']);
    assert.equal(UNRATED_LABEL.ar, 'لم يُقيَّم بعد');
  });

  it('give every skill and level an English label too', () => {
    for (const k of SKILL_KEYS) assert.ok(SKILL_LABELS[k].en.length > 0, k);
    for (const l of SKILL_LEVELS) assert.ok(SKILL_LEVEL_LABELS[l].en.length > 0, String(l));
  });

  it('never name the product with the wrong spelling', () => {
    const all = JSON.stringify([SKILL_LABELS, SKILL_LEVEL_LABELS, UNRATED_LABEL, COMPETENCY_LABELS]);
    assert.ok(!all.includes('Iqraa') && !all.includes('Iqra '));
  });

  it('label the four competencies the exams use', () => {
    assert.deepEqual([...COMPETENCY_ORDER], ['knowledge', 'understanding', 'application', 'critical_thinking']);
    assert.equal(COMPETENCY_LABELS.critical_thinking.ar, 'التفكير الناقد');
  });
});

describe('nextSkillLevel (the grid cell cycle)', () => {
  it('goes unrated, 1, 2, 3, 4, unrated', () => {
    assert.equal(nextSkillLevel(null), 1);
    assert.equal(nextSkillLevel(1), 2);
    assert.equal(nextSkillLevel(2), 3);
    assert.equal(nextSkillLevel(3), 4);
    assert.equal(nextSkillLevel(4), null);
  });
});

describe('semesterOf, on the Asia/Amman calendar day', () => {
  it('puts 31 Jan 23:59 Amman in semester 1 and 1 Feb 00:01 Amman in semester 2', () => {
    // Amman is a fixed UTC+3.
    assert.equal(semesterOf(new Date('2027-01-31T20:59:00Z')), 1);
    assert.equal(semesterOf(new Date('2027-01-31T21:01:00Z')), 2);
  });

  it('reads the Amman day, not the UTC day', () => {
    assert.equal(ammanDayOf(new Date('2027-01-31T21:01:00Z')), '2027-02-01');
    assert.equal(ammanDayOf(new Date('2027-01-31T20:59:00Z')), '2027-01-31');
  });

  it('puts September to January in 1 and February to August in 2', () => {
    const month = (m: number) => semesterOf(new Date(Date.UTC(2026, m - 1, 15, 9)));
    assert.deepEqual([9, 10, 11, 12, 1].map(month), [1, 1, 1, 1, 1]);
    assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map(month), [2, 2, 2, 2, 2, 2, 2]);
  });
});

describe('request parsing', () => {
  it('recognises the skills and the semesters', () => {
    assert.equal(isSkillKey('teamwork'), true);
    assert.equal(isSkillKey('Teamwork'), false);
    assert.equal(isSkillKey(undefined), false);
    assert.equal(isSemester(1), true);
    assert.equal(isSemester(3), false);
    assert.equal(isSemester('1'), false);
  });

  it('parseSemesterParam defaults to the current semester and rejects anything but 1 or 2', () => {
    const now = new Date('2026-10-10T09:00:00Z');
    assert.equal(parseSemesterParam(undefined, now), 1);
    assert.equal(parseSemesterParam('2', now), 2);
    assert.equal(parseSemesterParam('1', now), 1);
    assert.equal(parseSemesterParam('3', now), null);
    assert.equal(parseSemesterParam('abc', now), null);
    assert.equal(parseSemesterParam('', now), null);
  });

  it('parseRatingBody takes a level 1 to 4 or an explicit null, and nothing else', () => {
    assert.deepEqual(parseRatingBody({ semester: 1, level: 3 }), { ok: true, value: { semester: 1, level: 3 } });
    assert.deepEqual(parseRatingBody({ semester: 2, level: null }), { ok: true, value: { semester: 2, level: null } });
    for (const bad of [
      null, 'x', {}, { semester: 1 }, { level: 3 }, { semester: 3, level: 3 }, { semester: 1, level: 0 },
      { semester: 1, level: 5 }, { semester: 1, level: 2.5 }, { semester: 1, level: '3' }, { semester: '1', level: 3 },
    ]) {
      assert.equal(parseRatingBody(bad).ok, false, JSON.stringify(bad));
    }
  });

  it('parseNoteBody trims, allows empty, and caps at 600 characters', () => {
    assert.deepEqual(parseNoteBody({ semester: 1, note: '  ممتاز  ' }), { ok: true, value: { semester: 1, note: 'ممتاز' } });
    assert.deepEqual(parseNoteBody({ semester: 2, note: '' }), { ok: true, value: { semester: 2, note: '' } });
    assert.equal(parseNoteBody({ semester: 1, note: 'ب'.repeat(REPORT_NOTE_MAX) }).ok, true);
    assert.equal(parseNoteBody({ semester: 1, note: 'ب'.repeat(REPORT_NOTE_MAX + 1) }).ok, false);
    assert.equal(parseNoteBody({ semester: 1, note: 5 }).ok, false);
    assert.equal(parseNoteBody({ semester: 3, note: 'x' }).ok, false);
    assert.equal(parseNoteBody(null).ok, false);
  });
});
```

- [ ] **Step 4: Run it to verify it fails**

Run: `pnpm --filter @workspace/student-report test`
Expected: FAIL (cannot find `../index.ts`).

- [ ] **Step 5: Write the implementation**

`lib/student-report/src/index.ts`:

```ts
/**
 * The whole-student report: what the API and the app must agree on.
 *
 * One file, one source for the five skills, the four levels, the semester rule
 * and the shapes that travel between them, in the same way `lib/exam-paper`
 * is the one source for the exam question order. A skill or a level's wording
 * is a change here, never a data migration: the database stores only the skill
 * KEY and a level number.
 *
 * See docs/superpowers/specs/2026-12-04-student-report-design.md.
 */

// ── The five whole-learner skills ────────────────────────────────────────────

export const SKILL_KEYS = [
  'communication',
  'teamwork',
  'leadership',
  'responsibility',
  'creative_problem_solving',
] as const;
export type SkillKey = (typeof SKILL_KEYS)[number];

export const SKILL_LABELS: Record<SkillKey, { ar: string; en: string }> = {
  communication: { ar: 'التواصل', en: 'Communication' },
  teamwork: { ar: 'العمل الجماعي', en: 'Teamwork' },
  leadership: { ar: 'القيادة والمبادرة', en: 'Leadership and initiative' },
  responsibility: { ar: 'تحمّل المسؤولية والالتزام', en: 'Responsibility and commitment' },
  creative_problem_solving: { ar: 'التفكير الإبداعي وحل المشكلات', en: 'Creative thinking and problem solving' },
};

/** Four levels. Unrated is the ABSENCE of a rating, never a fifth level. */
export const SKILL_LEVELS = [1, 2, 3, 4] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const SKILL_LEVEL_LABELS: Record<SkillLevel, { ar: string; en: string }> = {
  1: { ar: 'يحتاج إلى دعم', en: 'Needs support' },
  2: { ar: 'في تقدّم', en: 'Progressing' },
  3: { ar: 'متمكّن', en: 'Proficient' },
  4: { ar: 'متميّز', en: 'Outstanding' },
};

export const UNRATED_LABEL = { ar: 'لم يُقيَّم بعد', en: 'Not rated yet' } as const;

export const REPORT_NOTE_MAX = 600;

export function isSkillKey(v: unknown): v is SkillKey {
  return typeof v === 'string' && (SKILL_KEYS as readonly string[]).includes(v);
}

/** The grid cell cycle: unrated, 1, 2, 3, 4, then back to unrated. */
export function nextSkillLevel(current: SkillLevel | null): SkillLevel | null {
  if (current === null) return 1;
  if (current === 4) return null;
  return (current + 1) as SkillLevel;
}

// ── The four competencies the exams already use (display only) ───────────────

export const COMPETENCY_ORDER = ['knowledge', 'understanding', 'application', 'critical_thinking'] as const;

export const COMPETENCY_LABELS: Record<(typeof COMPETENCY_ORDER)[number], { ar: string; en: string }> = {
  knowledge: { ar: 'المعرفة', en: 'Knowledge' },
  understanding: { ar: 'الفهم', en: 'Understanding' },
  application: { ar: 'التطبيق', en: 'Application' },
  critical_thinking: { ar: 'التفكير الناقد', en: 'Critical thinking' },
};

// ── Semester, on the Asia/Amman calendar day ─────────────────────────────────

export const SEMESTERS = [1, 2] as const;
export type Semester = (typeof SEMESTERS)[number];

export function isSemester(v: unknown): v is Semester {
  return v === 1 || v === 2;
}

const AMMAN_OFFSET_MS = 3 * 3_600_000; // a fixed UTC+3, as the homework due dates use

/** `YYYY-MM-DD` of the Amman calendar day an instant falls on. */
export function ammanDayOf(d: Date): string {
  return new Date(d.getTime() + AMMAN_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Semester 1 runs 1 September to 31 January; semester 2 runs 1 February to 30
 * June. July and August fall in semester 2 (the one that just ended). The two
 * boundaries are this one rule, so a year whose terms fall differently is a
 * one-line change.
 */
export function semesterOf(d: Date): Semester {
  const month = Number(ammanDayOf(d).slice(5, 7));
  return month >= 9 || month === 1 ? 1 : 2;
}

/** `?semester=` from a query string: absent means the current semester, anything but 1 or 2 is null. */
export function parseSemesterParam(v: unknown, now: Date): Semester | null {
  if (v === undefined) return semesterOf(now);
  if (v === '1') return 1;
  if (v === '2') return 2;
  return null;
}

// ── Request bodies ───────────────────────────────────────────────────────────

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const asObject = (body: unknown): Record<string, unknown> | null =>
  body !== null && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;

/** `{ semester, level }`. `level: null` means "back to unrated" and must be explicit. */
export function parseRatingBody(body: unknown): Parsed<{ semester: Semester; level: SkillLevel | null }> {
  const o = asObject(body);
  if (!o) return { ok: false, error: 'Body must be an object' };
  if (!isSemester(o['semester'])) return { ok: false, error: 'semester must be 1 or 2' };
  if (!('level' in o)) return { ok: false, error: 'level is required (1 to 4, or null to clear)' };
  const level = o['level'];
  if (level === null) return { ok: true, value: { semester: o['semester'], level: null } };
  if (typeof level !== 'number' || !(SKILL_LEVELS as readonly number[]).includes(level)) {
    return { ok: false, error: 'level must be a whole number from 1 to 4, or null' };
  }
  return { ok: true, value: { semester: o['semester'], level: level as SkillLevel } };
}

/** `{ semester, note }`. Plain text, trimmed, at most REPORT_NOTE_MAX characters; empty clears it. */
export function parseNoteBody(body: unknown): Parsed<{ semester: Semester; note: string }> {
  const o = asObject(body);
  if (!o) return { ok: false, error: 'Body must be an object' };
  if (!isSemester(o['semester'])) return { ok: false, error: 'semester must be 1 or 2' };
  if (typeof o['note'] !== 'string') return { ok: false, error: 'note must be a string' };
  const note = o['note'].trim();
  if (note.length > REPORT_NOTE_MAX) return { ok: false, error: `note is at most ${REPORT_NOTE_MAX} characters` };
  return { ok: true, value: { semester: o['semester'], note } };
}

// ── What the report endpoint returns ─────────────────────────────────────────

/** The default level scale's four keys, spelled as `LevelKey` in `@workspace/db`. */
export type LevelName = 'beginner' | 'developing' | 'proficient' | 'advanced';

export interface ResponsibilityHint {
  /** Homework already due in the semester. */
  due: number;
  onTime: number;
  late: number;
  missing: number;
}

export interface CompetencyBar {
  key: string;
  /** Null when insufficient: there is no honest percentage to show. */
  percent: number | null;
  questionCount: number;
  sufficient: boolean;
}

export interface ReportMarks {
  exams: Array<{ evaluationId: string; title: string; submittedAt: string; earned: number; total: number; percent: number }>;
  earned: number;
  total: number;
  /** Null when no marked paper falls in the semester. */
  percent: number | null;
  levelKey: LevelName | null;
  competencies: CompetencyBar[];
  /** Provisional papers in the semester that were held back from the sums. */
  heldBackProvisional: number;
}

export interface ReportObjective {
  objectiveId: string;
  titleAr: string;
  earned: number;
  total: number;
  percent: number;
  questionCount: number;
}

export interface ReportLesson {
  /** Null for the «دروس أخرى» group: objectives the catalog has no lesson for. */
  lessonId: string | null;
  titleAr: string;
  /** `level`: enough evidence; `insufficient`: fewer than 2 questions; `override`: the teacher let this student through. */
  state: 'level' | 'insufficient' | 'override';
  levelKey: LevelName | null;
  /** What the evidence says, kept even when the state is `override`. */
  computedLevelKey: LevelName | null;
  percent: number | null;
  questionCount: number;
  lastAt: string;
  objectives: ReportObjective[];
  supporting: { practiceAttempts: number; gameAttempts: number };
}

export interface StudentReport {
  student: { id: string; displayName: string };
  className: string;
  semester: Semester;
  marks: ReportMarks;
  understanding: { lessons: ReportLesson[] };
  skills: { ratings: Partial<Record<SkillKey, SkillLevel>>; responsibility: ResponsibilityHint };
  note: string;
}

export interface SkillGrid {
  semester: Semester;
  students: Array<{
    studentId: string;
    displayName: string;
    ratings: Partial<Record<SkillKey, SkillLevel>>;
    responsibility: ResponsibilityHint;
  }>;
}
```

- [ ] **Step 6: Run the tests and the typecheck**

Run: `pnpm --filter @workspace/student-report test && pnpm --filter @workspace/student-report typecheck`
Expected: all tests PASS, typecheck clean.

- [ ] **Step 7: Commit**

```bash
git add lib/student-report tsconfig.json artifacts/api-server/package.json artifacts/mobile/package.json pnpm-lock.yaml
git commit -m "feat: lib/student-report, the skills, levels, semester rule and report types

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
```

---

### Task 2: The two tables and their migration

**Files:**
- Create: `lib/db/src/schema/studentReport.ts`
- Modify: `lib/db/src/schema/index.ts`, `lib/db/src/__tests__/rlsCoverage.test.ts`
- Create (generated): `lib/db/migrations/0034_*.sql`, `lib/db/migrations/meta/0034_snapshot.json`, edit `meta/_journal.json` (drizzle-kit does this)

**Interfaces:**
- Produces: `studentSkillRatings` and `studentReportNotes` tables, exported from `@workspace/db`, with the columns below.

- [ ] **Step 1: Write the schema**

`lib/db/src/schema/studentReport.ts`:

```ts
/**
 * The whole-student report's two stored things (the rest is computed on read):
 * a teacher's rating of one student on one skill for one semester, and a
 * teacher's short note for the semester. Teacher-only in phase 1 — no family
 * or student read path exists. See
 * docs/superpowers/specs/2026-12-04-student-report-design.md.
 *
 * `skill` is the KEY from lib/student-report (text, like `competency_key`, so a
 * skill is a code change and not a migration). "Unrated" is NO ROW: a default
 * would read as «يحتاج إلى دعم».
 */
import { sql } from "drizzle-orm";
import { check, index, pgTable, smallint, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";
import { classGroups, students } from "./students";

export const studentSkillRatings = pgTable(
  "student_skill_ratings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** A roster row (`students.id`), keyed the way `homework_completions` is. */
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    classGroupId: uuid("class_group_id")
      .notNull()
      .references(() => classGroups.id, { onDelete: "cascade" }),
    /** 1 or 2 — see `semesterOf` in lib/student-report. */
    semester: smallint("semester").notNull(),
    skill: text("skill").notNull(),
    /** 1 to 4. */
    level: smallint("level").notNull(),
    ratedBy: uuid("rated_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    unique("student_skill_ratings_unique").on(t.studentId, t.classGroupId, t.semester, t.skill),
    index("student_skill_ratings_class_semester_idx").on(t.classGroupId, t.semester),
    check("student_skill_ratings_level_range", sql`${t.level} between 1 and 4`),
    check("student_skill_ratings_semester_range", sql`${t.semester} in (1, 2)`),
  ],
);

export const studentReportNotes = pgTable(
  "student_report_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    classGroupId: uuid("class_group_id")
      .notNull()
      .references(() => classGroups.id, { onDelete: "cascade" }),
    semester: smallint("semester").notNull(),
    /** Plain text, at most 600 characters (REPORT_NOTE_MAX); the routes enforce it. */
    note: text("note").notNull(),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    unique("student_report_notes_unique").on(t.studentId, t.classGroupId, t.semester),
    check("student_report_notes_semester_range", sql`${t.semester} in (1, 2)`),
  ],
);

export type StudentSkillRating = typeof studentSkillRatings.$inferSelect;
export type StudentReportNote = typeof studentReportNotes.$inferSelect;
```

- [ ] **Step 2: Export it**

Edit `lib/db/src/schema/index.ts`: append at the end of the file

```ts

// The whole-student report: teacher skill ratings and a semester note — see studentReport.ts
export * from "./studentReport";
```

- [ ] **Step 3: Generate the migration**

Run: `pnpm --filter @workspace/db run generate`
Expected: drizzle-kit prints two new tables and writes `lib/db/migrations/0034_<random_name>.sql`, `meta/0034_snapshot.json`, and an entry in `meta/_journal.json`. Note the generated file name for the next step. If drizzle-kit asks for a `DATABASE_URL`, do not put a production URL anywhere; generation does not connect, so any local placeholder such as `postgres://u:p@127.0.0.1:1/x` in the command's own environment is enough.

- [ ] **Step 4: Append row-level security to the generated SQL**

Open the generated `0034_*.sql` and **append** this at the very end (the file's statements are separated by `--> statement-breakpoint`; keep that separator style). `app_uid()` and `app_owns_class(uuid)` already exist from migration `0008`.

```sql
--> statement-breakpoint
ALTER TABLE "student_skill_ratings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "student_skill_ratings" TO iqraa_app;--> statement-breakpoint
-- Teacher only: the class's owner reads and writes, and a row must name its writer. No family or student policy.
CREATE POLICY "student_skill_ratings_select" ON "student_skill_ratings" FOR SELECT TO iqraa_app
  USING (app_owns_class(class_group_id));--> statement-breakpoint
CREATE POLICY "student_skill_ratings_write" ON "student_skill_ratings" FOR ALL TO iqraa_app
  USING (app_owns_class(class_group_id))
  WITH CHECK (app_owns_class(class_group_id) AND rated_by = app_uid());--> statement-breakpoint
ALTER TABLE "student_report_notes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "student_report_notes" TO iqraa_app;--> statement-breakpoint
CREATE POLICY "student_report_notes_select" ON "student_report_notes" FOR SELECT TO iqraa_app
  USING (app_owns_class(class_group_id));--> statement-breakpoint
CREATE POLICY "student_report_notes_write" ON "student_report_notes" FOR ALL TO iqraa_app
  USING (app_owns_class(class_group_id))
  WITH CHECK (app_owns_class(class_group_id) AND updated_by = app_uid());
```

Verify the migration is purely additive: `grep -inE "drop|rename|set not null|alter column" lib/db/migrations/0034_*.sql` must print nothing.

- [ ] **Step 5: Classify both tables in the RLS coverage test**

Edit `lib/db/src/__tests__/rlsCoverage.test.ts`. In the `PROTECTED` array, add `"student_report_notes", "student_skill_ratings",` on the last line, after `"students",`. Both names go in `PROTECTED` and in no other list.

- [ ] **Step 6: Verify**

Run: `pnpm --filter @workspace/db run generate`
Expected: "No schema changes, nothing to migrate" (the schema and snapshot agree).
Run: `pnpm run typecheck`
Expected: clean.
If a local Postgres is available (`which pg_ctl postgres`), create a throwaway database and run `RLS_TEST_DATABASE_URL=<throwaway> pnpm --filter @workspace/db test` and expect the coverage tests to pass with the two new tables. If none is available, say so; CI runs them.

- [ ] **Step 7: Commit**

```bash
git add lib/db/src/schema/studentReport.ts lib/db/src/schema/index.ts lib/db/src/__tests__/rlsCoverage.test.ts lib/db/migrations
git diff --cached --stat
git commit -m "feat(db): student_skill_ratings and student_report_notes, owner-only RLS

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
```

---

### Task 3: The pure computation, `lib/studentReport.ts`

**Files:**
- Create: `artifacts/api-server/src/lib/studentReport.ts`
- Test: `artifacts/api-server/src/lib/__tests__/studentReport.test.ts`

**Interfaces:**
- Consumes: `semesterOf`, `Semester`, `ReportMarks`, `ReportLesson`, `ResponsibilityHint` from `@workspace/student-report`; `resolveLevel`, `MIN_QUESTIONS_PER_COMPETENCY`, `MIN_SHARE_OF_TOTAL_MARKS`, `LevelBandInput`, `ObjectiveScore` from `../modules/assessment/scoring.ts`; `COMPETENCY_KEYS` from `../modules/assessment/competency.ts`.
- Produces: `EvidenceRow`, `LessonInfo`, `HomeworkRow`, `evidenceAt(row)`, `marksForSemester(rows, semester, bands)`, `understandingForLessons(rows, describe, overrides, bands, supporting)`, `responsibilityHint(rows, semester, now)`.

- [ ] **Step 1: Write the failing test**

`artifacts/api-server/src/lib/__tests__/studentReport.test.ts`:

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  marksForSemester,
  responsibilityHint,
  understandingForLessons,
  type EvidenceRow,
  type LessonInfo,
} from "../studentReport.ts";
import { COMPETENCY_KEYS } from "../../modules/assessment/competency.ts";
import { COMPETENCY_ORDER } from "@workspace/student-report";
import type { LevelBandInput, ObjectiveScore } from "../../modules/assessment/scoring.ts";

const bands: LevelBandInput[] = [
  { key: "beginner", minPercent: 0, maxPercent: 49.99 },
  { key: "developing", minPercent: 50, maxPercent: 69.99 },
  { key: "proficient", minPercent: 70, maxPercent: 84.99 },
  { key: "advanced", minPercent: 85, maxPercent: 100 },
];

const obj = (objectiveId: string, earned: number, total: number, questionCount: number): ObjectiveScore => ({
  objectiveId,
  earned,
  total,
  percent: total > 0 ? Math.round((earned / total) * 10000) / 100 : 0,
  questionCount,
  marksLost: total - earned,
  bloomsRank: 1,
});

const comp = (earned: number, total: number, questionCount: number) => ({ earned, total, questionCount });

function row(over: Partial<EvidenceRow> = {}): EvidenceRow {
  return {
    evaluationId: "e1",
    title: "اختبار",
    submittedAt: new Date("2026-10-10T09:00:00Z"),
    gradedAt: null,
    earned: 4,
    total: 8,
    isProvisional: false,
    competencyScores: {},
    objectiveScores: [],
    ...over,
  };
}

const describeObjective = (id: string): LessonInfo | null => {
  if (id === "o1" || id === "o2") return { titleAr: `هدف ${id}`, lessonId: "L1", lessonTitleAr: "الدرس الأول" };
  if (id === "o3") return { titleAr: "هدف o3", lessonId: "L2", lessonTitleAr: "الدرس الثاني" };
  if (id === "o4") return { titleAr: "هدف o4", lessonId: null, lessonTitleAr: "" };
  return null;
};

const noSupport = new Map();

describe("the competency list the report shows is the one the exams use", () => {
  it("lib/student-report orders the same four keys as the API's COMPETENCY_KEYS", () => {
    assert.deepEqual([...COMPETENCY_ORDER], [...COMPETENCY_KEYS]);
  });
});

describe("understandingForLessons: the latest evidence wins", () => {
  it("a failed October attempt followed by a mastered November retake reads as mastered", () => {
    const rows = [
      row({ evaluationId: "a", submittedAt: new Date("2026-10-10T09:00:00Z"), objectiveScores: [obj("o1", 1, 4, 4)] }),
      row({ evaluationId: "b", submittedAt: new Date("2026-11-20T09:00:00Z"), objectiveScores: [obj("o1", 4, 4, 4)] }),
    ];
    const [lesson] = understandingForLessons(rows, describeObjective, new Set(), bands, noSupport);
    assert.equal(lesson.lessonId, "L1");
    assert.equal(lesson.state, "level");
    assert.equal(lesson.levelKey, "advanced");
    assert.equal(lesson.percent, 100);
    assert.equal(lesson.lastAt, "2026-11-20T09:00:00.000Z");
  });

  it("the order rows arrive in does not matter", () => {
    const later = row({ evaluationId: "b", submittedAt: new Date("2026-11-20T09:00:00Z"), objectiveScores: [obj("o1", 4, 4, 4)] });
    const earlier = row({ evaluationId: "a", submittedAt: new Date("2026-10-10T09:00:00Z"), objectiveScores: [obj("o1", 1, 4, 4)] });
    const [lesson] = understandingForLessons([later, earlier], describeObjective, new Set(), bands, noSupport);
    assert.equal(lesson.levelKey, "advanced");
  });

  it("sums a lesson's objectives within the latest attempt that asked about it", () => {
    const rows = [row({ objectiveScores: [obj("o1", 2, 4, 2), obj("o2", 3, 4, 2)] })];
    const [lesson] = understandingForLessons(rows, describeObjective, new Set(), bands, noSupport);
    assert.equal(lesson.questionCount, 4);
    assert.equal(lesson.percent, 62.5);
    assert.equal(lesson.levelKey, "developing");
    assert.equal(lesson.objectives.length, 2);
  });

  it("an older attempt still decides a lesson the latest paper did not ask about", () => {
    const rows = [
      row({ evaluationId: "a", submittedAt: new Date("2026-10-10T09:00:00Z"), objectiveScores: [obj("o3", 4, 4, 4)] }),
      row({ evaluationId: "b", submittedAt: new Date("2026-11-20T09:00:00Z"), objectiveScores: [obj("o1", 4, 4, 4)] }),
    ];
    const lessons = understandingForLessons(rows, describeObjective, new Set(), bands, noSupport);
    assert.deepEqual(lessons.map(l => l.lessonId), ["L1", "L2"]); // most recent evidence first
  });
});

describe("understandingForLessons: evidence rules", () => {
  it("one question is «أدلة غير كافية», never a level", () => {
    const [lesson] = understandingForLessons([row({ objectiveScores: [obj("o1", 1, 1, 1)] })], describeObjective, new Set(), bands, noSupport);
    assert.equal(lesson.state, "insufficient");
    assert.equal(lesson.levelKey, null);
    assert.equal(lesson.computedLevelKey, null);
  });

  it("holds back a provisional paper", () => {
    const lessons = understandingForLessons(
      [row({ isProvisional: true, objectiveScores: [obj("o1", 4, 4, 4)] })], describeObjective, new Set(), bands, noSupport,
    );
    assert.deepEqual(lessons, []);
  });

  it("a mastery override is its own state and keeps the computed evidence", () => {
    const [lesson] = understandingForLessons(
      [row({ objectiveScores: [obj("o1", 1, 4, 4)] })], describeObjective, new Set(["L1"]), bands, noSupport,
    );
    assert.equal(lesson.state, "override");
    assert.equal(lesson.levelKey, null);
    assert.equal(lesson.computedLevelKey, "beginner");
    assert.equal(lesson.percent, 25);
  });

  it("an override for a lesson with no exam evidence adds no row", () => {
    assert.deepEqual(understandingForLessons([], describeObjective, new Set(["L1"]), bands, noSupport), []);
  });

  it("groups objectives with no catalog lesson under «دروس أخرى», never drops them", () => {
    const rows = [row({ objectiveScores: [obj("o4", 2, 2, 2), obj("not-in-catalog", 1, 2, 2)] })];
    const lessons = understandingForLessons(rows, describeObjective, new Set(), bands, noSupport);
    assert.equal(lessons.length, 1);
    assert.equal(lessons[0].lessonId, null);
    assert.equal(lessons[0].titleAr, "دروس أخرى");
    assert.equal(lessons[0].objectives.length, 2);
  });

  it("an attempt with no timestamp cannot be placed and is skipped", () => {
    const lessons = understandingForLessons(
      [row({ submittedAt: null, gradedAt: null, objectiveScores: [obj("o1", 4, 4, 4)] })], describeObjective, new Set(), bands, noSupport,
    );
    assert.deepEqual(lessons, []);
  });

  it("practice and games are supporting counts and never change the level", () => {
    const support = new Map([["L1", { practiceAttempts: 4, gameAttempts: 2 }]]);
    const [lesson] = understandingForLessons([row({ objectiveScores: [obj("o1", 1, 4, 4)] })], describeObjective, new Set(), bands, support);
    assert.deepEqual(lesson.supporting, { practiceAttempts: 4, gameAttempts: 2 });
    assert.equal(lesson.levelKey, "beginner");
  });
});

describe("marksForSemester", () => {
  const mk = (id: string, at: string, earned: number, total: number, extra: Partial<EvidenceRow> = {}) =>
    row({ evaluationId: id, submittedAt: new Date(at), earned, total, ...extra });

  it("splits at the Amman semester boundary", () => {
    const rows = [
      mk("a", "2027-01-31T20:59:00Z", 5, 10), // 31 Jan 23:59 Amman: semester 1
      mk("b", "2027-01-31T21:01:00Z", 9, 10), // 1 Feb 00:01 Amman: semester 2
    ];
    assert.equal(marksForSemester(rows, 1, bands).percent, 50);
    assert.equal(marksForSemester(rows, 2, bands).percent, 90);
  });

  it("sums the semester's papers and resolves the level on the sum", () => {
    const m = marksForSemester([mk("a", "2026-10-10T09:00:00Z", 4, 10), mk("b", "2026-11-10T09:00:00Z", 10, 10)], 1, bands);
    assert.equal(m.earned, 14);
    assert.equal(m.total, 20);
    assert.equal(m.percent, 70);
    assert.equal(m.levelKey, "proficient");
    assert.deepEqual(m.exams.map(e => e.evaluationId), ["b", "a"]); // newest first
  });

  it("is empty, not zero, when nothing was marked in the semester", () => {
    const m = marksForSemester([mk("a", "2026-10-10T09:00:00Z", 4, 10)], 2, bands);
    assert.equal(m.percent, null);
    assert.equal(m.levelKey, null);
    assert.deepEqual(m.exams, []);
  });

  it("holds back provisional papers and says how many", () => {
    const m = marksForSemester(
      [mk("a", "2026-10-10T09:00:00Z", 4, 10), mk("p", "2026-10-11T09:00:00Z", 10, 10, { isProvisional: true })], 1, bands,
    );
    assert.equal(m.total, 10);
    assert.equal(m.heldBackProvisional, 1);
  });

  it("shows a competency percentage only with 2 or more questions and a tenth of the marks", () => {
    const m = marksForSemester(
      [mk("a", "2026-10-10T09:00:00Z", 8, 10, {
        competencyScores: {
          knowledge: comp(3, 4, 4),
          understanding: comp(2, 2, 1), // one question
          application: comp(0.5, 0.5, 2), // under a tenth of the marks
        },
      })], 1, bands,
    );
    const by = Object.fromEntries(m.competencies.map(c => [c.key, c]));
    assert.equal(by["knowledge"].percent, 75);
    assert.equal(by["knowledge"].sufficient, true);
    assert.equal(by["understanding"].percent, null);
    assert.equal(by["application"].percent, null);
    assert.equal(by["critical_thinking"].percent, null);
    assert.deepEqual(m.competencies.map(c => c.key), [...COMPETENCY_KEYS]);
  });

  it("returns no level when the scale has no bands", () => {
    assert.equal(marksForSemester([mk("a", "2026-10-10T09:00:00Z", 4, 10)], 1, []).levelKey, null);
  });
});

describe("responsibilityHint", () => {
  const now = new Date("2026-12-04T09:00:00Z");
  const due = (day: string) => new Date(`${day}T20:59:59.999Z`); // end of that Amman day

  it("counts on time, late and missing among homework already due in the semester", () => {
    const hint = responsibilityHint(
      [
        { dueAt: due("2026-10-01"), doneAt: new Date("2026-10-01T10:00:00Z") }, // on time
        { dueAt: due("2026-10-08"), doneAt: new Date("2026-10-09T10:00:00Z") }, // late
        { dueAt: due("2026-10-15"), doneAt: null }, // missing
        { dueAt: due("2026-12-20"), doneAt: null }, // not due yet: not counted
        { dueAt: due("2027-02-10"), doneAt: null }, // other semester: not counted
      ],
      1,
      now,
    );
    assert.deepEqual(hint, { due: 3, onTime: 1, late: 1, missing: 1 });
  });

  it("is all zeros when no homework has fallen due", () => {
    assert.deepEqual(responsibilityHint([], 1, now), { due: 0, onTime: 0, late: 0, missing: 0 });
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/lib/__tests__/studentReport.test.ts`
Expected: FAIL (cannot find `../studentReport.ts`).

- [ ] **Step 3: Write the implementation**

`artifacts/api-server/src/lib/studentReport.ts`:

```ts
/**
 * The whole-student report, computed. Pure on purpose: the route only fetches
 * rows (lib/studentReportData.ts), so every rule below can be tested without a
 * database. See docs/superpowers/specs/2026-12-04-student-report-design.md.
 *
 * Three lenses, never merged: marks (by semester), understanding (per lesson,
 * from the LATEST evidence — not by semester), and the responsibility hint
 * that sits beside a teacher's own rating and never sets it.
 */
import {
  semesterOf,
  type ReportLesson,
  type ReportMarks,
  type ReportObjective,
  type ResponsibilityHint,
  type Semester,
} from "@workspace/student-report";
import { COMPETENCY_KEYS } from "../modules/assessment/competency.ts";
import {
  MIN_QUESTIONS_PER_COMPETENCY,
  MIN_SHARE_OF_TOTAL_MARKS,
  resolveLevel,
  type LevelBandInput,
  type ObjectiveScore,
} from "../modules/assessment/scoring.ts";

/** One marked sitting, reduced to what the report needs. Numbers, not numeric strings. */
export interface EvidenceRow {
  evaluationId: string;
  title: string;
  submittedAt: Date | null;
  gradedAt: Date | null;
  earned: number;
  total: number;
  isProvisional: boolean;
  competencyScores: Record<string, { earned: number; total: number; questionCount: number } | undefined>;
  objectiveScores: ObjectiveScore[];
}

export interface LessonInfo {
  titleAr: string;
  lessonId: string | null;
  lessonTitleAr: string;
}

export interface HomeworkRow {
  dueAt: Date;
  /** When the student ticked it (or handed the project in); null when they have not. */
  doneAt: Date | null;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** When a sitting happened. A row with neither timestamp cannot be placed in time. */
export const evidenceAt = (r: EvidenceRow): Date | null => r.submittedAt ?? r.gradedAt;

const OTHER_LESSONS_AR = "دروس أخرى";
const OTHER_KEY = "__other__";

// ── Lens 1: marks, by semester ───────────────────────────────────────────────

export function marksForSemester(
  rows: readonly EvidenceRow[],
  semester: Semester,
  bands: readonly LevelBandInput[],
): ReportMarks {
  const inTerm = rows.filter(r => {
    const at = evidenceAt(r);
    return at !== null && semesterOf(at) === semester;
  });
  const counted = inTerm.filter(r => !r.isProvisional);

  const earned = round2(counted.reduce((s, r) => s + r.earned, 0));
  const total = round2(counted.reduce((s, r) => s + r.total, 0));
  const percent = total > 0 ? round2((earned / total) * 100) : null;

  const competencies = COMPETENCY_KEYS.map(key => {
    let e = 0;
    let t = 0;
    let q = 0;
    for (const r of counted) {
      const c = r.competencyScores[key];
      if (c) {
        e += c.earned;
        t += c.total;
        q += c.questionCount;
      }
    }
    // The same rule the results screen uses: two questions and a tenth of the marks.
    const sufficient = q >= MIN_QUESTIONS_PER_COMPETENCY && total > 0 && t >= MIN_SHARE_OF_TOTAL_MARKS * total;
    return { key, percent: sufficient && t > 0 ? round2((e / t) * 100) : null, questionCount: q, sufficient };
  });

  return {
    exams: counted
      .map(r => ({ r, at: evidenceAt(r) as Date }))
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .map(({ r, at }) => ({
        evaluationId: r.evaluationId,
        title: r.title,
        submittedAt: at.toISOString(),
        earned: round2(r.earned),
        total: round2(r.total),
        percent: r.total > 0 ? round2((r.earned / r.total) * 100) : 0,
      })),
    earned,
    total,
    percent,
    levelKey: percent === null ? null : resolveLevel(percent, bands),
    competencies,
    heldBackProvisional: inTerm.length - counted.length,
  };
}

// ── Lens 2: understanding, per lesson, latest evidence ───────────────────────

interface LessonGroup {
  at: Date;
  lessonId: string | null;
  titleAr: string;
  earned: number;
  total: number;
  questionCount: number;
  objectives: ReportObjective[];
}

export function understandingForLessons(
  rows: readonly EvidenceRow[],
  describe: (objectiveId: string) => LessonInfo | null,
  overrides: ReadonlySet<string>,
  bands: readonly LevelBandInput[],
  supporting: ReadonlyMap<string, { practiceAttempts: number; gameAttempts: number }>,
): ReportLesson[] {
  // Oldest first, so a later paper overwrites an earlier one lesson by lesson.
  const usable = rows
    .filter(r => !r.isProvisional && evidenceAt(r) !== null)
    .sort((a, b) => (evidenceAt(a) as Date).getTime() - (evidenceAt(b) as Date).getTime());

  const latest = new Map<string, LessonGroup>();
  for (const r of usable) {
    const at = evidenceAt(r) as Date;
    const groups = new Map<string, LessonGroup>();
    for (const o of r.objectiveScores) {
      const info = describe(o.objectiveId);
      const lessonId = info?.lessonId ?? null;
      const key = lessonId ?? OTHER_KEY;
      const g = groups.get(key) ?? {
        at,
        lessonId,
        titleAr: lessonId !== null && info ? info.lessonTitleAr || info.titleAr : OTHER_LESSONS_AR,
        earned: 0,
        total: 0,
        questionCount: 0,
        objectives: [],
      };
      g.earned += o.earned;
      g.total += o.total;
      g.questionCount += o.questionCount;
      g.objectives.push({
        objectiveId: o.objectiveId,
        titleAr: info?.titleAr ?? "",
        earned: o.earned,
        total: o.total,
        percent: o.percent,
        questionCount: o.questionCount,
      });
      groups.set(key, g);
    }
    for (const [key, g] of groups) latest.set(key, g);
  }

  return [...latest.values()]
    .map((g): ReportLesson => {
      const percent = g.total > 0 ? round2((g.earned / g.total) * 100) : null;
      const computed =
        percent !== null && g.questionCount >= MIN_QUESTIONS_PER_COMPETENCY ? resolveLevel(percent, bands) : null;
      const overridden = g.lessonId !== null && overrides.has(g.lessonId);
      const state: ReportLesson["state"] = overridden ? "override" : computed !== null ? "level" : "insufficient";
      return {
        lessonId: g.lessonId,
        titleAr: g.titleAr,
        state,
        levelKey: state === "level" ? computed : null,
        computedLevelKey: computed,
        percent,
        questionCount: g.questionCount,
        lastAt: g.at.toISOString(),
        objectives: g.objectives,
        supporting: (g.lessonId !== null ? supporting.get(g.lessonId) : undefined) ?? { practiceAttempts: 0, gameAttempts: 0 },
      };
    })
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt) || a.titleAr.localeCompare(b.titleAr));
}

// ── The responsibility hint (beside a teacher's rating, never setting it) ────

export function responsibilityHint(
  rows: readonly HomeworkRow[],
  semester: Semester,
  now: Date,
): ResponsibilityHint {
  let due = 0;
  let onTime = 0;
  let late = 0;
  for (const r of rows) {
    if (r.dueAt.getTime() > now.getTime()) continue; // not due yet
    if (semesterOf(r.dueAt) !== semester) continue;
    due += 1;
    if (r.doneAt === null) continue;
    if (r.doneAt.getTime() <= r.dueAt.getTime()) onTime += 1;
    else late += 1;
  }
  return { due, onTime, late, missing: due - onTime - late };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/lib/__tests__/studentReport.test.ts`
Expected: all PASS.
If the import of `@workspace/student-report` fails to resolve, run `pnpm install` once more at the repo root so the workspace link exists.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/lib/studentReport.ts artifacts/api-server/src/lib/__tests__/studentReport.test.ts
git commit -m "feat(api): pure marks, understanding and responsibility computation for the student report

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
```

---

### Task 4: The data loaders and `GET /classes/:id/students/:studentId/report`

**Files:**
- Create: `artifacts/api-server/src/lib/studentReportData.ts`, `artifacts/api-server/src/routes/studentReport.ts`
- Modify: `artifacts/api-server/src/routes/index.ts`
- Test: `artifacts/api-server/src/routes/__tests__/studentReport.db.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 1–3, plus `findLiveClass` (`../lib/classOwnership.js`), `isUuid` (`../lib/classResource.ts`), `requireRosterConsent` (`../lib/rosterConsent.js`), `authMiddleware`, `requireRole`, `TEACHER_ROLES`, `AuthenticatedRequest` (`../middlewares/auth.js`), `getObjectiveById` (`@workspace/curriculum`).
- Produces: `findClassStudent`, `listClassStudents`, `loadEvidence`, `loadOverrides`, `loadSupporting`, `loadHomeworkRows`, `loadDefaultBands`, `loadRatings`, `loadNote` (all in `lib/studentReportData.ts`), and the router's default export.

- [ ] **Step 1: Write the loaders**

`artifacts/api-server/src/lib/studentReportData.ts`:

```ts
/**
 * The database side of the whole-student report: every read it needs, as small
 * queries returning the plain shapes lib/studentReport.ts computes from. Nothing
 * here decides anything — that is the pure module's job.
 *
 * Deliberately NOT shared with `GET /classes/:id/students/:studentId/record`
 * (routes/roster.ts): that route has no test, and changing it would be a risk
 * with no safety net. See the plan's «Decisions made while planning».
 */
import {
  attemptResults,
  attempts,
  classMemberships,
  db,
  evaluations,
  gameResults,
  homework,
  homeworkCompletions,
  homeworkSubmissions,
  levelBands,
  levelScales,
  masteryOverrides,
  mathPracticeResults,
  studentReportNotes,
  studentSkillRatings,
  students,
} from "@workspace/db";
import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import { isSkillKey, type Semester, type SkillKey, type SkillLevel } from "@workspace/student-report";
import type { LevelBandInput, ObjectiveScore } from "../modules/assessment/scoring.ts";
import type { EvidenceRow, HomeworkRow } from "./studentReport.ts";

export interface ClassStudent {
  id: string;
  displayName: string;
}

/** A live roster member of this class, owned by this teacher. Undefined for every other case. */
export async function findClassStudent(
  classId: string,
  studentId: string,
  teacherId: string,
): Promise<ClassStudent | undefined> {
  const [row] = await db
    .select({ id: students.id, displayName: students.displayName })
    .from(students)
    .innerJoin(
      classMemberships,
      and(eq(classMemberships.studentId, students.id), eq(classMemberships.classGroupId, classId)),
    )
    .where(and(eq(students.id, studentId), eq(students.teacherId, teacherId), isNull(students.archivedAt)))
    .limit(1);
  return row;
}

export async function listClassStudents(classId: string, teacherId: string): Promise<ClassStudent[]> {
  return db
    .select({ id: students.id, displayName: students.displayName })
    .from(students)
    .innerJoin(
      classMemberships,
      and(eq(classMemberships.studentId, students.id), eq(classMemberships.classGroupId, classId)),
    )
    .where(and(eq(students.teacherId, teacherId), isNull(students.archivedAt)))
    .orderBy(asc(students.displayName));
}

/**
 * The student's marked sittings in this class. Archived exams stay in (they
 * still count as evidence, as in `/classes/:id/mastery`); drafts and unmarked
 * sittings are out. A sitting exists only when the student has an attempt, so
 * the exam-audience filter the record route applies cannot exclude any row.
 */
export async function loadEvidence(classId: string, studentId: string): Promise<EvidenceRow[]> {
  const rows = await db
    .select({
      evaluationId: evaluations.id,
      title: evaluations.title,
      titleAr: evaluations.titleAr,
      submittedAt: attempts.submittedAt,
      gradedAt: attempts.gradedAt,
      earned: attemptResults.earnedMarks,
      total: attemptResults.totalMarks,
      isProvisional: attemptResults.isProvisional,
      competencyScores: attemptResults.competencyScores,
      objectiveScores: attemptResults.objectiveScores,
    })
    .from(attempts)
    .innerJoin(evaluations, eq(evaluations.id, attempts.evaluationId))
    .innerJoin(attemptResults, eq(attemptResults.attemptId, attempts.id))
    .where(
      and(
        eq(attempts.studentId, studentId),
        eq(evaluations.classGroupId, classId),
        ne(evaluations.status, "draft"),
        inArray(attempts.status, ["graded", "needs_review"]),
      ),
    );
  return rows.map(r => ({
    evaluationId: r.evaluationId,
    title: r.titleAr || r.title,
    submittedAt: r.submittedAt,
    gradedAt: r.gradedAt,
    earned: Number(r.earned),
    total: Number(r.total),
    isProvisional: r.isProvisional,
    competencyScores: (r.competencyScores ?? {}) as EvidenceRow["competencyScores"],
    objectiveScores: (r.objectiveScores ?? []) as ObjectiveScore[],
  }));
}

/** Lessons this teacher let this student through (the mastery gate's override). */
export async function loadOverrides(studentId: string, teacherId: string): Promise<Set<string>> {
  const rows = await db
    .select({ lessonId: masteryOverrides.lessonId })
    .from(masteryOverrides)
    .where(and(eq(masteryOverrides.studentId, studentId), eq(masteryOverrides.teacherId, teacherId)));
  return new Set(rows.map(r => r.lessonId));
}

/** Practice and game attempts per lesson: shown beside a level, never part of it. */
export async function loadSupporting(
  studentId: string,
): Promise<Map<string, { practiceAttempts: number; gameAttempts: number }>> {
  const out = new Map<string, { practiceAttempts: number; gameAttempts: number }>();
  const entry = (lessonId: string) => {
    const e = out.get(lessonId) ?? { practiceAttempts: 0, gameAttempts: 0 };
    out.set(lessonId, e);
    return e;
  };
  const practice = await db
    .select({ lessonId: mathPracticeResults.lessonId, attempts: mathPracticeResults.attempts })
    .from(mathPracticeResults)
    .where(eq(mathPracticeResults.studentId, studentId));
  for (const p of practice) entry(p.lessonId).practiceAttempts += p.attempts;
  const games = await db
    .select({ lessonId: gameResults.lessonId, attempts: gameResults.attempts })
    .from(gameResults)
    .where(eq(gameResults.studentId, studentId));
  for (const g of games) entry(g.lessonId).gameAttempts += g.attempts;
  return out;
}

/**
 * Per student: this class's live homework with when each was done. A tick is
 * `homework_completions`; a project homework (`requires_submission`) counts as
 * done only when `homework_submissions.submitted_at` is set. Both are keyed by
 * roster row, which is what a class member is.
 */
export async function loadHomeworkRows(
  classId: string,
  studentIds: readonly string[],
): Promise<Map<string, HomeworkRow[]>> {
  const out = new Map<string, HomeworkRow[]>(studentIds.map(id => [id, []]));
  if (studentIds.length === 0) return out;
  const work = await db
    .select({ id: homework.id, dueAt: homework.dueAt, requiresSubmission: homework.requiresSubmission })
    .from(homework)
    .where(and(eq(homework.classGroupId, classId), isNull(homework.archivedAt)));
  if (work.length === 0) return out;
  const hwIds = work.map(w => w.id);
  const ids = [...studentIds];
  const done = await db
    .select({ homeworkId: homeworkCompletions.homeworkId, studentId: homeworkCompletions.studentId, doneAt: homeworkCompletions.doneAt })
    .from(homeworkCompletions)
    .where(and(inArray(homeworkCompletions.homeworkId, hwIds), inArray(homeworkCompletions.studentId, ids)));
  const handedIn = await db
    .select({ homeworkId: homeworkSubmissions.homeworkId, studentId: homeworkSubmissions.studentId, submittedAt: homeworkSubmissions.submittedAt })
    .from(homeworkSubmissions)
    .where(and(inArray(homeworkSubmissions.homeworkId, hwIds), inArray(homeworkSubmissions.studentId, ids)));
  const tickAt = new Map(done.map(d => [`${d.homeworkId}:${d.studentId}`, d.doneAt]));
  const projectAt = new Map(handedIn.map(s => [`${s.homeworkId}:${s.studentId}`, s.submittedAt]));
  for (const studentId of ids) {
    const rows = out.get(studentId) as HomeworkRow[];
    for (const w of work) {
      const key = `${w.id}:${studentId}`;
      rows.push({ dueAt: w.dueAt, doneAt: (w.requiresSubmission ? projectAt.get(key) : tickAt.get(key)) ?? null });
    }
  }
  return out;
}

/** The default level scale's bands (empty when none is seeded: levels then read as absent, never wrong). */
export async function loadDefaultBands(): Promise<LevelBandInput[]> {
  const [scale] = await db
    .select({ id: levelScales.id })
    .from(levelScales)
    .where(and(eq(levelScales.scope, "system"), eq(levelScales.isDefault, true)))
    .limit(1);
  if (!scale) return [];
  const bands = await db.select().from(levelBands).where(eq(levelBands.scaleId, scale.id));
  return bands.map(b => ({ key: b.key, minPercent: Number(b.minPercent), maxPercent: Number(b.maxPercent) }));
}

export type Ratings = Partial<Record<SkillKey, SkillLevel>>;

/** A teacher's ratings for a semester, by student. An unrated skill is simply absent. */
export async function loadRatings(
  classId: string,
  semester: Semester,
  studentIds: readonly string[],
): Promise<Map<string, Ratings>> {
  const out = new Map<string, Ratings>(studentIds.map(id => [id, {}]));
  if (studentIds.length === 0) return out;
  const rows = await db
    .select({ studentId: studentSkillRatings.studentId, skill: studentSkillRatings.skill, level: studentSkillRatings.level })
    .from(studentSkillRatings)
    .where(
      and(
        eq(studentSkillRatings.classGroupId, classId),
        eq(studentSkillRatings.semester, semester),
        inArray(studentSkillRatings.studentId, [...studentIds]),
      ),
    );
  for (const r of rows) {
    // A row naming a skill this code no longer knows is left out, never shown as something else.
    if (isSkillKey(r.skill) && (r.level === 1 || r.level === 2 || r.level === 3 || r.level === 4)) {
      (out.get(r.studentId) as Ratings)[r.skill] = r.level;
    }
  }
  return out;
}

export async function loadNote(classId: string, studentId: string, semester: Semester): Promise<string> {
  const [row] = await db
    .select({ note: studentReportNotes.note })
    .from(studentReportNotes)
    .where(
      and(
        eq(studentReportNotes.classGroupId, classId),
        eq(studentReportNotes.studentId, studentId),
        eq(studentReportNotes.semester, semester),
      ),
    )
    .limit(1);
  return row?.note ?? "";
}
```

- [ ] **Step 2: Write the failing route test (read side)**

`artifacts/api-server/src/routes/__tests__/studentReport.db.test.ts`:

```ts
/**
 * The whole-student report over HTTP, against a real database. What it must
 * never do: answer a different teacher, an archived class, a student of another
 * class or an archived student with anything but the SAME 404; store a rating
 * outside the five skills, four levels and two semesters; or let a typed rating
 * become a default for a student nobody rated.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { seedExams, type ExamWorld } from "../../test-support/seedExams.ts";

const RANDOM_UUID = "7c1f3a52-0d4e-4b8a-9c36-2e5f8a1b7d90";

describeDb("the whole-student report over HTTP, against a real database", () => {
  let db: TestDb;
  let on: TestServer;
  let w: FamilyWorld;
  let x: ExamWorld;
  let archivedClass: string;

  const q = async <T extends Record<string, unknown>>(text: string, params: unknown[] = []) =>
    (await db.pool.query<T>(text, params)).rows;

  /** A roster row of t1's, a member of class c1 unless told otherwise. */
  const rosterRow = async (name: string, opts: { archived?: boolean; inClass?: string | null } = {}) => {
    const id = (
      await q<{ id: string }>(
        `INSERT INTO students (teacher_id, display_name, archived_at) VALUES ($1, $2, CASE WHEN $3::boolean THEN now() END) RETURNING id`,
        [w.users.t1, name, opts.archived ?? false],
      )
    )[0].id;
    const classId = opts.inClass === undefined ? w.classes.c1 : opts.inClass;
    if (classId) await q(`INSERT INTO class_memberships (class_group_id, student_id) VALUES ($1, $2)`, [classId, id]);
    return id;
  };

  const report = (userId: string | undefined, classId: string, studentId: string, query = "") =>
    call(on, "GET", `/classes/${classId}/students/${studentId}/report${query}`, userId);

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    x = await seedExams(db.pool, w);
    // Writes under /classes need the roster consent the other DB tests also give.
    await q(`UPDATE users SET roster_consent_at = now() WHERE id = ANY($1::uuid[])`, [[w.users.t1, w.users.t2]]);
    archivedClass = (
      await q<{ id: string }>(
        `INSERT INTO class_groups (teacher_id, name, subject_id, subject_ids, archived_at)
         VALUES ($1, 'archived', 'mathematics', '["mathematics"]'::jsonb, now()) RETURNING id`,
        [w.users.t1],
      )
    )[0].id;
    on = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await on?.stop();
    await db?.drop();
  });

  describe("GET report: who may call, and the one 404", () => {
    it("401 without a token; 403 for a parent and a student", async () => {
      const s = await rosterRow("سلمى");
      assert.equal((await report(undefined, w.classes.c1, s)).status, 401);
      assert.equal((await report(w.users.parentA, w.classes.c1, s)).status, 403);
      assert.equal((await report(w.users.studentA, w.classes.c1, s)).status, 403);
    });

    it("404 alike for another teacher, a malformed id, a missing id, an archived class, a student of another class and an archived student", async () => {
      const s = await rosterRow("هديل");
      const elsewhere = await rosterRow("ليان", { inClass: null });
      const archived = await rosterRow("رند", { archived: true });
      const inArchivedClass = await rosterRow("جنى", { inClass: archivedClass });
      const refusals = [
        await report(w.users.t2, w.classes.c1, s),
        await report(w.users.t1, "not-a-uuid", s),
        await report(w.users.t1, w.classes.c1, "not-a-uuid"),
        await report(w.users.t1, RANDOM_UUID, s),
        await report(w.users.t1, w.classes.c1, RANDOM_UUID),
        await report(w.users.t1, archivedClass, inArchivedClass),
        await report(w.users.t1, w.classes.c1, elsewhere),
        await report(w.users.t1, w.classes.c1, archived),
      ];
      for (const r of refusals) assert.equal(r.status, 404, r.text);
      assert.equal(new Set(refusals.map(r => r.text)).size <= 2, true, "refusals must not say which condition failed");
    });

    it("400 for a semester that is not 1 or 2", async () => {
      const s = await rosterRow("دانة");
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=3")).status, 400);
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=x")).status, 400);
    });
  });

  describe("GET report: what it returns", () => {
    it("a student nobody marked or rated: no marks, no lessons, no ratings, no note", async () => {
      const s = await rosterRow("آلاء");
      const r = await report(w.users.t1, w.classes.c1, s, "?semester=1");
      assert.equal(r.status, 200, r.text);
      assert.equal(r.json.student.id, s);
      assert.equal(r.json.semester, 1);
      assert.equal(r.json.marks.percent, null);
      assert.deepEqual(r.json.marks.exams, []);
      assert.deepEqual(r.json.understanding.lessons, []);
      assert.deepEqual(r.json.skills.ratings, {});
      assert.deepEqual(r.json.skills.responsibility, { due: 0, onTime: 0, late: 0, missing: 0 });
      assert.equal(r.json.note, "");
    });

    it("a marked paper feeds the marks lens by semester, and understanding regardless of semester", async () => {
      const s = await rosterRow("بيان");
      const attempt = (
        await q<{ id: string }>(
          `INSERT INTO attempts (evaluation_id, student_id, status, submitted_at)
           VALUES ($1, $2, 'graded', '2027-02-10T09:00:00Z') RETURNING id`,
          [x.exams.exReleased, s],
        )
      )[0].id;
      await q(
        `INSERT INTO attempt_results (attempt_id, earned_marks, total_marks, percent, competency_scores, objective_scores)
         VALUES ($1, 3, 4, 75, $2::jsonb, $3::jsonb)`,
        [
          attempt,
          JSON.stringify({ knowledge: { earned: 3, total: 4, percent: 75, questionCount: 4, sufficient: true } }),
          JSON.stringify([
            { objectiveId: "no-such-objective", earned: 3, total: 4, percent: 75, questionCount: 4, marksLost: 1, bloomsRank: 1 },
          ]),
        ],
      );

      const second = await report(w.users.t1, w.classes.c1, s, "?semester=2");
      assert.equal(second.json.marks.percent, 75);
      assert.equal(second.json.marks.levelKey, "proficient");
      assert.equal(second.json.marks.competencies.find((c: any) => c.key === "knowledge").percent, 75);
      assert.equal(second.json.understanding.lessons.length, 1);
      assert.equal(second.json.understanding.lessons[0].lessonId, null);
      assert.equal(second.json.understanding.lessons[0].titleAr, "دروس أخرى");

      const first = await report(w.users.t1, w.classes.c1, s, "?semester=1");
      assert.equal(first.json.marks.percent, null, "the paper was handed in during semester 2");
      assert.equal(first.json.understanding.lessons.length, 1, "understanding is not filtered by semester");
    });
  });
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `cd artifacts/api-server && pnpm build && node --experimental-strip-types --test --test-concurrency=1 src/routes/__tests__/studentReport.db.test.ts`
Expected: FAIL (404 on the report route, because it does not exist yet). If no database is configured the suite skips with a pointer: set `TEST_DATABASE_URL` to a **throwaway** Postgres first, never a real one. If no Postgres is available in this environment, state that plainly and rely on CI (`REQUIRE_DB_TESTS=true` makes CI fail rather than skip); still continue, since the pure logic is already pinned by Task 3.

- [ ] **Step 4: Write the router with the report route**

`artifacts/api-server/src/routes/studentReport.ts`:

```ts
/**
 * The whole-student report: marks, per-lesson understanding and five
 * teacher-rated skills for one student, plus the class grid that rates them.
 * Teacher-only in phase 1 — see docs/superpowers/specs/2026-12-04-student-report-design.md.
 *
 * Mounted at the root of /api, so nothing here is a bare `router.use`: each
 * route carries its own guards. Every refusal is the same 404 for the reason
 * routes/roster.ts gives: "exists but not yours" must not be distinguishable.
 */
import { Router } from "express";
import { getObjectiveById } from "@workspace/curriculum";
import { parseSemesterParam, type StudentReport } from "@workspace/student-report";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { requireRosterConsent } from "../lib/rosterConsent.js";
import { findLiveClass } from "../lib/classOwnership.js";
import { isUuid } from "../lib/classResource.ts";
import { logger } from "../lib/logger.js";
import {
  marksForSemester,
  responsibilityHint,
  understandingForLessons,
  type LessonInfo,
} from "../lib/studentReport.ts";
import {
  findClassStudent,
  loadDefaultBands,
  loadEvidence,
  loadHomeworkRows,
  loadNote,
  loadOverrides,
  loadRatings,
  loadSupporting,
} from "../lib/studentReportData.ts";

const router = Router();

const guards = [authMiddleware, requireRole(...TEACHER_ROLES), requireRosterConsent];

type Res = Parameters<Parameters<typeof router.get>[1]>[1];

function fail(res: Res, err: unknown, action: string): void {
  logger.error({ err }, `${action} failed`);
  res.status(500).json({ error: `Failed to ${action}` });
}

/** How the catalog describes an objective: the lesson it belongs to, never a title match. */
const describeObjective = (objectiveId: string): LessonInfo | null => {
  const o = getObjectiveById(objectiveId);
  return o
    ? { titleAr: o.descriptionAr || o.description, lessonId: o.lessonId, lessonTitleAr: o.lessonTitleAr || o.lessonTitle }
    : null;
};

router.get("/classes/:id/students/:studentId/report", ...guards, async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const studentId = req.params["studentId"] as string;
    const teacherId = req.user!.id;
    const now = new Date();

    const semester = parseSemesterParam(req.query["semester"], now);
    if (semester === null) {
      res.status(400).json({ error: "semester must be 1 or 2" });
      return;
    }
    if (!isUuid(classId) || !isUuid(studentId)) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    const group = await findLiveClass(classId, teacherId);
    if (!group) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    const student = await findClassStudent(classId, studentId, teacherId);
    if (!student) {
      res.status(404).json({ error: "Student not found" });
      return;
    }

    const [evidence, overrides, supporting, bands, homeworkByStudent, ratingsByStudent, note] = await Promise.all([
      loadEvidence(classId, studentId),
      loadOverrides(studentId, teacherId),
      loadSupporting(studentId),
      loadDefaultBands(),
      loadHomeworkRows(classId, [studentId]),
      loadRatings(classId, semester, [studentId]),
      loadNote(classId, studentId, semester),
    ]);

    const body: StudentReport = {
      student,
      className: group.nameAr || group.name,
      semester,
      marks: marksForSemester(evidence, semester, bands),
      understanding: { lessons: understandingForLessons(evidence, describeObjective, overrides, bands, supporting) },
      skills: {
        ratings: ratingsByStudent.get(studentId) ?? {},
        responsibility: responsibilityHint(homeworkByStudent.get(studentId) ?? [], semester, now),
      },
      note,
    };
    res.json(body);
  } catch (err) {
    fail(res, err, "load the student report");
  }
});

export default router;
```

- [ ] **Step 5: Mount it**

Edit `artifacts/api-server/src/routes/index.ts`:
- After the line `import rosterRouter from "./roster";` add `import studentReportRouter from "./studentReport";`
- After the line `router.use(rosterRouter);` add:

```ts
// The whole-student report: path-scoped routes under /classes, each with its own guards.
router.use(studentReportRouter);
```

- [ ] **Step 6: Run the tests and the typecheck**

Run: `cd artifacts/api-server && pnpm build && node --experimental-strip-types --test --test-concurrency=1 src/routes/__tests__/studentReport.db.test.ts src/routes/__tests__/mountOrder.test.ts`
Expected: PASS (or the DB suite skipped with its pointer when no database is configured; say which).
Run: `pnpm run typecheck`
Expected: clean. If `loadEvidence`'s `inArray(attempts.status, [...])` complains about the literal types, annotate the array as `const marked: AttemptStatus[] = ["graded", "needs_review"]` with `import type { AttemptStatus } from "@workspace/db"`.

- [ ] **Step 7: Commit**

```bash
git add artifacts/api-server/src/lib/studentReportData.ts artifacts/api-server/src/routes/studentReport.ts artifacts/api-server/src/routes/index.ts artifacts/api-server/src/routes/__tests__/studentReport.db.test.ts
git commit -m "feat(api): GET /classes/:id/students/:studentId/report

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
```

---

### Task 5: The grid and the two write routes

**Files:**
- Modify: `artifacts/api-server/src/routes/studentReport.ts`, `artifacts/api-server/src/lib/studentReportData.ts`, `artifacts/api-server/src/routes/__tests__/studentReport.db.test.ts`

**Interfaces:**
- Consumes: Task 4's loaders; `parseRatingBody`, `parseNoteBody`, `isSkillKey`, `SkillGrid` from `@workspace/student-report`.
- Produces: `saveRating(classId, studentId, semester, skill, level, teacherId)`, `saveNote(classId, studentId, semester, note, teacherId)` in `lib/studentReportData.ts`; routes `GET /classes/:id/skill-ratings`, `PUT /classes/:id/students/:studentId/skill-ratings/:skill`, `PUT /classes/:id/students/:studentId/report-note`.

- [ ] **Step 1: Add the failing tests**

Append inside the outer `describeDb(...)` block of `studentReport.db.test.ts` (before its closing `});`):

```ts
  describe("PUT skill rating", () => {
    const rate = (userId: string | undefined, classId: string, studentId: string, skill: string, body: unknown) =>
      call(on, "PUT", `/classes/${classId}/students/${studentId}/skill-ratings/${skill}`, userId, body);
    const stored = (studentId: string, skill: string) =>
      q<{ level: number; rated_by: string }>(
        `SELECT level, rated_by FROM student_skill_ratings WHERE student_id = $1 AND skill = $2`,
        [studentId, skill],
      );

    it("stores a rating, updates it in place, and a double submit leaves one row", async () => {
      const s = await rosterRow("نور");
      assert.equal((await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: 3 })).status, 200);
      assert.equal((await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: 3 })).status, 200);
      assert.deepEqual(await stored(s, "teamwork"), [{ level: 3, rated_by: w.users.t1 }]);
      assert.equal((await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: 4 })).status, 200);
      assert.deepEqual((await stored(s, "teamwork")).map(r => r.level), [4]);
    });

    it("level null returns the cell to unrated by deleting the row, and the report then shows no rating", async () => {
      const s = await rosterRow("ريم");
      await rate(w.users.t1, w.classes.c1, s, "leadership", { semester: 1, level: 2 });
      assert.equal((await rate(w.users.t1, w.classes.c1, s, "leadership", { semester: 1, level: null })).status, 200);
      assert.deepEqual(await stored(s, "leadership"), []);
      const r = await report(w.users.t1, w.classes.c1, s, "?semester=1");
      assert.deepEqual(r.json.skills.ratings, {}, "a blank is unrated, never a default level");
    });

    it("keeps each semester separate", async () => {
      const s = await rosterRow("لجين");
      await rate(w.users.t1, w.classes.c1, s, "communication", { semester: 1, level: 1 });
      await rate(w.users.t1, w.classes.c1, s, "communication", { semester: 2, level: 4 });
      assert.deepEqual((await report(w.users.t1, w.classes.c1, s, "?semester=1")).json.skills.ratings, { communication: 1 });
      assert.deepEqual((await report(w.users.t1, w.classes.c1, s, "?semester=2")).json.skills.ratings, { communication: 4 });
    });

    it("400 for a skill outside the five, a level outside 1 to 4, and a semester outside 1 or 2, storing nothing", async () => {
      const s = await rosterRow("هبة");
      const bad = [
        await rate(w.users.t1, w.classes.c1, s, "swimming", { semester: 1, level: 3 }),
        await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: 5 }),
        await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: 0 }),
        await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 3, level: 3 }),
        await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1 }),
        await rate(w.users.t1, w.classes.c1, s, "teamwork", "3"),
      ];
      for (const r of bad) assert.equal(r.status, 400, r.text);
      assert.equal((await q(`SELECT 1 FROM student_skill_ratings WHERE student_id = $1`, [s])).length, 0);
    });

    it("404 alike, and writes nothing, for another teacher, an archived class, another class's student and an archived student", async () => {
      const s = await rosterRow("سجى");
      const elsewhere = await rosterRow("شهد", { inClass: null });
      const archived = await rosterRow("غدير", { archived: true });
      const inArchivedClass = await rosterRow("ميار", { inClass: archivedClass });
      const body = { semester: 1, level: 2 };
      const refusals = [
        await rate(w.users.t2, w.classes.c1, s, "teamwork", body),
        await rate(w.users.t1, archivedClass, inArchivedClass, "teamwork", body),
        await rate(w.users.t1, w.classes.c1, elsewhere, "teamwork", body),
        await rate(w.users.t1, w.classes.c1, archived, "teamwork", body),
        await rate(w.users.t1, "not-a-uuid", s, "teamwork", body),
      ];
      for (const r of refusals) assert.equal(r.status, 404, r.text);
      assert.equal((await q(`SELECT 1 FROM student_skill_ratings WHERE student_id = ANY($1::uuid[])`, [[s, elsewhere, archived, inArchivedClass]])).length, 0);
    });

    it("401 without a token and 403 for a parent", async () => {
      const s = await rosterRow("إسراء");
      assert.equal((await rate(undefined, w.classes.c1, s, "teamwork", { semester: 1, level: 2 })).status, 401);
      assert.equal((await rate(w.users.parentA, w.classes.c1, s, "teamwork", { semester: 1, level: 2 })).status, 403);
    });
  });

  describe("PUT report note", () => {
    const putNote = (userId: string | undefined, classId: string, studentId: string, body: unknown) =>
      call(on, "PUT", `/classes/${classId}/students/${studentId}/report-note`, userId, body);

    it("stores the trimmed note, shows it in the report, replaces it, and clears it when empty", async () => {
      const s = await rosterRow("تالا");
      assert.equal((await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "  قادت المجموعة بثقة  " })).status, 200);
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=1")).json.note, "قادت المجموعة بثقة");
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=2")).json.note, "", "the other semester has none");
      await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "ملاحظة جديدة" });
      assert.equal((await q(`SELECT 1 FROM student_report_notes WHERE student_id = $1`, [s])).length, 1);
      await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "" });
      assert.equal((await q(`SELECT 1 FROM student_report_notes WHERE student_id = $1`, [s])).length, 0);
    });

    it("accepts 600 characters and refuses 601; stores markup as plain text", async () => {
      const s = await rosterRow("ياسمين");
      assert.equal((await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "ب".repeat(600) })).status, 200);
      assert.equal((await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "ب".repeat(601) })).status, 400);
      await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "<script>x</script>" });
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=1")).json.note, "<script>x</script>");
    });

    it("404 alike, and writes nothing, for another teacher's class and an archived student", async () => {
      const s = await rosterRow("ضحى");
      const archived = await rosterRow("عبير", { archived: true });
      assert.equal((await putNote(w.users.t2, w.classes.c1, s, { semester: 1, note: "x" })).status, 404);
      assert.equal((await putNote(w.users.t1, w.classes.c1, archived, { semester: 1, note: "x" })).status, 404);
      assert.equal((await q(`SELECT 1 FROM student_report_notes WHERE student_id = ANY($1::uuid[])`, [[s, archived]])).length, 0);
    });
  });

  describe("GET skill-ratings (the class grid)", () => {
    const grid = (userId: string | undefined, classId: string, query = "") =>
      call(on, "GET", `/classes/${classId}/skill-ratings${query}`, userId);

    it("lists the live students of the class with their ratings, and not archived or other-class students", async () => {
      const a = await rosterRow("أمل");
      const b = await rosterRow("بسمة");
      const archived = await rosterRow("جود", { archived: true });
      const elsewhere = await rosterRow("دعاء", { inClass: null });
      await call(on, "PUT", `/classes/${w.classes.c1}/students/${a}/skill-ratings/teamwork`, w.users.t1, { semester: 1, level: 3 });
      const r = await grid(w.users.t1, w.classes.c1, "?semester=1");
      assert.equal(r.status, 200, r.text);
      const ids = (r.json.students as any[]).map(s => s.studentId);
      assert.ok(ids.includes(a) && ids.includes(b));
      assert.ok(!ids.includes(archived) && !ids.includes(elsewhere));
      assert.deepEqual((r.json.students as any[]).find(s => s.studentId === a).ratings, { teamwork: 3 });
      assert.deepEqual((r.json.students as any[]).find(s => s.studentId === b).ratings, {});
    });

    it("404 for another teacher and an archived class; 400 for a bad semester; 401 without a token", async () => {
      assert.equal((await grid(w.users.t2, w.classes.c1)).status, 404);
      assert.equal((await grid(w.users.t1, archivedClass)).status, 404);
      assert.equal((await grid(w.users.t1, w.classes.c1, "?semester=9")).status, 400);
      assert.equal((await grid(undefined, w.classes.c1)).status, 401);
    });
  });
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd artifacts/api-server && pnpm build && node --experimental-strip-types --test --test-concurrency=1 src/routes/__tests__/studentReport.db.test.ts`
Expected: the new tests FAIL (404 on routes that do not exist yet).

- [ ] **Step 3: Add the writers**

Append to `artifacts/api-server/src/lib/studentReportData.ts` (add `studentReportNotes`/`studentSkillRatings` are already imported; add `sql` to the drizzle import: change `import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";` to `import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";`):

```ts

/** Rate one skill, or return it to unrated (`level: null` deletes the row). Idempotent. */
export async function saveRating(
  classId: string,
  studentId: string,
  semester: Semester,
  skill: SkillKey,
  level: SkillLevel | null,
  teacherId: string,
): Promise<void> {
  if (level === null) {
    await db
      .delete(studentSkillRatings)
      .where(
        and(
          eq(studentSkillRatings.classGroupId, classId),
          eq(studentSkillRatings.studentId, studentId),
          eq(studentSkillRatings.semester, semester),
          eq(studentSkillRatings.skill, skill),
        ),
      );
    return;
  }
  await db
    .insert(studentSkillRatings)
    .values({ studentId, classGroupId: classId, semester, skill, level, ratedBy: teacherId })
    .onConflictDoUpdate({
      target: [
        studentSkillRatings.studentId,
        studentSkillRatings.classGroupId,
        studentSkillRatings.semester,
        studentSkillRatings.skill,
      ],
      set: { level, ratedBy: teacherId, updatedAt: sql`now()` },
    });
}

/** The semester's note; an empty note deletes it. */
export async function saveNote(
  classId: string,
  studentId: string,
  semester: Semester,
  note: string,
  teacherId: string,
): Promise<void> {
  if (note === "") {
    await db
      .delete(studentReportNotes)
      .where(
        and(
          eq(studentReportNotes.classGroupId, classId),
          eq(studentReportNotes.studentId, studentId),
          eq(studentReportNotes.semester, semester),
        ),
      );
    return;
  }
  await db
    .insert(studentReportNotes)
    .values({ studentId, classGroupId: classId, semester, note, updatedBy: teacherId })
    .onConflictDoUpdate({
      target: [studentReportNotes.studentId, studentReportNotes.classGroupId, studentReportNotes.semester],
      set: { note, updatedBy: teacherId, updatedAt: sql`now()` },
    });
}
```

- [ ] **Step 4: Add the three routes**

Edit `artifacts/api-server/src/routes/studentReport.ts`.

Change the `@workspace/student-report` import line to:

```ts
import {
  isSkillKey,
  parseNoteBody,
  parseRatingBody,
  parseSemesterParam,
  type SkillGrid,
  type StudentReport,
} from "@workspace/student-report";
```

Change the `studentReportData.ts` import block to also import `listClassStudents`, `saveNote`, `saveRating`:

```ts
import {
  findClassStudent,
  listClassStudents,
  loadDefaultBands,
  loadEvidence,
  loadHomeworkRows,
  loadNote,
  loadOverrides,
  loadRatings,
  loadSupporting,
  saveNote,
  saveRating,
} from "../lib/studentReportData.ts";
```

Insert before `export default router;`:

```ts
router.get("/classes/:id/skill-ratings", ...guards, async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const teacherId = req.user!.id;
    const now = new Date();
    const semester = parseSemesterParam(req.query["semester"], now);
    if (semester === null) {
      res.status(400).json({ error: "semester must be 1 or 2" });
      return;
    }
    if (!isUuid(classId) || !(await findLiveClass(classId, teacherId))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    const members = await listClassStudents(classId, teacherId);
    const ids = members.map(m => m.id);
    const [ratings, homework] = await Promise.all([loadRatings(classId, semester, ids), loadHomeworkRows(classId, ids)]);
    const body: SkillGrid = {
      semester,
      students: members.map(m => ({
        studentId: m.id,
        displayName: m.displayName,
        ratings: ratings.get(m.id) ?? {},
        responsibility: responsibilityHint(homework.get(m.id) ?? [], semester, now),
      })),
    };
    res.json(body);
  } catch (err) {
    fail(res, err, "load the skill grid");
  }
});

/** The class and the student, or the one 404. Writes and reads use the same check. */
async function ownedStudent(req: AuthenticatedRequest) {
  const classId = req.params["id"] as string;
  const studentId = req.params["studentId"] as string;
  const teacherId = req.user!.id;
  if (!isUuid(classId) || !isUuid(studentId)) return null;
  if (!(await findLiveClass(classId, teacherId))) return null;
  const student = await findClassStudent(classId, studentId, teacherId);
  return student ? { classId, studentId, teacherId } : null;
}

router.put("/classes/:id/students/:studentId/skill-ratings/:skill", ...guards, async (req: AuthenticatedRequest, res) => {
  try {
    const skill = req.params["skill"];
    const parsed = parseRatingBody(req.body);
    // Ownership first: a bad body must not let a stranger tell a real student from a missing one.
    const owned = await ownedStudent(req);
    if (!owned) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    if (!isSkillKey(skill)) {
      res.status(400).json({ error: "Unknown skill" });
      return;
    }
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    await saveRating(owned.classId, owned.studentId, parsed.value.semester, skill, parsed.value.level, owned.teacherId);
    res.json({ ok: true, skill, semester: parsed.value.semester, level: parsed.value.level });
  } catch (err) {
    fail(res, err, "save the rating");
  }
});

router.put("/classes/:id/students/:studentId/report-note", ...guards, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseNoteBody(req.body);
    const owned = await ownedStudent(req);
    if (!owned) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    await saveNote(owned.classId, owned.studentId, parsed.value.semester, parsed.value.note, owned.teacherId);
    res.json({ ok: true, semester: parsed.value.semester, note: parsed.value.note });
  } catch (err) {
    fail(res, err, "save the note");
  }
});
```

- [ ] **Step 5: Run the tests and the typecheck**

Run: `cd artifacts/api-server && pnpm build && node --experimental-strip-types --test --test-concurrency=1 src/routes/__tests__/studentReport.db.test.ts`
Expected: all PASS.
Run: `pnpm run typecheck`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add artifacts/api-server/src/lib/studentReportData.ts artifacts/api-server/src/routes/studentReport.ts artifacts/api-server/src/routes/__tests__/studentReport.db.test.ts
git commit -m "feat(api): the class skill grid and the rating and note writes

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
```

---

### Task 6: Verify PR 1 as CI would, write the log entry, open the draft PR

**Files:**
- Modify: `docs/status-log.md` (top)

- [ ] **Step 1: Read how the log's entries are headed**

Run: `sed -n 1,40p docs/status-log.md`
Expected: you see the heading style and date format of the newest entries. Mirror it exactly.

- [ ] **Step 2: Add the write-up at the TOP of the log**

Add an entry titled «The whole-student report: the API (PR 1 of 3)» in the log's own style, dated 2026-12-04, stating: what was built (the package, two tables with owner-only RLS, four routes), what was verified (name each command and result from Step 3, and whether the DB tests ran locally or only in CI), and the known limits: no screen yet, teacher-only, an override on a lesson with no exam evidence is not listed, semester marks are summed without per-paper demotion, and `GET .../record` was deliberately not refactored. Do **not** edit `STATUS.md` (nothing in it stops being true).

- [ ] **Step 3: Run what CI runs**

Run each and record the real result:

```bash
pnpm run typecheck
pnpm --filter @workspace/student-report test
pnpm --filter @workspace/db run generate
cd artifacts/api-server && pnpm build && pnpm test
cd ../mobile && pnpm test
```

Expected: typecheck clean; package tests pass; `generate` reports nothing to migrate; api-server tests pass (DB-backed ones skipped with a pointer if no `TEST_DATABASE_URL`); mobile tests pass (this PR does not touch mobile, but its package.json changed).
Also run `git diff --stat origin/main..HEAD` and confirm no line reads `Bin N -> M bytes`.

- [ ] **Step 4: Commit and push**

```bash
git add docs/status-log.md
git commit -m "docs: status-log entry for the student report API

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
git push -u origin claude/peaceful-curie-srtvl2
```

- [ ] **Step 5: Open the draft PR**

Check the repository for a PR template and mirror its headings. Create the PR as a **draft** titled «Student report (1/3): the API». The body states what the PR does, that nothing is visible to users yet, what ran locally versus only in CI, and the six «Decisions made while planning». End the body with the two attribution lines. Then subscribe to the PR's activity.

---

# PR 2 — the screens

Before starting: PR 1 must be merged. Restart the branch from the latest `main` under the same name (the session's git rules cover this), and run `pnpm install`.

### Task 7: View helpers and the API calls

**Files:**
- Create: `artifacts/mobile/services/studentReportView.ts`, `artifacts/mobile/services/studentReport.ts`
- Test: `artifacts/mobile/services/__tests__/studentReportView.test.ts`

**Interfaces:**
- Consumes: `@workspace/student-report`; `arCountPhrase` from `./arCount.ts`; `toArabicDigits` from `./labFormat.ts`; `apiFetch` from `./apiClient.ts`; `RosterError` from `./roster.ts`.
- Produces: `cellLabel(level, isAr)`, `skillLabel(key, isAr)`, `levelFillOpacity(level)`, `responsibilityHintText(h, isAr)`, `lessonEvidenceLine(lesson, isAr, dateLabel)`, `supportingLine(s, isAr)`, `withRating(ratings, skill, level)`; and in `studentReport.ts`: `getStudentReport(classId, studentId, semester)`, `getSkillGrid(classId, semester)`, `putSkillRating(classId, studentId, skill, semester, level)`, `putReportNote(classId, studentId, semester, note)`.

- [ ] **Step 1: Write the failing test**

`artifacts/mobile/services/__tests__/studentReportView.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  cellLabel,
  levelFillOpacity,
  lessonEvidenceLine,
  responsibilityHintText,
  skillLabel,
  supportingLine,
  withRating,
} from '../studentReportView.ts';
import type { ReportLesson } from '@workspace/student-report';

describe('cellLabel', () => {
  it('names a level, and says «لم يُقيَّم بعد» for an unrated cell, never a default', () => {
    assert.equal(cellLabel(3, true), 'متمكّن');
    assert.equal(cellLabel(1, false), 'Needs support');
    assert.equal(cellLabel(null, true), 'لم يُقيَّم بعد');
    assert.equal(cellLabel(null, false), 'Not rated yet');
  });
});

describe('skillLabel', () => {
  it('reads from the shared list in either language', () => {
    assert.equal(skillLabel('leadership', true), 'القيادة والمبادرة');
    assert.equal(skillLabel('teamwork', false), 'Teamwork');
  });
});

describe('levelFillOpacity', () => {
  it('grows with the level and is zero for unrated', () => {
    const o = [null, 1, 2, 3, 4].map(l => levelFillOpacity(l as 1 | 2 | 3 | 4 | null));
    assert.equal(o[0], 0);
    for (let i = 1; i < o.length; i++) assert.ok(o[i] > o[i - 1], `level ${i}`);
    assert.ok(o[4] <= 1);
  });
});

describe('responsibilityHintText', () => {
  it('is empty when no homework has fallen due, so no hint is drawn', () => {
    assert.equal(responsibilityHintText({ due: 0, onTime: 0, late: 0, missing: 0 }, true), '');
  });

  it('says how many were handed in on time out of those due, in Arabic digits for Arabic', () => {
    const h = { due: 9, onTime: 8, late: 1, missing: 0 };
    assert.equal(responsibilityHintText(h, true), '٨/٩ واجبات في وقتها');
    assert.equal(responsibilityHintText(h, false), '8/9 homework on time');
  });
});

describe('lessonEvidenceLine', () => {
  const lesson = (over: Partial<ReportLesson> = {}): ReportLesson => ({
    lessonId: 'L1',
    titleAr: 'الدرس الأول',
    state: 'level',
    levelKey: 'proficient',
    computedLevelKey: 'proficient',
    percent: 75,
    questionCount: 4,
    lastAt: '2026-11-20T09:00:00.000Z',
    objectives: [],
    supporting: { practiceAttempts: 0, gameAttempts: 0 },
    ...over,
  });
  const date = (iso: string) => iso.slice(0, 10);

  it('gives the question count and the date of the last attempt', () => {
    assert.equal(lessonEvidenceLine(lesson(), false, date), '4 questions · last attempt 2026-11-20');
    assert.match(lessonEvidenceLine(lesson(), true, date), /٤ أسئلة · آخر محاولة 2026-11-20/);
  });

  it('uses the singular for one question', () => {
    assert.match(lessonEvidenceLine(lesson({ questionCount: 1 }), true, date), /^سؤال واحد/);
  });
});

describe('supportingLine', () => {
  it('is empty with no practice or games, and lists what exists otherwise', () => {
    assert.equal(supportingLine({ practiceAttempts: 0, gameAttempts: 0 }, true), '');
    assert.equal(supportingLine({ practiceAttempts: 4, gameAttempts: 0 }, false), '4 practice attempts');
    // Exactly two takes the Arabic dual, which carries no digit.
    assert.equal(supportingLine({ practiceAttempts: 4, gameAttempts: 2 }, true), '٤ محاولات تدريب · محاولتا لعب');
  });
});

describe('withRating (the optimistic update)', () => {
  it('sets, replaces and clears one skill without touching the others or the input', () => {
    const before = { teamwork: 2 as const };
    const set = withRating(before, 'leadership', 3);
    assert.deepEqual(set, { teamwork: 2, leadership: 3 });
    assert.deepEqual(before, { teamwork: 2 });
    assert.deepEqual(withRating(set, 'teamwork', null), { leadership: 3 });
    assert.deepEqual(withRating(set, 'teamwork', 4), { teamwork: 4, leadership: 3 });
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/mobile && pnpm test`
Expected: FAIL (cannot find `../studentReportView.ts`). The mobile suite prints nothing until it finishes; that is not a hang.

- [ ] **Step 3: Write the view helpers**

`artifacts/mobile/services/studentReportView.ts`:

```ts
/**
 * The whole-student report's wording and small decisions, pure so `node --test`
 * can pin them (nothing here may import react-native or expo-*).
 *
 * Counts are phrased with `arCountPhrase` and digits are turned Arabic only at
 * display time (CLAUDE.md): the API sends plain numbers.
 */
import {
  SKILL_LABELS,
  SKILL_LEVEL_LABELS,
  UNRATED_LABEL,
  type ReportLesson,
  type ResponsibilityHint,
  type SkillKey,
  type SkillLevel,
} from '@workspace/student-report';
import { arCountPhrase } from './arCount.ts';
import { toArabicDigits } from './labFormat.ts';

type Ratings = Partial<Record<SkillKey, SkillLevel>>;

const num = (n: number, isAr: boolean) => (isAr ? toArabicDigits(String(n)) : String(n));

/** A cell's words. Unrated is its own wording, never a level. */
export function cellLabel(level: SkillLevel | null, isAr: boolean): string {
  const l = level === null ? UNRATED_LABEL : SKILL_LEVEL_LABELS[level];
  return isAr ? l.ar : l.en;
}

export function skillLabel(key: SkillKey, isAr: boolean): string {
  return isAr ? SKILL_LABELS[key].ar : SKILL_LABELS[key].en;
}

/** How strongly a cell is filled with the primary colour: intensity, not a colour name, so it reads in dark mode and is never amber. */
export function levelFillOpacity(level: SkillLevel | null): number {
  return level === null ? 0 : [0.16, 0.34, 0.58, 0.9][level - 1];
}

/** «٨/٩ واجبات في وقتها». Empty when nothing has fallen due, so no hint is drawn. */
export function responsibilityHintText(h: ResponsibilityHint, isAr: boolean): string {
  if (h.due === 0) return '';
  return isAr
    ? `${num(h.onTime, true)}/${num(h.due, true)} واجبات في وقتها`
    : `${h.onTime}/${h.due} homework on time`;
}

/** «٣ أسئلة · آخر محاولة ٢٠ نوفمبر ٢٠٢٦». `dateLabel` formats the ISO day for the reader's locale. */
export function lessonEvidenceLine(lesson: ReportLesson, isAr: boolean, dateLabel: (iso: string) => string): string {
  const when = dateLabel(lesson.lastAt);
  if (!isAr) return `${lesson.questionCount} question${lesson.questionCount === 1 ? '' : 's'} · last attempt ${when}`;
  const n = lesson.questionCount;
  const count = n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : n >= 3 && n <= 10 ? `${num(n, true)} أسئلة` : `${num(n, true)} سؤالًا`;
  return `${count} · آخر محاولة ${when}`;
}

/** «٤ محاولات تدريب · ٢ محاولتا لعب»: shown beside a level, never part of it. */
export function supportingLine(s: { practiceAttempts: number; gameAttempts: number }, isAr: boolean): string {
  const parts: string[] = [];
  if (s.practiceAttempts > 0) {
    parts.push(isAr
      ? `${arCountPhrase(s.practiceAttempts, 'محاولة تدريب', 'محاولتا تدريب', 'محاولات تدريب').replace(/\d+/, d => toArabicDigits(d))}`
      : `${s.practiceAttempts} practice attempt${s.practiceAttempts === 1 ? '' : 's'}`);
  }
  if (s.gameAttempts > 0) {
    parts.push(isAr
      ? `${arCountPhrase(s.gameAttempts, 'محاولة لعب', 'محاولتا لعب', 'محاولات لعب').replace(/\d+/, d => toArabicDigits(d))}`
      : `${s.gameAttempts} game attempt${s.gameAttempts === 1 ? '' : 's'}`);
  }
  return parts.join(' · ');
}

/** Ratings with one skill set or cleared, as a new object (the optimistic update). */
export function withRating(ratings: Ratings, skill: SkillKey, level: SkillLevel | null): Ratings {
  const next = { ...ratings };
  if (level === null) delete next[skill];
  else next[skill] = level;
  return next;
}
```

Note: `arCountPhrase(4, …)` returns «4 محاولات تدريب», and the `.replace` turns that digit Arabic. For counts above 10 it returns «11 محاولة تدريب», also converted.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd artifacts/mobile && pnpm test`
Expected: PASS. If `toArabicDigits` is not importable under `node --test` (it must not import `react-native`), open `services/labFormat.ts` and confirm; if it does import something unloadable, copy its 3-line body into this file instead of importing it.
The `supportingLine` test pins the exact string `٤ محاولات تدريب · محاولتا لعب` (exactly two takes the Arabic dual, which has no digit). Do not loosen it.

- [ ] **Step 5: Write the API calls**

`artifacts/mobile/services/studentReport.ts`:

```ts
/**
 * The whole-student report's four calls. Teacher-only. The shapes are
 * `@workspace/student-report`'s, the same file the API builds them from.
 * Errors are `RosterError`, like the rest of the roster calls, so the student
 * page can tell a 404 and the roster-consent 403 apart.
 */
import type { Semester, SkillGrid, SkillKey, SkillLevel, StudentReport } from '@workspace/student-report';
import { apiFetch } from './apiClient.ts';
import { RosterError } from './roster.ts';

async function readJson<T>(res: Response, action: string): Promise<T> {
  if (!res.ok) {
    let detail = '';
    let code = '';
    try {
      const body = (await res.json()) as { error?: string; code?: string };
      detail = body.error ?? '';
      code = body.code ?? '';
    } catch {
      /* the status is all we have */
    }
    throw new RosterError(detail || `${action} failed (${res.status})`, res.status, code);
  }
  return (await res.json()) as T;
}

const send = (method: 'PUT', body: unknown) => ({ method, body: JSON.stringify(body) });

export async function getStudentReport(classId: string, studentId: string, semester: Semester): Promise<StudentReport> {
  const res = await apiFetch(`/classes/${classId}/students/${studentId}/report?semester=${semester}`);
  return readJson<StudentReport>(res, 'Loading the student report');
}

export async function getSkillGrid(classId: string, semester: Semester): Promise<SkillGrid> {
  const res = await apiFetch(`/classes/${classId}/skill-ratings?semester=${semester}`);
  return readJson<SkillGrid>(res, 'Loading the skill grid');
}

/** `level: null` returns the cell to unrated. */
export async function putSkillRating(
  classId: string,
  studentId: string,
  skill: SkillKey,
  semester: Semester,
  level: SkillLevel | null,
): Promise<void> {
  const res = await apiFetch(
    `/classes/${classId}/students/${studentId}/skill-ratings/${skill}`,
    send('PUT', { semester, level }),
  );
  await readJson<{ ok: true }>(res, 'Saving the rating');
}

export async function putReportNote(classId: string, studentId: string, semester: Semester, note: string): Promise<void> {
  const res = await apiFetch(`/classes/${classId}/students/${studentId}/report-note`, send('PUT', { semester, note }));
  await readJson<{ ok: true }>(res, 'Saving the note');
}
```

If `RosterError` is not exported from `roster.ts`, `grep -n "class RosterError" services/roster.ts` and export it there (one word: `export`). The student page already imports it from `@/services/roster`, so it is exported.

- [ ] **Step 6: Typecheck and commit**

Run: `pnpm run typecheck`
Expected: clean.

```bash
git add artifacts/mobile/services/studentReportView.ts artifacts/mobile/services/studentReport.ts artifacts/mobile/services/__tests__/studentReportView.test.ts
git commit -m "feat(mobile): student report view helpers and API calls

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
```

---

### Task 8: Strings

**Files:**
- Modify: `artifacts/mobile/services/i18n.ts`, `artifacts/mobile/services/exportText.ts`

**Interfaces:**
- Produces: the `t()` keys listed below (typed `TranslationKey`), and `LEVEL_LABEL` exported from `exportText.ts`.

- [ ] **Step 1: Add the keys to BOTH language blocks**

In `services/i18n.ts` the Arabic block starts at the `ar: {` near line 101 and the English one at `en: {` near line 4080; `studentRecordTitle` sits in each (about lines 2536 and 6405). Insert the Arabic keys directly after the `studentRecordTitle` line of the `ar` block and the English ones directly after its line in the `en` block. Use the Edit tool (never `sed`). Each key must exist in both.

Arabic:

```ts
    reportTabTitle: 'التقويم الشامل',
    reportSemester1: 'الفصل الأول',
    reportSemester2: 'الفصل الثاني',
    reportRateOneSkill: 'قيّم مهارة واحدة',
    reportAllSkills: 'كل المهارات',
    reportMarksTitle: 'التحصيل',
    reportUnderstandingTitle: 'الإتقان',
    reportSkillsTitle: 'المهارات',
    reportNoteLabel: 'ملاحظة المعلّم',
    reportNoteSave: 'احفظ الملاحظة',
    reportExportPdf: 'تصدير PDF',
    reportInsufficient: 'أدلة غير كافية',
    reportOverride: 'تجاوز المعلّم',
    reportCompetencyInsufficient: 'غير كافٍ',
    reportNoMarks: 'لا أوراق مصحّحة في هذا الفصل بعد.',
    reportNoLessons: 'تظهر الدروس هنا حين تُصحَّح أوراق الطالب.',
    reportLoadFailed: 'تعذّر تحميل التقرير. حاول مرة أخرى.',
    reportSaveFailed: 'لم يُحفظ التقييم. حاول مرة أخرى.',
    reportExams: 'الأوراق المحسوبة',
    reportHeldBack: 'أوراق مؤقتة لم تُحسب',
    whatsNewStudentReportTitle: 'تقرير الطالب الشامل',
    whatsNewStudentReportBody: 'من ملف الطالب ومن تبويب «التقويم الشامل» في الشعبة: قيّم التواصل والعمل الجماعي والقيادة وتحمّل المسؤولية والتفكير الإبداعي، وشاهد التحصيل والإتقان بجانبها، وصدّر التقرير PDF.',
```

English:

```ts
    reportTabTitle: 'Whole learner',
    reportSemester1: 'Semester 1',
    reportSemester2: 'Semester 2',
    reportRateOneSkill: 'Rate one skill',
    reportAllSkills: 'All skills',
    reportMarksTitle: 'Marks',
    reportUnderstandingTitle: 'Understanding',
    reportSkillsTitle: 'Skills',
    reportNoteLabel: "Teacher's note",
    reportNoteSave: 'Save note',
    reportExportPdf: 'Export PDF',
    reportInsufficient: 'Not enough evidence',
    reportOverride: 'Teacher override',
    reportCompetencyInsufficient: 'Not enough',
    reportNoMarks: 'No marked papers this semester yet.',
    reportNoLessons: "Lessons appear here once the student's papers are marked.",
    reportLoadFailed: "Couldn't load the report. Try again.",
    reportSaveFailed: "The rating wasn't saved. Try again.",
    reportExams: 'Papers counted',
    reportHeldBack: 'Provisional papers not counted',
    whatsNewStudentReportTitle: 'The whole-student report',
    whatsNewStudentReportBody: "From a student's record and the class's «Whole learner» tab: rate communication, teamwork, leadership, responsibility and creative thinking, see marks and understanding beside them, and export the report as a PDF.",
```

- [ ] **Step 2: Export the level wording**

In `services/exportText.ts` change line 186 `const LEVEL_LABEL: Record<LevelKey, { ar: string; en: string }> = {` to start with `export const LEVEL_LABEL`.

- [ ] **Step 3: Typecheck**

Run: `pnpm run typecheck`
Expected: clean. A missing key in either language shows up here.

- [ ] **Step 4: Commit**

```bash
git add artifacts/mobile/services/i18n.ts artifacts/mobile/services/exportText.ts
git commit -m "feat(mobile): strings for the student report; export LEVEL_LABEL

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
```

---

### Task 9: The class grid, «التقويم الشامل»

**Files:**
- Create: `artifacts/mobile/components/classes/SkillsTab.tsx`
- Modify: `artifacts/mobile/app/classes/[id]/index.tsx`

**Interfaces:**
- Consumes: Task 7's calls and helpers; `useColors` (`@/hooks/useColors`), `useLanguage` (`@/context/LanguageContext`).
- Produces: `<SkillsTab classId={string} />`.

- [ ] **Step 1: Write the component**

`artifacts/mobile/components/classes/SkillsTab.tsx`:

```tsx
/**
 * «التقويم الشامل» — the class grid: students down, the five skills across, and
 * a tap cycles a cell unrated, 1, 2, 3, 4, unrated. Each tap saves at once; a
 * failed save puts the cell back and says so. «قيّم مهارة واحدة» shows one wide
 * column, for rating the whole class after watching an activity.
 *
 * Teacher-only. A cell's fill is the primary colour at a level-dependent
 * opacity (never amber, which means *now*) and its WORDS always say the level,
 * so colour is never the only signal. Colours come from `useColors()`, never
 * from `palette` (CLAUDE.md, corners).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  SKILL_KEYS,
  nextSkillLevel,
  semesterOf,
  type Semester,
  type SkillGrid,
  type SkillKey,
  type SkillLevel,
} from '@workspace/student-report';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { getSkillGrid, putSkillRating } from '@/services/studentReport';
import {
  cellLabel,
  levelFillOpacity,
  responsibilityHintText,
  skillLabel,
  withRating,
} from '@/services/studentReportView';

const CELL_MIN = 44;

export function SkillsTab({ classId }: { classId: string }) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const isAr = lang === 'ar';
  const [semester, setSemester] = useState<Semester>(() => semesterOf(new Date()));
  const [only, setOnly] = useState<SkillKey | null>(null);
  const [grid, setGrid] = useState<SkillGrid | null>(null);
  const [failed, setFailed] = useState<'load' | 'save' | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setGrid(await getSkillGrid(classId, semester));
    } catch {
      setFailed('load');
    }
  }, [classId, semester]);

  useEffect(() => {
    setGrid(null);
    void load();
  }, [load]);

  const tap = async (studentId: string, skill: SkillKey, current: SkillLevel | null) => {
    const next = nextSkillLevel(current);
    setFailed(null);
    // Optimistic: the cell moves now; a failed save puts it back.
    setGrid(g => g && { ...g, students: g.students.map(s => (s.studentId === studentId ? { ...s, ratings: withRating(s.ratings, skill, next) } : s)) });
    try {
      await putSkillRating(classId, studentId, skill, semester, next);
    } catch {
      setGrid(g => g && { ...g, students: g.students.map(s => (s.studentId === studentId ? { ...s, ratings: withRating(s.ratings, skill, current) } : s)) });
      setFailed('save');
    }
  };

  const skills = only ? [only] : [...SKILL_KEYS];
  const row = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={[styles.bar, { flexDirection: row }]}>
        {([1, 2] as const).map(s => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityState={{ selected: semester === s }}
            onPress={() => setSemester(s)}
            style={[styles.chip, { borderColor: colors.primary, backgroundColor: semester === s ? colors.primary : 'transparent' }]}
          >
            <Text style={{ color: semester === s ? colors.primaryForeground : colors.primary, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
              {t(s === 1 ? 'reportSemester1' : 'reportSemester2')}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: row, gap: 8, paddingBottom: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: only === null }}
          onPress={() => setOnly(null)}
          style={[styles.chip, { borderColor: colors.border, backgroundColor: only === null ? colors.card : 'transparent' }]}
        >
          <Text style={{ color: colors.foreground, fontSize: 13 }}>{t('reportAllSkills')}</Text>
        </Pressable>
        {SKILL_KEYS.map(k => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityState={{ selected: only === k }}
            onPress={() => setOnly(k)}
            style={[styles.chip, { borderColor: colors.border, backgroundColor: only === k ? colors.card : 'transparent' }]}
          >
            <Text style={{ color: colors.foreground, fontSize: 13 }}>{skillLabel(k, isAr)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {failed === 'load' ? (
        <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.notice}>
          <Text style={{ color: colors.foreground, textAlign: align }}>{t('reportLoadFailed')}</Text>
        </Pressable>
      ) : null}
      {failed === 'save' ? <Text style={{ color: colors.foreground, textAlign: align, marginBottom: 8 }}>{t('reportSaveFailed')}</Text> : null}
      {!grid && failed !== 'load' ? <ActivityIndicator color={colors.primary} /> : null}

      {grid?.students.map(s => (
        <View key={s.studentId} style={[styles.student, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 15, textAlign: align }}>{s.displayName}</Text>
          {skills.map(k => {
            const level = s.ratings[k] ?? null;
            const hint = k === 'responsibility' ? responsibilityHintText(s.responsibility, isAr) : '';
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityLabel={`${s.displayName}، ${skillLabel(k, isAr)}: ${cellLabel(level, isAr)}`}
                accessibilityState={{ selected: level !== null }}
                onPress={() => void tap(s.studentId, k, level)}
                style={[styles.cell, { borderColor: colors.border, flexDirection: row }]}
              >
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.primary, opacity: levelFillOpacity(level), borderRadius: 8 }]} />
                <Text style={{ color: colors.foreground, flex: 1, textAlign: align, fontSize: 13 }}>{skillLabel(k, isAr)}</Text>
                <Text style={{ color: level === 4 ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
                  {cellLabel(level, isAr)}
                </Text>
                {hint ? <Text style={{ color: colors.mutedForeground, fontSize: 11, marginStart: 8 }}>{hint}</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, gap: 8 },
  bar: { gap: 8, marginBottom: 8 },
  chip: { minHeight: CELL_MIN, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  notice: { minHeight: CELL_MIN, justifyContent: 'center' },
  student: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 6 },
  cell: { minHeight: CELL_MIN, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, alignItems: 'center', gap: 8, overflow: 'hidden' },
});
```

The cell's fill sits in an absolutely positioned child so the text and hint keep full contrast, and the cell clips it (`overflow: 'hidden'`). The cell is not a card, so the `overflow: 'hidden'` rule about shadows does not apply.

- [ ] **Step 2: Add the fifth tab to the class screen**

Edit `artifacts/mobile/app/classes/[id]/index.tsx` with the Edit tool:

1. Add the import next to `HomeworkTab`: `import { SkillsTab } from '@/components/classes/SkillsTab';`
2. Change `type Tab = 'students' | 'materials' | 'exams' | 'homework';` to `type Tab = 'students' | 'materials' | 'exams' | 'homework' | 'skills';`
3. After the line `{renderTab('homework', t('hwTeacherTab'), '')}` add `{renderTab('skills', t('reportTabTitle'), '')}`
4. The tab body is a chain `tab === 'homework' ? <HomeworkTab … /> : ( <FlatList … /> )`. Change the head of the chain so the new tab is checked first: replace `) : tab === 'homework' ? (` with `) : tab === 'skills' ? (\n        <SkillsTab classId={id} />\n      ) : tab === 'homework' ? (`.
5. Find the floating add button's condition (the comment `No floating + on the homework tab`); add `skills` to the tabs that show none, the same way `homework` is excluded.

- [ ] **Step 3: Typecheck**

Run: `pnpm run typecheck`
Expected: clean. If `colors.primaryForeground`, `colors.border` or `colors.mutedForeground` is not on `useColors()`'s return type, run `grep -n "primaryForeground\|mutedForeground\|border" artifacts/mobile/hooks/useColors.ts artifacts/mobile/constants/colors.ts` and use the names that exist.

- [ ] **Step 4: Check it in a browser**

Run: `pnpm run dev:api` and `pnpm run dev:mobile:web` (see `LOCAL_SETUP.md`; `AI_LIVE_MODE=false`; register a throwaway teacher, make a class, add two students). Open the class, tap «التقويم الشامل». Check, with Playwright rather than the desktop Browser pane: a tap cycles a cell through the five states, a reload keeps it, the single-skill chip narrows the columns, the semester switch shows separate ratings, an unrated cell reads «لم يُقيَّم بعد», light and dark mode, RTL and a phone-width window. Report what you saw and anything you could not check.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/classes/SkillsTab.tsx "artifacts/mobile/app/classes/[id]/index.tsx"
git commit -m "feat(mobile): the class grid, التقويم الشامل

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
```

---

### Task 10: The three sections on the student page

**Files:**
- Create: `artifacts/mobile/components/studentReport/StudentReportSections.tsx`
- Modify: `artifacts/mobile/app/classes/[id]/student/[studentId].tsx`

**Interfaces:**
- Consumes: Task 7's calls and helpers; `LEVEL_LABEL` (exported in Task 8) from `@/services/exportText`; `formatListDate` from `@/services/evaluationRow`; `COMPETENCY_LABELS`.
- Produces: `<StudentReportSections classId studentId onReport? />` where `onReport(report: StudentReport | null)` hands the loaded report up (PR 3 uses it for the PDF button).

- [ ] **Step 1: Write the sections**

`artifacts/mobile/components/studentReport/StudentReportSections.tsx`:

```tsx
/**
 * The report's three lenses, stacked on the student's page: التحصيل (marks and
 * the competency strip), الإتقان (per lesson, latest evidence) and المهارات
 * (the five teacher-rated skills and the note). Never merged into one number.
 *
 * Skills are rated in place with the same cycle as the class grid. A level is
 * always said in words; an unrated skill says «لم يُقيَّم بعد».
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  COMPETENCY_LABELS,
  REPORT_NOTE_MAX,
  SKILL_KEYS,
  nextSkillLevel,
  semesterOf,
  type Semester,
  type SkillKey,
  type SkillLevel,
  type StudentReport,
} from '@workspace/student-report';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { getStudentReport, putReportNote, putSkillRating } from '@/services/studentReport';
import {
  cellLabel,
  levelFillOpacity,
  lessonEvidenceLine,
  responsibilityHintText,
  skillLabel,
  supportingLine,
  withRating,
} from '@/services/studentReportView';
import { LEVEL_LABEL } from '@/services/exportText';
import { formatListDate } from '@/services/evaluationRow';

const MIN_TARGET = 44;

export function StudentReportSections({
  classId,
  studentId,
  onReport,
}: {
  classId: string;
  studentId: string;
  onReport?: (report: StudentReport | null, semester: Semester) => void;
}) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const isAr = lang === 'ar';
  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';
  const [semester, setSemester] = useState<Semester>(() => semesterOf(new Date()));
  const [report, setReport] = useState<StudentReport | null>(null);
  const [failed, setFailed] = useState<'load' | 'save' | null>(null);
  const [note, setNote] = useState('');
  const [openLesson, setOpenLesson] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      const r = await getStudentReport(classId, studentId, semester);
      setReport(r);
      setNote(r.note);
      onReport?.(r, semester);
    } catch {
      setFailed('load');
      onReport?.(null, semester);
    }
  }, [classId, studentId, semester, onReport]);

  useEffect(() => {
    setReport(null);
    void load();
  }, [load]);

  const rate = async (skill: SkillKey, current: SkillLevel | null) => {
    if (!report) return;
    const next = nextSkillLevel(current);
    setFailed(null);
    setReport(r => r && { ...r, skills: { ...r.skills, ratings: withRating(r.skills.ratings, skill, next) } });
    try {
      await putSkillRating(classId, studentId, skill, semester, next);
    } catch {
      setReport(r => r && { ...r, skills: { ...r.skills, ratings: withRating(r.skills.ratings, skill, current) } });
      setFailed('save');
    }
  };

  const saveNote = async () => {
    setFailed(null);
    try {
      await putReportNote(classId, studentId, semester, note);
      setReport(r => r && { ...r, note: note.trim() });
    } catch {
      setFailed('save');
    }
  };

  const heading = (key: 'reportMarksTitle' | 'reportUnderstandingTitle' | 'reportSkillsTitle') => (
    <Text style={[styles.heading, { color: colors.foreground, textAlign: align }]}>{t(key)}</Text>
  );
  const card = [styles.card, { backgroundColor: colors.card, borderColor: colors.border }];
  const levelWord = (k: keyof typeof LEVEL_LABEL | null) => (k ? LEVEL_LABEL[k][isAr ? 'ar' : 'en'] : '—');
  const dateLabel = (iso: string) => formatListDate(iso, isAr ? 'ar' : 'en') ?? iso.slice(0, 10);

  return (
    <View style={styles.wrap}>
      <View style={[styles.bar, { flexDirection: row }]}>
        {([1, 2] as const).map(s => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityState={{ selected: semester === s }}
            onPress={() => setSemester(s)}
            style={[styles.chip, { borderColor: colors.primary, backgroundColor: semester === s ? colors.primary : 'transparent' }]}
          >
            <Text style={{ color: semester === s ? colors.primaryForeground : colors.primary, fontSize: 13 }}>
              {t(s === 1 ? 'reportSemester1' : 'reportSemester2')}
            </Text>
          </Pressable>
        ))}
      </View>

      {failed === 'load' ? (
        <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.notice}>
          <Text style={{ color: colors.foreground, textAlign: align }}>{t('reportLoadFailed')}</Text>
        </Pressable>
      ) : null}
      {failed === 'save' ? <Text style={{ color: colors.foreground, textAlign: align }}>{t('reportSaveFailed')}</Text> : null}
      {!report && failed !== 'load' ? <ActivityIndicator color={colors.primary} /> : null}

      {report ? (
        <>
          {/* التحصيل */}
          {heading('reportMarksTitle')}
          <View style={card}>
            {report.marks.percent === null ? (
              <Text style={{ color: colors.mutedForeground, textAlign: align }}>{t('reportNoMarks')}</Text>
            ) : (
              <>
                <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 16, textAlign: align }}>
                  {`${report.marks.earned}/${report.marks.total} · ${report.marks.percent}% · ${levelWord(report.marks.levelKey)}`}
                </Text>
                {report.marks.competencies.map(c => (
                  <View key={c.key} style={[styles.line, { flexDirection: row }]}>
                    <Text style={{ color: colors.foreground, flex: 1, textAlign: align }}>
                      {COMPETENCY_LABELS[c.key as keyof typeof COMPETENCY_LABELS]?.[isAr ? 'ar' : 'en'] ?? c.key}
                    </Text>
                    <Text style={{ color: colors.foreground }}>
                      {c.percent === null ? t('reportCompetencyInsufficient') : `${c.percent}%`}
                    </Text>
                  </View>
                ))}
                {report.marks.heldBackProvisional > 0 ? (
                  <Text style={{ color: colors.mutedForeground, fontSize: 12, textAlign: align }}>
                    {`${t('reportHeldBack')}: ${report.marks.heldBackProvisional}`}
                  </Text>
                ) : null}
              </>
            )}
          </View>

          {/* الإتقان */}
          {heading('reportUnderstandingTitle')}
          <View style={card}>
            {report.understanding.lessons.length === 0 ? (
              <Text style={{ color: colors.mutedForeground, textAlign: align }}>{t('reportNoLessons')}</Text>
            ) : (
              report.understanding.lessons.map(l => {
                const key = l.lessonId ?? '__other__';
                const open = openLesson === key;
                const state =
                  l.state === 'override' ? t('reportOverride') : l.state === 'insufficient' ? t('reportInsufficient') : levelWord(l.levelKey);
                const support = supportingLine(l.supporting, isAr);
                return (
                  <View key={key} style={styles.lesson}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      onPress={() => setOpenLesson(open ? null : key)}
                      style={[styles.line, { flexDirection: row, minHeight: MIN_TARGET }]}
                    >
                      <Text style={{ color: colors.foreground, flex: 1, textAlign: align }}>{l.titleAr}</Text>
                      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium' }}>{state}</Text>
                    </Pressable>
                    <Text style={{ color: colors.mutedForeground, fontSize: 12, textAlign: align }}>
                      {lessonEvidenceLine(l, isAr, dateLabel)}
                      {l.state === 'override' && l.computedLevelKey ? ` · ${levelWord(l.computedLevelKey)}` : ''}
                      {support ? ` · ${support}` : ''}
                    </Text>
                    {open
                      ? l.objectives.map(o => (
                          <Text key={o.objectiveId} style={{ color: colors.foreground, fontSize: 13, textAlign: align }}>
                            {`${o.titleAr || o.objectiveId} — ${o.percent}%`}
                          </Text>
                        ))
                      : null}
                  </View>
                );
              })
            )}
          </View>

          {/* المهارات */}
          {heading('reportSkillsTitle')}
          <View style={card}>
            {SKILL_KEYS.map(k => {
              const level = report.skills.ratings[k] ?? null;
              const hint = k === 'responsibility' ? responsibilityHintText(report.skills.responsibility, isAr) : '';
              return (
                <Pressable
                  key={k}
                  accessibilityRole="button"
                  accessibilityLabel={`${skillLabel(k, isAr)}: ${cellLabel(level, isAr)}`}
                  accessibilityState={{ selected: level !== null }}
                  onPress={() => void rate(k, level)}
                  style={[styles.skill, { borderColor: colors.border, flexDirection: row }]}
                >
                  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.primary, opacity: levelFillOpacity(level), borderRadius: 8 }]} />
                  <Text style={{ color: colors.foreground, flex: 1, textAlign: align }}>{skillLabel(k, isAr)}</Text>
                  <Text style={{ color: level === 4 ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium' }}>
                    {cellLabel(level, isAr)}
                  </Text>
                  {hint ? <Text style={{ color: colors.mutedForeground, fontSize: 11, marginStart: 8 }}>{hint}</Text> : null}
                </Pressable>
              );
            })}
            <Text style={[styles.label, { color: colors.foreground, textAlign: align }]}>{t('reportNoteLabel')}</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              multiline
              maxLength={REPORT_NOTE_MAX}
              textAlign={align}
              style={[styles.input, { color: colors.foreground, borderColor: colors.border }]}
            />
            <Pressable
              accessibilityRole="button"
              disabled={note.trim() === report.note}
              onPress={() => void saveNote()}
              style={[styles.save, { backgroundColor: colors.primary, opacity: note.trim() === report.note ? 0.5 : 1 }]}
            >
              <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_500Medium' }}>{t('reportNoteSave')}</Text>
            </Pressable>
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, paddingHorizontal: 16, paddingTop: 8 },
  bar: { gap: 8 },
  chip: { minHeight: MIN_TARGET, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  notice: { minHeight: MIN_TARGET, justifyContent: 'center' },
  heading: { fontFamily: 'ReadexPro_600SemiBold', fontSize: 17, marginTop: 8 },
  card: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 8 },
  line: { alignItems: 'center', gap: 8 },
  lesson: { gap: 4 },
  skill: { minHeight: MIN_TARGET, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, alignItems: 'center', gap: 8, overflow: 'hidden' },
  label: { fontFamily: 'ReadexPro_500Medium', marginTop: 8 },
  input: { minHeight: 88, borderWidth: 1, borderRadius: 8, padding: 10, textAlignVertical: 'top' },
  save: { minHeight: MIN_TARGET, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
```

- [ ] **Step 2: Mount it on the student page**

Edit `artifacts/mobile/app/classes/[id]/student/[studentId].tsx`: add `import { StudentReportSections } from '@/components/studentReport/StudentReportSections';`, and render `<StudentReportSections classId={id} studentId={studentId} />` inside the page's `ScrollView`, directly under the student's name header and above the existing «يحتاج دعمًا» block, so the three lenses come first. Leave the rest of the page untouched.

- [ ] **Step 3: Typecheck**

Run: `pnpm run typecheck`
Expected: clean. If `LEVEL_LABEL`'s key type is `LevelKey` and `report.marks.levelKey` is `LevelName`, they are the same four strings, so it assigns; if TypeScript objects, cast with `as LevelKey` imported from `@workspace/db`'s type or the app's existing `LevelKey` alias.

- [ ] **Step 4: Check it in a browser**

With the API and web app running as in Task 9, open a student. Check: the three sections show, a skill cycles and saves, a reload keeps it, the note saves and an edited note re-enables the button, switching semester shows the other semester's ratings, a student with no marked papers shows the empty text and no percentage, and the page still works in dark mode and RTL at phone width. Say what you could not check. To see marks and lessons, plant one marked attempt (the DB test shows the rows) or mark a paper through the app.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/studentReport "artifacts/mobile/app/classes/[id]/student/[studentId].tsx"
git commit -m "feat(mobile): the three lenses on the student page

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
```

---

### Task 11: «ما الجديد», the log, and PR 2

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `docs/status-log.md`

- [ ] **Step 1: Add the entry**

In `services/whatsNew.ts`, inside `WHATS_NEW`, add as the new **top** entry (newest first), dated the day it merges (use the day you open the PR if it merges the same day; a later day stays hidden until it comes, so use the actual merge day):

```ts
  {
    id: 'student-report',
    date: '2026-12-04',
    roles: ['teacher'],
    titleKey: 'whatsNewStudentReportTitle',
    bodyKey: 'whatsNewStudentReportBody',
    route: '/classes',
  },
```

Check `whatsNew.test.ts` for the route rule («a screen every named role may open»); `/classes` is the existing route the record entry in `appHelp.ts` uses, and teachers may open it.

- [ ] **Step 2: Run the suites**

Run: `cd artifacts/mobile && pnpm test` and `pnpm run typecheck`
Expected: PASS and clean. `whatsNew.test.ts` checks the keys, the date and the route.

- [ ] **Step 3: Log, commit, PR**

Add a write-up at the top of `docs/status-log.md`: «The whole-student report: the screens (PR 2 of 3)», saying what was built, exactly what you checked in a browser (and what you could not), and the limits. Commit with the two attribution lines, push, and open a **draft** PR «Student report (2/3): the screens», body filled from the repo's template if one exists, mentioning that «ما الجديد» was added.

---

# PR 3 — the PDF

Before starting: PR 2 must be merged. Restart the branch from the latest `main` under the same name and run `pnpm install`.

### Task 12: `buildStudentReportHTML`

**Files:**
- Modify: `artifacts/mobile/services/exportHtml.ts`
- Test: `artifacts/mobile/services/__tests__/studentReportExport.test.ts`

**Interfaces:**
- Consumes: `StudentReport` and the label tables from `@workspace/student-report`; `LEVEL_LABEL` from `./exportText.ts`; `esc`, `sectionBand`-style helpers already in `exportHtml.ts`; `cellLabel`, `skillLabel`, `responsibilityHintText`, `lessonEvidenceLine`, `supportingLine` from `./studentReportView.ts`.
- Produces: `buildStudentReportHTML(report: StudentReport, meta: { className: string }, isAr: boolean, dateLabel: (iso: string) => string, style?: PrintStyle): string`.

- [ ] **Step 1: Write the failing test**

`artifacts/mobile/services/__tests__/studentReportExport.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildStudentReportHTML } from '../exportHtml.ts';
import type { StudentReport } from '@workspace/student-report';

const report = (over: Partial<StudentReport> = {}): StudentReport => ({
  student: { id: 's1', displayName: 'سلمى أحمد' },
  className: 'العاشر أ',
  semester: 1,
  marks: {
    exams: [{ evaluationId: 'e1', title: 'اختبار الوحدة', submittedAt: '2026-11-20T09:00:00.000Z', earned: 14, total: 20, percent: 70 }],
    earned: 14,
    total: 20,
    percent: 70,
    levelKey: 'proficient',
    competencies: [
      { key: 'knowledge', percent: 80, questionCount: 4, sufficient: true },
      { key: 'understanding', percent: null, questionCount: 1, sufficient: false },
      { key: 'application', percent: 60, questionCount: 3, sufficient: true },
      { key: 'critical_thinking', percent: null, questionCount: 0, sufficient: false },
    ],
    heldBackProvisional: 0,
  },
  understanding: {
    lessons: [
      {
        lessonId: 'L1', titleAr: 'حل النظام الخطي', state: 'level', levelKey: 'advanced', computedLevelKey: 'advanced',
        percent: 100, questionCount: 4, lastAt: '2026-11-20T09:00:00.000Z', objectives: [], supporting: { practiceAttempts: 0, gameAttempts: 0 },
      },
    ],
  },
  skills: { ratings: { teamwork: 3 }, responsibility: { due: 9, onTime: 8, late: 1, missing: 0 } },
  note: 'قادت المجموعة بثقة',
  ...over,
});
const date = (iso: string) => iso.slice(0, 10);
const html = (r = report(), isAr = true) => buildStudentReportHTML(r, { className: r.className }, isAr, date);

describe('buildStudentReportHTML', () => {
  it('prints all three lenses in order, with the student, class and semester', () => {
    const h = html();
    for (const s of ['سلمى أحمد', 'العاشر أ', 'التحصيل', 'الإتقان', 'المهارات', 'حل النظام الخطي', 'الفصل الأول']) {
      assert.ok(h.includes(s), s);
    }
    assert.ok(h.indexOf('التحصيل') < h.indexOf('الإتقان') && h.indexOf('الإتقان') < h.indexOf('المهارات'));
  });

  it('prints «لم يُقيَّم بعد» for every unrated skill and never drops a skill row', () => {
    const h = html();
    for (const label of ['التواصل', 'العمل الجماعي', 'القيادة والمبادرة', 'تحمّل المسؤولية والالتزام', 'التفكير الإبداعي وحل المشكلات']) {
      assert.ok(h.includes(label), label);
    }
    assert.equal((h.match(/لم يُقيَّم بعد/g) ?? []).length, 4, 'four of the five skills are unrated');
    assert.ok(h.includes('متمكّن'), 'the one rated skill says its level');
  });

  it('prints «غير كافٍ» for a competency without enough evidence, not 0%', () => {
    const h = html();
    assert.ok(h.includes('غير كافٍ'));
    assert.ok(!h.includes('>0%<'));
  });

  it('prints «أدلة غير كافية» for a lesson with too little evidence and «تجاوز المعلّم» for an override', () => {
    const base = report().understanding.lessons[0];
    const h = html(report({ understanding: { lessons: [
      { ...base, lessonId: 'L2', titleAr: 'درس أ', state: 'insufficient', levelKey: null, computedLevelKey: null },
      { ...base, lessonId: 'L3', titleAr: 'درس ب', state: 'override', levelKey: null, computedLevelKey: 'beginner' },
    ] } }));
    assert.ok(h.includes('أدلة غير كافية'));
    assert.ok(h.includes('تجاوز المعلّم'));
  });

  it('escapes the teacher note and every name, so markup in them stays text', () => {
    const h = html(report({ note: '<script>alert(1)</script>', student: { id: 's', displayName: '<b>x</b>' }, className: '"><img src=x>' }));
    assert.ok(!h.includes('<script>alert(1)</script>'));
    assert.ok(!h.includes('<b>x</b>'));
    assert.ok(!h.includes('<img src=x>'));
    assert.ok(h.includes('&lt;script&gt;'));
  });

  it('shows no note block at all when there is no note', () => {
    assert.ok(!html(report({ note: '' })).includes('ملاحظة المعلّم'));
    assert.ok(html().includes('ملاحظة المعلّم'));
  });

  it('never re-reverses a row inside the already-RTL document', () => {
    assert.ok(!html().includes('row-reverse'));
  });

  it('says there are no marked papers, instead of 0%, when the semester has none', () => {
    const empty = report().marks;
    const h = html(report({ marks: { ...empty, exams: [], earned: 0, total: 0, percent: null, levelKey: null } }));
    assert.ok(h.includes('لا أوراق مصحّحة في هذا الفصل بعد.'));
  });

  it('is English left-to-right when asked, with English skill and level words', () => {
    const h = html(report(), false);
    assert.ok(h.includes('Teamwork') && h.includes('Proficient') && h.includes('Not rated yet'));
    assert.ok(h.includes('dir="ltr"') || h.includes('direction: ltr') || !h.includes('dir="rtl"'));
  });

  it('writes the brand as Iqrra, never Iqraa, in the footer', () => {
    assert.ok(!/Iqraa/.test(html(report(), false)));
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/mobile && pnpm test`
Expected: FAIL (`buildStudentReportHTML` is not exported).

- [ ] **Step 3: Implement the builder**

In `services/exportHtml.ts`:

1. Add imports next to the existing ones (explicit `.ts` extensions):

```ts
import { COMPETENCY_LABELS, SKILL_KEYS, type StudentReport } from '@workspace/student-report';
import { LEVEL_LABEL } from './exportText.ts';
import { cellLabel, lessonEvidenceLine, responsibilityHintText, skillLabel, supportingLine } from './studentReportView.ts';
```

If importing `exportText.ts` into `exportHtml.ts` creates a circular import (it imports `exportHtml`?), run `grep -n "exportHtml" services/exportText.ts`; if it does, move `LEVEL_LABEL` into a new leaf `services/levelLabels.ts`, re-export it from `exportText.ts`, and import from the leaf here and in the components.

2. Append this function at the end of the file (after `buildLessonFlowHTML`). It uses the document shell `htmlBase`, `esc`, the `.doc-title`, `.doc-meta`, `.callout`, `.marks-table` and `.section-title` classes that already exist, and adds only a few inline styles, because `htmlBase`'s stylesheet is shared:

```ts
/**
 * One student's whole-student report on A4: marks, understanding per lesson and
 * the five teacher-rated skills, in that order, then the teacher's note. Pure
 * string building (see the header note); the share sheet is `exportAsPDF`.
 *
 * Three rules a parent reading a printout depends on: an unrated skill prints
 * «لم يُقيَّم بعد» and its row is never dropped, so "not rated" cannot be read
 * as "left out"; a competency or lesson without enough evidence says so instead
 * of showing 0%; and every name and the teacher's note go through `esc`.
 */
export function buildStudentReportHTML(
  report: StudentReport,
  meta: { className: string },
  isAr: boolean,
  dateLabel: (iso: string) => string,
  style: PrintStyle = 'colour',
): string {
  const L = (ar: string, en: string) => (isAr ? ar : en);
  const levelWord = (k: keyof typeof LEVEL_LABEL | null) => (k ? LEVEL_LABEL[k][isAr ? 'ar' : 'en'] : '—');
  const { marks, understanding, skills } = report;

  const competencyRows = marks.competencies
    .map(c => {
      const name = COMPETENCY_LABELS[c.key as keyof typeof COMPETENCY_LABELS]?.[isAr ? 'ar' : 'en'] ?? c.key;
      return `<tr><td>${esc(name)}</td><td class="marks-score">${c.percent === null ? L('غير كافٍ', 'Not enough') : `${c.percent}%`}</td></tr>`;
    })
    .join('');

  const marksBlock =
    marks.percent === null
      ? `<p>${L('لا أوراق مصحّحة في هذا الفصل بعد.', 'No marked papers this semester yet.')}</p>`
      : `<div class="callout"><strong>${marks.earned}/${marks.total} · ${marks.percent}% · ${esc(levelWord(marks.levelKey))}</strong></div>
         <div class="marks-wrap"><table class="marks-table"><tbody>${competencyRows}</tbody></table></div>
         ${marks.exams.length > 0 ? `<div class="doc-meta">${marks.exams.map(e => `${esc(e.title)} (${e.earned}/${e.total})`).join(' • ')}</div>` : ''}`;

  const lessonRows = understanding.lessons
    .map(l => {
      const state =
        l.state === 'override' ? L('تجاوز المعلّم', 'Teacher override')
        : l.state === 'insufficient' ? L('أدلة غير كافية', 'Not enough evidence')
        : levelWord(l.levelKey);
      const support = supportingLine(l.supporting, isAr);
      const evidence = [lessonEvidenceLine(l, isAr, dateLabel), support].filter(Boolean).join(' · ');
      return `<tr><td>${esc(l.titleAr)}<div class="doc-meta">${esc(evidence)}</div></td><td class="marks-score">${esc(state)}</td></tr>`;
    })
    .join('');
  const lessonsBlock =
    understanding.lessons.length === 0
      ? `<p>${L('تظهر الدروس هنا حين تُصحَّح أوراق الطالب.', "Lessons appear here once the student's papers are marked.")}</p>`
      : `<div class="marks-wrap"><table class="marks-table"><tbody>${lessonRows}</tbody></table></div>`;

  const skillRows = SKILL_KEYS.map(k => {
    const hint = k === 'responsibility' ? responsibilityHintText(skills.responsibility, isAr) : '';
    return `<tr><td>${esc(skillLabel(k, isAr))}${hint ? `<div class="doc-meta">${esc(hint)}</div>` : ''}</td><td class="marks-score">${esc(cellLabel(skills.ratings[k] ?? null, isAr))}</td></tr>`;
  }).join('');

  const noteBlock = report.note
    ? `<div class="callout"><strong>${L('ملاحظة المعلّم', "Teacher's note")}</strong><br>${escLines(report.note)}</div>`
    : '';

  const content = `
    <div class="doc-title">${esc(report.student.displayName)}</div>
    <div class="doc-meta">${esc(meta.className)} • ${L(report.semester === 1 ? 'الفصل الأول' : 'الفصل الثاني', report.semester === 1 ? 'Semester 1' : 'Semester 2')}</div>
    <div class="section-title">${L('التحصيل', 'Marks')}</div>
    ${marksBlock}
    <div class="section-title">${L('الإتقان', 'Understanding')}</div>
    ${lessonsBlock}
    <div class="section-title">${L('المهارات', 'Skills')}</div>
    <div class="marks-wrap"><table class="marks-table"><tbody>${skillRows}</tbody></table></div>
    ${noteBlock}
  `;
  return htmlBase(content, isAr, report.student.displayName, 'lesson', style);
}
```

Check that `escLines` is imported at the top of `exportHtml.ts` (it is, in the existing import `{ esc, escAttr, escLines }`). `htmlBase`'s footer already prints «Generated by Iqrra», so the brand test holds.

- [ ] **Step 4: Run the tests**

Run: `cd artifacts/mobile && pnpm test` and `pnpm run typecheck`
Expected: PASS and clean. If the English-direction test fails because `htmlBase` writes `dir` in a form the loose assertion does not match, open the produced HTML once, then tighten that assertion to the exact attribute `htmlBase` writes (do not delete it).

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/exportHtml.ts artifacts/mobile/services/__tests__/studentReportExport.test.ts
git commit -m "feat(mobile): buildStudentReportHTML, the printable student report

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcZsh8KX8hR8GTmv7D"
```

---

### Task 13: The «تصدير PDF» button and the final check

**Files:**
- Modify: `artifacts/mobile/app/classes/[id]/student/[studentId].tsx`, `artifacts/mobile/components/studentReport/StudentReportSections.tsx`, `docs/status-log.md`

**Interfaces:**
- Consumes: `buildStudentReportHTML`; `exportAsPDF(html, filename)` from `@/services/share`; `exportFilename` helpers in `services/exportFilename.ts`.

- [ ] **Step 1: Find the filename helper**

Run: `sed -n 1,40p artifacts/mobile/services/exportFilename.ts`
Use its exported function the way `worksheetExport`/`quizExport` callers do to make a safe filename from «<student name> — التقرير الشامل». If its signature takes a title and an extension, pass the report title; do not hand-build a filename.

- [ ] **Step 2: Add the button**

In `StudentReportSections.tsx`, accept an optional `onExport?: (report: StudentReport) => void` prop and render, directly under the semester chips, when `report` is loaded:

```tsx
{report && onExport ? (
  <Pressable
    accessibilityRole="button"
    onPress={() => onExport(report)}
    style={[styles.save, { backgroundColor: colors.primary }]}
  >
    <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_500Medium' }}>{t('reportExportPdf')}</Text>
  </Pressable>
) : null}
```

In `app/classes/[id]/student/[studentId].tsx` pass the handler (imports: `buildStudentReportHTML` from `@/services/exportHtml`, `exportAsPDF` from `@/services/share`, `formatListDate` is already imported there):

```tsx
const exportReport = async (r: StudentReport) => {
  const isAr = lang === 'ar';
  const html = buildStudentReportHTML(
    r,
    { className: r.className },
    isAr,
    iso => formatListDate(iso, isAr ? 'ar' : 'en') ?? iso.slice(0, 10),
  );
  await exportAsPDF(html, /* the filename from exportFilename.ts, per Step 1 */);
};
```

and `<StudentReportSections classId={id} studentId={studentId} onExport={exportReport} />`. Add `import type { StudentReport } from '@workspace/student-report';`. Use the real filename expression from Step 1 in place of the comment; the plan cannot name it without reading that file, and an empty filename must not ship.

- [ ] **Step 3: Verify**

Run: `cd artifacts/mobile && pnpm test && pnpm run typecheck`
Expected: PASS and clean.
Then, in the running web app, tap «تصدير PDF» on a student with a mark, a lesson, a rated skill, an unrated skill and a note. **Open the resulting PDF and read it**: three lenses in order, «لم يُقيَّم بعد» on the unrated skills, Arabic digits and `%` not scrambled, the note present, nothing cut off at A4. Report what you saw. If the browser blocks the print dialog, say so; do not claim the PDF was checked.

- [ ] **Step 4: Log, commit, PR**

Add «The whole-student report: the PDF (PR 3 of 3)» at the top of `docs/status-log.md` (what was built; exactly what was and was not opened and read; limits: native-speaker read of the level wording and the privacy-policy update still stand between this and phase 2). Commit with the two attribution lines, push, and open a **draft** PR «Student report (3/3): the PDF».

---

## Self-Review (run against the spec)

**Spec coverage**

| Spec requirement | Task |
| --- | --- |
| Five fixed skills, four levels, wording | 1 |
| Unrated is no row, printed «لم يُقيَّم بعد» | 1, 2, 5 (delete on null), 12 |
| Note, 600 characters, plain text | 1, 5 |
| Semester rule on the Amman day, July/August in 2, marks lens only | 1, 3 |
| Two additive tables, owner-only RLS, classified in `rlsCoverage` | 2 |
| Marks: total, level band, four competencies, «غير كافٍ» under 2 questions / a tenth of the marks | 3, 10, 12 |
| Understanding: latest evidence, per lesson, `lessonId` not title, provisional held back, archived counted, insufficient, override flagged, supporting counts | 3, 4, 10, 12 |
| Responsibility hint beside the rating, never setting it | 3, 4, 9, 10 |
| Four routes, guards per route, one 404, 400 validation | 4, 5 |
| No student or parent read path | 4, 5 (teacher guards only) |
| Class grid with single-skill mode and the cycle | 9 |
| Student page three sections, rate in place, note | 10 |
| «ما الجديد» entry | 11 |
| PDF, escaping, no row-reverse, unrated printed, Arabic digits | 12, 13 |
| Three PRs, drafts | 6, 11, 13 |
| Competency list consistent between API and app | 3 (pinned test) |
| Tests inside the required globs | all |

**Spec items deliberately changed or not done, each stated in the plan header:** semester marks are summed across papers (the spec did not say how); an override is its own state and an override with no exam evidence is not listed; the record route is not refactored.

**Placeholder scan:** the one place the plan cannot name an exact line without reading a file is Task 13 Step 2's filename call; Step 1 reads the file first and the step says an empty filename must not ship. The whatsNew date in Task 11 says to use the real merge day.

**Type consistency:** `SkillKey`, `SkillLevel`, `Semester`, `StudentReport`, `SkillGrid`, `ReportLesson`, `ReportMarks`, `ResponsibilityHint` are defined once in Task 1 and used with those names everywhere. `EvidenceRow`, `LessonInfo`, `HomeworkRow` are defined in Task 3 and imported by Task 4. `saveRating` and `saveNote` take `(classId, studentId, semester, …, teacherId)` in Task 5's definition and call. `cellLabel`, `skillLabel`, `levelFillOpacity`, `responsibilityHintText`, `lessonEvidenceLine`, `supportingLine`, `withRating` are defined in Task 7 and used by Tasks 9, 10 and 12 under those names. `LEVEL_LABEL` is exported in Task 8 and used in Tasks 10 and 12.
