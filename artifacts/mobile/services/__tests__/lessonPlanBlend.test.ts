/**
 * The two blends are built from the single styles plus one hand-written guided
 * phase. What can go wrong is a reused field that leans on something the blend
 * never creates: collaborative's independent phase covers «all four cards» and
 * its guided phase swaps boards; inquiry's guided phase presses on conjectures.
 * Those only exist when the style's own main activity ran. These tests pin that
 * a blend never carries such a dangling reference.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildLessonStyleBlueprint } from '@/services/ai/lessonPlanBlueprints.ts';
import type { LessonStyleContext } from '@/services/ai/lessonPlanTypes.ts';
import { LESSON_BLEND_IDS, BLEND_SEQUENCE } from '@workspace/lesson-style';
import { aiService } from '@/services/ai/generators.ts';
import type { AIRequest, LessonPlanOutput } from '@/services/ai/AIService.ts';

const KINDS = ['calc', 'science', 'recitation', 'social', 'movement', 'making'] as const;
const PHASES = ['mainActivity', 'guidedPractice', 'independentPractice', 'assessment', 'differentiation'] as const;

const ctxFor = (lang: 'ar' | 'en', kind: (typeof KINDS)[number], variant = 0): LessonStyleContext => ({
  topic: lang === 'ar' ? 'قانون الجيوب' : 'Law of Sines',
  kb: null,
  lang,
  subject: lang === 'ar' ? 'الرياضيات' : 'Mathematics',
  duration: 45,
  kind,
  variant,
});

/** What only a collaborative main activity creates / what only an inquiry main activity creates. */
const COLLAB_ONLY = { ar: /البطاقات الأربع|أربع بطاقات|لوحيهما/, en: /all four|four task cards|swap boards/i };
const INQUIRY_ONLY = { ar: /تخمين/, en: /conjecture/i };

describe('blends are built, not composed blindly', () => {
  for (const lang of ['ar', 'en'] as const) {
    for (const kind of KINDS) {
      it(`${lang}/${kind}: discover-consolidate never mentions group cards or boards`, () => {
        const bp = buildLessonStyleBlueprint('discover-consolidate', ctxFor(lang, kind));
        for (const phase of PHASES) {
          assert.doesNotMatch(bp[phase], COLLAB_ONLY[lang], `${phase} leans on group cards the blend never creates`);
        }
      });

      it(`${lang}/${kind}: teach-collaborate never mentions conjectures, and its guided phase creates what the independent phase counts on`, () => {
        const bp = buildLessonStyleBlueprint('teach-collaborate', ctxFor(lang, kind));
        for (const phase of PHASES) {
          assert.doesNotMatch(bp[phase], INQUIRY_ONLY[lang], `${phase} leans on a conjecture the blend never asks for`);
        }
        // The independent sheet covers «all four cards»; the guided phase is where they are handed out.
        assert.match(bp.independentPractice, lang === 'ar' ? /البطاقات الأربع/ : /all four/i);
        assert.match(bp.guidedPractice, lang === 'ar' ? /أربع بطاقات/ : /four \*\*different\*\* task cards/);
      });
    }
  }
});

