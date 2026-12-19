// Pins the «ورقة عمل» action on the question-bank screen (app/ai-tools/question-bank.tsx): the ticked rows go through
// the worksheet converter, the paper is saved as an ordinary worksheet and the worksheet screen opens it by id, in
// standalone mode only, sharing the quiz action's press latch. How it LOOKS is checked in the browser, not here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getT, type Lang } from '../i18n.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(root, 'app', 'ai-tools', 'question-bank.tsx'), 'utf8');

function violations(code: string): string[] {
  const bad: string[] = [];
  const no = (name: string, re: RegExp) => { if (re.test(code)) bad.push(name); };
  const yes = (name: string, re: RegExp) => { if (!re.test(code)) bad.push(name); };
  yes('converter import', /import \{ bankRowsToWorksheet \} from '@\/services\/questionBankWorksheet'/);
  yes('saved as a worksheet', /saveItem\(\{\s*type: 'worksheet'/);
  yes('worksheet opened by saved id', /router\.push\(\{\s*pathname: '\/ai-tools\/worksheet',\s*params: \{\s*savedId,/);
  yes('lesson id carried', /type: 'worksheet',(?:(?!formState)[\s\S])*?formState: \{[^}]*\.\.\.\(lessonId \? \{ lessonId \} : \{\}\)/);
  yes('lesson id passed on', /pathname: '\/ai-tools\/worksheet',\s*params: \{[^}]*\.\.\.\(lessonId \? \{ lessonId \} : \{\}\)/);
  yes('saved in the subject language', /type: 'worksheet',(?:(?!formState)[\s\S])*?language: lang,/);
  yes('saved topic is the paper topic', /type: 'worksheet',(?:(?!formState)[\s\S])*?topic: paperTopic,\s*language: lang,/);
  yes('title in the paper language', /getT\(lang\)\('qbWorksheetTitle', paperTopic\)/);
  yes('instructions in the paper language', /getT\(lang\)\('qbWorksheetInstructions'\)/);
  yes('pair and language passed', /bankRowsToWorksheet\(tickedRows, \{\s*pairLang,\s*lang,/);
  yes('one shared latch', /if \(paperRef\.current \|\| !worksheetPlan\.worksheet\) return;\s*paperRef\.current = true;(?:(?!const make)[\s\S])*?finally \{\s*paperRef\.current = false;\s*setMakingWorksheet\(false\);/);
  yes('quiz uses the same latch', /if \(paperRef\.current \|\| !quizPlan\.quiz\) return;/);
  no('a second latch', /\b(worksheetRef|wsRef)\b/);
  yes('only in standalone mode', /\{!evaluationId \? \(\s*<>(?:(?!<\/>)[\s\S])*?qbWorksheetAction/);
  yes('disabled with nothing to convert', /disabled=\{worksheetPlan\.eligible === 0 \|\| busy\}/);
  yes('both buttons share busy', /const busy = makingQuiz \|\| makingWorksheet;/);
  yes('saved copy reused, keyed by type', /savedWorksheetRef\.current\?\.content === content/);
  yes('failure shown, selection kept', /catch \{(?:\s*\/\/[^\n]*)?\s*setNotice\(\{ text: t\('qbWorksheetFailed'\) \}\);\s*return;/);
  yes('selection cleared after navigating', /pathname: '\/ai-tools\/worksheet'[\s\S]*?\);\s*savedWorksheetRef\.current = null;[^\n]*\s*setSelected\(new Set\(\)\);/);
  yes('one skipped line from the quiz plan', /t\('qbQuizSkipped', quizPlan\.skipped\.length, skipReason\)/);
  no('provenance flag', /fromBank/);
  no('palette word', /\bpalette\b/);
  no('hex literal', /#[0-9a-fA-F]{3,8}\b/);
  no('remedial copied over', /remedial/);
  return bad;
}

test('the shipped screen breaks no worksheet pin', () => {
  assert.deepEqual(violations(src), []);
});

test('each worksheet pin catches the edit it exists for (mutated copies of the source)', () => {
  const mutate = (from: string | RegExp, to: string) => {
    const out = src.replace(from, to);
    assert.notEqual(out, src, `mutation target missing: ${String(from)}`);
    return out;
  };
  const cases: Array<[string, string | RegExp, string]> = [
    ['converter import', /import \{ bankRowsToWorksheet \} from '@\/services\/questionBankWorksheet';\n/, ''],
    ['saved as a worksheet', /type: 'worksheet',/, "type: 'quiz',"],
    ['worksheet opened by saved id', /pathname: '\/ai-tools\/worksheet',\n(\s*)params: \{ savedId,/, "pathname: '/ai-tools/worksheet',\n$1params: { topic,"],
    ['lesson id carried', /(type: 'worksheet'[\s\S]*?)formState: \{ gradeIdx, subjectIdx, topic: paperTopic, \.\.\.\(lessonId \? \{ lessonId \} : \{\}\) \}/, '$1formState: { gradeIdx, subjectIdx, topic: paperTopic }'],
    ['lesson id passed on', /(pathname: '\/ai-tools\/worksheet',\s*params: \{ savedId, )\.\.\.\(lessonId \? \{ lessonId \} : \{\}\), /, '$1'],
    ['saved in the subject language', /(type: 'worksheet'[\s\S]*?)language: lang,/, "$1language: 'ar',"],
    ['saved topic is the paper topic', /(type: 'worksheet'[\s\S]*?)topic: paperTopic,(\s*)language/, '$1topic,$2language'],
    ['title in the paper language', /getT\(lang\)\('qbWorksheetTitle', paperTopic\)/, "t('qbWorksheetTitle', paperTopic)"],
    ['instructions in the paper language', /getT\(lang\)\('qbWorksheetInstructions'\)/, "t('qbWorksheetInstructions')"],
    ['pair and language passed', /bankRowsToWorksheet\(tickedRows, \{(\s*)pairLang,/, 'bankRowsToWorksheet(tickedRows, {$1'],
    ['one shared latch', /paperRef\.current = true;\n(\s*)setMakingWorksheet/, '\n$1setMakingWorksheet'],
    ['one shared latch', /paperRef\.current = false;\n(\s*)setMakingWorksheet\(false\);/, '\n$1setMakingWorksheet(false);'],
    ['quiz uses the same latch', /if \(paperRef\.current \|\| !quizPlan\.quiz\) return;/, 'if (makingQuiz || !quizPlan.quiz) return;'],
    ['a second latch', /const paperRef = useRef\(false\);/, 'const paperRef = useRef(false);\n  const worksheetRef = useRef(false);'],
    ['only in standalone mode', /\{!evaluationId \? \(\n(\s*)<>/, '{true ? (\n$1<>'],
    ['disabled with nothing to convert', /disabled=\{worksheetPlan\.eligible === 0 \|\| busy\}/, 'disabled={makingWorksheet}'],
    ['both buttons share busy', /const busy = makingQuiz \|\| makingWorksheet;/, 'const busy = makingWorksheet;'],
    ['saved copy reused, keyed by type', /savedWorksheetRef\.current\?\.content === content/, 'false'],
    ['failure shown, selection kept', /t\('qbWorksheetFailed'\) \}\);/, "t('qbWorksheetFailed') }); setSelected(new Set());"],
    ['selection cleared after navigating', /savedWorksheetRef\.current = null;[^\n]*\n\s*setSelected\(new Set\(\)\);/, 'savedWorksheetRef.current = null;'],
    ['one skipped line from the quiz plan', /t\('qbQuizSkipped', quizPlan\.skipped\.length, skipReason\)/, "t('qbQuizSkipped', worksheetPlan.skipped.length, skipReason)"],
    ['provenance flag', /type: 'worksheet',/, "type: 'worksheet', fromBank: true,"],
    ['palette word', /\buseColors\(\);/, 'useColors(); const p = palette;'],
    ['hex literal', /color: colors\.destructive/, "color: '#C4281C'"],
    ['remedial copied over', /type: 'worksheet',/, "type: 'worksheet', remedial: undefined,"],
  ];
  for (const [name, from, to] of cases) {
    const broken = violations(mutate(from, to));
    assert.ok(broken.includes(name), `pin "${name}" did not catch ${to}; broke: ${broken.join(', ') || 'nothing'}`);
  }
});

test('every worksheet string the screen uses exists in Arabic and English', () => {
  const keys = [...new Set([...src.matchAll(/\b(qbWorksheet[A-Za-z]+)\b/g)].map(m => m[1]!))];
  for (const k of ['qbWorksheetAction', 'qbWorksheetTitle', 'qbWorksheetInstructions', 'qbWorksheetFailed']) assert.ok(keys.includes(k), `${k} unused`);
  for (const lang of ['ar', 'en'] as Lang[]) {
    const t = getT(lang) as (k: string, ...a: unknown[]) => unknown;
    for (const k of keys) {
      const v = t(k, 3, 'x');
      assert.ok(typeof v === 'string' && v !== k && v.length > 0, `${lang}: ${k}`);
    }
  }
});
