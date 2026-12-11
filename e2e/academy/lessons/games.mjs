import { seedRandom } from '../seed.mjs';
import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { resolveLessonPrepContext, toolParamsFor } from '../../../artifacts/mobile/services/lessonPrep.ts';

const t = getT('ar');
// A lesson with no book figures: the challenge opens a slide for each figure, and those images do not load from the
// recorder's sandbox (a blank white box).
const LESSON = 'kbl-math-s1-nccd-u1_l3';
const ctx = resolveLessonPrepContext(LESSON, 'ar');
const q = new URLSearchParams(toolParamsFor({ topic: ctx.topic, lessonId: LESSON }, 'ar'));
// Park the pointer and drop focus, so no step image shows a hover tint or the browser's focus ring.
const park = async (rec) => { await rec.page.mouse.move(2, 2); await rec.page.evaluate(() => document.activeElement?.blur()); };
const TEAMS = 3;
const QUESTIONS = 5;
// The challenge draws its questions at random; seeded, the same ones come up on every recording.
const FIRST_TEAM = 'النسور';

// This lesson covers the lesson's first two steps, which run on the device alone. The third (playing live on students'
// devices) opens a room on the server and needs a live API, which the recorder does not have.
export default {
  id: 'games',
  initScript: seedRandom(11),
  startPath: `/ai-tools/game?${q}`,
  scenes: [
    { caption: `اختر «${t('gameTeamCount')}» الذي يناسب صفك`, hold: 1200, run: async (rec) => {
      // Bring both chip rows up from the bottom edge, so each is fully on screen when it is tapped.
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 430);
      await rec.wait(700);
      await park(rec);
      // The how-it-works card numbers its steps 1 to 4, so the team chip is the second "3" on the page (the first is that card's number).
      await rec.tap(rec.page.getByText(String(TEAMS), { exact: true }).nth(1));
      await park(rec);
    } },
    { caption: `حدّد «${t('gameQuestionCount')}» في التحدي`, hold: 1200, run: async (rec) => {
      await rec.tap(rec.page.getByText(String(QUESTIONS), { exact: true }).last());
      await park(rec);
    } },
    { caption: `اضغط «${t('gameBuild')}»`, hold: 1500, run: async (rec) => {
      await rec.tap(t('gameBuild'));
      await rec.waitFor(t('gameStart'), 30000);
      await park(rec);
    } },
    { caption: `اضغط «${t('gameStart')}» ليظهر التحدي على شاشة الصف`, hold: 2200, run: async (rec) => {
      await rec.tap(t('gameStart'));
      await rec.waitFor(t('nextSlide'), 15000);
      await park(rec);
    } },
    { caption: `اضغط «${t('nextSlide')}» لتنتقل من شريحة العنوان`, hold: 1500, run: async (rec) => {
      await rec.tap(t('nextSlide'));
      await rec.wait(600);
      await park(rec);
    } },
    { caption: `اضغط «${t('nextSlide')}» ثانيةً حتى يظهر السؤال، وترفع الفرق أيديها للإجابة`, hold: 2600, run: async (rec) => {
      // After the title comes the outcomes slide, then the first question.
      await rec.tap(t('nextSlide'));
      await rec.waitFor(t('allStudentsAnswer'), 10000);
      await rec.wait(500);
      await park(rec);
    } },
    { caption: `اضغط «${t('revealAnswer')}» لتعرض الإجابة الصحيحة`, hold: 2200, run: async (rec) => {
      // Lift the slide a little, so the button is clear of the bottom bar when it is pressed.
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 170);
      await rec.wait(600);
      await park(rec);
      await rec.tap(t('revealAnswer'));
      await park(rec);
    } },
    { caption: `اضغط الفريق الذي أصاب، فتُحتسب نقاطه على الشاشة`, hold: 2600, run: async (rec) => {
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 900);
      await rec.wait(900);
      await park(rec);
      await rec.tap(rec.page.getByText(FIRST_TEAM, { exact: true }).last());
      await park(rec);
    } },
    // Not filmed: playing on students' devices opens a room on the server, which the recorder has no API for.
    { caption: `لم يُصوَّر هنا: اللعب على الأجهزة بـ«${t('liveCode')}». اقرَأ الخطوة 3 أدناه.`, hold: 3200, run: async (rec) => {
      await rec.show();
    } },
  ],
};
