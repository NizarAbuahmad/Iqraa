// Pins the shape of the assessment-methods screen. The runner is bare `node --test` and cannot load
// react-native, so the source is read; the arithmetic it relies on is tested in assessmentSheetView.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isNonTeacherRoute } from '../routeGating.ts';
import { getT, type Lang } from '../i18n.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const src = readFileSync(join(ROOT, 'app', 'ai-tools', 'assessment-methods.tsx'), 'utf8');
/** Code only: a comment may name what the screen deliberately does not use. */
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');

test('a student or parent is bounced from the screen', () => {
  assert.equal(isNonTeacherRoute('/ai-tools/assessment-methods'), false);
  assert.equal(isNonTeacherRoute('/profile'), true, 'positive control');
});

test('the methods come from the shared table, and the request from the builder', () => {
  assert.match(code, /import \{[^}]*\bASSESSMENT_METHOD_IDS\b[^}]*\} from '@workspace\/assessment-methods'/);
  assert.match(code, /import \{[^}]*\bMETHODS\b[^}]*\} from '@workspace\/assessment-methods'/);
  assert.match(code, /aiService\.generateAssessmentMethod\(\s*buildAssessmentMethodRequest\(/);
  assert.match(code, /signal: controller\.signal/);
});

test('the lesson is grounded by id and scope, and its objectives come from the curriculum', () => {
  const calls = code.match(/resolveGeneratorGrounding\(topic[^;]*?\}\)/g) ?? [];
  assert.ok(calls.length >= 1);
  for (const call of calls) {
    assert.match(call, /scope: kbScope/);
    assert.match(call, /lessonId: pickedLesson\.lessonId/);
  }
  assert.match(code, /curriculumObjectivesFor\(/);
  assert.match(code, /groundedSubjectConflict\(/);
  assert.match(code, /scopeWithoutCurriculum\(/);
});

test('TopicSelector stays mounted inside the lesson card, and offers single lessons only', () => {
  assert.equal((code.match(/<TopicSelector\b/g) ?? []).length, 1);
  assert.match(code, /<LessonCard[\s\S]*<TopicSelector\b[\s\S]*<\/LessonCard>/);
  assert.doesNotMatch(code, /lessonOpen\s*(\?|&&)/);
  assert.match(code, /allowedKinds=\{\['lesson'\]\}/);
  assert.match(code, /<LessonCard[\s\S]*<StrandedSelectionNote\b[\s\S]*<\/LessonCard>/);
});

test('one method, at most two objectives, a wording level that defaults to the lesson grade', () => {
  assert.match(code, /<ChipGroup\s+single\s+label=\{t\('assessmentMethodLabel'\)\}/);
  assert.match(code, /readIndexParam\(params\.methodIdx, ASSESSMENT_METHOD_IDS\.length, 0\)/);
  assert.match(code, /const MAX_OBJECTIVES = 2;/);
  const objectives = /<ChipGroup\s+label=\{t\('assessmentObjectivesLabel'\)\}[\s\S]*?\/>/.exec(code);
  assert.ok(objectives, 'objectives are a multi-select ChipGroup');
  assert.doesNotMatch(objectives[0], /\bsingle\b/);
  assert.match(code, /next\.size >= MAX_OBJECTIVES/, 'a third tap is ignored');
  assert.match(code, /<Stepper label=\{t\('assessmentLevelLabel'\)\} options=\{levelLabels\} index=\{levelIdx\}/);
  assert.match(code, /const levelLabels = \[t\('assessmentSameGrade'\), \.\.\.gradeNames\];/, 'option 0 first, then the grade list');
});

test('Generate waits for a lesson and an objective, and says which is missing', () => {
  assert.match(code, /disabled=\{!topic\.trim\(\) \|\| objectiveCount === 0\}/);
  assert.match(code, /t\('assessmentNeedObjective'\)/);
  assert.match(code, /t\('genNeedLessonHint'\)/);
  assert.match(code, /value=\{typedObjective\}/, 'the free-text box');
});

test('no Save, no report button, no slides, no share link', () => {
  assert.doesNotMatch(code, /GeneratorResultActions|GeneratorSaveBar|useFavorite|saveItem|onSlides|handleShareLink|ensureSaved|buildSlidesHTML/);
});

test('colour comes from the theme and the concept', () => {
  assert.doesNotMatch(code, /\bpalette\b/);
  assert.doesNotMatch(code, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(code, /\brgba?\(/);
  assert.match(code, /const ACCENT = conceptOf\('assessment-methods'\)\.color;/);
  assert.match(code, /<ToolHeader[^>]*concept="assessment-methods"/);
  assert.match(code, /readableOn\(ACCENT, colors\.card\)/);
});

test('export carries the print style and what is on screen; the fallback notice reads this tool\'s kind', () => {
  assert.match(code, /= usePrintStyle\(\)/);
  assert.match(code, /printStyle=\{\{ value: printStyle, onChange: setPrintStyle \}\}/);
  assert.match(code, /useGeneratorExport\(\{\s*result,/);
  assert.match(code, /buildAssessmentHTML\(sheet, title, meta, isAr, printStyle\)/);
  assert.match(code, /buildWord: buildAssessmentDocx/);
  assert.match(code, /<AiFallbackNotice kinds=\{\['assessment-method'\]\}/);
});

test('a regenerate hands the builder the sheet on screen', () => {
  assert.match(code, /const held = result;/);
  assert.match(code, /regenerate: opts\?\.regenerate === true,\s*previous: held,/);
});

test('a live sheet loses its markdown before it is checked', () => {
  const service = readFileSync(join(ROOT, 'services', 'ai', 'RemoteAIService.ts'), 'utf8');
  assert.match(service, /const sheet = plainAssessmentSheet\(await postJSON<AssessmentSheet>\([\s\S]*?\);\s*const problems = validateSheet\(sheet\);/);
});

test('the tool says its sheet is a draft to review, and never that it was checked', () => {
  assert.match(getT('ar')('toolAssessmentMethodsDesc'), /مسودة تراجعها قبل الاستخدام/);
  assert.match(getT('en')('toolAssessmentMethodsDesc'), /draft for you to review/);
  for (const lang of ['ar', 'en'] as Lang[]) {
    assert.doesNotMatch(getT(lang)('toolAssessmentMethodsDesc'), /تم التحقق|جاهزة للطباعة|verified|print-ready/i);
  }
});

test('edits stay on the open sheet and every box is named and tappable', () => {
  assert.match(code, /withSheetItem\(/);
  assert.match(code, /withSheetCriterion\(/);
  // The draft note says a boxed text can be changed: that holds for the teacher note and the reteach line too.
  assert.match(code, /<EditableText\s+value=\{sheet\.task\.teacherNote\}\s+onChange=\{note => onChange\(withSheetNote\(sheet, note\)\)\}/);
  assert.match(code, /<EditableText\s+value=\{reteach\}\s+onChange=\{line => onChange\(withSheetReteach\(sheet, line\)\)\}/);
  assert.match(code, /reteach !== undefined \?/, 'an emptied line keeps its box');
  const inputs = code.match(/<TextInput\b[\s\S]*?\/>/g) ?? [];
  assert.ok(inputs.length >= 2);
  for (const input of inputs) assert.match(input, /accessibilityLabel=/);
  assert.match(code, /minHeight: Math\.max\(44, height\)/, 'an editable text is at least 44 points tall');
  assert.match(code, /actionBtn: \{[^}]*minHeight: 48/);
});

test('every assessment* string exists in both languages, and none claims checking or approval', () => {
  const keys = [...new Set([...code.matchAll(/'(assessment[A-Z][A-Za-z]+)'/g)].map(m => m[1]!))];
  assert.ok(keys.length >= 12, `only ${keys.length} keys found`);
  for (const lang of ['ar', 'en'] as Lang[]) {
    const t = getT(lang) as (key: string, ...args: unknown[]) => string;
    for (const k of keys) {
      const text = t(k, 1);
      assert.ok(text && text !== k, `${lang}: ${k}`);
      assert.doesNotMatch(text, /تم التحقق|\bverified\b/i, `${lang}: ${k}`);
    }
  }
});
