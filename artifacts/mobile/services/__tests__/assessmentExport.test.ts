import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as docx from 'docx';
import { CHECK_LABELS, LEVELS, METHODS, methodRow, usesLevels, type AssessmentSheet } from '@workspace/assessment-methods';

import { buildOfflineAssessmentSheet } from '../ai/assessmentOffline.ts';
import { formatAssessmentText, buildAssessmentHTML } from '../assessmentExport.ts';
import { buildAssessmentDocx } from '../assessmentDocx.ts';
import { withSheetNote, withSheetReteach } from '../assessmentSheetView.ts';
import { esc } from '../htmlEscape.ts';
import { printStyleCss } from '../printStyle.ts';
import { documentXmlOf } from './docxXml.ts';

const meta = { subject: 'الرياضيات', grade: 'الصف العاشر' };
const metaEn = { subject: 'Mathematics', grade: 'Grade 10' };

const sheetFor = (methodId: string, ar: boolean): AssessmentSheet =>
  buildOfflineAssessmentSheet({
    methodId: methodId as never, subject: ar ? 'الرياضيات' : 'Mathematics', grade: ar ? 'الصف العاشر' : 'Grade 10',
    topic: ar ? 'المشتقة' : 'Derivatives', objectives: [ar ? 'أحسب مشتقة كثيرة حدود' : 'I find the derivative of a polynomial'],
    language: ar ? 'arabic' : 'english', contextSource: 'teacher',
  });

const LANGS = [true, false] as const;

describe('formatAssessmentText', () => {
  for (const row of METHODS) for (const ar of LANGS) {
    it(`${row.id} ${ar ? 'ar' : 'en'}: headings, items, answers`, () => {
      const s = sheetFor(row.id, ar);
      const t = formatAssessmentText(s, 'T', ar ? meta : metaEn, ar);
      assert.ok(t.includes(ar ? row.taskHeadingAr : row.taskHeadingEn));
      assert.ok(t.includes(ar ? row.instrumentHeadingAr : row.instrumentHeadingEn));
      for (const it of s.task.items) {
        assert.ok(t.includes(it.text));
        if (it.modelAnswer) assert.ok(t.includes(it.modelAnswer));
      }
      const names = LEVELS.map(l => (ar ? l.ar : l.en));
      if (usesLevels(row.instrument)) for (const n of names) assert.ok(t.includes(n), n);
      else if (row.instrument === 'checklist') for (const n of names) assert.ok(!t.includes(n), n);
      if (row.instrument === 'checklist') for (const c of CHECK_LABELS[ar ? 'ar' : 'en']) assert.ok(t.includes(c));
      if (s.instrument.reteach) assert.ok(t.includes(s.instrument.reteach));
      assert.ok(!/[✓✔☐✅❌]/.test(t));
    });
  }
  it('labels model answers', () => {
    const t = formatAssessmentText(sheetFor('oral', true), 'T', meta, true);
    assert.ok(t.includes('الإجابة النموذجية'));
  });
});

