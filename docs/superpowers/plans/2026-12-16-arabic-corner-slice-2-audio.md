# The Arabic corner, slice 2 (spoken clips) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Voice the 141 clips in `ARABIC_AUDIO_PLAN`, process them, host them in the web bundle, and ship a review sheet so a person's ear decides which clips become audible.

**Architecture:** Pure helpers in `lib/curriculum/src/arabic/` (voicing order, Arabic clip verdict, manifest, review file, review page, gate-source rewriting), four thin scripts in `lib/curriculum/scripts/` that wire them to the filesystem and to the English corner's existing ffmpeg processing, and one small fix to the mobile audio gate. The clips themselves are voiced from the Claude session (ElevenLabs tools), not by a script, so Task 5 is controller-run.

**Tech Stack:** TypeScript run by `node --experimental-strip-types`, `node --test`, ffmpeg (installed), ElevenLabs via MCP.

**Spec:** `docs/superpowers/specs/2026-12-16-arabic-corner-slice-2-audio-design.md`

## Global Constraints

- A clip is audible only when its slug is in `ARABIC_AUDIO_REVIEWED` and `ARABIC_AUDIO_BASE_URL` is non-empty. Nothing marks a slug reviewed except a person's `reviewed.json`. Never fall back to the device's speech. Until Task 6, both stay empty.
- Slugs are `audioSlug(text)` of the exact vowelled text (`lib/curriculum/src/arabic/audioPlan.ts`); do not change `letters.ts` or the plan.
- Files loaded by `node --test` use explicit `.ts` import extensions and import nothing from `react-native` / `expo-*`. Mobile tests live in `artifacts/mobile/services/__tests__/`, curriculum tests in `lib/curriculum/src/__tests__/` (both globs are fixed; do not narrow them).
- No `sed -i` / `perl -pi` on source (Arabic, `${...}`). Use the Edit tool or write files with node.
- Reuse, never edit, the English corner's `src/englishAudioProcess.ts` and `scripts/audioFfmpeg.ts` (their constants are pinned by English tests). Arabic differences go in `src/arabic/audioWork.ts`.
- Voice `AaPQgKx5hTECmrEMhiZn` («Mahmoud - Arabic Teacher»), model `eleven_v3`, one take per clip. Voice and model ids are data in `_manifest.json`, not secrets. No API keys anywhere.
- No schema, API, native module or `EXPO_PUBLIC_*` change; `app.json` `version` unchanged.
- The Latin product name is «Iqrra»; no model names in code, docs, commits or PR text. Commit trailers: the ones the session reminder gives. `git add` named paths only.

---

### Task 1: Pure audio-work helpers

**Files:**
- Create: `lib/curriculum/src/arabic/audioWork.ts`
- Modify: `lib/curriculum/src/arabic/index.ts` (add `export * from './audioWork.ts';`)
- Test: `lib/curriculum/src/__tests__/arabicAudioWork.test.ts`

**Interfaces:**
- Consumes: `ARABIC_AUDIO_PLAN`, `Clip` from `./audioPlan.ts`; `BLANK_MAX_DB`, `MAX_SPEECH_S`, `PROCESS_VERSION`, `ClipStats`, `ClipVerdict` from `../englishAudioProcess.ts`.
- Produces (exact names): `ARABIC_VOICE`, `ARABIC_MIN_SPEECH_S`, `arabicClipVerdict(stats)`, `voicingOrder(plan?)`, `ManifestEntry`, `Manifest`, `mergeManifest(old, fresh)`, `ReviewFile`, `parseReview(raw, plan?)`, `ReviewFlag`, `reviewFlag(clip, speechS)`, `ReviewRow`, `reviewOrder(rows)`.

- [ ] **Step 1: Write the failing test**

