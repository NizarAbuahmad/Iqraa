/**
 * A ready-made sheet prints in its own language, never the app's.
 *
 * Every frozen sheet is Arabic, but both ways a sheet reaches paper — the
 * teacher's viewer and the direct print a parent or student gets — laid the
 * document out in the UI language. With the app in English that made an LTR
 * page of Arabic sentences, and the browser's bidi algorithm then did exactly
 * what it should in an LTR paragraph: «أ) تمارين تمهيدية (سهل)» came out as
 * «أ( تمارين تمهيدية )سهل(», and every full stop sat at the right-hand end. The
 * PDF copies the browser's layout, so it printed that (2026-12-09).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { allPremade, loadPremade } from '@workspace/curriculum/premade';
import { buildWorksheetHTML } from '../exportHtml.ts';
import { PREMADE_LANG, premadeDocument } from '../premadeDoc.ts';

await loadPremade();

const ARABIC = /[؀-ۿ]/;
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('a ready-made sheet is printed in its own language', () => {
  it('every frozen sheet is written in the language PREMADE_LANG names', () => {
    assert.equal(PREMADE_LANG, 'ar');
    const notArabic = allPremade().filter(s => !ARABIC.test(s.content.title) || !ARABIC.test(s.content.instructions));
    assert.deepEqual(notArabic.map(s => s.id), []);
  });

  it('heads the document with the sheet’s Arabic title, subject and grade', () => {
    const sheet = allPremade()[0];
    const doc = premadeDocument(sheet);
    assert.equal(doc.isAr, true);
    assert.equal(doc.title, sheet.titleAr);
    assert.match(doc.subject, ARABIC);
    assert.match(doc.grade, ARABIC);
  });

  it('lays the printed page out right to left', () => {
    const sheet = allPremade()[0];
    const doc = premadeDocument(sheet);
    const html = buildWorksheetHTML(sheet.content, doc.title, doc, doc.isAr);
    assert.match(html, /<html[^>]*\bdir="rtl"/);
  });

  it('the direct print takes no UI language', () => {
    const open = src('services/openResource.ts');
    assert.match(open, /export async function printPremadeSheet\(sheetId: string, fileTitle: string\)/);
    assert.match(open, /premadeDocument\(sheet\)/);
  });

  it('the teacher’s viewer reads a sheet in PREMADE_LANG, whatever the UI', () => {
    const view = src('app/workspace/view.tsx');
    assert.match(view, /premadeDocument\(sheet\)/);
    assert.match(view, /const docLang = premade \? PREMADE_LANG\b/);
  });
});
