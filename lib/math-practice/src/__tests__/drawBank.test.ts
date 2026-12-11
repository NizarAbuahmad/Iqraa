import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { arcSpan, resolveFigure, type AnglesFigure } from '@workspace/figure';
import { drawAnglesLesson, pickDraw, type DrawPick } from '../drawBank.ts';
import { formatSupported, pickForFormat } from '../formatsBank.ts';
import type { KBLesson } from '../index.ts';

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TITLE = 'العلاقات بين الزوايا';
const kb7: KBLesson = { id: 'kbl-math-7-angle-relations', titleAr: TITLE, titleEn: 'Relationships between angles', objectives: [], keyConceptsAr: [], keyConceptsEn: [] };
const GRAPH = 'حل نظام معادلتين بيانيا'; // a Grade 10 lesson with coordinate graph items
const OTHER_G7 = 'المستقيمات المتوازيه والقاطع'; // a Grade 7 geometry lesson with neither a graph item nor a draw

/** Every draw kind, many times: the first pick of a fresh session at each seed, forced to each kind. */
const picks: DrawPick[] = [];
for (let s = 0; s < 900; s++) {
  for (const lang of ['ar', 'en'] as const) {
    const p = pickDraw(TITLE, kb7, lang, new Set(), seeded(s * 31 + 7));
    assert.ok(p, `seed ${s}`);
    picks.push(p);
  }
}
const byDraw = (d: DrawPick['draw']) => picks.filter(p => p.draw === d);
const degsOf = (f: AnglesFigure) => f.rays.map(r => r.deg);
const lastNumber = (s: string) => Number([...s.matchAll(/\d+/g)].pop()![0]);

describe('pickDraw: the three draws', () => {
  it('all three draws, many angles, both languages come up', () => {
    assert.deepEqual(new Set(picks.map(p => p.draw)), new Set(['angle', 'supplement', 'vertical']));
    for (const d of ['angle', 'supplement', 'vertical'] as const) assert.ok(byDraw(d).length > 100, d);
  });

  it('the finished figure passes the gate; the blank passes it with allowBlank, and without it only when it is a real figure', () => {
    for (const p of picks) {
      assert.deepEqual(resolveFigure(p.finished), p.finished, p.problem);
      assert.deepEqual(resolveFigure(p.blank, { allowBlank: true }), p.blank, p.problem);
      if (p.draw === 'angle') assert.equal(resolveFigure(p.blank), null, 'a one-ray blank is refused by default');
      else assert.deepEqual(resolveFigure(p.blank), p.blank, p.problem);
    }
  });

  it('the finished figure contains the blank: every blank ray is in it with the same angle and label', () => {
    for (const p of picks) {
      for (const r of p.blank.rays) {
        assert.ok(p.finished.rays.some(f => f.deg === r.deg && f.label === r.label), `${p.draw}: ray ${r.label}`);
      }
      assert.ok(p.finished.rays.length > p.blank.rays.length, p.draw);
    }
  });

  it('the numbers: the stem prints the given the figure draws, and the key is recomputed from the rays', () => {
    for (const p of picks) {
      const stem = /(\d+)°/.exec(p.problem);
      if (p.draw === 'angle') {
        const given = arcSpan(degsOf(p.finished), p.finished.arcs[0]!);
        assert.equal(Number(stem![1]), given, p.problem);
        assert.equal(lastNumber(p.answer), given, p.answer);
        assert.equal(p.finished.arcs[0]!.given, given);
        assert.equal(p.finished.rays.length, 2);
        assert.equal(p.blank.rays.length, 1);
      } else if (p.draw === 'supplement') {
        const given = arcSpan(degsOf(p.blank), p.blank.arcs[0]!);
        assert.equal(Number(stem![1]), given, p.problem);
        assert.equal(p.blank.arcs[0]!.given, given);
        const bOc = arcSpan(degsOf(p.finished), { from: 1, to: 2 });
        assert.equal(bOc, 180 - given);
        assert.equal(lastNumber(p.answer), bOc, p.answer);
        assert.equal(p.finished.arcs[1]!.given, bOc);
      } else {
        // The stem prints the given θ (a slide is the bare stem and must be answerable); the blank prints it as
        // its arc too, so nothing new is given away, and the answer is that same number.
        const given = arcSpan(degsOf(p.blank), p.blank.arcs[0]!);
        assert.equal(Number(stem![1]), given, p.problem);
        assert.equal((p.problem.match(/\d+/g) ?? []).length, 1, `the stem holds exactly one number: ${p.problem}`);
        assert.match(p.problem, /AOB/);
        assert.equal(p.blank.arcs[0]!.given, given);
        const cOd = arcSpan(degsOf(p.finished), { from: 2, to: 3 });
        assert.equal(cOd, given);
        assert.equal(lastNumber(p.answer), cOd, p.answer);
        assert.equal(p.finished.arcs[1]!.given, cOd);
        // C is on the extension of A, D on the extension of B.
        const [a, b, c, d] = degsOf(p.finished) as [number, number, number, number];
        assert.equal((c - a + 360) % 360, 180);
        assert.equal((d - b + 360) % 360, 180);
      }
    }
  });

  it('θ is a multiple of 5 in [30, 150], for every draw', () => {
    for (const p of picks) {
      const th = p.draw === 'angle' ? p.finished.arcs[0]!.given! : p.blank.arcs[0]!.given!;
      assert.ok(th % 5 === 0 && th >= 30 && th <= 150, `${p.draw} ${th}`);
    }
  });

  it('no giveaway on the paper: the blank never carries the unknown arc, nor an arc that equals the answer other than the given itself', () => {
    for (const p of [...byDraw('supplement'), ...byDraw('vertical')]) {
      const answer = lastNumber(p.answer);
      // the unknown arc is absent: no arc touches the ray(s) the student has to draw
      assert.equal(p.blank.arcs.length, 1, p.draw);
      const labels = p.blank.rays.map(r => r.label);
      assert.ok(!labels.includes('C') && !labels.includes('D'), `${p.draw}: ${labels}`);
      for (const a of p.blank.arcs) {
        assert.equal(a.unknown, undefined);
        assert.equal(a.expr, undefined);
        // a vertical key IS the printed given, and a supplement of 90° is 90°; nothing else may coincide
        if (arcSpan(degsOf(p.blank), a) === answer) assert.ok(p.draw === 'vertical' || answer === 90, `${p.draw} ${answer}`);
      }
    }
    for (const p of byDraw('angle')) assert.equal(p.blank.arcs.length, 0);
  });

  it('answer and problem hold no Arabic digit, and an English pick no Arabic script', () => {
    for (const p of picks) {
      for (const s of [p.problem, p.answer]) assert.doesNotMatch(s, /[٠-٩۰-۹]/, s);
    }
    for (const p of picks.filter(x => /^[A-Za-z]/.test(x.problem))) {
      for (const s of [p.problem, p.answer]) assert.doesNotMatch(s, /[؀-ۿ]/, s);
    }
    assert.ok(picks.some(p => /^[A-Za-z]/.test(p.problem)) && picks.some(p => /^[؀-ۿ]/.test(p.problem)));
  });

  it('never marks anything verified', () => {
    for (const p of picks.slice(0, 50)) {
      for (const k of ['verified', 'verificationSource', 'check']) assert.equal(k in p, false, k);
    }
  });
});

