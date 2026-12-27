/**
 * «خطة العلاج» as an editable Word file: a title block, then per weak objective its lines and one table of steps
 * with an empty «تم» cell to tick. Same conventions as `quizDocx.ts` (the `docx` module is passed in so this file loads
 * under `node --test`; ComplexScript size/bold on every run; bidirectional paragraphs, never `AlignmentType.RIGHT`).
 */
import type * as Docx from 'docx';

import type { PlanModel } from './remedialPlan.ts';
import { wordLockupHeader } from './brandLockup.ts';
import { isolateForeignRuns, normalizeExponents } from './mathRender.ts';

const GREY = 'F3F4F6';
const PAGE_MARGIN = 1134;
const COLS = [6600, 2000];

export function buildPlanDocx(model: PlanModel, isAr: boolean, docx: typeof Docx): Docx.Document {
  const {
    AlignmentType, BorderStyle, Document, Paragraph, ShadingType,
    Table, TableCell, TableLayoutType, TableRow, TextRun, WidthType,
  } = docx;
  const L = (ar: string, en: string) => (isAr ? ar : en);
  const text = (s: string) => isolateForeignRuns(normalizeExponents(s ?? ''));

  const run = (s: string, opts: { bold?: boolean; size?: number; color?: string } = {}) => {
    const size = opts.size ?? 22;
    return new TextRun({
      text: s,
      rightToLeft: isAr,
      font: 'Arial',
      bold: opts.bold,
      boldComplexScript: opts.bold,
      size,
      sizeComplexScript: size,
      color: opts.color,
    });
  };
  const para = (
    s: string,
    opts: { bold?: boolean; size?: number; color?: string; center?: boolean; after?: number; before?: number; indent?: number; keepNext?: boolean } = {},
  ) => new Paragraph({
    bidirectional: isAr,
    alignment: opts.center ? AlignmentType.CENTER : undefined,
    keepNext: opts.keepNext,
    spacing: { after: opts.after ?? 80, before: opts.before ?? 0 },
    indent: opts.indent ? { start: opts.indent } : undefined,
    children: [run(text(s), opts)],
  });

  const single = { style: BorderStyle.SINGLE, size: 6, color: '9CA3AF' };
  const cell = (s: string, width: number, opts: { bold?: boolean; shaded?: boolean } = {}) => new TableCell({
    children: [para(s, { bold: opts.bold, size: 21, after: 0 })],
    width: { size: width, type: WidthType.DXA },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    shading: opts.shaded ? { fill: GREY, type: ShadingType.CLEAR, color: 'auto' } : undefined,
  });
  const steps = [L('إعادة الشرح', 'Reteach'), L('الورقة العلاجية', 'Remedial worksheet'), L('التحقق', 'Check')];

  const head = [
    para(model.title, { bold: true, size: 32, center: true, after: 60 }),
    para(`${model.examTitle} • ${model.paperLine}`, { size: 20, color: '6B7280', center: true, after: model.leftOutLine ? 40 : 240 }),
    ...(model.leftOutLine ? [para(model.leftOutLine, { size: 20, color: '6B7280', center: true, after: 240 })] : []),
  ];

  const body = model.empty
    ? [para(model.emptyLine)]
    : model.cards.flatMap((c, i) => [
      para(`${i + 1}. ${c.title}`, { bold: true, size: 26, before: 280, after: 60, keepNext: true }),
      ...(c.lessonTitle ? [para(c.lessonTitle, { size: 20, color: '6B7280', after: 60, keepNext: true })] : []),
      para(`${c.percentLine} • ${c.gapLine}`, { bold: true, after: 60, keepNext: true }),
      ...(c.names.length
        ? [para(`${L('الطلبة', 'Students')}: ${c.names.map(n => `${n.name} (${n.percent})`).join(isAr ? '، ' : ', ')}`, { after: 60, keepNext: true })]
        : []),
      ...c.reteach.map(r => para(`• ${r}`, { indent: 240, after: 40, keepNext: true })),
      para(c.recheck, { after: 100, keepNext: true }),
      new Table({
        columnWidths: COLS,
        width: { size: COLS.reduce((a, b) => a + b, 0), type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        visuallyRightToLeft: isAr,
        borders: { top: single, bottom: single, left: single, right: single, insideHorizontal: single, insideVertical: single },
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [cell(L('الخطوة', 'Step'), COLS[0]!, { bold: true, shaded: true }), cell(L('تم', 'Done'), COLS[1]!, { bold: true, shaded: true })],
          }),
          ...steps.map(s => new TableRow({ cantSplit: true, children: [cell(s, COLS[0]!), cell('', COLS[1]!)] })),
        ],
      }),
    ]);

  return new Document({
    sections: [{
      properties: {
        page: { margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN } },
      },
      headers: { default: wordLockupHeader(isAr, docx) },
      children: [...head, ...body],
    }],
  });
}
