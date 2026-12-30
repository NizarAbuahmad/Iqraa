import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const hookPath = join(root, 'hooks', 'useGapWarmup.ts');
const screen = readFileSync(join(root, 'app', 'evaluations', '[id]', 'results.tsx'), 'utf8');

test('the warm-up flow lives in a hook the results screen uses', () => {
  assert.ok(existsSync(hookPath), 'hooks/useGapWarmup.ts exists');
  const hook = readFileSync(hookPath, 'utf8');
  assert.match(hook, /export function useGapWarmup\(/);
  assert.ok(hook.includes('buildGapWarmupRequest'));
  assert.ok(hook.includes('router.push'));
  assert.match(screen, /from '@\/hooks\/useGapWarmup'/);
  assert.doesNotMatch(screen, /startWarmup = async/);
});
