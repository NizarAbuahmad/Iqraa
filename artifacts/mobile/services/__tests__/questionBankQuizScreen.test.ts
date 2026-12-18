// Pins the «ورقة اختبار» action on the question-bank screen (app/ai-tools/question-bank.tsx): the ticked rows go
// through the converter, the paper is saved as an ordinary quiz and the quiz screen opens it by id, in standalone
// mode only. How it LOOKS is checked in the browser, not here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getT, type Lang } from '../i18n.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(root, 'app', 'ai-tools', 'question-bank.tsx'), 'utf8');

/** Every source-level pin of the quiz action that an edit can break, as a list of what is wrong. */
function violations(code: string): string[] {
  const bad: string[] = [];
  const no = (name: string, re: RegExp) => { if (re.test(code)) bad.push(name); };
  const yes = (name: string, re: RegExp) => { if (!re.test(code)) bad.push(name); };
  yes('converter import', /import \{[^}]*\bbankRowsToQuiz\b[^}]*\} from '@\/services\/questionBankQuiz'/);
  yes('skip reason import', /import \{[^}]*\bdominantSkipReason\b[^}]*\} from '@\/services\/questionBankQuiz'/);
  yes('saved as a quiz', /saveItem\(\{\s*type: 'quiz'/);
  yes('quiz opened by saved id', /router\.push\(\{\s*pathname: '\/ai-tools\/quiz',\s*params: \{\s*savedId: saved\.id/);
  yes('lesson id carried', /formState: \{[^}]*\.\.\.\(lessonId \? \{ lessonId \} : \{\}\)/);
  yes('lesson id passed on', /params: \{[^}]*\.\.\.\(lessonId \? \{ lessonId \} : \{\}\)/);
  yes('only in standalone mode', /\{!evaluationId \? \(\s*<Button\b(?:(?!<\/Button>|\/>)[\s\S])*?qbQuizAction/);
  yes('quiz latch', /if \(quizRef\.current \|\| !quizPlan\.quiz\) return;\s*quizRef\.current = true;[\s\S]*?finally \{\s*quizRef\.current = false;/);
  yes('title in the paper language', /getT\(lang\)\('qbQuizTitle', topic\)/);
  yes('rows from the loaded pages', /items\.filter\(q => selected\.has\(q\.id\)\)/);
  yes('skipped line', /t\('qbQuizSkipped', quizPlan\.skipped\.length, skipReason\)/);
  yes('nothing-to-convert hint', /qbQuizNone/);
  yes('failure shown, selection kept', /catch \{(?:\s*\/\/[^\n]*)?\s*setNotice\(\{ text: t\('qbQuizFailed'\) \}\);/);
  yes('selection cleared after navigating', /router\.push\([\s\S]*?\);\s*setSelected\(new Set\(\)\);/);
  yes('disabled with nothing to convert', /disabled=\{quizPlan\.eligible === 0 \|\| makingQuiz\}/);
  no('provenance flag', /fromBank/);
  no('palette word', /\bpalette\b/);
  no('hex literal', /#[0-9a-fA-F]{3,8}\b/);
  no('alpha-suffix hex', /\+ '[0-9a-fA-F]{2}'/);
  no('rgba', /rgba?\(/);
  no('conditional TopicSelector/LessonCard', /(\?|&&)\s*\(?\s*<(TopicSelector|LessonCard)/);
  return bad;
}

test('the shipped screen breaks no quiz pin', () => {
  assert.deepEqual(violations(src), []);
});

test('each quiz pin catches the edit it exists for (mutated copies of the source)', () => {
  const mutate = (from: string | RegExp, to: string) => {
    const out = src.replace(from, to);
    assert.notEqual(out, src, `mutation target missing: ${String(from)}`);
    return out;
  };
  const cases: Array<[string, string | RegExp, string]> = [
    ['converter import', /import \{ bankRowsToQuiz, dominantSkipReason \} from '@\/services\/questionBankQuiz';/, "import { dominantSkipReason } from '@/services/questionBankQuiz';"],
    ['skip reason import', /import \{ bankRowsToQuiz, dominantSkipReason \} from '@\/services\/questionBankQuiz';/, "import { bankRowsToQuiz } from '@/services/questionBankQuiz';"],
    ['saved as a quiz', /type: 'quiz'/, "type: 'worksheet'"],
    ['quiz opened by saved id', /savedId: saved\.id/, 'topic: saved.title'],
    ['lesson id carried', /formState: \{ gradeIdx, subjectIdx, topic, \.\.\.\(lessonId \? \{ lessonId \} : \{\}\) \}/, 'formState: { gradeIdx, subjectIdx, topic }'],
    ['lesson id passed on', /params: \{ savedId: saved\.id, \.\.\.\(lessonId \? \{ lessonId \} : \{\}\),/, 'params: { savedId: saved.id,'],
    ['only in standalone mode', /\{!evaluationId \? \(/, '{true ? ('],
    ['quiz latch', /quizRef\.current = true;/, ''],
    ['title in the paper language', /getT\(lang\)\('qbQuizTitle', topic\)/, "t('qbQuizTitle', topic)"],
    ['rows from the loaded pages', /items\.filter\(q => selected\.has\(q\.id\)\)/, 'items.slice(0, selected.size)'],
    ['skipped line', /quizPlan\.skipped\.length, skipReason\)/, "quizPlan.skipped.length, 'type')"],
    ['nothing-to-convert hint', /qbQuizNone/g, 'qbQuizSkipped'],
    ['failure shown, selection kept', /t\('qbQuizFailed'\)/, "t('qbErrOther')"],
    ['selection cleared after navigating', /\}\);\n\s*setSelected\(new Set\(\)\);\n(\s*)\} catch \{/, '});\n} catch {'],
    ['disabled with nothing to convert', /disabled=\{quizPlan\.eligible === 0 \|\| makingQuiz\}/, 'disabled={makingQuiz}'],
    ['provenance flag', /type: 'quiz',/, "type: 'quiz', fromBank: true,"],
    ['palette word', /\buseColors\(\);/, 'useColors(); const p = palette;'],
    ['hex literal', /color: colors\.destructive/, "color: '#C4281C'"],
    ['alpha-suffix hex', /borderColor: colors\.border/, "borderColor: colors.primary + '14'"],
    ['rgba', /color: colors\.destructive/, "color: 'rgba(0,0,0,0.5)'"],
    ['conditional TopicSelector/LessonCard', /<TopicSelector/, '{lessonId && <TopicSelector'],
  ];
  for (const [name, from, to] of cases) {
    const broken = violations(mutate(from, to));
    assert.ok(broken.includes(name), `pin "${name}" did not catch ${to}; broke: ${broken.join(', ') || 'nothing'}`);
  }
});

test('every qb* string the screen uses exists in Arabic and English', () => {
  const keys = [...new Set([...src.matchAll(/\b(qb[A-Z][A-Za-z]+)\b/g)].map(m => m[1]!))];
  for (const k of ['qbQuizAction', 'qbQuizSkipped', 'qbQuizNone', 'qbQuizFailed', 'qbQuizTitle']) assert.ok(keys.includes(k), `${k} unused`);
  for (const lang of ['ar', 'en'] as Lang[]) {
    const t = getT(lang) as (k: string, ...a: unknown[]) => unknown;
    for (const k of keys) {
      const v = t(k, 3, 'type');
      assert.ok(typeof v === 'string' && v !== k && v.length > 0, `${lang}: ${k}`);
    }
  }
});
