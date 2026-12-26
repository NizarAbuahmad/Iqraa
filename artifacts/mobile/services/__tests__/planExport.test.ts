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
    worksheet: null, canWarmup: false,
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
});
