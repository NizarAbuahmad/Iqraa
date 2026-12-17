// Pins the two question-bank buttons in the evaluation editor: «احفظ في بنكي» on a question card and «من البنك» in the
// draft-only action block. The buttons live in components/QuestionBankEditorButtons.tsx (theme colours only); the editor
// (app/evaluations/[id]/index.tsx) decides where they sit. How they LOOK is checked in the browser, not here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getT, type Lang } from '../i18n.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const buttons = readFileSync(join(root, 'components', 'QuestionBankEditorButtons.tsx'), 'utf8');
const editor = readFileSync(join(root, 'app', 'evaluations', '[id]', 'index.tsx'), 'utf8');

function violationsButtons(code: string): string[] {
  const bad: string[] = [];
  const no = (name: string, re: RegExp) => { if (re.test(code)) bad.push(name); };
  const yes = (name: string, re: RegExp) => { if (!re.test(code)) bad.push(name); };
  no('palette import', /from '@\/constants\/colors'/);
  no('palette word', /\bpalette\b/);
  no('hex literal', /#[0-9a-fA-F]{3,8}\b/);
  no('alpha-suffix hex', /\+ '[0-9a-fA-F]{2}'/);
  no('rgba', /rgba?\(/);
  no('KeyboardAvoidingView', /KeyboardAvoidingView/);
  no('verified shield', /shield-checkmark|keyVerifiedBadge|verification/);
  yes('useColors', /useColors\(\)/);
  if ((code.match(/minHeight: 44/g) ?? []).length < 2) bad.push('44-point target');
  yes('save call', /saveFromEvaluationQuestion\(\{\s*evaluationQuestionId: question\.id,\s*lessonId\s*\}\)/);
  yes('created or already saved', /created \? t\('qbSaved'\) : t\('qbAlreadySaved'\)/);
  yes('errors classified', /bankFailureKey\(classifyBankError\(/);
  yes('latch taken', /if \(savingRef\.current\) return;\s*savingRef\.current = true;/);
  yes('latch released on every exit', /finally \{\s*savingRef\.current = false;/);
  yes('saveable test', /const lessonId = saveTargetLesson\(question\);\s*if \(!lessonId\) return null;/);
  if ((code.match(/t\('qbSaveToMyBank'\)/g) ?? []).length < 2) bad.push('save label');
  if ((code.match(/t\('qbFromBank'\)/g) ?? []).length < 2) bad.push('from-bank label');
  yes('navigates to the bank screen', /pathname: '\/ai-tools\/question-bank'/);
  yes('screen params from the helper', /params: bankScreenParams\(evaluationId, objectiveIds, lang\)/);
  yes('open latch', /if \(pushedRef\.current\) return;\s*pushedRef\.current = true;/);
  yes('role button', /accessibilityRole="button"/);
  return bad;
}

/** Whether the JSX at `at` sits inside a `{evaluation?.status === 'draft' && (` block that has not been closed yet. */
function insideDraftGate(code: string, at: number): boolean {
  const re = /^( *)\{evaluation\?\.status === 'draft' && \($/gm;
  let open: { index: number; indent: string } | null = null;
  for (let m = re.exec(code); m && m.index < at; m = re.exec(code)) open = { index: m.index, indent: m[1]! };
  if (!open) return false;
  const closer = new RegExp(`^${open.indent}\\)\\}$`, 'm');
  return !closer.test(code.slice(open.index + 1, at));
}

/** Where the editor puts them. */
function violationsEditor(code: string): string[] {
  const bad: string[] = [];
  const yes = (name: string, re: RegExp) => { if (!re.test(code)) bad.push(name); };
  const no = (name: string, re: RegExp) => { if (re.test(code)) bad.push(name); };
  yes('three-state flag hook', /useQuestionBankStatus\(\)/);
  yes('flag resolved on', /const bankOn = bank\.enabled && !bank\.loading;/);
  // The save button: rendered per card behind the flag, and NOT inside the draft-only gate.
  const saveAt = code.search(/<SaveToBankButton\b/);
  if (saveAt < 0) bad.push('save button present');
  else {
    if (!/bankOn\s*&&\s*\(?\s*<SaveToBankButton/.test(code)) bad.push('save button behind the flag');
    if (insideDraftGate(code, saveAt)) bad.push('save button outside the draft gate');
  }
  // The bank button: inside the draft block, next to addOwnQuestionBtn, behind the flag.
  const fromAt = code.search(/<FromBankButton\b/);
  if (fromAt < 0) bad.push('from-bank button present');
  else {
    const ownAt = code.indexOf("t('addOwnQuestionBtn')");
    if (!insideDraftGate(code, fromAt)) bad.push('from-bank button inside the draft gate');
    if (ownAt < 0 || Math.abs(fromAt - ownAt) > 1200) bad.push('from-bank button next to addOwnQuestionBtn');
    if (!/bankOn\s*&&\s*(!isReadinessPaper\s*&&\s*)?\(?\s*<FromBankButton/.test(code)) bad.push('from-bank button behind the flag');
  }
  yes('not on a readiness paper', /bankOn && !isReadinessPaper && \(\s*<FromBankButton/);
  yes('flag read through a ref in the focus refetch', /bankOnRef\.current = bankOn;[\s\S]*?useFocusEffect\([\s\S]*?bankOnRef\.current/);
  no('flag in the focus deps', /\[bankOn,/);
  yes('toast shown', /<Toast\b/);
  yes('evaluation query key unchanged', /const evaluationQueryKey = \(id: string\) => \['evaluation', id\] as const;/);
  yes('refetch on return', /useFocusEffect\(/);
  no('card badged by the save', /setSavedIds|savedIds/);
  return bad;
}

test('the buttons component breaks no pin', () => {
  assert.deepEqual(violationsButtons(buttons), []);
});

test('the editor places the buttons where the plan says', () => {
  assert.deepEqual(violationsEditor(editor), []);
});

test('each button pin catches the edit it exists for (mutated copies of the source)', () => {
  const mutate = (src: string, from: string | RegExp, to: string) => {
    const out = src.replace(from, to);
    assert.notEqual(out, src, `mutation target missing: ${String(from)}`);
    return out;
  };
  const cases: Array<[string, string | RegExp, string]> = [
    ['palette import', /^/, "import { palette } from '@/constants/colors';\n"],
    ['hex literal', /color: colors\.primary/, "color: '#0F766E'"],
    ['alpha-suffix hex', /borderColor: colors\.primary/, "borderColor: colors.primary + '40'"],
    ['rgba', /color: colors\.primary/, "color: 'rgba(0,0,0,0.5)'"],
    ['KeyboardAvoidingView', /^/, '// KeyboardAvoidingView\n'],
    ['verified shield', /^/, "// shield-checkmark\n"],
    ['44-point target', /minHeight: 44/, 'minHeight: 40'],
    ['save call', /evaluationQuestionId: question\.id,\s*lessonId/, 'evaluationQuestionId: question.id, lessonId: other'],
    ['created or already saved', /created \? t\('qbSaved'\) : t\('qbAlreadySaved'\)/, "t('qbSaved')"],
    ['errors classified', /bankFailureKey\(classifyBankError\(/, 'String('],
    ['latch taken', /savingRef\.current = true;/, ''],
    ['latch released on every exit', /finally \{\s*savingRef\.current = false;/, 'finally {'],
    ['saveable test', /if \(!lessonId\) return null;/, ''],
    ['save label', /t\('qbSaveToMyBank'\)/, "'احفظ'"],
    ['from-bank label', /t\('qbFromBank'\)/, "'من البنك'"],
    ['open latch', /pushedRef\.current = true;/, ''],
    ['screen params from the helper', /params: bankScreenParams\(evaluationId, objectiveIds, lang\)/, 'params: { evaluationId }'],
  ];
  for (const [name, from, to] of cases) {
    const broken = violationsButtons(mutate(buttons, from, to));
    assert.ok(broken.includes(name), `pin "${name}" did not catch ${to}; broke: ${broken.join(', ') || 'nothing'}`);
  }
});

test('each editor pin catches the edit it exists for (mutated copies of the source)', () => {
  const mutate = (from: string | RegExp, to: string) => {
    const out = editor.replace(from, to);
    assert.notEqual(out, editor, `mutation target missing: ${String(from)}`);
    return out;
  };
  const cases: Array<[string, string | RegExp, string]> = [
    ['three-state flag hook', /useQuestionBankStatus\(\)/, 'useQuestionBankEnabled()'],
    ['flag resolved on', /bank\.enabled && !bank\.loading/, 'bank.enabled'],
    ['save button outside the draft gate', /\{bankOn && \(\s*<SaveToBankButton/, "{evaluation?.status === 'draft' && (\n<SaveToBankButton"],
    ['save button behind the flag', /\{bankOn && \(\s*<SaveToBankButton/, '{(<SaveToBankButton'],
    ['from-bank button inside the draft gate', /\{evaluation\?\.status === 'draft' && \(\n        <View style=\{\{ paddingHorizontal: 20, gap: 10 \}\}>/, "{evaluation?.status === 'published' && (\n        <View style={{ paddingHorizontal: 20, gap: 10 }}>"],
    ['from-bank button behind the flag', /\{bankOn && !isReadinessPaper && \(\s*<FromBankButton/, '{(<FromBankButton'],
    ['not on a readiness paper', /bankOn && !isReadinessPaper && \(/, 'bankOn && ('],
    ['flag read through a ref in the focus refetch', /bankOnRef\.current = bankOn;/, ''],
    ['flag in the focus deps', /\[id, refetch, queryClient\]/, '[bankOn, id, refetch]'],
    ['toast shown', /<Toast\b/, '<Text'],
    ['refetch on return', /useFocusEffect\(/, 'useEffect('],
  ];
  for (const [name, from, to] of cases) {
    const broken = violationsEditor(mutate(from, to));
    assert.ok(broken.includes(name), `pin "${name}" did not catch ${to}; broke: ${broken.join(', ') || 'nothing'}`);
  }
});

test('every qb* string the buttons use exists in Arabic and English', () => {
  const keys = [...new Set([...buttons.matchAll(/\b(qb[A-Z][A-Za-z]+)\b/g)].map(m => m[1]!))];
  assert.ok(keys.length >= 4, `only ${keys.length} qb keys found`);
  for (const lang of ['ar', 'en'] as Lang[]) {
    const t = getT(lang) as (k: string, ...a: unknown[]) => unknown;
    for (const k of keys) {
      const v = t(k, 3);
      assert.ok(typeof v === 'string' && v !== k && v.length > 0, `${lang}: ${k}`);
    }
  }
});