describe('buildAssessmentHTML', () => {
  for (const row of METHODS) for (const ar of LANGS) {
    it(`${row.id} ${ar ? 'ar' : 'en'}: document, table columns`, () => {
      const s = sheetFor(row.id, ar);
      const h = buildAssessmentHTML(s, 'T', ar ? meta : metaEn, ar);
      assert.ok(h.startsWith('<!DOCTYPE html'));
      assert.ok(h.includes(ar ? 'dir="rtl"' : 'dir="ltr"'));
      for (const it of s.task.items) assert.ok(h.includes(esc(it.text)));
      if (row.instrument === 'answer-key') {
        assert.ok(!h.includes('<table'));
        assert.ok(h.includes(esc(s.instrument.reteach!)));
        return;
      }
      const header = /<thead><tr>(.*?)<\/tr><\/thead>/s.exec(h);
      assert.ok(header, 'header row');
      const cols = (header[1]!.match(/<th[ >]/g) ?? []).length;
      assert.equal(cols, 1 + (usesLevels(row.instrument) ? 4 : 2));
      if (usesLevels(row.instrument)) for (const l of LEVELS) assert.ok(header[1]!.includes(ar ? l.ar : l.en));
    });
  }
  it('numbers its items with the quiz\'s cards, not a bare list whose numbers fall off the page edge', () => {
    for (const row of METHODS) for (const ar of LANGS) {
      const s = sheetFor(row.id, ar);
      const h = buildAssessmentHTML(s, 'T', ar ? meta : metaEn, ar);
      assert.ok(!h.includes('<ol'), row.id);
      s.task.items.forEach((item, i) => {
        const head = new RegExp(`<div class="q-card">\\s*<div class="q-head">\\s*<span class="q-num">${i + 1}</span>\\s*<span class="q-text">`).exec(h);
        assert.ok(head, `${row.id} item ${i + 1}`);
        assert.ok(h.slice(head.index + head[0].length).startsWith(`${esc(item.text)}</span>`), `${row.id} item ${i + 1}`);
      });
    }
  });
  it('only the task section may run onto a second page, and its band and note stay with the first card', () => {
    for (const row of METHODS) for (const ar of LANGS) {
      const h = buildAssessmentHTML(sheetFor(row.id, ar), 'T', ar ? meta : metaEn, ar);
      assert.equal((h.match(/<div class="section" style="break-inside:auto">/g) ?? []).length, 1, row.id);
      const task = h.slice(h.indexOf('<div class="section" style="break-inside:auto">'), h.indexOf('<div class="q-card">'));
      assert.match(task, /<div style="break-after:avoid"><div class="sec-band"/);
      assert.match(task, /<div class="doc-meta" style="break-after:avoid">/);
      // The scoring tool keeps the shared rule, and so do the cards.
      assert.equal((h.match(/<div class="section">/g) ?? []).length, 1, row.id);
      assert.match(h, /\.section \{[^}]*break-inside: avoid/);
      assert.match(h, /\.q-card \{[^}]*break-inside: avoid/);
    }
  });
  it('checklist has the two labels and empty tick cells under them', () => {
    const h = buildAssessmentHTML(sheetFor('observation', true), 'T', meta, true);
    assert.ok(h.includes('ظهر') && h.includes('لم يظهر'));
    assert.ok(/<td class="am-tick"><\/td>/.test(h));
  });
  it('escapes markup in items', () => {
    const s = sheetFor('oral', false);
    s.task.items[0] = { text: '<b>& x', modelAnswer: '<i>&' };
    const h = buildAssessmentHTML(s, 'T', metaEn, false);
    assert.ok(!h.includes('<b>& x'));
    assert.ok(h.includes('&lt;b&gt;') && h.includes('&amp;'));
  });
  it('ink style includes the ink rules', () => {
    const h = buildAssessmentHTML(sheetFor('performance', true), 'T', meta, true, 'ink');
    assert.ok(h.includes(printStyleCss('ink')));
  });
  it('labels model answers', () => {
    const h = buildAssessmentHTML(sheetFor('exit-ticket', true), 'T', meta, true);
    assert.ok(h.includes('الإجابة النموذجية'));
  });
  it('an exit ticket\'s key and reteach line start a page of their own; no other sheet breaks', () => {
    for (const row of METHODS) for (const ar of LANGS) {
      const s = sheetFor(row.id, ar);
      const h = buildAssessmentHTML(s, 'T', ar ? meta : metaEn, ar);
      const at = h.indexOf('<div class="key-page">');
      if (row.instrument !== 'answer-key') { assert.equal(at, -1, row.id); continue; }
      assert.ok(at > -1);
      const student = h.slice(h.indexOf('<body'), at);
      for (const item of s.task.items) {
        assert.ok(student.includes(esc(item.text)));
        assert.ok(!student.includes(esc(item.modelAnswer!)));
      }
      assert.ok(!student.includes(esc(s.instrument.reteach!)));
      assert.ok(h.indexOf(esc(s.instrument.reteach!)) > at);
    }
  });
  it('large print enlarges the instrument and the model answers, not the quiz\'s marks table', () => {
    const large = printStyleCss('large');
    assert.match(large, /\.am-table \{ font-size: 15px; \}/);
    assert.match(large, /\.am-answer \{ font-size: 14\.5px; \}/);
    assert.doesNotMatch(large, /\.marks-table/);
    const h = buildAssessmentHTML(sheetFor('oral', true), 'T', meta, true, 'large');
    // Same specificity as the base rules, so it has to come after them.
    assert.ok(h.lastIndexOf('.am-table {') > h.indexOf('.marks-table {'));
    assert.ok(h.lastIndexOf('.am-answer {') > h.indexOf('.am-answer {'));
  });
  it('a changed teacher note and reteach line reach every export', async () => {
    const s = withSheetReteach(withSheetNote(sheetFor('exit-ticket', true), 'ملاحظتي'), 'سطري');
    const xml = documentXmlOf(await docx.Packer.toBuffer(buildAssessmentDocx(s, 'T', meta, true, docx)));
    for (const out of [buildAssessmentHTML(s, 'T', meta, true), formatAssessmentText(s, 'T', meta, true), xml]) {
      assert.ok(out.includes('ملاحظتي') && out.includes('سطري'));
    }
  });
});

