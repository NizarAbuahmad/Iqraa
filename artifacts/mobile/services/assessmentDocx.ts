/**
 * An assessment-method sheet as an editable Word file: the task, then the
 * instrument as a table the teacher fills in (or, for the exit ticket, the key
 * as paragraphs and the reteach line).
 *
 * Takes the `docx` module as an argument so this file loads under
 * `node --test`, as `quizDocx.ts` does.
 */
import type * as Docx from 'docx';
import { CHECK_LABELS, LEVELS, methodRow, usesLevels, type AssessmentSheet } from '@workspace/assessment-methods';

import { wordLockupHeader } from './brandLockup.ts';
import { isolateForeignRuns, normalizeExponents } from './mathRender.ts';

const GREY = 'F3F4F6';
const PAGE_MARGIN = 1134;
/** A4 less 2cm margins is ~9638 twips. */
const LEVEL_COLS = [2600, 1760, 1760, 1760, 1760];
const CHECK_COLS = [5400, 2100, 2100];

export function buildAssessmentDocx(
  sheet: AssessmentSheet,
  title: string,
  meta: { subject: string; grade: string },
  isAr: boolean,
  docx: typeof Docx,
): Docx.Document {
  const {
    AlignmentType, BorderStyle, Document, Paragraph, ShadingType,
    Table, TableCell, TableLayoutType, TableRow, TextRun, WidthType,
  } = docx;
  const L = (ar: string, en: string) => isAr ? ar : en;
  const row = methodRow(sheet.methodId);
  const kind = sheet.instrument.kind;
  // Real superscripts in both languages; only Arabic needs its Latin runs isolated (English would just get invisible marks).
  const text = (s: string) => {
    const n = normalizeExponents(s ?? '');
    return isAr ? isolateForeignRuns(n) : n;
  };

  // Arabic is a complex script: Word sizes and bolds it from the *ComplexScript properties.
  const run = (s: string, opts: { bold?: boolean; size?: number; color?: string } = {}) => {
    const size = opts.size ?? 22;
    return new TextRun({
      text: s, rightToLeft: isAr, font: 'Arial',
      bold: opts.bold, boldComplexScript: opts.bold,
      size, sizeComplexScript: size, color: opts.color,
    });
  };
  // Alignment is left at the default (start): RIGHT lands left in a bidi paragraph.
  const para = (
    s: string,
    opts: { bold?: boolean; size?: number; color?: string; center?: boolean; after?: number; before?: number; indent?: number; pageBreak?: boolean } = {},
  ) => new Paragraph({
    bidirectional: isAr,
    alignment: opts.center ? AlignmentType.CENTER : undefined,
    spacing: { after: opts.after ?? 80, before: opts.before ?? 0 },
    indent: opts.indent ? { start: opts.indent } : undefined,
    pageBreakBefore: opts.pageBreak,
    children: [run(s, opts)],
  });
  const heading = (s: string, pageBreak?: boolean) => para(s, { bold: true, size: 26, before: 240, after: 100, pageBreak });

  const head = [
    para(text(title), { bold: true, size: 32, center: true, after: 60 }),
    para(`${meta.subject} • ${meta.grade}`, { size: 20, color: '6B7280', center: true, after: 200 }),
  ];

  // ── Task ──────────────────────────────────────────────────────────────────
  const answerLabel = L('الإجابة النموذجية', 'Model answer');
  const task = [
    heading(isAr ? row?.taskHeadingAr ?? sheet.task.title : row?.taskHeadingEn ?? sheet.task.title),
    para(text(sheet.task.teacherNote), { size: 20, color: '6B7280', after: 120 }),
    ...sheet.task.items.flatMap((it, i) => [
      para(`${i + 1}. ${text(it.text)}`, { before: 80, after: 40 }),
      ...(it.modelAnswer && kind !== 'answer-key'
        ? [new Paragraph({
          bidirectional: isAr,
          spacing: { after: 60 },
          indent: { start: 360 },
          children: [run(`${answerLabel}: `, { bold: true, size: 20 }), run(text(it.modelAnswer), { size: 20, color: '374151' })],
        })]
        : []),
    ]),
  ];

  // ── Instrument ────────────────────────────────────────────────────────────
  // An exit ticket is handed out: its answers start a new page, so the student's page prints without them.
  const instrumentHeading = heading(isAr ? row?.instrumentHeadingAr ?? '' : row?.instrumentHeadingEn ?? '', kind === 'answer-key');
  let instrument: (Docx.Paragraph | Docx.Table)[];
  if (kind === 'answer-key') {
    instrument = [
      instrumentHeading,
      ...sheet.task.items.map((it, i) =>
        para(`${i + 1}. ${answerLabel}: ${text(it.modelAnswer ?? '')}`, { after: 60 })),
      ...(sheet.instrument.reteach ? [para(text(sheet.instrument.reteach), { bold: true, before: 160 })] : []),
    ];
  } else {
    const levelled = usesLevels(kind);
    const cols = levelled ? LEVEL_COLS : CHECK_COLS;
    const heads = levelled ? LEVELS.map(l => isAr ? l.ar : l.en) : [...CHECK_LABELS[isAr ? 'ar' : 'en']];
    const single = { style: BorderStyle.SINGLE, size: 6, color: '9CA3AF' };
    const cell = (s: string, width: number, opts: { bold?: boolean; shaded?: boolean } = {}) => new TableCell({
      children: [para(s, { bold: opts.bold, size: 20, after: 0 })],
      width: { size: width, type: WidthType.DXA },
      margins: { top: 80, bottom: 80, left: 100, right: 100 },
      shading: opts.shaded ? { fill: GREY, type: ShadingType.CLEAR, color: 'auto' } : undefined,
    });
    const table = new Table({
      columnWidths: cols,
      width: { size: cols.reduce((a, b) => a + b, 0), type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      visuallyRightToLeft: isAr,
      borders: { top: single, bottom: single, left: single, right: single, insideHorizontal: single, insideVertical: single },
      rows: [
        new TableRow({
          tableHeader: true,
          children: [L('المعيار', 'Criterion'), ...heads].map((h, i) => cell(h, cols[i]!, { bold: true, shaded: true })),
        }),
        ...sheet.instrument.criteria.map(c => new TableRow({
          cantSplit: true,
          children: [
            cell(text(c.text), cols[0]!),
            ...heads.map((_, i) => cell(levelled ? text(c.levels?.[i] ?? '') : '', cols[i + 1]!)),
          ],
        })),
      ],
    });
    instrument = [instrumentHeading, table];
  }

  return new Document({
    sections: [{
      properties: { page: { margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN } } },
      headers: { default: wordLockupHeader(isAr, docx) },
      children: [...head, ...task, ...instrument],
    }],
  });
}
