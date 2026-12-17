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
const FIXTURE_EN: Record<string, string[]> = JSON.parse(readFileSync(fileURLToPath(new URL("./fixtures/figureTopicKindsEn.json", import.meta.url)), "utf8"));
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
/** Every lesson of Grades 1-10 maths with its own and its unit's titles in both languages (the English ones are what an English paper's `topic` carries). */
type Row = { g: number; ar: string; en: string; unitAr: string; unitEn: string };
const allRows = (): Row[] => {
  const out: Row[] = [];
  for (let g = 1; g <= 10; g++) {
    for (const sem of [1, 2]) {
      const d = JSON.parse(readFileSync(`${DATA}iqra_curriculum_g${g}_math_sem${sem}.json`, "utf8"));
      for (const u of d.units) for (const l of u.lessons) out.push({ g, ar: l.title_ar ?? "", en: l.title_en ?? "", unitAr: u.title_ar ?? "", unitEn: u.title_en ?? "" });
    }
  }
  return out;
};
const kindsEn = (g: number, topic: string) => figureKindsFor({ subject: "Mathematics", grade: `Grade ${g}`, topic, figures: true });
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
  it("slice 4b's six data lessons and slice 4c's two are pinned as chart; the ones no template draws are pinned as no chart", () => {
    const plain = new Map(realTitles().map(([g, t]) => [`${g}|${t.replace(TASHKEEL, "")}`, `${g}|${t}`]));
    for (const key of ["2|تفسير البيانات الممثلة بجدول الإشارات", "5|التمثيل بالخطوط", "5|التمثيل بالأعمدة المزدوجة", "6|القطاعات الدائرية", "8|الربيعيات", "9|المدرجات التكرارية"]) {
      assert.deepEqual(FIXTURE[plain.get(key) ?? "missing"], ["chart"], key);
    }
    for (const key of ["10|الأقواس والقطاعات الدائرية", "10|أشكال الانتشار", "9|الجداول التكرارية ذات الفئات", "6|الجداول التكرارية"]) {
      assert.ok(plain.has(key), `${key} is a real title`);
      assert.ok(!(FIXTURE[plain.get(key)!] ?? []).includes("chart"), key);
    }
    // slice 4c adds two more lessons: the G6 class-interval histogram and the G10 cumulative frequency curve (G9's histogram lesson is one of the six)
    for (const key of ["6|الجداول والمخططات التكرارية ذات الفئات", "10|المنحنى التكراري التراكمي"]) assert.deepEqual(FIXTURE[plain.get(key) ?? "missing"], ["chart"], key);
    // the chart lessons are exactly slice 4's nine (`figureTopicHarakat.test.ts`), these six and slice 4c's two, no others
    assert.equal(Object.values(FIXTURE).filter(k => k.includes("chart")).length, 9 + 6 + 2);
  });
  it("English titles: each real lesson title gets exactly its pinned kinds, and a chart exactly when its Arabic lesson does", () => {
    withFlag(() => {
      const rows = allRows().filter(r => r.en); // Grade 10 has no English titles
      assert.ok(rows.length > 350, `read ${rows.length} lessons with an English title`);
      const seen = new Set<string>();
      for (const r of rows) {
        const key = `${r.g}|${r.en}`;
        assert.deepEqual(kindsEn(r.g, r.en), FIXTURE_EN[key] ?? [], key);
        seen.add(key);
        assert.equal(kindsEn(r.g, r.en).includes("chart"), (FIXTURE[`${r.g}|${r.ar}`] ?? []).includes("chart"), `chart: ${key} vs ${r.ar}`);
      }
      for (const key of Object.keys(FIXTURE_EN)) assert.ok(seen.has(key), `${key} is a real English title`);
    });
  });
  it("only the six slice-4b lessons, slice 4c's two (and slice 4's nine) gain a chart: no lesson title or unit title, in either language, vowelled or plain, adds another", () => {
    withFlag(() => {
      const rows = allRows();
      const MORE = new Set(["2|تفسير البيانات الممثلة بجدول الإشارات", "5|التمثيل بالخطوط", "5|التمثيل بالأعمدة المزدوجة", "6|القطاعات الدائرية", "8|الربيعيات", "9|المدرجات التكرارية",
        "6|الجداول والمخططات التكرارية ذات الفئات", "10|المنحنى التكراري التراكمي"]);
      let more = 0;
      for (const r of rows) {
        const isMore = MORE.has(`${r.g}|${r.ar.replace(TASHKEEL, "")}`);
        if (isMore) more++;
        const expected = (FIXTURE[`${r.g}|${r.ar}`] ?? []).includes("chart");
        for (const t of [r.ar, r.ar.replace(TASHKEEL, "")]) assert.equal(kinds(r.g, t).includes("chart"), expected, `${r.g}|${t}`);
        if (r.en) assert.equal(kindsEn(r.g, r.en).includes("chart"), expected, `${r.g}|${r.en}`);
        // a unit title is not a lesson: «Data and Statistics» names no drawing
        for (const t of [r.unitAr, r.unitAr.replace(TASHKEEL, "")]) if (t) assert.ok(!kinds(r.g, t).includes("chart"), `unit ${r.g}|${t}`);
        if (r.unitEn) assert.ok(!kindsEn(r.g, r.unitEn).includes("chart"), `unit ${r.g}|${r.unitEn}`);
      }
      assert.equal(more, 8, "each of the eight lessons is found once");
    });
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