```ts
// lib/curriculum/src/__tests__/arabicAudioWork.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARABIC_AUDIO_PLAN, ARABIC_VOICE, ARABIC_MIN_SPEECH_S, arabicClipVerdict, voicingOrder,
  mergeManifest, parseReview, reviewFlag, reviewOrder, type ManifestEntry, type ReviewRow,
} from '../arabic/index.ts';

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
    slug, text: 't', kind: 'word', voiceId: ARABIC_VOICE.voiceId, modelId: ARABIC_VOICE.modelId, processVersion: 1, speechSeconds: 0.5, bytes,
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
  assert.equal(reviewFlag(clip('word'), 0.8), null);
  assert.equal(reviewFlag(clip('letter'), 0.9), null);
});

test('reviewOrder: flagged first, then letters, syllables, words, by slug', () => {
  const r = (slug: string, kind: 'letter' | 'syllable' | 'word', flag: ReviewRow['flag']): ReviewRow =>
    ({ slug, text: slug, kind, flag, speechS: 0.5, dataUri: '' });
  const out = reviewOrder([r('w1', 'word', null), r('l1', 'letter', null), r('s1', 'syllable', 'syllable'), r('w0', 'word', 'long')]).map(x => x.slug);
  assert.deepEqual(out, ['s1', 'w0', 'l1', 'w1']);
});
```

- [ ] **Step 2: Run it, expect failure**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/arabicAudioWork.test.ts`
Expected: FAIL (module exports missing).

- [ ] **Step 3: Write the implementation**

```ts
// lib/curriculum/src/arabic/audioWork.ts
// Pure helpers for producing and reviewing the Arabic corner's clips. No I/O.
import { ARABIC_AUDIO_PLAN, type Clip } from './audioPlan.ts';
import { BLANK_MAX_DB, MAX_SPEECH_S, type ClipStats, type ClipVerdict } from '../englishAudioProcess.ts';

export const ARABIC_VOICE = {
  voiceId: 'AaPQgKx5hTECmrEMhiZn',
  name: 'Mahmoud - Arabic Teacher',
  modelId: 'eleven_v3',
} as const;

/** An isolated vowelled syllable can be 0.1-0.2 s of speech; English's 0.15 s floor would reject it. */
export const ARABIC_MIN_SPEECH_S = 0.1;

/** The English verdict with the Arabic floor: blank, too short, too long, else ok. */
export function arabicClipVerdict(stats: ClipStats): ClipVerdict {
  if (stats.maxDb < BLANK_MAX_DB || stats.speechS === 0) return { ok: false, reason: 'blank' };
  if (stats.speechS < ARABIC_MIN_SPEECH_S) return { ok: false, reason: 'too-short' };
  if (stats.speechS > MAX_SPEECH_S) return { ok: false, reason: 'too-long' };
  return { ok: true };
}

const KIND_RANK: Record<Clip['kind'], number> = { letter: 0, syllable: 1, word: 2 };
const bySlug = (a: { slug: string }, b: { slug: string }) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);

/** Letter names first (the likeliest to be wrong), then syllables, then words. */
export function voicingOrder(plan: readonly Clip[] = ARABIC_AUDIO_PLAN): Clip[] {
  return [...plan].sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || bySlug(a, b));
}

export interface ManifestEntry {
  slug: string;
  text: string;
  kind: Clip['kind'];
  voiceId: string;
  modelId: string;
  processVersion: number;
  speechSeconds: number;
  bytes: number;
}
export type Manifest = Record<string, ManifestEntry>;

export function mergeManifest(old: Manifest, fresh: readonly ManifestEntry[]): Manifest {
  const out: Manifest = { ...old };
  for (const e of fresh) out[e.slug] = e;
  return out;
}

export interface ReviewFile {
  approved: string[];
  redo: string[];
}

