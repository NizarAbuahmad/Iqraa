/**
 * An export waits for the fonts its document uses, not for `fonts.ready` alone.
 *
 * Right after `doc.write` the Google Fonts stylesheet has not arrived, so the
 * document has no faces, nothing is loading, and `fonts.ready` resolves at once
 * (measured: 16–70 ms, `faces=0`). The 2.5 s wait in `exportAsPDF` therefore
 * waited for nothing, and `capturePdf` lent the page only the faces that had
 * loaded within its own 3 s. With the font files slower than that — a cold
 * start on a school connection — html2canvas measured the words in Almarai and
 * painted them in a fallback face: uneven gaps, words run together, a scrambled
 * date (reproduced with gstatic delayed 5 s, 2026-12-09).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { waitForDocumentFonts, type FontWaitDocument } from '../fontWait.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = (rel: string) => readFileSync(join(root, rel), 'utf8');

/**
 * A browser document as the export sees it: one stylesheet link, and a font
 * set whose `ready` is already resolved until layout runs with the sheet in
 * place — only then do the faces it declares start loading.
 */
function fakeDoc(opts: { sheetLoaded?: boolean; fontsApi?: boolean } = {}) {
  const listeners: Record<string, Array<() => void>> = {};
  let fontsDone: () => void = () => {};
  let fontsPromise: Promise<void> = Promise.resolve();
  const link = {
    sheet: opts.sheetLoaded ? {} : null as object | null,
    addEventListener(type: string, cb: () => void) { (listeners[type] ??= []).push(cb); },
  };
  const doc = {
    querySelectorAll: () => [link],
    body: {
      get offsetHeight() {
        // Layout with the stylesheet present starts the used faces loading.
        if (link.sheet) fontsPromise = new Promise<void>(r => { fontsDone = r; });
        return 1000;
      },
    },
    fonts: opts.fontsApi === false ? undefined : { get ready() { return fontsPromise; } },
  };
  return {
    doc: doc as unknown as FontWaitDocument,
    sheetArrives() { link.sheet = {}; listeners.load?.forEach(cb => cb()); },
    sheetFails() { listeners.error?.forEach(cb => cb()); },
    fontsArrive() { fontsDone(); },
  };
}

const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
function track(p: Promise<boolean>) {
  const s = { done: false, value: undefined as boolean | undefined };
  void p.then(v => { s.done = true; s.value = v; });
  return s;
}

describe('waitForDocumentFonts', () => {
  it('waits for the stylesheet, then for the faces it starts loading', async () => {
    const f = fakeDoc();
    const s = track(waitForDocumentFonts(f.doc, 2000));
    await tick();
    assert.equal(s.done, false, 'resolved before the stylesheet arrived');
    f.sheetArrives();
    await tick();
    assert.equal(s.done, false, 'resolved before the fonts arrived');
    f.fontsArrive();
    await tick();
    assert.deepEqual(s, { done: true, value: true });
  });

  it('gives up at the ceiling and says so', async () => {
    const f = fakeDoc({ sheetLoaded: true });
    const t0 = Date.now();
    assert.equal(await waitForDocumentFonts(f.doc, 60), false);
    assert.ok(Date.now() - t0 >= 50);
  });

  it('is not held by a stylesheet that fails (offline)', async () => {
    const f = fakeDoc();
    const s = track(waitForDocumentFonts(f.doc, 2000));
    await tick();
    f.sheetFails();
    await tick();
    assert.deepEqual(s, { done: true, value: true });
  });

  it('resolves at once without a font loading API', async () => {
    const f = fakeDoc({ sheetLoaded: true, fontsApi: false });
    assert.equal(await waitForDocumentFonts(f.doc, 2000), true);
  });
});

describe('both export paths use it', () => {
  it('exportAsPDF waits with it, not with a bare fonts.ready race', () => {
    const share = src('services/share.ts');
    assert.match(share, /waitForDocumentFonts\(doc, FONT_WAIT_MS\)/);
    assert.doesNotMatch(share, /function waitForFonts\b/);
  });

  it('capturePdf waits with it before choosing the faces to lend', () => {
    const cap = src('services/pdfCapture.web.ts');
    const wait = cap.indexOf('await waitForDocumentFonts(doc');
    const pick = cap.indexOf("const faces = Array.from(fontSet(doc)).filter(f => f.status === 'loaded')");
    assert.ok(wait > 0 && pick > wait, 'faces must be read after the wait');
  });
});
