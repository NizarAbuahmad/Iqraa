import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatPlanText, buildPlanHTML } from '../planExport.ts';
import { buildPlanDocx } from '../planDocx.ts';
import type { PlanModel } from '../remedialPlan.ts';
import { documentXmlOf } from './docxXml.ts';

const model = (over: Partial<PlanModel> = {}): PlanModel => ({
  title: 'خطة العلاج', examTitle: 'اختبار <الوحدة> & الثانية', paperLine: 'أوراق محسوبة: 5', leftOutLine: '',
  cards: [{
    objectiveId: 'oA', title: 'حل معادلة <x> & y', lessonTitle: 'المعادلات', percentLine: 'نتيجة الصف: 42%',
    gapLine: '2 من 5 طلبة دون الخط',
    names: [{ name: 'أحمد', percent: '10%' }, { name: 'ليلى', percent: '40%' }],
    reteach: ['أعد شرح الهدف من البداية.', 'اختار معظمهم «٣» في: سؤال'],
    recheck: 'تحقق بعد التدريس: ثلاثة أسئلة قصيرة للمجموعة نفسها.',
    patterns: [], worksheet: null, canWarmup: false,
  }],
  emptyLine: 'لا حاجة لخطة علاج.', empty: false, ...over,
});

describe('plan exports', () => {
  it('text lists every objective with its names, reteach lines and the re-check', () => {
    const t = formatPlanText(model(), true);
    assert.match(t, /حل معادلة/);
    assert.match(t, /أحمد/);
    assert.match(t, /أعد شرح الهدف/);
    assert.match(t, /تحقق بعد التدريس/);
  });

  it('an empty plan prints only the empty line', () => {
    const t = formatPlanText(model({ cards: [], empty: true }), true);
    assert.match(t, /لا حاجة لخطة علاج/);
    assert.ok(!/أحمد/.test(t));
  });

  it('HTML escapes every interpolated field and carries a done cell per objective', () => {
    const h = buildPlanHTML(model(), true);
    assert.ok(!h.includes('<الوحدة>') && !h.includes('<x>'));
    assert.match(h, /&lt;x&gt;/);
    assert.match(h, /plan-done/);
    assert.match(h, /dir="rtl"/);
  });

  it('HTML keeps each objective block whole across pages, and works in all three print styles', () => {
    for (const style of ['colour', 'ink', 'large'] as const) {
      const h = buildPlanHTML(model(), true, style);
      assert.match(h, /break-inside:\s*avoid/);
    }
  });

  it('English HTML is left to right', () => {
    assert.match(buildPlanHTML(model(), false), /dir="ltr"/);
  });

  it('Word: one table per objective, RTL for Arabic, a done cell, and ComplexScript on Arabic runs', async () => {
    const docx = await import('docx');
    const calls: { rtl: boolean | undefined; rows: number }[] = [];
    const RealTable = docx.Table;
    const spy = { ...docx, Table: class extends RealTable { constructor(o: any) { calls.push({ rtl: o.visuallyRightToLeft, rows: o.rows.length }); super(o); } } };
    const doc = buildPlanDocx(model(), true, spy as typeof docx);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.rtl, true);
    assert.equal(calls[0]!.rows, 4);
    const body = documentXmlOf(Buffer.from(await docx.Packer.toBuffer(doc)));
    assert.match(body, /<w:szCs /);
    assert.match(body, /أحمد/);
    assert.match(body, /تم/);
    assert.ok(!/<w:jc w:val="right"\/>/.test(body));
  });

  // The builders wrap foreign runs in bidi isolates; strip those to read the escaped text.
  const noBidi = (x: string) => x.replace(/[\u2066-\u2069\u200E\u200F]/g, '');
  const nasty = '<b>&"x"';
  const nastyModel = () => {
    const m = model({ paperLine: `p ${nasty}`, leftOutLine: `l ${nasty}` });
    const c = m.cards[0]!;
    return { ...m, cards: [{ ...c, lessonTitle: `lt ${nasty}`, names: [{ name: `n ${nasty}`, percent: '10%' }], reteach: [`rt ${nasty}`], recheck: `rc ${nasty}` }] };
  };

  it('HTML escapes the lesson title, names, reteach, re-check, paper line and left-out line', () => {
    const h = noBidi(buildPlanHTML(nastyModel(), true));
    assert.ok(!h.includes('<b>&"x"'));
    for (const prefix of ['lt', 'n', 'rt', 'rc', 'p', 'l']) assert.ok(h.includes(`${prefix} &lt;b&gt;&amp;`), prefix);
  });

  it('Word escapes the same fields (the XML stays well formed and carries them as text)', async () => {
    const docx = await import('docx');
    const body = noBidi(documentXmlOf(Buffer.from(await docx.Packer.toBuffer(buildPlanDocx(nastyModel(), true, docx)))));
    assert.ok(!body.includes('<b>&"x"'));
    for (const prefix of ['lt', 'n', 'rt', 'rc', 'p', 'l']) assert.ok(body.includes(`${prefix} &lt;b&gt;&amp;`), prefix);
  });

  it('names are joined with the Arabic comma in Arabic and ", " in English, in all three exports', async () => {
    const docx = await import('docx');
    const wordBody = async (isAr: boolean) => documentXmlOf(Buffer.from(await docx.Packer.toBuffer(buildPlanDocx(model(), isAr, docx))));
    assert.match(formatPlanText(model(), true), /أحمد \(10%\)، ليلى/);
    assert.match(buildPlanHTML(model(), true), /أحمد \(10%\)، ليلى/);
    assert.match(await wordBody(true), /أحمد \(10%\)، ليلى/);
    assert.match(formatPlanText(model(), false), /أحمد \(10%\), ليلى/);
    assert.match(buildPlanHTML(model(), false), /أحمد \(10%\), ليلى/);
    assert.match(await wordBody(false), /أحمد \(10%\), ليلى/);
  });

  it('an empty plan: HTML and Word carry the empty line and no objective table or done cell', async () => {
    const empty = model({ cards: [], empty: true });
    const h = buildPlanHTML(empty, true);
    assert.match(h, /لا حاجة لخطة علاج/);
    assert.ok(!/<div class="section plan-card"/.test(h));
    assert.ok(!/<table/.test(h));
    const docx = await import('docx');
    let tables = 0;
    const RealTable = docx.Table;
    const spy = { ...docx, Table: class extends RealTable { constructor(o: any) { tables++; super(o); } } };
    const body = documentXmlOf(Buffer.from(await docx.Packer.toBuffer(buildPlanDocx(empty, true, spy as typeof docx))));
    assert.equal(tables, 0);
    assert.match(body, /لا حاجة لخطة علاج/);
  });
});
