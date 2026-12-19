// lib/curriculum/src/__tests__/arabicAudioWork.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARABIC_AUDIO_PLAN } from '../arabic/index.ts';
import {
  ARABIC_VOICE, ARABIC_MIN_SPEECH_S, arabicClipVerdict, arabicProcessedVerdict, voicingOrder, backfillHashes,
  mergeManifest, parseReview, reviewFlag, reviewOrder, type ManifestEntry, type ReviewRow,
} from '../arabic/audioWork.ts';
import { flagValue } from '../arabic/cliArgs.ts';

const stats = (o: Partial<{ durationS: number; speechS: number; leadS: number; trailS: number; meanDb: number; maxDb: number }> = {}) =>
  ({ durationS: 1, speechS: 0.4, leadS: 0.1, trailS: 0.1, meanDb: -24, maxDb: -6, ...o });

test('the voice is pinned', () => {
  assert.equal(ARABIC_VOICE.voiceId, 'AaPQgKx5hTECmrEMhiZn');
  assert.equal(ARABIC_VOICE.modelId, 'eleven_v3');
});

test('arabicClipVerdict: a 0.1 s syllable passes where English would call it too short', () => {
  assert.equal(ARABIC_MIN_SPEECH_S, 0.1);
  assert.deepEqual(arabicClipVerdict(stats({ speechS: 0.12 })), { ok: true });
  assert.deepEqual(arabicClipVerdict(stats({ speechS: 0.09 })), { ok: false, reason: 'too-short' });
  assert.deepEqual(arabicClipVerdict(stats({ speechS: 0 })), { ok: false, reason: 'blank' });
  assert.deepEqual(arabicClipVerdict(stats({ maxDb: -50 })), { ok: false, reason: 'blank' });
  assert.deepEqual(arabicClipVerdict(stats({ speechS: 6.5 })), { ok: false, reason: 'too-long' });
});

test('voicingOrder: letters, then syllables, then words; each by slug; nothing lost', () => {
  const o = voicingOrder();
  assert.equal(o.length, ARABIC_AUDIO_PLAN.length);
  const rank = { letter: 0, syllable: 1, word: 2 } as const;
  for (let i = 1; i < o.length; i++) {
    const a = o[i - 1], b = o[i];
    assert.ok(rank[a.kind] < rank[b.kind] || (rank[a.kind] === rank[b.kind] && a.slug < b.slug), `${a.slug} before ${b.slug}`);
  }
  assert.deepEqual(new Set(o.map(c => c.slug)), new Set(ARABIC_AUDIO_PLAN.map(c => c.slug)));
});

test('mergeManifest: fresh entries replace by slug and the old ones stay', () => {
  const e = (slug: string, bytes: number): ManifestEntry => ({
    slug, text: 't', kind: 'word', voiceId: ARABIC_VOICE.voiceId, modelId: ARABIC_VOICE.modelId, processVersion: 1, speechSeconds: 0.5, bytes, sha256: 'h',
  });
  const m = mergeManifest({ a: e('a', 1), b: e('b', 2) }, [e('b', 9), e('c', 3)]);
  assert.deepEqual(Object.keys(m).sort(), ['a', 'b', 'c']);
  assert.equal(m.b.bytes, 9);
});

test('parseReview: accepts plan slugs, refuses unknown, overlapping and malformed input', () => {
  const [x, y] = ARABIC_AUDIO_PLAN;
  assert.deepEqual(parseReview({ approved: [x.slug], redo: [y.slug] }), { approved: [x.slug], redo: [y.slug] });
  assert.deepEqual(parseReview({ approved: [], redo: [] }), { approved: [], redo: [] });
  assert.throws(() => parseReview({ approved: ['anope'], redo: [] }), /not in the plan/);
  assert.throws(() => parseReview({ approved: [x.slug], redo: [x.slug] }), /both approved and redo/);
  assert.throws(() => parseReview({ approved: [x.slug, x.slug], redo: [] }), /duplicate/);
  assert.throws(() => parseReview({ approved: 'a' }), /approved/);
  assert.throws(() => parseReview(null), /object/);
});

test('reviewFlag: every syllable is flagged; odd lengths are flagged; a normal word is not', () => {
  const clip = (kind: 'letter' | 'syllable' | 'word') => ({ slug: 'a', text: 't', kind });
  assert.equal(reviewFlag(clip('syllable'), 0.4), 'syllable');
  assert.equal(reviewFlag(clip('letter'), 0.1), 'short');
  assert.equal(reviewFlag(clip('letter'), 2.6), 'long');
  assert.equal(reviewFlag(clip('word'), 3.2), 'long');
  assert.equal(reviewFlag(clip('word'), 1.63), 'long');
  assert.equal(reviewFlag(clip('word'), 1.4), null);
  assert.equal(reviewFlag(clip('word'), 0.8), null);
  assert.equal(reviewFlag(clip('letter'), 0.9), null);
});

