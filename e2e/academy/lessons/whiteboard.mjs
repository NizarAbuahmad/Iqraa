import { getT } from '../../../artifacts/mobile/services/i18n.ts';

const t = getT('ar');
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };
const button = (rec, name) => rec.page.getByRole('button', { name, exact: true });

// The equation is typed the way the dialog's own placeholder shows it: an Arabic-Indic digit, the superscript two and
// the real minus sign. Latin digits and operators typed into an Arabic field are reordered by the bidi algorithm and
// land on the board as a different equation. Built from code points because the shell rewrites escapes.
const EQUATION = `ص = س${String.fromCodePoint(0xb2)} ${String.fromCodePoint(0x2212)} ${String.fromCodePoint(0x664)}`;

// Scripted pointer strokes on the page. They are real pointer input, drawn by the recorder and not by a hand.
const CX = 195;
const CY = 420;
const R = 55;
async function drawCircle(rec) {
  const m = rec.page.mouse;
  await m.move(CX + R, CY);
  await m.down();
  for (let i = 1; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2.1;
    await m.move(CX + R * Math.cos(a) + Math.sin(i) * 2, CY + R * Math.sin(a) + Math.cos(i * 1.3) * 2, { steps: 2 });
  }
  await m.up();
  await rec.wait(400);
}
async function wipe(rec) {
  const m = rec.page.mouse;
  await m.move(CX - R - 20, CY);
  await m.down();
  for (let i = 0; i <= 14; i++) await m.move(CX - R - 20 + i * 12, CY + (i % 2 ? 16 : -16), { steps: 2 });
  await m.up();
  await rec.wait(500);
}

// This lesson covers the lesson's first three steps and the save in step four. «تصدير PDF» and «مشاركة السبورة برابط»
// (the end of step four) hand the file to the device or call the server, and are not shown.
export default {
  id: 'whiteboard',
  startPath: '/ai-tools',
  scenes: [
    { caption: `في «${t('tabTools')}» افتح «${t('whiteboardTool')}»`, hold: 1800, run: async (rec) => {
      await rec.tap(t('whiteboardTool'));
      await rec.waitFor(t('boardBgGrid'), 15000);
      await rec.wait(800);
      await park(rec);
    } },
    { caption: `اكتب على الصفحة بـ«${t('penTool')}»`, hold: 1200, run: async (rec) => {
      await rec.tap(button(rec, t('penTool')));
      await park(rec);
      await drawCircle(rec);
      await park(rec);
    } },
    { caption: `امسح ما كتبت بـ«${t('boardEraser')}»`, hold: 1500, run: async (rec) => {
      await rec.tap(button(rec, t('boardEraser')));
      await wipe(rec);
      await park(rec);
    } },
    { caption: `اختر الخلفية «${t('boardBgGrid')}»`, hold: 1800, run: async (rec) => {
      await rec.tap(t('boardBgGrid'));
      await rec.wait(600);
      await park(rec);
    } },
    { caption: `اضغط «${t('boardGraphTool')}»`, hold: 1800, run: async (rec) => {
      await rec.tap(button(rec, t('boardGraphTool')));
      await rec.page.getByRole('textbox').first().waitFor({ state: 'visible', timeout: 10000 });
      await rec.wait(500);
      await park(rec);
    } },
    { caption: `اكتب المعادلة في الحقل ثم اضغط «${t('boardGraphSubmit')}»`, hold: 2400, run: async (rec) => {
      await rec.type(rec.page.getByRole('textbox').first(), EQUATION);
      await rec.wait(400);
      await park(rec);
      await rec.tap(rec.page.getByText(t('boardGraphSubmit'), { exact: true }).last());
      await rec.wait(1200);
      await park(rec);
    } },
    { caption: `اضغط «${t('boardSave')}»`, hold: 1500, run: async (rec) => {
      await rec.tap(button(rec, t('boardSave')));
      await rec.wait(800);
      await park(rec);
    } },
    { caption: `اضغط «${t('boardSaveConfirm')}» فتجد السبورة في «${t('myWorkspace')}»`, hold: 2400, run: async (rec) => {
      await rec.tap(rec.page.getByText(t('boardSaveConfirm'), { exact: true }).last());
      await rec.waitFor(t('boardSaved'), 10000);
      await park(rec);
    } },
    // Not filmed: the export hands the file to the device and the link calls the server.
    { caption: `لم يُصوَّر هنا: «${t('boardExportPdf')}» و«${t('boardShareLink')}». اقرَأ الخطوة 4 أدناه.`, hold: 3200, run: async (rec) => {
      await rec.show();
    } },
  ],
};