describe('drawAnglesLesson', () => {
  it('is the lesson «العلاقات بين الزوايا» by the same title match the bank uses', () => {
    assert.equal(drawAnglesLesson(TITLE, kb7), true);
    assert.equal(drawAnglesLesson('', kb7), true);
    assert.equal(drawAnglesLesson(TITLE, null), true);
    // the bank folds hamza / tatweel / tashkeel and punctuation before matching; so does the chip
    assert.equal(drawAnglesLesson('العلاقات  بين الزوايا:', null), true);
  });

  it('is not another lesson, not an unrelated one, and not a chemistry topic that mentions «زوايا»', () => {
    assert.equal(drawAnglesLesson(OTHER_G7, null), false);
    assert.equal(drawAnglesLesson(GRAPH, null), false);
    assert.equal(drawAnglesLesson('', null), false);
    assert.equal(drawAnglesLesson('زوايا الروابط', null), false);
    assert.equal(drawAnglesLesson('زوايا الروابط', null, 'Chemistry'), false);
    assert.equal(drawAnglesLesson(TITLE, kb7, 'Chemistry'), false);
    assert.equal(pickDraw('زوايا الروابط', null, 'ar', new Set()), null);
  });
});

describe('the ارسم chip', () => {
  it('formatSupported(graph) is true for the angles lesson, still true for a lesson with a graph item, false otherwise', () => {
    assert.equal(formatSupported('graph', TITLE, kb7), true);
    assert.equal(formatSupported('graph', GRAPH, null), true);
    assert.equal(formatSupported('graph', OTHER_G7, null), false);
    assert.equal(formatSupported('graph', 'زوايا الروابط', null, 'Chemistry'), false);
  });

  it('a lesson with a graph item still gets a GraphPick, not a DrawPick', () => {
    const p = pickForFormat('graph', GRAPH, null, 'ar', new Set()) as any;
    assert.ok(p && 'exprs' in p && !('finished' in p));
  });

  it('pickForFormat(graph) on the angles lesson is a DrawPick, adds to the session, and does not repeat inside one', () => {
    const session = new Set<string>();
    const ids = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const before = session.size;
      const p = pickForFormat('graph', TITLE, kb7, 'ar', session) as any;
      assert.ok(p && 'finished' in p, `pick ${i}`);
      assert.equal(session.size, before + 1);
      const id = [...session].filter(x => !ids.has(x));
      assert.equal(id.length, 1);
      assert.match(id[0]!, /^draw:(angle|supplement|vertical):\d+$/);
      ids.add(id[0]!);
    }
    assert.equal(ids.size, 30);
  });

  it('returns null for a lesson that supports neither', () => {
    assert.equal(pickForFormat('graph', OTHER_G7, null, 'ar', new Set()), null);
  });

  it('a pool that is spent gives null', () => {
    const session = new Set<string>();
    for (const d of ['angle', 'supplement', 'vertical']) for (let t = 30; t <= 150; t += 5) session.add(`draw:${d}:${t}`);
    assert.equal(pickDraw(TITLE, kb7, 'ar', session), null);
  });
});