/** Validate what the review page exported. Throws a message naming the problem. */
export function parseReview(raw: unknown, plan: readonly Clip[] = ARABIC_AUDIO_PLAN): ReviewFile {
  if (typeof raw !== 'object' || raw === null) throw new Error('review file must be an object');
  const o = raw as Record<string, unknown>;
  const list = (k: 'approved' | 'redo'): string[] => {
    const v = o[k];
    if (!Array.isArray(v) || v.some(s => typeof s !== 'string')) throw new Error(`${k} must be an array of slugs`);
    return v as string[];
  };
  const approved = list('approved');
  const redo = list('redo');
  const known = new Set(plan.map(c => c.slug));
  const seen = new Set<string>();
  for (const s of [...approved, ...redo]) {
    if (!known.has(s)) throw new Error(`${s} is not in the plan`);
  }
  for (const s of approved) {
    if (seen.has(s)) throw new Error(`duplicate slug ${s}`);
    seen.add(s);
  }
  const redoSeen = new Set<string>();
  for (const s of redo) {
    if (seen.has(s)) throw new Error(`${s} is both approved and redo`);
    if (redoSeen.has(s)) throw new Error(`duplicate slug ${s}`);
    redoSeen.add(s);
  }
  return { approved, redo };
}

export type ReviewFlag = 'syllable' | 'short' | 'long' | null;

/** Why a clip should be heard first. Every isolated syllable is flagged; so is any odd length. */
export function reviewFlag(clip: Clip, speechS: number): ReviewFlag {
  if (clip.kind === 'syllable') return 'syllable';
  if (speechS < 0.2) return 'short';
  if (speechS > (clip.kind === 'word' ? 3 : 2)) return 'long';
  return null;
}

export interface ReviewRow {
  slug: string;
  text: string;
  kind: Clip['kind'];
  flag: ReviewFlag;
  speechS: number;
  dataUri: string;
}

/** Flagged rows first, then letters, syllables, words, each by slug. */
export function reviewOrder(rows: readonly ReviewRow[]): ReviewRow[] {
  return [...rows].sort(
    (a, b) => Number(b.flag !== null) - Number(a.flag !== null) || KIND_RANK[a.kind] - KIND_RANK[b.kind] || bySlug(a, b),
  );
}
```

Add `export * from './audioWork.ts';` to `lib/curriculum/src/arabic/index.ts`.

- [ ] **Step 4: Run it, expect pass**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/arabicAudioWork.test.ts && pnpm run typecheck`
Expected: all pass; typecheck clean.

- [ ] **Step 5: Commit**

```bash
git add lib/curriculum/src/arabic/audioWork.ts lib/curriculum/src/arabic/index.ts lib/curriculum/src/__tests__/arabicAudioWork.test.ts
git commit -m "feat(arabic): audio work helpers (voicing order, Arabic verdict, manifest, review file)"
```

---

### Task 2: Review page and gate-source rewriting (pure)

**Files:**
- Create: `lib/curriculum/src/arabic/audioReviewHtml.ts`, `lib/curriculum/src/arabic/gateSource.ts`
- Modify: `lib/curriculum/src/arabic/index.ts` (export both)
- Test: `lib/curriculum/src/__tests__/arabicAudioReview.test.ts`

**Interfaces:**
- Consumes: `ReviewRow`, `reviewOrder` from `./audioWork.ts`.
- Produces: `buildReviewHtml(rows: readonly ReviewRow[]): string`; `withReviewed(source: string, approved: readonly { slug: string; text: string }[]): string`; `withBaseUrl(source: string, url: string): string`.

The page: one self-contained HTML file, RTL, `<audio controls preload="none">` per row with the clip as a `data:` URI, two radio buttons per row (`approve` / `redo`), none chosen by default, an «تصدير» button that downloads `reviewed.json` as `{ "approved": [...], "redo": [...] }` containing only rows with a choice, and a counter of how many are chosen. Text is HTML-escaped; flagged rows show their flag.

- [ ] **Step 1: Write the failing test**

```ts
// lib/curriculum/src/__tests__/arabicAudioReview.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReviewHtml, withReviewed, withBaseUrl, type ReviewRow } from '../arabic/index.ts';

const row = (slug: string, text: string, flag: ReviewRow['flag'] = null): ReviewRow =>
  ({ slug, text, kind: 'word', flag, speechS: 0.5, dataUri: 'data:audio/mpeg;base64,AAAA' });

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
```