test('reviewOrder: flagged first, then letters, syllables, words, by slug', () => {
  const r = (slug: string, kind: 'letter' | 'syllable' | 'word', flag: ReviewRow['flag']): ReviewRow =>
    ({ slug, text: slug, kind, flag, speechS: 0.5, sha256: '', dataUri: '' });
  const out = reviewOrder([r('w1', 'word', null), r('l1', 'letter', null), r('s1', 'syllable', 'syllable'), r('w0', 'word', 'long')]).map(x => x.slug);
  assert.deepEqual(out, ['s1', 'w0', 'l1', 'w1']);
});

test('arabicProcessedVerdict: the hot 0.28 s probe passes; real damage still fails', () => {
  const before = stats({ speechS: 0.28, leadS: 0.04, trailS: 0.02, meanDb: -12, maxDb: -0.85 });
  const after = stats({ speechS: 0.15, leadS: 0.05, trailS: 0.138, meanDb: -21.8, maxDb: -13.3 });
  assert.deepEqual(arabicProcessedVerdict(before, after), { ok: true });
  const long = stats({ speechS: 1.0 });
  assert.equal(arabicProcessedVerdict(long, stats({ speechS: 0.7, leadS: 0.05, trailS: 0.1, maxDb: -6 })).ok, false);
  const r = arabicProcessedVerdict(before, stats({ speechS: 0.09, leadS: 0.05, trailS: 0.1, maxDb: -6 }));
  assert.deepEqual(r, { ok: false, reason: 'processing', detail: 'result is too-short' });
  const ok = { speechS: 0.28, leadS: 0.05, trailS: 0.1, maxDb: -6 };
  assert.equal(arabicProcessedVerdict(before, stats({ ...ok, leadS: 0.2 })).ok, false);
  assert.equal(arabicProcessedVerdict(before, stats({ ...ok, trailS: 0.3 })).ok, false);
  assert.equal(arabicProcessedVerdict(before, stats({ ...ok, maxDb: 0 })).ok, false);
});

test('reviewFlag: a clip whose speech was cut by more than 0.1 s is flagged trimmed', () => {
  const clip = (kind: 'letter' | 'syllable' | 'word') => ({ slug: 's', text: 't', kind }) as never;
  assert.equal(reviewFlag(clip('word'), 0.8, 1.0), 'trimmed');
  assert.equal(reviewFlag(clip('word'), 0.8, 0.85), null);
  assert.equal(reviewFlag(clip('word'), 0.8), null);
  assert.equal(reviewFlag(clip('syllable'), 0.4, 0.9), 'syllable');
});

test('parseReview: optional hashes must be strings for approved slugs only', () => {
  const [x, y] = ARABIC_AUDIO_PLAN;
  const r = parseReview({ approved: [x.slug], redo: [y.slug], hashes: { [x.slug]: 'abc' } });
  assert.deepEqual(r.hashes, { [x.slug]: 'abc' });
  assert.throws(() => parseReview({ approved: [x.slug], redo: [], hashes: { [y.slug]: 'abc' } }), /not approved/);
  assert.throws(() => parseReview({ approved: [x.slug], redo: [], hashes: { [x.slug]: 1 } }), /hashes/);
  assert.throws(() => parseReview({ approved: [], redo: [], hashes: [] }), /hashes/);
});

test('backfillHashes fills only missing hashes and leaves entries with no file', () => {
  const e = (slug: string, sha256: string) => ({ slug, text: 't', kind: 'word', voiceId: 'v', modelId: 'm', processVersion: 1, speechSeconds: 1, bytes: 1, sha256 }) as ManifestEntry;
  const out = backfillHashes({ a: e('a', ''), b: e('b', 'keep'), c: e('c', '') }, s => (s === 'c' ? undefined : `h-${s}`));
  assert.equal(out.a.sha256, 'h-a');
  assert.equal(out.b.sha256, 'keep');
  assert.equal(out.c.sha256, '');
});

test('flagValue: absent is undefined, present needs a value', () => {
  assert.equal(flagValue(['x'], '--only'), undefined);
  assert.equal(flagValue(['--only', 'a,b'], '--only'), 'a,b');
  assert.throws(() => flagValue(['--only'], '--only'), /needs a value/);
  assert.throws(() => flagValue(['--only', '--dry-run'], '--only'), /needs a value/);
});
