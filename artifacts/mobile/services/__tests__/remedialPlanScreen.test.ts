import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const screen = read('app/evaluations/[id]/plan.tsx');
const results = read('app/evaluations/[id]/results.tsx');
const layout = read('app/_layout.tsx');
const ar = read('services/locales/ar.ts');
const en = read('services/locales/en.ts');
const KEYS = ['remedialPlanButton', 'remedialPlanTitle', 'remedialPlanLoadFailed', 'remedialPlanWorksheet', 'remedialPlanWarmup', 'remedialPlanNames', 'remedialPlanReteach', 'remedialPlanPrint'];

describe('remedial plan screen', () => {
  it('is routed, and every key exists in both languages', () => {
    assert.match(layout, /name="evaluations\/\[id\]\/plan"/);
    for (const k of KEYS) { assert.match(ar, new RegExp(`\\b${k}:`)); assert.match(en, new RegExp(`\\b${k}:`)); }
  });
  it('loads the plan and the insights, and assembles through the pure model', () => {
    assert.match(screen, /getRemedialPlan\(/);
    assert.match(screen, /getClassInsights\(/);
    assert.match(screen, /buildPlanModel\(/);
  });
  it('uses colours from the hook, never the palette or a hand-written hex', () => {
    assert.ok(!/from '@\/constants\/colors'/.test(screen) || !/\bpalette\b/.test(screen));
    // The one allowed literal is the white-on-band constant the other hero bands use (school-settings, ManagerPage).
    assert.deepEqual(screen.match(/#[0-9a-fA-F]{6}\b/g), ['#FFFFFF']);
    assert.match(screen, /const ON_BAND = '#FFFFFF';/);
  });
  it('the hero band carries white text, never primaryForeground (1.74:1 on the dark band)', () => {
    const band = screen.slice(screen.indexOf('<Band '), screen.indexOf('</Band>'));
    assert.ok(band.length > 0);
    assert.ok(!/primaryForeground/.test(band));
    assert.match(band, /ON_BAND/);
  });
  it('the exam\'s own choice and stem are set left to right, and a failed refetch does not hide loaded data', () => {
    assert.match(screen, /displayLtr\(p\.stem\)/);
    assert.match(screen, /displayLtr\(p\.choice\)/);
    assert.match(screen, /\) : !model \? \(/);
    assert.ok(!/isError \|\| !model/.test(screen));
  });
  it('has no KeyboardAvoidingView (the root Stack already does that)', () => {
    assert.ok(!/KeyboardAvoidingView/.test(screen));
  });
  it('per-objective buttons: worksheet route from the model and the shared warm-up hook', () => {
    assert.match(screen, /useGapWarmup\(/);
    assert.match(screen, /card\.worksheet/);
    assert.match(screen, /accessibilityRole="button"/);
  });
  it('every warm-up button is disabled while one is being made', () => {
    assert.match(screen, /disabled=\{busy\}/);
    assert.match(screen, /const busy = warm\.busyId !== null/);
  });
  it('the share row is labelled honestly: text, not a link', () => {
    for (const k of ['remedialPlanShareText', 'remedialPlanShareTextSub']) {
      assert.match(ar, new RegExp(`\\b${k}:`)); assert.match(en, new RegExp(`\\b${k}:`));
      assert.match(screen, new RegExp(`t\\('${k}'\\)`));
    }
    assert.ok(!/exportShare/.test(screen));
  });
  it('a stale warm-up error cannot sit under a newly tapped card', () => {
    assert.match(screen, /if \(!buildGapWarmupRequest\(objectiveId, language\)\) \{ setWarmFor\(null\); return; \}/);
  });
  it('the results screen opens the plan only when there is a weak objective', () => {
    assert.match(results, /evaluations\/\[id\]\/plan/);
    assert.match(results, /remedialPlanButton/);
    assert.match(results, /objectiveScores\.some\(o => o\.percent < 60\)/);
  });
  it('targets are at least 44 points', () => {
    assert.match(screen, /minHeight:\s*44/);
  });
  it('the re-check button: from recheckAction, labelled from the locale, pushes the action, printed line kept as the hint', () => {
    assert.match(ar, /\bremedialPlanRecheck:/); assert.match(en, /\bremedialPlanRecheck:/);
    assert.match(ar, /remedialPlanRecheckNote: 'يجلس عليه جميع طلبة الصف'/);
    assert.match(en, /remedialPlanRecheckNote: 'The whole class sits it'/);
    assert.match(screen, /t\('remedialPlanRecheckNote'\)/);
    assert.match(screen, /recheckAction\(card, data\.evaluation\)/);
    assert.match(screen, /router\.push\(recheck as never\)/);
    assert.match(screen, /accessibilityLabel=\{t\('remedialPlanRecheck'\)\}/);
    assert.match(screen, /\{card\.recheck\}/);
    assert.ok(!/palette/.test(screen));
    const btn = screen.slice(screen.indexOf('router.push(recheck as never)'));
    assert.match(btn.slice(0, 700), /styles\.btn/); // styles.btn carries minHeight 44
  });
});