- [ ] **Step 2: Run it, expect failure**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/arabicAudioReview.test.ts`
Expected: FAIL (exports missing).

- [ ] **Step 3: Write the implementation**

```ts
// lib/curriculum/src/arabic/gateSource.ts
// Rewrites the two constants in services/arabic/audioGate.ts. Pure string functions; the apply script does the I/O.
const REVIEWED_RE = /export const ARABIC_AUDIO_REVIEWED: ReadonlySet<string> = new Set<string>\([\s\S]*?\);/;
const BASE_RE = /export const ARABIC_AUDIO_BASE_URL: string = '[^']*';/;

export function withReviewed(source: string, approved: readonly { slug: string; text: string }[]): string {
  if (!REVIEWED_RE.test(source)) throw new Error('ARABIC_AUDIO_REVIEWED declaration not found');
  const body = approved.length === 0
    ? 'new Set<string>();'
    : `new Set<string>([\n${approved.map(a => `  '${a.slug}', // ${a.text}`).join('\n')}\n]);`;
  return source.replace(REVIEWED_RE, () => `export const ARABIC_AUDIO_REVIEWED: ReadonlySet<string> = ${body}`);
}

export function withBaseUrl(source: string, url: string): string {
  if (!BASE_RE.test(source)) throw new Error('ARABIC_AUDIO_BASE_URL declaration not found');
  if (url.includes("'")) throw new Error('base URL must not contain a quote');
  return source.replace(BASE_RE, () => `export const ARABIC_AUDIO_BASE_URL: string = '${url}';`);
}
```

```ts
// lib/curriculum/src/arabic/audioReviewHtml.ts
// The by-ear review page: one self-contained file (clips inlined as data URIs). Pure.
import { reviewOrder, type ReviewRow } from './audioWork.ts';

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const FLAG_LABEL: Record<string, string> = { syllable: 'مقطع منفرد', short: 'قصير جدًا', long: 'طويل على غير العادة' };
const KIND_LABEL: Record<string, string> = { letter: 'اسم حرف', syllable: 'مقطع', word: 'كلمة' };