describe('blend structure', () => {
  for (const lang of ['ar', 'en'] as const) {
    it(`${lang}: the main, independent and assessment phases come from the right single styles`, () => {
      const ctx = ctxFor(lang, 'calc');
      for (const id of LESSON_BLEND_IDS) {
        const [first, second] = BLEND_SEQUENCE[id];
        const blend = buildLessonStyleBlueprint(id, ctx);
        const a = buildLessonStyleBlueprint(first, ctx);
        const b = buildLessonStyleBlueprint(second, ctx);
        assert.equal(blend.mainActivity, a.mainActivity, `${id}: main is ${first}'s`);
        assert.equal(blend.independentPractice, b.independentPractice, `${id}: independent is ${second}'s`);
        assert.equal(blend.assessment, b.assessment, `${id}: assessment follows independent`);
        assert.equal(blend.differentiation, b.differentiation, `${id}: differentiation follows independent`);
        assert.notEqual(blend.guidedPractice, a.guidedPractice);
        assert.notEqual(blend.guidedPractice, b.guidedPractice);
        assert.deepEqual(new Set(blend.materials), new Set([...a.materials, ...b.materials]));
      }
    });

    it(`${lang}: the two blends differ from each other and from every single style`, () => {
      const ctx = ctxFor(lang, 'calc');
      const all = ['direct', 'inquiry', 'collaborative', ...LESSON_BLEND_IDS].map(s => JSON.stringify(buildLessonStyleBlueprint(s, ctx)));
      assert.equal(new Set(all).size, all.length);
    });

    it(`${lang}: a regenerate (variant 1) does not break a blend`, () => {
      for (const id of LESSON_BLEND_IDS) {
        const v0 = buildLessonStyleBlueprint(id, ctxFor(lang, 'calc', 0));
        const v1 = buildLessonStyleBlueprint(id, ctxFor(lang, 'calc', 1));
        assert.deepEqual(v1, v0, 'a blend has one wording');
      }
    });

    it(`${lang}: the phases keep the single styles' time shares`, () => {
      // The blend must not take more of the period than a single style does.
      const share = (text: string) => text.match(/\((\d+)/)?.[1];
      const ctx = ctxFor(lang, 'calc');
      const single = buildLessonStyleBlueprint('collaborative', ctx);
      for (const id of LESSON_BLEND_IDS) {
        const blend = buildLessonStyleBlueprint(id, ctx);
        assert.equal(share(blend.guidedPractice), share(single.guidedPractice));
      }
    });
  }
});

describe('a blend teaches the way a teacher speaks', () => {
  it('ar: the new guided phases are first person, with the quoted student questions kept', () => {
    const dc = buildLessonStyleBlueprint('discover-consolidate', ctxFor('ar', 'calc')).guidedPractice;
    assert.match(dc, /سأعرض تخمينات المجموعات/);
    assert.match(dc, /«ماذا نفعل أولًا؟ ولماذا هذه الخطوة صحيحة؟»/);
    const tc = buildLessonStyleBlueprint('teach-collaborate', ctxFor('ar', 'calc')).guidedPractice;
    assert.match(tc, /سأوزّع على كل مجموعة أربع بطاقات/);
    assert.match(tc, /«هل أقنعك ردّهم؟ لماذا؟»/);
  });
});

const REQ = { topic: 'قانون الجيوب', subject: 'الرياضيات', grade: 'الصف العاشر', language: 'arabic' as const, duration: 45 };

describe('a blend reaches the generator', () => {
  it('the offline lesson plan for a blend is not the plan of any single style', async () => {
    const plans = new Map<string, LessonPlanOutput>();
    for (const teachingStyle of ['direct', 'inquiry', 'collaborative', 'discover-consolidate', 'teach-collaborate'] as const) {
      plans.set(teachingStyle, await aiService.generateLessonPlan({ ...REQ, teachingStyle } as AIRequest));
    }
    const dc = plans.get('discover-consolidate')!;
    const tc = plans.get('teach-collaborate')!;
    assert.match(dc.mainActivity, /سؤال التحقيق/, 'discover-consolidate opens as inquiry');
    assert.doesNotMatch(dc.mainActivity, /أنا أفعل/);
    assert.match(tc.mainActivity, /أنا أفعل/, 'teach-collaborate opens as direct instruction');
    assert.match(tc.guidedPractice, /أربع بطاقات/);
    assert.notEqual(dc.guidedPractice, plans.get('inquiry')!.guidedPractice);
  });

  it('a grade 1 plan with a blend still builds, using the blend\'s first style', async () => {
    const plan = await aiService.generateLessonPlan({ ...REQ, grade: 'الصف الأول', teachingStyle: 'teach-collaborate' } as AIRequest);
    assert.ok(plan.mainActivity.length > 0);
  });
});
