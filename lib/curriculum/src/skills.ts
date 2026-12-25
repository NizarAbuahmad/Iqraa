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

/**
 * The shelf's two headings: the skills that are about working with AI, and the
 * human ones it does not replace. Every skill is in exactly one (skills.test.ts).
 */
export const SKILL_FAMILIES = [
  { id: 'with-ai', skills: ['check-ai', 'ask-well', 'honest-ai'] },
  { id: 'human', skills: ['critical', 'creative', 'communicate'] },
] as const satisfies ReadonlyArray<{ id: string; skills: readonly SkillId[] }>;
export type SkillFamilyId = (typeof SKILL_FAMILIES)[number]['id'];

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

export interface BoardText { ar: string; en: string }

/** Show of hands: the teacher taps in the count for each option, then reveals. */
export interface VoteBoard { kind: 'vote'; options: BoardText[]; answer: number }

/** Put each item in one of the boxes; the reveal says where it belongs and why. */
export interface SortBoard {
  kind: 'sort';
  bins: BoardText[];
  items: Array<BoardText & { bin: number; whyAr: string; whyEn: string }>;
}

/** Pick one and defend it. `why` is a criterion that singles the option out; most have one, some do not. */
export interface PickBoard {
  kind: 'pick';
  options: Array<BoardText & { whyAr?: string; whyEn?: string }>;
}

/** Open work: a model answer shown a part at a time, and a tally of the class's ideas where they are counted. */
export interface IdeasBoard { kind: 'ideas'; parts: BoardText[]; counter?: boolean }

export type ExampleBoard = VoteBoard | SortBoard | PickBoard | IdeasBoard;

export interface SkillExample {
  /** `kbl-*` lesson id — never a title. */
  lessonId: string;
  /** One of `SKILLS_SUBJECT_IDS`, and the lesson's own subject. */
  subjectId: string;
  /** What the board shows. Lines split on \n. */
  promptAr: string;
  promptEn: string;
  /** Hidden until «أظهر الإجابة». On an ideas board, the line that introduces the parts. */
  answerAr: string;
  answerEn: string;
  aiSolution?: AiSolution;
  /** What the class does on the board. Every example has this or `aiSolution`, never both. */
  board?: ExampleBoard;
}

/** What the class does on this routine's board: `find` (tap the wrong step) or its boards' kind. */
export type RoutineAction = 'find' | ExampleBoard['kind'];

export function routineAction(r: SkillRoutine): RoutineAction {
  return r.examples[0]?.board?.kind ?? 'find';
}

export interface SkillRoutine {
  /** Stable slug: the present-mode URL. Never renamed once shipped. */
  id: string;
  skill: SkillId;
  minutes: number;
  /** The board's countdown for the students' part. */
  timerSeconds: number;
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

/** A family's routines in shelf order. */
export function familyRoutines(id: SkillFamilyId, routines: readonly SkillRoutine[] = SKILL_ROUTINES): SkillRoutine[] {
  const skills: readonly SkillId[] = SKILL_FAMILIES.find(f => f.id === id)?.skills ?? [];
  return routines.filter(r => skills.includes(r.skill));
}

/** The examples of one subject, or all of them for null. A chemistry teacher can skip the maths ones. */
export function examplesFor(r: SkillRoutine, subjectId: string | null): SkillExample[] {
  return subjectId === null ? r.examples : r.examples.filter(e => e.subjectId === subjectId);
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

const inRange = (n: number, length: number) => Number.isInteger(n) && n >= 0 && n < length;

function boardErrors(b: ExampleBoard): string[] {
  switch (b.kind) {
    case 'vote':
      return [
        ...(b.options.length < 2 ? ['vote needs at least two options'] : []),
        ...(inRange(b.answer, b.options.length) ? [] : [`vote answer ${b.answer} is out of range`]),
      ];
    case 'sort':
      return [
        ...(b.bins.length < 2 ? ['sort needs at least two bins'] : []),
        ...(b.items.some(i => !inRange(i.bin, b.bins.length)) ? ['sort item in a bin that does not exist'] : []),
        ...(b.bins.some((_, k) => !b.items.some(i => i.bin === k)) ? ['sort leaves a bin empty'] : []),
      ];
    case 'pick':
      return [
        ...(b.options.length < 3 ? ['pick needs at least three options'] : []),
        ...(b.options.filter(o => o.whyAr && o.whyEn).length < 2 ? ['pick needs two options that can be defended'] : []),
        ...(b.options.some(o => !o.whyAr !== !o.whyEn) ? ['pick reason in one language only'] : []),
      ];
    case 'ideas':
      return b.parts.length < 2 ? ['ideas needs at least two parts'] : [];
    default:
      return [`unknown board "${(b as { kind: string }).kind}"`];
  }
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
    if (!Number.isInteger(r.timerSeconds) || r.timerSeconds < 30 || r.timerSeconds > r.minutes * 60) {
      err(`timerSeconds ${r.timerSeconds} is not between 30 and the routine's own length`);
    }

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
      if (!sol === !e.board) err(`example ${i}: needs exactly one of board and aiSolution`);
      if (e.board) {
        for (const m of boardErrors(e.board)) err(`example ${i}: ${m}`);
        if (e.board.kind !== r.examples[0]!.board?.kind) err(`example ${i}: a routine keeps one kind of board`);
      }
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