export function buildReviewHtml(rows: readonly ReviewRow[]): string {
  const items = reviewOrder(rows)
    .map(r => `<li data-slug="${esc(r.slug)}" class="${r.flag ? 'flag' : ''}">
  <div class="t">${esc(r.text)}</div>
  <div class="m">${KIND_LABEL[r.kind] ?? r.kind}${r.flag ? ` · ${FLAG_LABEL[r.flag]}` : ''} · ${r.speechS.toFixed(2)}s · ${esc(r.slug)}</div>
  <audio controls preload="none" src="${r.dataUri}"></audio>
  <label><input type="radio" name="r-${esc(r.slug)}" value="approve"> مقبول</label>
  <label><input type="radio" name="r-${esc(r.slug)}" value="redo"> إعادة</label>
</li>`)
    .join('\n');
  return `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>مراجعة مقاطع لغتي</title>
<style>
body{font-family:system-ui,sans-serif;margin:16px;line-height:1.5}
li{list-style:none;border:1px solid #ccc;border-radius:8px;padding:10px;margin:8px 0}
li.flag{border-color:#BE123C}
.t{font-size:40px}.m{color:#555;font-size:14px}
label{margin-inline-end:16px;font-size:18px}
button{font-size:18px;padding:10px 18px}
</style></head><body>
<h1>مراجعة المقاطع الصوتية</h1>
<p>استمع إلى كل مقطع واختر «مقبول» إذا نُطق النص تمامًا كما هو مكتوب، وإلا اختر «إعادة». المقاطع المؤطرة بالأحمر تُسمع أولًا.</p>
<p><span id="n">0</span> من ${rows.length} تم اختيارها <button id="x" type="button">تصدير reviewed.json</button></p>
<ul style="padding:0">
${items}
</ul>
<script>
function pick(){var a=[],r=[],n=0;document.querySelectorAll('li[data-slug]').forEach(function(li){
var c=li.querySelector('input:checked');if(!c)return;n++;(c.value==='approve'?a:r).push(li.getAttribute('data-slug'));});
document.getElementById('n').textContent=n;return{approved:a,redo:r};}
document.addEventListener('change',pick);
document.getElementById('x').addEventListener('click',function(){
var b=new Blob([JSON.stringify(pick(),null,2)],{type:'application/json'});
var u=URL.createObjectURL(b),l=document.createElement('a');l.href=u;l.download='reviewed.json';l.click();});
</script></body></html>
`;
}
```

Add `export * from './audioReviewHtml.ts';` and `export * from './gateSource.ts';` to `lib/curriculum/src/arabic/index.ts`.

- [ ] **Step 4: Run it, expect pass**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/arabicAudioReview.test.ts src/__tests__/arabicAudioWork.test.ts && pnpm run typecheck`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add lib/curriculum/src/arabic/audioReviewHtml.ts lib/curriculum/src/arabic/gateSource.ts lib/curriculum/src/arabic/index.ts lib/curriculum/src/__tests__/arabicAudioReview.test.ts
git commit -m "feat(arabic): review page and audio-gate source rewriting"
```

---

### Task 3: The four scripts

**Files:**
- Create: `lib/curriculum/scripts/arabic-audio-worklist.ts`, `process-arabic-audio.ts`, `arabic-audio-review.ts`, `apply-arabic-review.ts`
- Modify: `lib/curriculum/package.json` (four script entries), root `.gitignore` (add `.superpowers/`: it was not covered, so the review page showed up untracked)
- Test: none beyond a smoke run (these only wire files to the tested helpers); the report must show the commands and output.

**Interfaces:**
- Consumes: Task 1/2 exports from `../src/arabic/index.ts`; `measureClip`, `processClip` from `./audioFfmpeg.ts`; `clipVerdict`-style rules: use `arabicClipVerdict` on the raw stats and `processedVerdict` from `../src/englishAudioProcess.ts` on before/after.
- Produces: package scripts `arabic-audio-worklist`, `arabic-audio-process`, `arabic-audio-review`, `arabic-audio-apply`.

Paths: clips directory `artifacts/mobile/public/arabic-audio/` (repo-relative from `lib/curriculum`: `../../artifacts/mobile/public/arabic-audio`), gate file `../../artifacts/mobile/services/arabic/audioGate.ts`.

- [ ] **Step 1: `arabic-audio-worklist.ts`**: prints `voicingOrder()` as JSON, `[{slug,text,kind}]`, to stdout (UTF-8). With `--out <file>` writes the file instead. Exit 0.

- [ ] **Step 2: `process-arabic-audio.ts <inDir> [--out <dir>] [--only a,b] [--dry-run]`**
  For each plan clip (all, or `--only`) with `<inDir>/<slug>.mp3` present: `measureClip` → `arabicClipVerdict` (reject: print slug, text, reason, skip) → `processClip` → `processedVerdict(before, after)` (reject with reason `processing` and detail) → write `<out>/<slug>.mp3` (default `../../artifacts/mobile/public/arabic-audio`) and a `ManifestEntry` (`voiceId`/`modelId` from `ARABIC_VOICE`, `processVersion: PROCESS_VERSION`, `speechSeconds: after.speechS`, `bytes`). Merge into `<out>/_manifest.json` with `mergeManifest`, written atomically (`.tmp` then rename). Print a summary: kept, rejected (with reasons), missing (plan clips with no input file, listed by text). Exit 1 if any input file is rejected, else 0. `--dry-run` measures and judges but writes nothing. A file in `<inDir>` whose name is not a plan slug is reported and ignored.

- [ ] **Step 3: `arabic-audio-review.ts [--clips <dir>] [--out <file>]`**
  Reads every clip in the plan that has a file in the clips dir (default the public dir), builds `ReviewRow`s (`speechS` from the manifest entry, `flag` from `reviewFlag`, `dataUri` = `data:audio/mpeg;base64,…`), writes `buildReviewHtml(rows)` to `--out` (default `../../.superpowers/arabic-audio-review.html`, creating the folder). Prints how many clips it listed and how many plan clips have no file.

- [ ] **Step 4: `apply-arabic-review.ts <reviewed.json> [--base-url <url>] [--dry-run]`**
  `parseReview(JSON.parse(file))`. Refuse (exit 2, nothing written) if any approved slug has no file in the clips dir or no manifest entry. Read the gate source, `withReviewed(source, approved.map(slug => ({ slug, text }))`) with the plan text, and, only when `--base-url` is given, `withBaseUrl`. Write the gate file with `writeFileSync(..., 'utf8')`. Print what changed: approved count, redo list with their texts (these need re-voicing), plan clips still unreviewed.

- [ ] **Step 5: package.json**

```json
"arabic-audio-worklist": "node --experimental-strip-types scripts/arabic-audio-worklist.ts",
"arabic-audio-process": "node --experimental-strip-types scripts/process-arabic-audio.ts",
"arabic-audio-review": "node --experimental-strip-types scripts/arabic-audio-review.ts",
"arabic-audio-apply": "node --experimental-strip-types scripts/apply-arabic-review.ts"
```

- [ ] **Step 6: Smoke run and calibration** (report all output)
  Put the probe clip `<scratchpad>/arabic-probe/ba.mp3` into a fresh empty folder under the scratchpad as `<audioSlug('بَ')>.mp3`. Run the worklist (expect 141 lines, first entries letters), then `arabic-audio-process <that folder> --out <a scratchpad out dir> --dry-run` and without `--dry-run`, then `ffprobe` the output (expect mono, 24 kHz, about 40 kbps, shorter than the 0.37 s input, speech kept). Run `arabic-audio-review --clips <out dir> --out <scratchpad>/review.html` and confirm the file opens (size > 0, contains the slug). Run `apply-arabic-review` with a hand-written `{ "approved": ["<that slug>"], "redo": [] }` and `--dry-run`, then **restore nothing** (dry run writes nothing; confirm `git diff --stat artifacts/mobile` is empty). If the probe clip is rejected as `too-short`/`processing`, stop and report the stats: the verdict floor may need to change, which is a ruling for the controller, not a silent edit.
  Run `cd lib/curriculum && pnpm test && pnpm run verify && pnpm run typecheck`.

- [ ] **Step 7: Commit**

```bash
git add lib/curriculum/scripts/arabic-audio-worklist.ts lib/curriculum/scripts/process-arabic-audio.ts lib/curriculum/scripts/arabic-audio-review.ts lib/curriculum/scripts/apply-arabic-review.ts lib/curriculum/package.json
git commit -m "feat(arabic): worklist, process, review and apply scripts for the audio clips"
```

---

### Task 4: Audio gate URL fix

**Files:**
- Modify: `artifacts/mobile/services/arabic/audioGate.ts` (`arabicClipUrl` only; leave both constants and the declarations' exact text, `withReviewed`/`withBaseUrl` match them)
- Test: `artifacts/mobile/services/__tests__/arabicAudioGate.test.ts`

**Interfaces:** `arabicClipUrl(slug: string, baseUrl: string): string` — now trims any trailing slashes from `baseUrl`.

- [ ] **Step 1: Add the failing test** to `arabicAudioGate.test.ts`:

```ts
test('arabicClipUrl never doubles the slash', () => {
  assert.equal(arabicClipUrl('aaaaaaaa', 'https://x.test/arabic-audio/'), 'https://x.test/arabic-audio/aaaaaaaa.mp3');
  assert.equal(arabicClipUrl('aaaaaaaa', 'https://x.test/arabic-audio//'), 'https://x.test/arabic-audio/aaaaaaaa.mp3');
  assert.equal(arabicClipUrl('aaaaaaaa', 'https://x.test/arabic-audio'), 'https://x.test/arabic-audio/aaaaaaaa.mp3');
});
```

- [ ] **Step 2: Run, expect failure:** `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/arabicAudioGate.test.ts` (use the repo's mobile test runner flags if they differ; see `package.json` `test`).
- [ ] **Step 3: Change** `arabicClipUrl` to `` `${baseUrl.replace(/\/+$/, '')}/${slug}.mp3` ``.
- [ ] **Step 4: Run, expect pass**, plus `pnpm run typecheck` at the root.
- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/arabic/audioGate.ts artifacts/mobile/services/__tests__/arabicAudioGate.test.ts
git commit -m "fix(arabic): clip URL no longer doubles a trailing slash"
```

---

### Task 5: Voice, download and process the 141 clips (controller-run)

Not dispatched to a subagent: it uses the session's ElevenLabs tools and spends credits (about 1–4 per clip).

- [ ] **Step 1:** Print the worklist (`pnpm --filter @workspace/curriculum run arabic-audio-worklist -- --out <scratchpad>/worklist.json`). Estimate first (`creative_generate_speech` with `estimate_only`) for the largest clip and confirm the total is small.
- [ ] **Step 2:** On one flow, voice each clip with `AaPQgKx5hTECmrEMhiZn`, model `eleven_v3`, `generations_count: 1`, prompt = the clip's exact `text`, in `voicingOrder`. Never repeat a call to retry a failed one without checking `creative_get_flow_run_status`. Record `slug → content_url` as clips complete.
- [ ] **Step 3:** Download each into a fresh scratchpad folder as `<slug>.mp3` (`curl -s -m 30`; the URLs expire, so download as each batch completes).
- [ ] **Step 4:** Run `arabic-audio-process <folder>`; re-voice any rejected clip once with a pronunciation hint only if the text is genuinely ambiguous; list the rest as failures.
- [ ] **Step 5:** `ffprobe` a sample; check `_manifest.json` has 141 entries and `public/arabic-audio/` holds 141 files plus the manifest, about 1 MB; check the web build copies them (`ls artifacts/mobile/dist/arabic-audio` after `pnpm run build:web`, or state that it was not checked).
- [ ] **Step 6:** Commit `artifacts/mobile/public/arabic-audio/` (clips and manifest). Gate stays empty, so nothing is audible.

---

### Task 6: Review hand-off and the switch (after the owner's review)

- [ ] **Step 1:** Run `arabic-audio-review`; give the owner the page (publish it as a private artifact or point to `.superpowers/arabic-audio-review.html`) and wait for `reviewed.json`. A redo list goes back to Task 5's voicing step for those slugs only, then re-review of just those.
- [ ] **Step 2:** `arabic-audio-apply <reviewed.json> --base-url https://app.iqrra.com/arabic-audio`. The review file carries a `hashes` map (sha-256 of each approved clip as heard); apply refuses an approval whose hash is missing or differs from the manifest or the file on disk, so rebuild the page after any re-processing. The reviewed set is the gate's current slugs plus approved minus redo, so a later small review never drops earlier approvals; `arabic-audio-process` will not overwrite a reviewed slug without `--force`.
- [ ] **Step 3:** Update `arabicAudioGate.test.ts`: the "ships silent: size 0 / base URL ''" test becomes pins that every reviewed slug is in `ARABIC_AUDIO_PLAN` and has a file and manifest entry in `public/arabic-audio/`, and that a base URL is set only when at least one slug is reviewed. Keep the polarity tests.
- [ ] **Step 4:** Add a «ما الجديد» entry (`arabic-corner-audio`, dated the merge day, teacher and student, route `/curriculum/arabic`, ar and en keys) saying the lessons now speak; add the status-log entry at the top of `docs/status-log.md` with a «Not verified» list (phone playback, first-play latency, the example words and letter names against the book, any clip approved from the page alone); update the line in `STATUS.md` only if it says the Arabic corner is silent.
- [ ] **Step 5:** Run what CI runs (typecheck, curriculum `test` and `verify`, mobile `pnpm test`, api-server build and test, math-verifier), open the draft PR with the repo's headings and the caveats, watch it, and merge only when the owner says so. The production OTA is a separate go-ahead.
