import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type ReviewRow } from '../arabic/audioWork.ts';
import { buildReviewHtml } from '../arabic/audioReviewHtml.ts';
import { withReviewed, withBaseUrl, reviewedSlugs, baseUrlOf } from '../arabic/gateSource.ts';

const row = (slug: string, text: string, flag: ReviewRow['flag'] = null): ReviewRow =>
  ({ slug, text, kind: 'word', flag, speechS: 0.5, sha256: 'deadbeef', dataUri: 'data:audio/mpeg;base64,AAAA' });

test('the page lists every clip with its audio, text and both choices, and escapes text', () => {
  const html = buildReviewHtml([row('a0000001', 'بَابٌ'), row('a0000002', '<b>&"x', 'syllable')]);
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.includes('dir="rtl"'));
  for (const s of ['a0000001', 'a0000002']) {
    assert.ok(html.includes(`data-slug="${s}"`));
    assert.ok(html.includes(`name="r-${s}"`));
  }
  assert.ok(html.includes('بَابٌ'));
  assert.ok(html.includes('&lt;b&gt;&amp;&quot;x'));
  assert.ok(!html.includes('<b>&"x'));
  assert.ok(html.includes('data:audio/mpeg;base64,AAAA'));
  assert.ok(html.includes('value="approve"') && html.includes('value="redo"'));
  assert.ok(html.includes('reviewed.json'));
});

test('flagged rows come first on the page', () => {
  const html = buildReviewHtml([row('a0000003', 'x'), row('a0000004', 'y', 'syllable')]);
  assert.ok(html.indexOf('a0000004') < html.indexOf('a0000003'));
});

const GATE = `/** doc */
export const ARABIC_AUDIO_REVIEWED: ReadonlySet<string> = new Set<string>();

/** Where reviewed clips are hosted; '' means no audio is served at all. */
export const ARABIC_AUDIO_BASE_URL: string = '';
`;

test('withReviewed writes the approved slugs with their text and is repeatable', () => {
  const out = withReviewed(GATE, [{ slug: 'a0000001', text: 'بَ' }, { slug: 'a0000002', text: 'بَابٌ' }]);
  assert.ok(out.includes(`'a0000001', // بَ`));
  assert.ok(out.includes(`'a0000002', // بَابٌ`));
  assert.ok(out.includes('ARABIC_AUDIO_BASE_URL: string = \'\''));
  assert.equal(withReviewed(out, [{ slug: 'a0000001', text: 'بَ' }]).match(/'a0000002'/), null);
  assert.ok(withReviewed(out, []).includes('new Set<string>();'));
});

test('withBaseUrl sets the URL and leaves the rest alone', () => {
  const out = withBaseUrl(GATE, 'https://app.iqrra.com/arabic-audio');
  assert.ok(out.includes(`ARABIC_AUDIO_BASE_URL: string = 'https://app.iqrra.com/arabic-audio';`));
  assert.ok(out.includes('new Set<string>();'));
  assert.throws(() => withBaseUrl('export const x = 1;', 'u'), /ARABIC_AUDIO_BASE_URL/);
  assert.throws(() => withReviewed('export const x = 1;', []), /ARABIC_AUDIO_REVIEWED/);
});

test('the page carries each row\'s hash and exports hashes for approved slugs', () => {
  const html = buildReviewHtml([row('a0000001', 'x')]);
  assert.ok(html.includes('data-sha="deadbeef"'));
  assert.ok(html.includes('hashes:h'));
  assert.ok(html.includes('claude:search'));
});

test('a trimmed clip is labelled on the page', () => {
  assert.ok(buildReviewHtml([row('a0000001', 'x', 'trimmed')]).includes('قُصّ منه'));
});

test('reviewedSlugs reads the gate back; baseUrlOf reads the URL', () => {
  assert.deepEqual(reviewedSlugs(GATE), []);
  const out = withReviewed(GATE, [{ slug: 'a0000001', text: 'بَ' }, { slug: 'a0000002', text: 'بَابٌ' }]);
  assert.deepEqual(reviewedSlugs(out), ['a0000001', 'a0000002']);
  assert.equal(baseUrlOf(GATE), '');
  assert.equal(baseUrlOf(withBaseUrl(GATE, 'https://x/y')), 'https://x/y');
  assert.throws(() => reviewedSlugs('export const x = 1;'), /ARABIC_AUDIO_REVIEWED/);
});
