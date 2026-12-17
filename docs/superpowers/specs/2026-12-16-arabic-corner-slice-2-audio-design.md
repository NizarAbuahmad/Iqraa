# The Arabic corner, slice 2: spoken clips — design

Date: 2026-12-16. Follows `2026-12-12-arabic-corner-slice-1-design.md` (slice 1 is merged and live, silent).

## Goal

Give the Grade 1 semester 1 Arabic corner its voice: the 141 clips in `ARABIC_AUDIO_PLAN`
(letter names, syllables, words), reviewed by a person's ear before any of them is audible.

## Why this is its own slice

Slice 1 ships the corner silent on purpose. Its gate (`services/arabic/audioGate.ts`) plays a clip only when
its slug is in `ARABIC_AUDIO_REVIEWED` **and** `ARABIC_AUDIO_BASE_URL` is non-empty; both are empty today and
`ListenButton` renders nothing. Slice 2 produces the clips and the review tooling. It fills the gate only with
slugs a person has approved.

## Decisions (made with the owner on 2026-12-16)

- **Voice:** ElevenLabs, voiced from the Claude session through the connected tools. Voice «Mahmoud – Arabic
  Teacher» (`AaPQgKx5hTECmrEMhiZn`, Modern Standard Arabic, a teacher's delivery), model `eleven_v3`, one take
  per clip. A probe on 2026-12-13 voiced «بَ», «الأَلِفُ» and «بَابٌ» (0.3–1.0 s, about 1–4 credits each) and the
  files downloaded from `elevenlabsusercontent.com`, which the environment already allows. Nobody has listened
  to them yet.
- **Hosting:** the repo, not R2. Processed clips live in `artifacts/mobile/public/arabic-audio/<slug>.mp3`
  (about 1 MB for 141), which the web build copies into the Cloudflare Pages bundle, so they are served at
  `https://app.iqrra.com/arabic-audio/<slug>.mp3`. No R2 credential, no upload step; the clips ship with a normal merge.
  If the clips merge before approval, the unreviewed files are fetchable at `/arabic-audio/` (nothing links to them,
  `X-Robots-Tag` noindex); the gate keeps them silent.
- **Review:** by ear, by the owner or a teacher, against a generated review sheet. The English corner's
  automatic speech-to-text check is not reused: it would transcribe vowelled isolated letters poorly and its
  verdicts would only look like review.

## What is built

1. **Clip list for the voicer** — `lib/curriculum/scripts/arabic-audio-worklist.ts` prints `ARABIC_AUDIO_PLAN`
   as JSON (`slug`, `text`, `kind`) in voicing order: letter names first, then syllables, then words. The session
   reads it to know what to voice and checks each clip's slug and text against it.
2. **Processing** — `lib/curriculum/scripts/process-arabic-audio.ts` takes a folder of raw MP3s named
   `<slug>.mp3` and, for each, trims silence, levels and re-encodes at 40 kbps using the existing pure rules in
   `src/englishAudioProcess.ts` and `scripts/audioFfmpeg.ts` (same constants, same verdicts, same reject reasons:
   blank, too short, too long, failed re-measure). It writes the result to `artifacts/mobile/public/arabic-audio/`
   and appends to `artifacts/mobile/public/arabic-audio/_manifest.json`: per clip the text, kind, voice id,
   model id, process version, speech length and bytes. A clip that fails is not written and is listed.
   Arabic clips are short (0.3–1 s), so the English trim and level constants are checked against the probe
   clips first; if a constant clips a soft onset, the script takes an Arabic override rather than changing the
   English value (the English corner's tests pin it).
3. **Review sheet** — `lib/curriculum/scripts/arabic-audio-review.ts` writes a single self-contained HTML page
   (git-ignored output) that lists every clip with its vowelled text, kind, a play control and an
   approve / redo choice, ordered letters, syllables, words, and marks the risky ones at the top (clips whose
   duration is outside the usual range for their kind, and every isolated syllable). Choices are saved in the
   page's own export: a `reviewed.json` the owner hands back (`{ "approved": [slugs], "redo": [slugs] }`).
4. **Applying a review** — `lib/curriculum/scripts/apply-arabic-review.ts` reads `reviewed.json` and rewrites the
   `ARABIC_AUDIO_REVIEWED` set in `artifacts/mobile/services/arabic/audioGate.ts` to the approved slugs. It
   refuses a slug that is not in the plan or has no file in `public/arabic-audio/`, and never adds one on its own.
5. **The switch** — `ARABIC_AUDIO_BASE_URL` becomes `https://app.iqrra.com/arabic-audio`, in the same PR that
   adds approved slugs and the clips. `arabicClipUrl` stops producing a double slash (slice 1 deferred minor):
   it trims one trailing slash from the base. The hub's silent note appears only while no clip is reviewed.
6. **Phone cache** — out of this slice. Slice 1 plays the remote file directly; a per-corner cache is slice 3.

## Not changed

No schema, API, native module or `EXPO_PUBLIC_*` key. `expo-audio` is already in the binary, so `app.json`'s
`version` stays. The English corner's pipeline and constants are untouched.

## Rules the work must keep

- A clip is audible only if its slug is in `ARABIC_AUDIO_REVIEWED`; nothing marks a slug reviewed except a
  person's `reviewed.json`. Never fall back to the device's own speech.
- Slugs are `audioSlug(text)` of the exact vowelled text. A text edit in `letters.ts` changes its slug, so the
  old clip is orphaned and the new one is silent until voiced and reviewed (`audioPlan.test.ts` already pins the
  count; the worklist test pins that every plan clip has a worklist entry).
- No `sed -i`; the Latin product name is «Iqrra»; no model names or voice-provider keys in any committed file.
  The voice id and model id appear in `_manifest.json`, which is data, not a secret.
- The web bundle ceiling (`check-web-bundle-size.mjs`) is unaffected: the clips are static files in `public/`,
  not a JS import.

## Testing

Pure logic in `lib/curriculum` is tested there (`__tests__/arabicAudioWork.test.ts`,
`arabicAudioReview.test.ts`). The gate change is tested in
`artifacts/mobile/services/__tests__/arabicAudioGate.test.ts` (slash handling, a reviewed slug is audible only
with a base URL, an unreviewed one never). The generated MP3s are verified by measurement (`ffprobe`: duration,
bitrate, level) but **only a person can say a clip is right**; that is the review, and it is a stated
not-verified item until done.

## Not verified at the time of writing

- That `eleven_v3` says each of the 141 texts correctly. Letter names and isolated short-vowel syllables are the
  likeliest failures (an extra vowel, a breathy sound, a name that is not the one the book teaches); the review
  sheet puts them first and a clip marked redo is re-voiced once with a pronunciation hint.
- That the example words, letter names and vowel marks themselves match the printed book (a teacher's job; the
  clips voice whatever `letters.ts` says, so a wrong word gets a well-spoken wrong clip).
- Playback on a phone (`expo-audio` over the network, first-play latency).

## Slices after this

3: phone-side clip cache and prefetch per lesson; 4: Grade 1 semester 2; then Grades 2–3.