describe('buildAssessmentDocx', () => {
  for (const row of METHODS) for (const ar of LANGS) {
    it(`${row.id} ${ar ? 'ar' : 'en'}: packs, table shape`, async () => {
      const tables: any[] = [];
      const rec = {
        ...docx,
        Table: class extends docx.Table { constructor(o: any) { super(o); tables.push(o); } },
      } as unknown as typeof docx;
      const s = sheetFor(row.id, ar);
      const doc = buildAssessmentDocx(s, 'T', ar ? meta : metaEn, ar, rec);
      const buf = await docx.Packer.toBuffer(doc);
      assert.ok(buf.length > 0);
      const xml = documentXmlOf(buf);
      const x = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
      for (const it of s.task.items) assert.ok(xml.includes(x(it.text)) || xml.includes(it.text));
      // The teacher's half of an exit ticket starts a new page, at its heading; nothing else breaks.
      const breaks = xml.split('<w:pageBreakBefore/>');
      assert.equal(breaks.length - 1, row.instrument === 'answer-key' ? 1 : 0);
      if (row.instrument === 'answer-key') {
        const firstAnswer = s.task.items[0]!.modelAnswer!;
        assert.ok(!breaks[0]!.includes(x(firstAnswer)) && breaks[1]!.includes(x(firstAnswer)));
        assert.ok(breaks[1]!.includes(ar ? row.instrumentHeadingAr : row.instrumentHeadingEn));
        assert.equal(tables.length, 0);
        assert.ok(xml.includes(x(s.instrument.reteach!)) || xml.includes(s.instrument.reteach!));
      } else {
        assert.equal(tables.length, 1);
        assert.equal(tables[0].visuallyRightToLeft, ar);
        const widths: number[] = tables[0].columnWidths;
        assert.equal(widths.length, 1 + (usesLevels(row.instrument) ? 4 : 2));
        assert.ok(widths[0]! > widths[1]!);
      }
      assert.ok(methodRow(row.id));
    });
  }
  for (const ar of LANGS) {
    it(`${ar ? 'ar' : 'en'}: exponents print as superscripts, not carets`, async () => {
      const s = sheetFor('oral', ar);
      s.task.items[0] = { text: 'x^2 + x^{3}', modelAnswer: 'x^2' };
      const xml = documentXmlOf(await docx.Packer.toBuffer(buildAssessmentDocx(s, 'T', ar ? meta : metaEn, ar, docx)));
      assert.ok(!xml.includes('^'));
      assert.ok(xml.includes('x²'));
    });
  }
});
