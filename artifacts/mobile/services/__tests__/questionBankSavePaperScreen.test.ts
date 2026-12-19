// Pins «احفظ أسئلة الورقة في بنكي» on the quiz and worksheet screens and its hook. The screens' source is read between
// the `qb-save-paper:begin` / `end` markers, so a pin cannot be satisfied by an unrelated line elsewhere in a 1,500-line
// file. How it LOOKS is checked in the browser, not here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getT, type Lang } from '../i18n.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
const quizSrc = read('app', 'ai-tools', 'quiz.tsx');
const sheetSrc = read('app', 'ai-tools', 'worksheet.tsx');
const bankSrc = read('app', 'ai-tools', 'question-bank.tsx');
const hookSrc = read('hooks', 'useSavePaperToBank.ts');

/** Every marked block of the file, joined: the logic block and the JSX block. */
function blocks(code: string): string {
  return [...code.matchAll(/qb-save-paper:begin([\s\S]*?)qb-save-paper:end/g)].map(m => m[1]).join('\n----\n');
}

function screenViolations(code: string, kind: 'quiz' | 'worksheet'): string[] {
  const bad: string[] = [];
  const b = blocks(code);
  const no = (name: string, re: RegExp, within = b) => { if (re.test(within)) bad.push(name); };
  const yes = (name: string, re: RegExp, within = b) => { if (!re.test(within)) bad.push(name); };
  yes('two marked blocks', /----/);
  yes('converter import', /import \{ bankQuestionFromPaper, bankQuestionsFromPaper \} from '@\/services\/questionBankFromPaper';/, code);
  yes('status hook import', /import \{ useQuestionBankStatus \} from '@\/hooks\/useQuestionBankEnabled';/, code);
  yes('save hook import', /import \{ useSavePaperToBank \} from '@\/hooks\/useSavePaperToBank';/, code);
  yes('status hook used', /const bankStatus = useQuestionBankStatus\(\);/);
  yes('toast goes through the screen\'s own', /useSavePaperToBank\(showToast\)/);
  yes('lesson id from the picked lesson', /const bankLessonId = pickedLesson\.lessonId && scope\.lesson\?\.id === pickedLesson\.lessonId \? pickedLesson\.lessonId : undefined;/);
  no('lesson id from the title', /\btopic\b/, b.replace(/\bscope\.topic\b/g, ''));
  yes('plan only when bank on, lesson known, paper present', /const paperPlan = useMemo\(\s*\(\) => \(bankStatus\.enabled && bankLessonId && result/);
  yes('plan memoised on what it reads', /\[bankStatus\.enabled, bankLessonId, result, paperTierNow(, fromBankPaper)?\],/);
  yes('action rendered only from the plan', /\{showSavePaper && paperPlan \? \(/);
  yes('hidden while generating', /const showSavePaper = !!paperPlan && !loading/);
  yes('one button import', /import \{ SaveOneToBankButton \} from '@\/components\/generator\/SaveOneToBankButton';/, code);
  yes('one button hidden for types the bank cannot hold', /showSavePaper && !ONE_HIDDEN_REASONS\.includes\(oneSkip\.get\((i|flatIndex)\) \?\? 'key'\)/);
  yes('skip reasons by position', /const oneSkip = useMemo\(\(\) => new Map\(\(paperPlan\?\.skipped \?\? \[\]\)\.map\(s => \[s\.index, s\.reason\] as const\)\), \[paperPlan\]\);/);
  yes('one label', /<SaveOneToBankButton\s+label=\{t\('qbSaveOneAction'\)\}/);
  yes('one busy is the shared latch\'s', /busy=\{savingPaper\}\s+saved=/);
  yes('saved label for the saved state', /savedLabel=\{t\('qbSaveOneAlready'\)\}/);
  yes('saved state keyed by position, text and answer', /saved=\{isSaved\(bankLessonId, paperKeys\[(i|flatIndex)\]!\)\}/);
  yes('keys carry the answer', /paperQuestionKey\([^)]*(q\.correctAnswer|answerFor\(result!, si, qi\))/);
  yes('difficulty frozen with the paper', /setResult\((normalized|out)\);[\s\S]{0,200}?setPaperDiffIdx\(diffIdx\);/, code);
  yes('one press saves under the lesson with the same key', /void saveOne\(bankLessonId, paperKeys\[(i|flatIndex)\]!, bankQuestionFromPaper\(/);
  yes('one converted at press time from the current question', /bankQuestionFromPaper\((quizPaperInputs\(\[q\], paperTierNow\)\[0\]!|worksheetQuestionInput\(result, si, i, paperTierNow, false\))\)/);
  yes('button import', /import \{ SavePaperToBankButton \} from '@\/components\/generator\/SavePaperToBankButton';/, code);
  yes('label', /<SavePaperToBankButton\s+label=\{t\('qbSavePaperAction'\)\}/);
  yes('busy shown', /label=\{t\('qbSavePaperAction'\)\}\s+busy=\{savingPaper\}/);
  no('raw Button on a generator screen', /<Button\b/, code);
  yes('pressing saves this plan under the lesson', /void savePaper\(bankLessonId, paperPlan, index => paperKeys\[index\]!\)/);
  yes('tier from the frozen difficulty', kind === 'quiz' ? /paperTier\(DIFFICULTY_MAP\[DIFFICULTY_IDS\[paperDiffIdx\]\]\)/ : /DIFFICULTY_IDS\[levels \? diffIdx : paperDiffIdx\]/);
  if (kind === 'quiz') {
    yes('quiz inputs', /quizPaperInputs\(result\.questions,/);
    yes('quiz bank paper recognised by the converter', /paperPlan\.skipped\.some\(s => s\.reason === 'from_bank'\)/);
  } else {
    yes('worksheet inputs', /worksheetPaperInputs\(result,/);
    yes('worksheet bank flag from the route', /useState\(params\.bank === '1'\)/);
    yes('bank paper hidden', /result && !fromBankPaper/);
    yes('flag cleared on regenerate', /setLoading\(true\); setResult\(null\); setOutcomes\(null\); setFromBankPaper\(false\);/, code);
    yes('flag restored when the run fails', /setFromBankPaper\(held\.fromBankPaper\);/, code);
  }
  // Saving to the bank never touches the paper or claims a check.
  no('writes the saved id', /setSavedId|setSaveLabel|setEditedQuestions|setEditedFlatIndexes|setResult|setGenerated/);
  no('verification words', /verified|computed|key_?[Bb]asis|keyBasis|تم التحقق/);
  no('palette word', /\bpalette\b/);
  no('hex literal', /#[0-9a-fA-F]{3,8}\b/);
  no('rgba', /rgba?\(/);
  return bad;
}

function hookViolations(code: string): string[] {
  const bad: string[] = [];
  const no = (name: string, re: RegExp) => { if (re.test(code)) bad.push(name); };
  const yes = (name: string, re: RegExp) => { if (!re.test(code)) bad.push(name); };
  yes('latch checked and taken', /if \(latch\.current \|\| !lessonId\) return;\s*latch\.current = true;/);
  yes('latch released in finally', /finally \{\s*latch\.current = false;\s*setBusy\(false\);[\s\S]*finally \{\s*latch\.current = false;\s*setBusy\(false\);/);
  yes('sequential save helper', /savePaperQuestions\(\s*plan\.questions,\s*question => questionBankApi\.saveContent\(\{ lessonId, question \}\),\s*position => \{ done\.push\(keys\[position\]!\); \},\s*\)/);
  yes('one toast per outcome', /t\('qbSavePaperNone'\)[\s\S]*t\('qbSavePaperFailed'\)[\s\S]*t\('qbSavePaperDone', outcome\.saved, outcome\.already, outcome\.skipped, outcome\.failed\)/);
  yes('a thrown error still answers', /catch \{\s*onToast\(t\('qbSavePaperFailed'\)\);/);
  yes('press-time capture noted', /at press time/);
  yes('one latch shared with the paper', /saveOne = async[\s\S]*?if \(latch\.current \|\| !lessonId\) return;[\s\S]*?latch\.current = true;[\s\S]*?finally \{\s*latch\.current = false;/);
  yes('cannot answered before the latch', /typeof converted === 'string'\) \{ onToast\(t\('qbSaveOneCannot'\)\); return; \}/);
  yes('already answered without posting', /savedKeys\.has\(full\)\) \{ onToast\(t\('qbSaveOneAlready'\)\); return; \}/);
  yes('saved key holds the lesson and the position+text key', /const full = `\$\{lessonId\}\\u0000\$\{key\}`;/);
  yes('remembered only after the server answered', /= await questionBankApi\.saveContent\(\{ lessonId, question: converted \}\);\s*setSavedKeys/);
  yes('created or already toast', /t\(created \? 'qbSaveOneDone' : 'qbSaveOneAlready'\)/);
  yes('saved questions marked after a whole-paper save', /if \(done\.length > 0\) setSavedKeys\(prev => new Set\(\[\.\.\.prev, \.\.\.done\]\)\)/);
  yes('permanent rejection answered as cannot', /t\(isPermanentRejection\(e\) \? 'qbSaveOneCannot' : 'qbSaveOneFailed'\)/);
  no('parallel saves', /Promise\.all/);
  no('origin or key basis sent', /origin|keyBasis|key_basis/);
  no('verification words', /verified|computed|verification/);
  no('palette word', /\bpalette\b/);
  return bad;
}

test('the shipped quiz screen breaks no save-paper pin', () => assert.deepEqual(screenViolations(quizSrc, 'quiz'), []));
test('the shipped worksheet screen breaks no save-paper pin', () => assert.deepEqual(screenViolations(sheetSrc, 'worksheet'), []));
test('the shipped hook breaks no save-paper pin', () => assert.deepEqual(hookViolations(hookSrc), []));

test('each screen pin catches the edit it exists for (mutated copies)', () => {
  const cases: Array<['quiz' | 'worksheet', string, string | RegExp, string]> = [];
  for (const kind of ['quiz', 'worksheet'] as const) {
    const add = (name: string, from: string | RegExp, to: string) => cases.push([kind, name, from, to]);
    add('converter import', "import { bankQuestionFromPaper, bankQuestionsFromPaper } from '@/services/questionBankFromPaper';\n", '');
    add('status hook import', "import { useQuestionBankStatus } from '@/hooks/useQuestionBankEnabled';\n", '');
    add('save hook import', "import { useSavePaperToBank } from '@/hooks/useSavePaperToBank';\n", '');
    add('status hook used', 'const bankStatus = useQuestionBankStatus();', 'const bankStatus = { enabled: true };');
    add('lesson id from the picked lesson', 'pickedLesson.lessonId && scope.lesson?.id === pickedLesson.lessonId ? pickedLesson.lessonId : undefined', 'scope.lesson?.id');
    add('lesson id from the title', 'const bankLessonId = ', 'const bankLessonId = carriedLessonTopic(topic, uiLang) ?? ');
    add('plan only when bank on, lesson known, paper present', 'bankStatus.enabled && bankLessonId && result', 'bankLessonId && result');
    add('plan only when bank on, lesson known, paper present', 'bankStatus.enabled && bankLessonId && result', 'bankStatus.enabled && result');
    add('hidden while generating', '!!paperPlan && !loading', '!!paperPlan');
    add('action rendered only from the plan', '{showSavePaper && paperPlan ? (', '{true ? (');
    add('label', "t('qbSavePaperAction')", "t('qbSave')");
    add('busy shown', /(qbSavePaperAction'\)\}\s+)busy=\{savingPaper\}/, '$1busy={false}');
    add('button import', "import { SavePaperToBankButton } from '@/components/generator/SavePaperToBankButton';\n", '');
    add('raw Button on a generator screen', '<SavePaperToBankButton', '<Button');
    add('pressing saves this plan under the lesson', 'void savePaper(bankLessonId, paperPlan, index', 'void savePaper(topic, paperPlan, index');
    add('one button import', "import { SaveOneToBankButton } from '@/components/generator/SaveOneToBankButton';\n", '');
    add('one button hidden for types the bank cannot hold', 'ONE_HIDDEN_REASONS.includes(', '[].includes(');
    add('saved label for the saved state', "savedLabel={t('qbSaveOneAlready')}", "savedLabel={t('qbSaveOneDone')}");
    add('difficulty frozen with the paper', 'setPaperDiffIdx(diffIdx);', '');
    add('skip reasons by position', '[s.index, s.reason] as const', '[s.index, s.reason]');
    add('one label', "t('qbSaveOneAction')", "t('qbSaveOneDone')");
    add('one busy is the shared latch\'s', /busy=\{savingPaper\}(\s+)saved=/, 'busy={false}$1saved=');
    add('plan memoised on what it reads', /result, paperTierNow(, fromBankPaper)?\]/, 'result]');
    add('tier from the frozen difficulty', /DIFFICULTY_IDS\[(levels \? diffIdx : )?paperDiffIdx\]/g, 'DIFFICULTY_IDS[diffIdx]');
    add('saved state keyed by position, text and answer', /isSaved\(bankLessonId, paperKeys\[(i|flatIndex)\]!\)/, 'isSaved(bankLessonId, `${$1}`)');
    add('writes the saved id', 'const showSavePaper = ', 'const touch = () => setSavedId(undefined); const showSavePaper = ');
    add('verification words', 'const showSavePaper = ', "const note = 'verified'; const showSavePaper = ");
    add('palette word', '<SavePaperToBankButton', '<SavePaperToBankButton tint={palette.primary}');
    add('hex literal', '<SavePaperToBankButton', "<SavePaperToBankButton tint='#C4281C'");
  }
  cases.push(['quiz', 'quiz inputs', 'quizPaperInputs(result.questions,', 'quizPaperInputs(result.questions.slice(1),']);
  cases.push(['quiz', 'quiz bank paper recognised by the converter', "s.reason === 'from_bank'", "s.reason === 'type'"]);
  cases.push(['worksheet', 'worksheet inputs', 'worksheetPaperInputs(result,', 'worksheetPaperInputs(result!,']);
  cases.push(['worksheet', 'worksheet bank flag from the route', "params.bank === '1'", 'false']);
  cases.push(['worksheet', 'bank paper hidden', 'result && !fromBankPaper', 'result']);
  cases.push(['worksheet', 'flag cleared on regenerate', ' setFromBankPaper(false);', '']);
  cases.push(['worksheet', 'flag restored when the run fails', 'setFromBankPaper(held.fromBankPaper);', '']);
  for (const [kind, name, from, to] of cases) {
    const src = kind === 'quiz' ? quizSrc : sheetSrc;
    const out = src.replace(from, to);
    assert.notEqual(out, src, `${kind}: mutation target missing for "${name}": ${String(from)}`);
    const broken = screenViolations(out, kind);
    assert.ok(broken.includes(name), `${kind}: pin "${name}" did not catch ${JSON.stringify(to)}; broke: ${broken.join(', ') || 'nothing'}`);
  }
});

test('each hook pin catches the edit it exists for (mutated copies)', () => {
  const cases: Array<[string, string | RegExp, string]> = [
    ['latch checked and taken', 'latch.current = true;', ''],
    ['latch checked and taken', 'if (latch.current || !lessonId) return;', 'if (!lessonId) return;'],
    ['latch released in finally', /finally \{\n      latch\.current = false;/, 'finally {\n      '],
    ['latch released in finally', /\} finally \{/, '} /* finally */ {'],
    ['sequential save helper', 'savePaperQuestions(\n        plan.questions,', 'Promise.all(plan.questions.map(q => q.question).map(\n        plan.questions,'],
    ['parallel saves', 'savePaperQuestions(\n        plan.questions,', 'Promise.all(plan.questions.map(x => x)); savePaperQuestions(\n        plan.questions,'],
    ['sequential save helper', 'position => { done.push(keys[position]!); },', ''],
    ['saved questions marked after a whole-paper save', 'if (done.length > 0) setSavedKeys(', 'if (false) setSavedKeys('],
    ['permanent rejection answered as cannot', "isPermanentRejection(e) ? 'qbSaveOneCannot'", "false ? 'qbSaveOneCannot'"],
    ['press-time capture noted', 'at press time', 'later'],
    ['one latch shared with the paper', 'latch.current = true;\n    setBusy(true);\n    try {\n      const { created }', 'setBusy(true);\n    try {\n      const { created }'],
    ['cannot answered before the latch', "onToast(t('qbSaveOneCannot')); return;", 'return;'],
    ['already answered without posting', "savedKeys.has(full)) { onToast(t('qbSaveOneAlready')); return; }", 'false) { }'],
    ['saved key holds the lesson and the position+text key', 'const full = `${lessonId}\\u0000${key}`;', 'const full = key;'],
    ['remembered only after the server answered', '= await questionBankApi.saveContent({ lessonId, question: converted });', '= questionBankApi.saveContent({ lessonId, question: converted }).catch(() => undefined);'],
    ['created or already toast', "t(created ? 'qbSaveOneDone' : 'qbSaveOneAlready')", "t('qbSaveOneDone')"],
    ['one toast per outcome', "t('qbSavePaperDone', outcome.saved, outcome.already, outcome.skipped, outcome.failed)", "t('qbSavePaperDone', outcome.saved, 0, 0, 0)"],
    ['a thrown error still answers', "catch {\n      onToast(t('qbSavePaperFailed'));", 'catch {\n      '],
    ['origin or key basis sent', 'questionBankApi.saveContent({ lessonId, question })', "questionBankApi.saveContent({ lessonId, question, origin: 'paper' })"],
    ['verification words', 'const latch', "const note = 'verified'; const latch"],
    ['palette word', 'const latch', 'const p = palette; const latch'],
  ];
  for (const [name, from, to] of cases) {
    const out = hookSrc.replace(from, to);
    assert.notEqual(out, hookSrc, `mutation target missing for "${name}": ${String(from)}`);
    const broken = hookViolations(out);
    assert.ok(broken.includes(name), `hook pin "${name}" did not catch ${JSON.stringify(to)}; broke: ${broken.join(', ') || 'nothing'}`);
  }
});

test('the bank screen tells the worksheet it made the paper, and the quiz needs no such flag (its ids say so)', () => {
  assert.match(bankSrc, /pathname: '\/ai-tools\/worksheet',\s*params: \{ savedId, \.\.\.\(lessonId \? \{ lessonId \} : \{\}\), bank: '1',/);
  assert.doesNotMatch(bankSrc, /pathname: '\/ai-tools\/quiz',\s*params: \{[^}]*bank: '1'/);
});

test('every qb* string the action uses exists in Arabic and English', () => {
  for (const lang of ['ar', 'en'] as Lang[]) {
    const t = getT(lang) as (k: string, ...a: unknown[]) => unknown;
    for (const k of ['qbSavePaperAction', 'qbSavePaperDone', 'qbSavePaperNone', 'qbSavePaperFailed']) {
      const v = t(k, 3, 1, 1);
      assert.ok(typeof v === 'string' && v !== k && v.length > 0, `${lang}: ${k}`);
      assert.ok(hookSrc.includes(k) || quizSrc.includes(k), `${k} unused`);
    }
  }
});
