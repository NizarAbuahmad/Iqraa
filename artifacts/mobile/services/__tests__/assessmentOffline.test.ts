import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS, LEVELS, validateSheet, usesLevels, type AssessmentMethodRequest } from '@workspace/assessment-methods';
import { buildOfflineAssessmentSheet } from '@/services/ai/assessmentOffline.ts';

const BASE = {
  subject: 'الرياضيات', grade: 'الصف العاشر', topic: 'قانون الجيوب',
  objectives: ['يحلّ مثلثًا باستخدام قانون الجيوب'], contextSource: 'teacher' as const,
};
const req = (methodId: AssessmentMethodRequest['methodId'], language: 'arabic' | 'english', extra: Partial<AssessmentMethodRequest> = {}): AssessmentMethodRequest =>
  ({ ...BASE, methodId, language, ...extra });

describe('offline assessment sheets', () => {
  for (const m of METHODS) for (const language of ['arabic', 'english'] as const) {
    it(`${m.id} / ${language}: passes the shared validator`, () => {
      for (const variant of [0, 1, 2]) {
        const sheet = buildOfflineAssessmentSheet(req(m.id, language), variant);
        assert.deepEqual(validateSheet(sheet), [], `variant ${variant}`);
        assert.equal(sheet.methodId, m.id);
        assert.equal(sheet.instrument.kind, m.instrument);
      }
    });
  }
  it('every method differs from every other on task and instrument text', () => {
    const sheets = METHODS.map((m) => buildOfflineAssessmentSheet(req(m.id, 'arabic')));
    assert.equal(new Set(sheets.map((s) => JSON.stringify(s.task))).size, METHODS.length);
    assert.equal(new Set(sheets.map((s) => JSON.stringify(s.instrument))).size, METHODS.length);
  });
  it('the objective text reaches the sheet', () => {
    const s = buildOfflineAssessmentSheet(req('performance', 'arabic'));
    assert.ok(JSON.stringify(s).includes('قانون الجيوب') || JSON.stringify(s).includes('يحلّ مثلثًا'));
  });
  it('two objectives are both used', () => {
    const s = buildOfflineAssessmentSheet(req('oral', 'arabic', { objectives: ['هدف أول مميز', 'هدف ثان مميز'] }));
    const text = JSON.stringify(s);
    assert.ok(text.includes('هدف أول مميز') && text.includes('هدف ثان مميز'));
  });
  it('checklist has no levels; levelled kinds carry four descriptors per criterion', () => {
    for (const m of METHODS) {
      const s = buildOfflineAssessmentSheet(req(m.id, 'arabic'));
      for (const c of s.instrument.criteria) {
        if (usesLevels(m.instrument)) assert.equal(c.levels?.length, LEVELS.length);
        else assert.equal(c.levels, undefined);
      }
    }
  });
  it('a first-grade request uses the plain wording variant (shorter items)', () => {
    const plain = buildOfflineAssessmentSheet(req('oral', 'arabic', { grade: 'الصف الأول' }));
    const normal = buildOfflineAssessmentSheet(req('oral', 'arabic'));
    assert.ok(plain.task.items[0]!.text.length < normal.task.items[0]!.text.length);
  });
  it('exit ticket: the first item always has a checkable answer, at every variant', () => {
    const cases = [
      req('exit-ticket', 'arabic'),
      req('exit-ticket', 'english'),
      req('exit-ticket', 'arabic', { grade: 'الصف الأول' }),
      req('exit-ticket', 'english', { grade: 'Grade 1' }),
    ];
    for (const r of cases) for (let variant = 0; variant <= 6; variant++) {
      const s = buildOfflineAssessmentSheet(r, variant);
      const first = s.task.items[0]!;
      assert.ok(first.modelAnswer && first.modelAnswer.trim().length > 0, `${r.language}/${r.grade} v${variant}`);
      assert.ok(!/لا إجابة واحدة|no single right answer/i.test(first.modelAnswer!), `${r.language}/${r.grade} v${variant}`);
      assert.ok(/السؤال الأول|first question/.test(s.instrument.reteach ?? ''));
    }
  });
  it('every method: the item that names the objective stays first, however many times it is regenerated', () => {
    const o = 'أستنتج أن الحركة الدائرية لجسم تتطلب تأثير قوة فيه باستمرار، نحو مركز المسار الدائري';
    for (const m of METHODS) for (const language of ['arabic', 'english'] as const) for (const grade of ['الصف العاشر', 'الصف الأول']) {
      const at = (v: number) => buildOfflineAssessmentSheet(req(m.id, language, { grade, objectives: [`${o}.`] }), v).task.items.map((i) => i.text);
      for (let v = 0; v <= 6; v++) {
        const items = at(v);
        assert.ok(items[0]!.includes(o), `${m.id}/${language}/${grade} v${v}: ${items[0]}`);
        assert.equal(items[0], at(0)[0]);
        assert.equal(new Set(items).size, items.length, `${m.id} v${v} repeats an item`);
        if (v > 0) assert.notDeepEqual(items, at(v - 1), `${m.id} v${v} is the sheet before it`);
      }
    }
  });
  it('every method: a regenerate picks other items but never puts a later step before an earlier one', () => {
    for (const m of METHODS) for (const language of ['arabic', 'english'] as const) for (const grade of ['الصف العاشر', 'الصف الأول']) {
      const at = (v: number) => buildOfflineAssessmentSheet(req(m.id, language, { grade }), v).task.items.map((i) => i.text);
      // The longest sheet of the first round holds the most items, in the order the templates are written.
      const { min, max } = m.items;
      const order = at(max - min);
      assert.equal(order.length, max);
      for (let v = 0; v <= 6; v++) {
        const places = at(v).map((text) => order.indexOf(text));
        assert.ok(!places.includes(-1), `${m.id} v${v}`);
        assert.deepEqual(places, [...places].sort((a, b) => a - b), `${m.id}/${language}/${grade} v${v}`);
      }
      // `order` came from the code under test, so pin it to a fact: a performance task ends with the review.
      if (m.id === 'performance') assert.match(order[max - 1]!, /راجع عملك|Review your work/);
    }
  });
  it('the observation\'s first item watches the objective, not whether students are ready', () => {
    assert.match(buildOfflineAssessmentSheet(req('observation', 'arabic')).task.items[0]!.text, /^ما الأخطاء المتكررة/);
    assert.match(buildOfflineAssessmentSheet(req('observation', 'english')).task.items[0]!.text, /^Which mistakes/);
  });
  it('banned wording never appears', () => {
    for (const m of METHODS) for (const language of ['arabic', 'english'] as const) {
      const text = JSON.stringify(buildOfflineAssessmentSheet(req(m.id, language)));
      for (const bad of ['طلاب', 'تم التحقق', 'منزلي', 'اً']) assert.ok(!text.includes(bad), `${m.id}/${language}: ${bad}`);
    }
  });
});

