// Pins the shape of the question-bank screen (app/ai-tools/question-bank.tsx): theme colours only, the lesson
// picked by KB id and never behind a condition, the lesson passed to the list call, no KeyboardAvoidingView,
// every qb* string in both languages, and teacher-only. How it LOOKS is checked in the browser, not here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isNonTeacherRoute } from '../routeGating.ts';
import { getT, type Lang } from '../i18n.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(root, 'app', 'ai-tools', 'question-bank.tsx'), 'utf8');

test('a student or parent is bounced from the screen', () => {
  assert.equal(isNonTeacherRoute('/ai-tools/question-bank'), false);
  assert.equal(isNonTeacherRoute('/profile'), true);
});

/** Every source-level pin that can be broken by an edit, as a list of what is wrong; empty when the source is fine. */
function violations(code: string): string[] {
  const bad: string[] = [];
  const no = (name: string, re: RegExp) => { if (re.test(code)) bad.push(name); };
  const yes = (name: string, re: RegExp) => { if (!re.test(code)) bad.push(name); };
  no('palette import', /from '@\/constants\/colors'/);
  no('palette word', /\bpalette\b/);
  no('hex literal', /#[0-9a-fA-F]{3,8}\b/);
  no('alpha-suffix hex', /\+ '[0-9a-fA-F]{2}'/);
  no('rgba', /rgba?\(/);
  no('KeyboardAvoidingView', /KeyboardAvoidingView/);
  if ((code.match(/<TopicSelector\b/g) ?? []).length !== 1) bad.push('TopicSelector count');
  yes('TopicSelector inside LessonCard', /<LessonCard[\s\S]*<TopicSelector\b[\s\S]*<\/LessonCard>/);
  no('lessonOpen conditional', /lessonOpen\s*(\?|&&)/);
  no('conditional TopicSelector/LessonCard', /(\?|&&)\s*\(?\s*<(TopicSelector|LessonCard)|:\s*\(?\s*<(TopicSelector|LessonCard)\b/);
  yes('picked lesson detail', /onSelectionDetail=\{pickedLesson\.onSelectionDetail\}/);
  yes('usePickedLesson', /usePickedLesson\(/);
  yes('lessonId to list', /questionBankApi\.list\(\{[\s\S]*?lessonId\b/);
  yes('query waits for a lesson', /enabled:\s*!!lessonId/);
  yes('three-state flag hook', /useQuestionBankStatus\(\)/);
  yes('unavailable state', /qbUnavailable/);
  if ((code.match(/export const BANK_COPY_LIMIT = 20;/g) ?? []).length !== 1) bad.push('cap constant');
  yes('cap read by string', /t\('qbErrTooMany', BANK_COPY_LIMIT\)/);
  if (/(>=|===|<=|<|>|,|\()\s*20\b/.test(code.replace(/export const BANK_COPY_LIMIT = 20;/, ''))) bad.push('literal 20 as a cap');
  yes('invalidate the target', /invalidateQueries\(\{ queryKey: \['evaluation', targetId\] \}\)/);
  yes('back or replace', /router\.canGoBack\(\)[\s\S]*router\.back\(\)[\s\S]*router\.replace\(/);
  yes('objective_required handled', /objective_required/);
  yes('competency_required handled', /competency_required/);
  yes('objective only of the browsed lesson', /objectiveForLesson\(objectiveIds, lessonId\)/);
  if ((code.match(/choice\.forLesson === lessonId/g) ?? []).length < 2) bad.push('choice keyed by lesson');
  yes('choice cleared on a new list', /setChoice\(null\);\s*setChooserOpen\(false\);\s*requestRef\.current \+= 1;/);
  yes('stale answers ignored', /ticket !== requestRef\.current/);
  if ((code.match(/setChooserOpen\(false\);\s*setNeed\(\{/g) ?? []).length < 2) bad.push('drafts close when the choose step opens');
  yes('choose step can be dismissed', /qbChooseCancel/);
  no('dead draft sort', /qbDraftOtherLesson|orderedDrafts/);
  no('any-lesson objective fallback', /fallbackObjective/);
  yes('chosen draft is read in full', /fetchQuery\(\{\s*queryKey: \['evaluation', targetId\]/);
  yes('double-submit latch', /if \(selected\.size === 0 \|\| addingRef\.current\) return;[\s\S]*addingRef\.current = true;/);
  yes('checking state has a way out', /function Checking\(\) \{(?:(?!\nfunction )[\s\S])*?<StateFrame>/);
  yes('failed state has a way out', /function CheckFailed\((?:(?!\nfunction )[\s\S])*?<StateFrame>/);
  yes('unavailable state has a way out', /function Unavailable\(\) \{(?:(?!\nfunction )[\s\S])*?<StateFrame>/);
  yes('frame draws a back button', /function StateFrame[\s\S]*?<BackButton\b/);
  no('failed state claims no internet', /function CheckFailed\([\s\S]*?qbErrOffline[\s\S]*?function Unavailable/);
  yes('prior objective labelled by its text', /resolvePriorObjective\(id\)\?\.text/);
  yes('retire latch', /if \(retiringRef\.current\) return;\s*retiringRef\.current = true;[\s\S]*?finally \{\s*retiringRef\.current = false;/);
  yes('role checkbox', /accessibilityRole="checkbox"/);
  yes('aria-checked', /aria-checked=\{/);
  yes('44-point target', /minHeight: 44/);
  return bad;
}

test('the shipped screen breaks no pin', () => {
  assert.deepEqual(violations(src), []);
});

test('each pin catches the edit it exists for (mutated copies of the source)', () => {
  const mutate = (from: string | RegExp, to: string) => {
    const out = src.replace(from, to);
    assert.notEqual(out, src, `mutation target missing: ${String(from)}`);
    return out;
  };
  const cases: Array<[string, string | RegExp, string]> = [
    ['palette import', /^/, "import { palette } from '@/constants/colors';\n"],
    ['hex literal', /color: colors\.destructive/, "color: '#C4281C'"],
    ['alpha-suffix hex', /borderColor: colors\.border/, "borderColor: colors.primary + '14'"],
    ['rgba', /color: colors\.destructive/, "color: 'rgba(0,0,0,0.5)'"],
    ['KeyboardAvoidingView', /<View style=\{\{ flex: 1, backgroundColor: colors\.background \}\}>/, '<KeyboardAvoidingView>'],
    ['conditional TopicSelector/LessonCard', /<TopicSelector/, '{lessonId && <TopicSelector'],
    ['conditional TopicSelector/LessonCard', /<TopicSelector/, '{ok ? (<TopicSelector'],
    ['conditional TopicSelector/LessonCard', /<LessonCard/, '{ok && (<LessonCard'],
    ['conditional TopicSelector/LessonCard', /<TopicSelector/, '{ok ? null : <TopicSelector'],
    ['conditional TopicSelector/LessonCard', /<TopicSelector/, '{ok ? <View /> : <TopicSelector'],
    ['lessonOpen conditional', /<TopicSelector/, 'lessonOpen ? null : <TopicSelector'],
    ['query waits for a lesson', /enabled: !!lessonId/, 'enabled: true'],
    ['any-lesson objective fallback', /objectiveForLesson\(objectiveIds, lessonId\)/, 'fallbackObjective(objectiveIds)'],
    ['double-submit latch', /addingRef\.current = true;/, ''],
    ['cap constant', /BANK_COPY_LIMIT = 20/, 'BANK_COPY_LIMIT = 25'],
    ['back or replace', /router\.replace\(/, 'router.push('],
    ['choice keyed by lesson', /choice\.forLesson === lessonId \? choice : null/, 'choice.forEval === targetId ? choice : null'],
    ['choice cleared on a new list', /setChoice\(null\);\n/, ''],
    ['stale answers ignored', /ticket !== requestRef\.current/, 'false'],
    ['drafts close when the choose step opens', /setChooserOpen\(false\);\n          setNeed\(\{ targetId, objectiveIds, missing: 'objective' \}\)/, "setNeed({ targetId, objectiveIds, missing: 'objective' })"],
    ['checking state has a way out', /function Checking\(\) \{\n  const colors = useColors\(\);\n  return \(\n    <StateFrame>/, 'function Checking() {\n  const colors = useColors();\n  return (\n    <View>'],
    ['failed state claims no internet', /t\('qbLoadFailed'\)/, "t('qbErrOffline')"],
    ['prior objective labelled by its text', /resolvePriorObjective\(id\)\?\.text/, 'undefined'],
    ['retire latch', /retiringRef\.current = true;/, ''],
    ['three-state flag hook', /useQuestionBankStatus\(\);/, 'useQuestionBankEnabled();'],
  ];
  for (const [name, from, to] of cases) {
    const broken = violations(mutate(from, to));
    assert.ok(broken.includes(name), `pin "${name}" did not catch ${to}; broke: ${broken.join(', ') || 'nothing'}`);
  }
});

test('rows are checkboxes with aria-checked and a 44-point target', () => {
  assert.match(src, /accessibilityRole="checkbox"/);
  assert.match(src, /aria-checked=\{/);
  assert.match(src, /minHeight: 44/);
});

test('the report action is offered only on a catalog row (the `!q.mine` branch), never on a teacher\'s own', () => {
  assert.equal((src.match(/setReporting\(q\)/g) ?? []).length, 1, 'one place opens the report modal');
  // `q.mine ? (<retire>) : (<report>)`: the report Pressable is the else branch.
  const m = /\{q\.mine \? \(([\s\S]*?)\) : \(\s*(<Pressable[\s\S]*?setReporting\(q\)[\s\S]*?)\)\}/.exec(src);
  assert.ok(m, 'the row has a q.mine ? retire : report ternary');
  assert.doesNotMatch(m[1]!, /setReporting/, 'the own-row branch has no report action');
  assert.match(m[1]!, /retire\(q\)/);
});

test('the report modal keeps the keyboard off its fields and takes colours from the theme', () => {
  const modal = readFileSync(join(root, 'components', 'ReportQuestionModal.tsx'), 'utf8');
  assert.match(modal, /<KeyboardSafeView>[\s\S]*<\/KeyboardSafeView>/);
  assert.doesNotMatch(modal, /KeyboardAvoidingView/);
  assert.doesNotMatch(modal, /\bpalette\b/);
  assert.doesNotMatch(modal, /from '@\/constants\/colors'/);
});

test('every qb* string the screen uses exists in Arabic and English', () => {
  const keys = [...new Set([...src.matchAll(/\b(qb[A-Z][A-Za-z]+)\b/g)].map(m => m[1]!))];
  assert.ok(keys.length >= 20, `only ${keys.length} qb keys found`);
  for (const lang of ['ar', 'en'] as Lang[]) {
    const t = getT(lang) as (k: string, ...a: unknown[]) => unknown;
    for (const k of keys) {
      const v = t(k, 3);
      assert.ok(typeof v === 'string' && v !== k && v.length > 0, `${lang}: ${k}`);
    }
  }
});
