// Pins the «ورقة اختبار» action on the question-bank screen (app/ai-tools/question-bank.tsx): the ticked rows go
// through the converter, the paper is saved as an ordinary quiz and the quiz screen opens it by id, in standalone
// mode only. How it LOOKS is checked in the browser, not here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getT, type Lang } from '../i18n.ts';
import { contentLang } from '../contentLanguage.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(root, 'app', 'ai-tools', 'question-bank.tsx'), 'utf8');

/** Every source-level pin of the quiz action that an edit can break, as a list of what is wrong. */
function violations(code: string): string[] {
  const bad: string[] = [];
  const no = (name: string, re: RegExp) => { if (re.test(code)) bad.push(name); };
  const yes = (name: string, re: RegExp) => { if (!re.test(code)) bad.push(name); };
  yes('converter import', /import \{[^}]*\bbankRowsToQuiz\b[^}]*\} from '@\/services\/questionBankQuiz'/);
  yes('skip reason import', /import \{[^}]*\buniformSkipReason\b[^}]*\} from '@\/services\/questionBankQuiz'/);
  yes('language import', /import \{[^}]*\bquizLanguageForRows\b[^}]*\} from '@\/services\/questionBankQuiz'/);
  yes('saved as a quiz', /saveItem\(\{\s*type: 'quiz'/);
  yes('quiz opened by saved id', /router\.push\(\{\s*pathname: '\/ai-tools\/quiz',\s*params: \{\s*savedId,/);
  yes('lesson id carried', /type: 'quiz',(?:(?!formState)[\s\S])*?formState: \{[^}]*\.\.\.\(lessonId \? \{ lessonId \} : \{\}\)/);
  yes('lesson id passed on', /pathname: '\/ai-tools\/quiz',\s*params: \{[^}]*\.\.\.\(lessonId \? \{ lessonId \} : \{\}\)/);
  yes('only in standalone mode', /\{!evaluationId \? \(\s*(?:<>\s*)?<Button\b(?:(?!<\/Button>|\/>)[\s\S])*?qbQuizAction/);
  yes('quiz latch', /if \(paperRef\.current \|\| !quizPlan\.quiz\) return;\s*paperRef\.current = true;(?:(?!const makeWorksheet)[\s\S])*?finally \{\s*paperRef\.current = false;\s*setMakingQuiz\(false\);/);
  yes('title in the paper language', /getT\(lang\)\('qbQuizTitle', paperTopic\)/);
  yes('title topic by lesson id', /carriedLessonTopic\(lessonId, lang\)/);
  yes('true/false pair from the rows', /quizLanguageForRows\(tickedRows, lang\)/);
  yes('pair passed to the converter', /bankRowsToQuiz\(tickedRows, \{ lang: pairLang,/);
  yes('lang is the quiz screen\'s', /const lang = contentLang\(subjects\[subjectIdx\]!\.id, uiLang\);/);
  no('saved language from the rows or the UI', /language: (pairLang|uiLang|quizLanguageForRows)|language: '(ar|en)'/);
  yes('saved in the subject language', /type: 'quiz',(?:(?!formState)[\s\S])*?language: lang,/);
  yes('saved topic is the paper topic', /type: 'quiz',(?:(?!formState)[\s\S])*?topic: paperTopic,\s*language: lang,/);
  yes('formState topic is the paper topic', /type: 'quiz',(?:(?!formState)[\s\S])*?formState: \{ gradeIdx, subjectIdx, topic: paperTopic/);
  yes('uniform skip reason', /uniformSkipReason\(quizPlan\.skipped\)/);
  no('dominant skip reason', /dominantSkipReason/);
  yes('skipped line only with something eligible', /quizPlan\.eligible > 0 && quizPlan\.skipped\.length > 0/);
  yes('saved copy reused', /savedQuizRef\.current\?\.content === content/);
  yes('ghost ticks pruned', /setSelected\(prev => \{\s*if \(\[\.\.\.prev\]\.every\(id => have\.has\(id\)\)\) return prev;/);
  no('selection cleared in a catch', /catch \{(?:(?!\n\s*\}\s*\n)[\s\S])*?setSelected/);
  yes('rows from the loaded pages', /items\.filter\(q => selected\.has\(q\.id\)\)/);
  yes('skipped line', /t\('qbQuizSkipped', quizPlan\.skipped\.length, skipReason\)/);
  yes('nothing-to-convert hint', /qbQuizNone/);
  yes('failure shown, selection kept', /catch \{(?:\s*\/\/[^\n]*)?\s*setNotice\(\{ text: t\('qbQuizFailed'\) \}\);\s*return;/);
  yes('selection cleared after navigating', /router\.push\([\s\S]*?\);\s*savedQuizRef\.current = null;[^\n]*\s*setSelected\(new Set\(\)\);/);
  yes('disabled with nothing to convert', /disabled=\{quizPlan\.eligible === 0 \|\| busy\}/);
  no('provenance flag', /fromBank/);
  no('palette word', /\bpalette\b/);
  no('hex literal', /#[0-9a-fA-F]{3,8}\b/);
  no('alpha-suffix hex', /\+ '[0-9a-fA-F]{2}'/);
  no('rgba', /rgba?\(/);
  no('conditional TopicSelector/LessonCard', /(\?|&&)\s*\(?\s*<(TopicSelector|LessonCard)|:\s*\(?\s*<(TopicSelector|LessonCard)\b/);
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
    ['converter import', /import \{ bankRowsToQuiz, quizLanguageForRows, uniformSkipReason \} from '@\/services\/questionBankQuiz';/, "import { quizLanguageForRows, uniformSkipReason } from '@/services/questionBankQuiz';"],
    ['skip reason import', /import \{ bankRowsToQuiz, quizLanguageForRows, uniformSkipReason \} from '@\/services\/questionBankQuiz';/, "import { bankRowsToQuiz, quizLanguageForRows } from '@/services/questionBankQuiz';"],
    ['language import', /import \{ bankRowsToQuiz, quizLanguageForRows, uniformSkipReason \} from '@\/services\/questionBankQuiz';/, "import { bankRowsToQuiz, uniformSkipReason } from '@/services/questionBankQuiz';"],
    ['saved as a quiz', /type: 'quiz'/, "type: 'worksheet'"],
    ['quiz opened by saved id', /params: \{ savedId,/, 'params: { topic,'],
    ['lesson id carried', /formState: \{ gradeIdx, subjectIdx, topic: paperTopic, \.\.\.\(lessonId \? \{ lessonId \} : \{\}\) \}/, 'formState: { gradeIdx, subjectIdx, topic: paperTopic }'],
    ['lesson id passed on', /params: \{ savedId, \.\.\.\(lessonId \? \{ lessonId \} : \{\}\),/, 'params: { savedId,'],
    ['only in standalone mode', /\{!evaluationId \? \(/, '{true ? ('],
    ['quiz latch', /paperRef\.current = true;/, ''],
    ['quiz latch', /paperRef\.current = false;\n(\s*)setMakingQuiz\(false\);/, '\n$1setMakingQuiz(false);'],
    ['title in the paper language', /getT\(lang\)\('qbQuizTitle', paperTopic\)/, "t('qbQuizTitle', paperTopic)"],
    ['title topic by lesson id', /carriedLessonTopic\(lessonId, lang\)/, 'topic'],
    ['true/false pair from the rows', /quizLanguageForRows\(tickedRows, lang\)/, "(lang === 'en' ? 'en' : 'ar')"],
    ['pair passed to the converter', /bankRowsToQuiz\(tickedRows, \{ lang: pairLang,/, "bankRowsToQuiz(tickedRows, { lang: lang,"],
    ['lang is the quiz screen\'s', /const lang = contentLang\(subjects\[subjectIdx\]!\.id, uiLang\);/, "const lang = uiLang;"],
    ['saved language from the rows or the UI', /language: lang,/, 'language: pairLang,'],
    ['saved language from the rows or the UI', /language: lang,/, 'language: uiLang,'],
    ['saved in the subject language', /language: lang,/, "language: 'ar',"],
    ['saved topic is the paper topic', /topic: paperTopic,\n(\s*)language/, 'topic,\n$1language'],
    ['formState topic is the paper topic', /formState: \{ gradeIdx, subjectIdx, topic: paperTopic/, 'formState: { gradeIdx, subjectIdx, topic'],
    ['uniform skip reason', /uniformSkipReason\(quizPlan\.skipped\)/, 'dominantSkipReason(quizPlan.skipped)'],
    ['dominant skip reason', /uniformSkipReason\(quizPlan\.skipped\)/, 'dominantSkipReason(quizPlan.skipped)'],
    ['skipped line only with something eligible', /quizPlan\.eligible > 0 && quizPlan\.skipped\.length > 0/, 'quizPlan.skipped.length > 0'],
    ['saved copy reused', /savedQuizRef\.current\?\.content === content/, 'false'],
    ['ghost ticks pruned', /if \(\[\.\.\.prev\]\.every\(id => have\.has\(id\)\)\) return prev;/, ''],
    ['selection cleared in a catch', /setNotice\(\{ text: t\('qbQuizFailed'\) \}\);/, "setNotice({ text: t('qbQuizFailed') }); setSelected(new Set());"],
    ['rows from the loaded pages', /items\.filter\(q => selected\.has\(q\.id\)\)/, 'items.slice(0, selected.size)'],
    ['skipped line', /quizPlan\.skipped\.length, skipReason\)/, "quizPlan.skipped.length, 'type')"],
    ['nothing-to-convert hint', /qbQuizNone/g, 'qbQuizSkipped'],
    ['failure shown, selection kept', /t\('qbQuizFailed'\)/, "t('qbErrOther')"],
    ['selection cleared after navigating', /\s*setSelected\(new Set\(\)\);\n    \} finally \{\n      paperRef/, '\n    } finally {\n      paperRef'],
    ['disabled with nothing to convert', /disabled=\{quizPlan\.eligible === 0 \|\| busy\}/, 'disabled={busy}'],
    ['provenance flag', /type: 'quiz',/, "type: 'quiz', fromBank: true,"],
    ['palette word', /\buseColors\(\);/, 'useColors(); const p = palette;'],
    ['hex literal', /color: colors\.destructive/, "color: '#C4281C'"],
    ['alpha-suffix hex', /borderColor: colors\.border/, "borderColor: colors.primary + '14'"],
    ['rgba', /color: colors\.destructive/, "color: 'rgba(0,0,0,0.5)'"],
    ['conditional TopicSelector/LessonCard', /<TopicSelector/, '{lessonId && <TopicSelector'],
    ['conditional TopicSelector/LessonCard', /<TopicSelector/, '{ok ? null : <TopicSelector'],
    ['conditional TopicSelector/LessonCard', /<TopicSelector/, '{ok ? <View /> : <TopicSelector'],
    ['conditional TopicSelector/LessonCard', /<LessonCard/, '{ok ? null : <LessonCard'],
  ];
  for (const [name, from, to] of cases) {
    const broken = violations(mutate(from, to));
    assert.ok(broken.includes(name), `pin "${name}" did not catch ${to}; broke: ${broken.join(', ') || 'nothing'}`);
  }
});

test('an English-subject paper is never saved as Arabic: the saved language is contentLang, the quiz screen\'s own', () => {
  // quiz.tsx redoes an 'ar' English-subject material over the saved one (isPreEnglishMaterial), so it must be 'en'.
  for (const ui of ['ar', 'en'] as Lang[]) assert.equal(contentLang('english', ui), 'en', `english in ${ui}`);
  const quizSrc = readFileSync(join(root, 'app', 'ai-tools', 'quiz.tsx'), 'utf8');
  assert.match(quizSrc, /const outLang = contentLang\(subjects\[scope\.subjectIdx\]\.id, uiLang\);/);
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