/** Every string of a sheet, one by one, so a clash inside one field is not hidden by JSON quotes. */
const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

describe('a book objective, which nearly always ends in a full stop', () => {
  // Printed in the books as they stand: a first-person verb, a masdar, English, and two with other endings.
  const REAL = [
    'أستنتج أن الحركة الدائرية لجسم تتطلب تأثير قوة فيه باستمرار، نحو مركز المسار الدائري.',
    'حفظ الآيات الكريمة غيبًا.',
    'I can write a blog post.',
    'Reciting a simple rhyme; talking about furniture and rooms using simple language.',
  ];
  const CLASH = /\.\.|\.؟|\.،|؟؟|\.\?|\?\?|\.;| {2}/;
  const cases = [...REAL.map((o) => [o]), [REAL[0]!, REAL[1]!], [REAL[2]!, REAL[3]!], ['ما القوة؟ '], ['يقارن  بين كسرين…']];

  for (const m of METHODS) for (const language of ['arabic', 'english'] as const) {
    it(`${m.id} / ${language}: no doubled punctuation, at every variant and wording level`, () => {
      for (const objectives of cases) for (const grade of ['الصف العاشر', 'الصف الأول']) for (const variant of [0, 1, 2, 3]) {
        const sheet = buildOfflineAssessmentSheet(req(m.id, language, { objectives, grade }), variant);
        for (const text of strings(sheet)) assert.doesNotMatch(text, CLASH, `v${variant}: ${text}`);
      }
    });
    it(`${m.id} / ${language}: a sentence names the objective only last, after its label`, () => {
      const o = 'حفظ الآيات الكريمة غيبًا';
      for (const grade of ['الصف العاشر', 'الصف الأول']) for (const variant of [0, 1, 2, 3]) {
        const s = buildOfflineAssessmentSheet(req(m.id, language, { objectives: [`${o}.`], grade }), variant);
        assert.ok(s.task.title.endsWith(o));
        const body = [...s.task.items.map((i) => i.text), s.instrument.reteach ?? ''].filter((t) => t.includes(o));
        for (const t of body) assert.ok(t.endsWith(`${language === 'arabic' ? 'الهدف' : 'Objective'}: ${o}.`), t);
      }
    });
  }
  it('an objective that is only punctuation is kept rather than printed as nothing', () => {
    assert.ok(buildOfflineAssessmentSheet(req('oral', 'arabic', { objectives: ['؟'] })).task.title.endsWith('؟'));
  });
});

