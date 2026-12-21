// Pins which tabs each user sees on each device, and where the lesson bar shows
// (docs/superpowers/specs/2026-10-22-phone-today-design.md).
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { isHomePath, showLessonBar, tabVisible, type NavContext, type TabName } from '../tabVisibility.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');

const ALL: TabName[] = ['index', 'iqra', 'school', 'my-classes', 'curriculum', 'ai-tools', 'notifications', 'profile'];
const shown = (ctx: NavContext) => ALL.filter(n => tabVisible(n, ctx));

test('a teacher on a phone: Create, Classes, Library, Profile — Tools and Messages leave the bar', () => {
  assert.deepEqual(shown({ isTeacher: true, isDesktop: false }), ['index', 'my-classes', 'curriculum', 'profile']);
});

test('a teacher on desktop keeps the chat in the sidebar beside Create', () => {
  assert.deepEqual(shown({ isTeacher: true, isDesktop: true, chatEnabled: true }), ['index', 'iqra', 'my-classes', 'curriculum', 'profile']);
});

test('Tools is never a tab and Messages is a student/parent tab only, but both routes stay registered', () => {
  for (const isDesktop of [false, true]) {
    for (const isTeacher of [false, true]) assert.equal(tabVisible('ai-tools', { isTeacher, isDesktop }), false);
    assert.equal(tabVisible('notifications', { isTeacher: true, isDesktop }), false);
    assert.equal(tabVisible('notifications', { isTeacher: false, isDesktop }), true);
    assert.equal(tabVisible('my-classes', { isTeacher: false, isDesktop }), false);
  }
  const layout = read('app', '(tabs)', '_layout.tsx');
  assert.match(layout, /name: 'ai-tools'/, 'the hidden Tools route must stay registered');
  assert.match(layout, /name: 'notifications'/, 'the hidden Messages route must stay registered');
});

test('with the chat off, no device shows its tab', () => {
  for (const isDesktop of [false, true]) {
    for (const isTeacher of [false, true]) {
      assert.equal(tabVisible('iqra', { isTeacher, isDesktop, chatEnabled: false }), false);
    }
  }
});

test('a parent or student sees School, Library, Messages, Profile on any device', () => {
  for (const isDesktop of [false, true]) {
    assert.deepEqual(shown({ isTeacher: false, isDesktop }), ['school', 'curriculum', 'notifications', 'profile']);
  }
});

test('the landing page is home under either spelling the router reports', () => {
  assert.equal(isHomePath('/'), true);
  assert.equal(isHomePath('/index'), true);
  assert.equal(isHomePath('/iqra'), false);
  assert.equal(isHomePath('/indexes'), false);
});

test('the lesson bar is a teacher thing, and not on Today or the chat, which carry the lesson themselves', () => {
  for (const isDesktop of [false, true]) {
    const teacher = { isTeacher: true, isDesktop };
    assert.equal(showLessonBar('/', teacher), false);
    assert.equal(showLessonBar('/index', teacher), false);
    assert.equal(showLessonBar('/iqra', teacher), false);
    assert.equal(showLessonBar('/curriculum', teacher), true);
    assert.equal(showLessonBar('/ai-tools', teacher), true);
    assert.equal(showLessonBar('/my-classes', teacher), true);
    assert.equal(showLessonBar('/curriculum', { isTeacher: false, isDesktop }), false);
  }
});

test('a teacher on a phone is shown Create (Today\'s band and board), not forwarded to the chat', () => {
  const index = read('app', '(tabs)', 'index.tsx');
  assert.doesNotMatch(index, /<Redirect\s+href="\/iqra"/, 'index.tsx still forwards a phone teacher to /iqra');
  assert.match(index, /<PhoneToday\b/, 'index.tsx does not render PhoneToday');
});

test('the tab layout takes visibility and the lesson bar from tabVisibility', () => {
  const layout = read('app', '(tabs)', '_layout.tsx');
  assert.match(layout, /from '@\/services\/tabVisibility'/, '_layout.tsx does not import tabVisibility');
  assert.match(layout, /\btabVisible\(/, 'buildTabEntries does not use tabVisible');
  assert.match(layout, /\bshowLessonBar\(/, 'the lesson bar does not use showLessonBar');
});
