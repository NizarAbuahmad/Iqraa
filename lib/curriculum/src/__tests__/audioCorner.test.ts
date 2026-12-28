import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gateSourceFor, withReviewed, reviewedSlugs, baseUrlOf } from '../arabic/gateSource.ts';
import { arabicClipVerdict, arabicProcessedVerdict, ISLAMIC_MAX_SPEECH_S } from '../arabic/audioWork.ts';
import { audioCorner } from '../../scripts/audioCorner.ts';

const GATE = `export const ISLAMIC_AUDIO_REVIEWED: ReadonlySet<string> = new Set<string>([
]);
export const ISLAMIC_AUDIO_BASE_URL: string = '';
`;

test('the Islamic gate rewrites its own two constants and leaves the Arabic names alone', () => {
  const g = gateSourceFor('ISLAMIC_AUDIO_REVIEWED', 'ISLAMIC_AUDIO_BASE_URL');
  const next = g.withBaseUrl(g.withReviewed(GATE, [{ slug: 'iaaaaaaaa', text: 'x' }]), 'https://x.test/islamic-audio');
  assert.deepEqual(g.reviewedSlugs(next), ['iaaaaaaaa']);
  assert.equal(g.baseUrlOf(next), 'https://x.test/islamic-audio');
  assert.throws(() => withReviewed(GATE, []), /ARABIC_AUDIO_REVIEWED/);
  assert.throws(() => reviewedSlugs(GATE), /ARABIC_AUDIO_REVIEWED/);
  assert.throws(() => baseUrlOf(GATE), /ARABIC_AUDIO_BASE_URL/);
});

test('a long sentence passes with the Islamic ceiling and is too long with the default', () => {
  const stats = { speechS: 8, maxDb: -3, leadS: 0.1, trailS: 0.1 } as Parameters<typeof arabicClipVerdict>[0];
  assert.deepEqual(arabicClipVerdict(stats), { ok: false, reason: 'too-long' });
  assert.deepEqual(arabicClipVerdict(stats, ISLAMIC_MAX_SPEECH_S), { ok: true });
  assert.equal(ISLAMIC_MAX_SPEECH_S, 12);
  assert.equal(typeof arabicProcessedVerdict, 'function');
});

test('--corner picks the plan, folder, gate and constant names; the default is Arabic', () => {
  const a = audioCorner([]);
  assert.equal(a.name, 'arabic');
  assert.match(a.clipsDir, /public\/arabic-audio$/);
  assert.match(a.gateFile, /services\/arabic\/audioGate\.ts$/);
  assert.equal(a.reviewedName, 'ARABIC_AUDIO_REVIEWED');
  const i = audioCorner(['--corner', 'islamic']);
  assert.equal(i.name, 'islamic');
  assert.match(i.clipsDir, /public\/islamic-audio$/);
  assert.match(i.gateFile, /services\/islamic\/audioGate\.ts$/);
  assert.equal(i.reviewedName, 'ISLAMIC_AUDIO_REVIEWED');
  assert.equal(i.baseName, 'ISLAMIC_AUDIO_BASE_URL');
  assert.equal(i.maxSpeechS, 12);
  assert.ok(i.plan.length > 0 && i.plan.every(c => c.slug.startsWith('i')));
  assert.throws(() => audioCorner(['--corner', 'quran']), /corner/);
});