describe('level descriptors', () => {
  const cells = (language: 'arabic' | 'english', id: AssessmentMethodRequest['methodId']) =>
    [0, 1, 2, 3].flatMap((v) => buildOfflineAssessmentSheet(req(id, language), v).instrument.criteria);

  it('no cell repeats its own criterion', () => {
    for (const m of METHODS) for (const language of ['arabic', 'english'] as const) {
      for (const c of cells(language, m.id)) for (const l of c.levels ?? []) assert.ok(!l.includes(c.text), l);
    }
  });
  it('the self and peer card speaks as the student; the teacher\'s scales do not', () => {
    const first = { arabic: /^(أ|لم أ)/, english: /^I / };
    for (const language of ['arabic', 'english'] as const) {
      for (const c of cells(language, 'self-peer')) for (const l of c.levels!) assert.match(l, first[language]);
      for (const id of ['oral', 'performance'] as const) {
        for (const c of cells(language, id)) for (const l of c.levels!) assert.doesNotMatch(l, first[language]);
      }
    }
  });
  it('the self and peer card never answers a criterion with "alone" or "help", and states it in the present', () => {
    // «أطلب المساعدة عند الحاجة» beside «وحدي» or «أحتاج إلى مساعدة» contradicts itself; a frequency fits every row.
    for (const c of [...cells('arabic', 'self-peer'), ...cells('english', 'self-peer')]) {
      for (const l of c.levels!) assert.doesNotMatch(l, /وحدي|بنفسي|مساعدة|alone|own|help/i, `${c.text}: ${l}`);
      assert.match(c.text, /^(أ|I )/);
      assert.doesNotMatch(c.text, /^(أنجزت|I (understood|finished|asked|listened|checked))/);
    }
    const [arabic] = cells('arabic', 'self-peer');
    assert.deepEqual(arabic!.levels, ['أفعل ذلك دائمًا', 'أفعله غالبًا', 'أفعله أحيانًا', 'لم أبدأ بعد']);
  });
  it('the teacher\'s Arabic descriptors agree with masculine and feminine criteria alike', () => {
    // «دقة المحتوى» is feminine and «وضوح العبارة» masculine, so no cell may take its verb from the criterion.
    for (const id of ['oral', 'performance'] as const) {
      for (const c of cells('arabic', id)) for (const l of c.levels!) assert.match(l, /^(بشكل |لم يظهر ذلك )/, l);
    }
  });
  it('a model answer asks for an example only where the question does', () => {
    for (const m of METHODS) for (const language of ['arabic', 'english'] as const) {
      for (const grade of ['الصف العاشر', 'الصف الأول']) for (let v = 0; v <= 7; v++) {
        for (const i of buildOfflineAssessmentSheet(req(m.id, language, { grade }), v).task.items) {
          if (/مثال|example/i.test(i.modelAnswer ?? '')) assert.match(i.text, /مثال|example/i, i.modelAnswer);
        }
      }
    }
  });
  it('«الطالب/ة» is never followed by a masculine-only word', () => {
    for (const m of METHODS) for (const v of [0, 1, 2, 3]) {
      for (const text of strings(buildOfflineAssessmentSheet(req(m.id, 'arabic'), v))) {
        assert.doesNotMatch(text, /الطالب\/ة.*(بنفسه|يسأل)/);
      }
    }
  });
});
