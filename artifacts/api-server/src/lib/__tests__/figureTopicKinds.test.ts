/**
 * The full title -> drawing kinds map of every real Grade 1-10 maths lesson, pinned. `figureTopicHarakat.test.ts` proves the
 * titles it lists match; this proves nothing ELSE matches (a regex widened by accident, or a fold that lets an off-topic
 * title in, fails here). The fixture (`fixtures/figureTopicKinds.json`) is the whole map, read title by title: a title that is not in it gets none.
 * A vowelled title and its plain spelling get exactly the same kinds.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { figureKindsFor } from "../figurePrompt.ts";

const DATA = fileURLToPath(new URL("../../../../../lib/curriculum/src/data/", import.meta.url));
const FIXTURE: Record<string, string[]> = JSON.parse(readFileSync(fileURLToPath(new URL("./fixtures/figureTopicKinds.json", import.meta.url)), "utf8"));
const GRADE_NAME = ["", "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];
const TASHKEEL = /[ً-ٰٟـ]/g;

const withFlag = <T>(fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  process.env["QUESTION_FIGURES_LIVE"] = "true";
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};

const realTitles = (): [number, string][] => {
  const out: [number, string][] = [];
  for (let g = 1; g <= 10; g++) {
    const seen = new Set<string>();
    for (const sem of [1, 2]) {
      const d = JSON.parse(readFileSync(`${DATA}iqra_curriculum_g${g}_math_sem${sem}.json`, "utf8"));
      for (const u of d.units) for (const l of u.lessons) if (l.title_ar && !seen.has(l.title_ar)) { seen.add(l.title_ar); out.push([g, l.title_ar]); }
    }
  }
  return out;
};
const kinds = (g: number, topic: string) => figureKindsFor({ subject: "الرياضيات", grade: `الصف ${GRADE_NAME[g]}`, topic, figures: true });

describe("every real maths lesson title: its drawing kinds are pinned", () => {
  it("the fixture lists only titles that exist", () => {
    const real = new Set(realTitles().map(([g, t]) => `${g}|${t}`));
    for (const key of Object.keys(FIXTURE)) assert.ok(real.has(key), key);
  });
  it("each real title gets exactly its fixture kinds (none when absent), vowelled as written", () => {
    withFlag(() => {
      const titles = realTitles();
      assert.ok(titles.length > 400, `read ${titles.length} titles`);
      for (const [g, t] of titles) assert.deepEqual(kinds(g, t), FIXTURE[`${g}|${t}`] ?? [], `${g}|${t}`);
    });
  });
  it("slice 4b: the six data lessons are pinned as chart; the ones no template draws are pinned as no chart", () => {
    const plain = new Map(realTitles().map(([g, t]) => [`${g}|${t.replace(TASHKEEL, "")}`, `${g}|${t}`]));
    for (const key of ["2|تفسير البيانات الممثلة بجدول الإشارات", "5|التمثيل بالخطوط", "5|التمثيل بالأعمدة المزدوجة", "6|القطاعات الدائرية", "8|الربيعيات", "9|المدرجات التكرارية"]) {
      assert.deepEqual(FIXTURE[plain.get(key) ?? "missing"], ["chart"], key);
    }
    for (const key of ["10|المنحنى التكراري التراكمي", "10|الأقواس والقطاعات الدائرية", "10|أشكال الانتشار", "9|الجداول التكرارية ذات الفئات", "6|الجداول والمخططات التكرارية ذات الفئات", "6|الجداول التكرارية"]) {
      assert.ok(plain.has(key), `${key} is a real title`);
      assert.ok(!(FIXTURE[plain.get(key)!] ?? []).includes("chart"), key);
    }
    // the chart lessons are exactly slice 4's nine (`figureTopicHarakat.test.ts`) and these six, no others
    assert.equal(Object.values(FIXTURE).filter(k => k.includes("chart")).length, 9 + 6);
  });
  it("its plain spelling (harakat stripped) gets the same kinds as the vowelled title", () => {
    withFlag(() => {
      for (const [g, t] of realTitles()) assert.deepEqual(kinds(g, t.replace(TASHKEEL, "")), kinds(g, t), `${g}|${t}`);
    });
  });
  it("off-topic lessons the shape and counters words used to catch are not drawn", () => {
    withFlag(() => {
      const none = (g: number, t: string) => assert.ok(!kinds(g, t).includes("shape") && !kinds(g, t).includes("counters"), `${g}|${t}: ${kinds(g, t)}`);
      none(5, "مُرَبَّعُ العَدَدِ وَالجَذْرُ التَّرْبيعِيُّ");
      none(5, "مربع العدد والجذر التربيعي");
      none(6, "حَجْمُ المَنْشورِ الرُّباعِيِّ وَمِساحَةُ سَطْحِهِ");
      none(6, "حجم المنشور الرباعي ومساحة سطحه");
      none(2, "تَقْديرُ ناتِجِ الْجَمْعِ");
      none(2, "الْجَمْعُ مَعَ إِعادَةِ التَّجْميعِ (1)");
      none(2, "الطَّرْحُ مَعَ وُجودِ أَصْفارٍ");
      none(2, "الْعَدُّ بِالْواحِداتِ وَالْعَشَراتِ وَالْمِئاتِ");
      // a real shape lesson and a small-number counters lesson still match
      assert.deepEqual(kinds(3, "مِساحَةُ المُسْتَطيلِ"), ["shape"]);
      assert.deepEqual(kinds(1, "الْجَمْعُ الذِّهْنِيُّ"), ["counters"]);
    });
  });
});
