import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ADMIN_PAGE_SIZE, draftView, makeQuestionBankAdminApi, pageAfterEmptyReload, reportView, selectPage, toggleSelection, type AdminDraft, type AdminReport,
} from '../questionBankAdmin.ts';
import { QuestionBankError } from '../questionBankApi.ts';
import { isolateForeignRuns } from '../mathRender.ts';

type Call = { path: string; init?: RequestInit };

function harness(answer: (call: Call) => { status?: number; body?: unknown; raw?: string }) {
  const calls: Call[] = [];
  const api = makeQuestionBankAdminApi({
    apiFetch: async (path, init) => {
      const call = { path, init };
      calls.push(call);
      const { status = 200, body, raw } = answer(call);
      return new Response(raw ?? JSON.stringify(body ?? {}), { status });
    },
  });
  return { api, calls };
}

async function rejection(p: Promise<unknown>): Promise<QuestionBankError> {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof QuestionBankError, `expected QuestionBankError, got ${String(e)}`);
    return e;
  }
  assert.fail('expected a rejection');
}

const draft = (over: Partial<AdminDraft> = {}): AdminDraft => ({
  id: 'd1',
  lessonId: 'kbl-math-10-1',
  lessonLabel: { ar: 'المشتقة', en: 'The derivative', unitAr: 'الوحدة', unitEn: 'Unit' },
  subject: 'math',
  type: 'multiple_choice',
  body: { stem: 'ما مشتقة الدالة؟', options: [{ id: 'a', text: '2x' }, { id: 'b', text: 'x' }, { id: 'c', text: '2' }] },
  expectedAnswer: { optionIds: ['a'] },
  difficulty: 'standard',
  marks: 2,
  keyBasis: 'ai_unchecked',
  verification: { key: { verified: false, code: 'no_key' }, grounding: { status: 'supported' } },
  grounding: { status: 'supported', support: 0.8 },
  status: 'draft',
  model: 'm',
  createdAt: '2026-12-20T00:00:00Z',
  ...over,
});

describe('questionBankAdmin api', () => {
  it('builds the list path with encoding and omits unset filters', async () => {
    const { api, calls } = harness(() => ({ body: { items: [], total: 0, openCount: 0 } }));
    await api.list({ status: 'draft', subject: 'math', lessonId: 'kbl-math-10-1&x', limit: 50, offset: 0 });
    assert.equal(calls[0]!.path, '/moderation/question-bank/drafts?status=draft&subject=math&lessonId=kbl-math-10-1%26x&limit=50&offset=0');
    await api.list({});
    assert.equal(calls[1]!.path, `/moderation/question-bank/drafts?limit=${ADMIN_PAGE_SIZE}&offset=0`);
    await api.list({ status: 'approved', offset: 50 });
    assert.equal(calls[2]!.path, '/moderation/question-bank/drafts?status=approved&limit=50&offset=50');
  });

  it('returns items, total and openCount', async () => {
    const { api } = harness(() => ({ body: { items: [draft()], total: 7, openCount: 9 } }));
    const r = await api.list({});
    assert.equal(r.items.length, 1);
    assert.equal(r.total, 7);
    assert.equal(r.openCount, 9);
  });

  it('approve and retire POST {ids} as JSON and return the counts', async () => {
    const { api, calls } = harness((c) => ({ body: c.path.endsWith('approve') ? { requested: 2, approved: 1 } : { requested: 2, retired: 2 } }));
    assert.deepEqual(await api.approve(['a', 'b']), { requested: 2, approved: 1 });
    assert.deepEqual(await api.retire(['a', 'b']), { requested: 2, retired: 2 });
    assert.equal(calls[0]!.path, '/moderation/question-bank/approve');
    assert.equal(calls[1]!.path, '/moderation/question-bank/retire');
    for (const c of calls) {
      assert.equal(c.init?.method, 'POST');
      assert.deepEqual(JSON.parse(String(c.init?.body)), { ids: ['a', 'b'] });
      assert.equal((c.init?.headers as Record<string, string>)['Content-Type'], 'application/json');
    }
  });

  it('a 403, a 400 and a non-JSON 502 surface as QuestionBankError with status and code', async () => {
    const e403 = await rejection(harness(() => ({ status: 403, body: { error: 'Forbidden' } })).api.list({}));
    assert.equal(e403.status, 403);
    const e400 = await rejection(harness(() => ({ status: 400, body: { error: 'ids must be 1-200 question ids', code: 'invalid_ids' } })).api.approve([]));
    assert.equal(e400.status, 400);
    assert.equal(e400.code, 'invalid_ids');
    const e502 = await rejection(harness(() => ({ status: 502, raw: '<html>bad gateway</html>' })).api.retire(['a']));
    assert.equal(e502.status, 502);
    assert.equal(e502.code, undefined);
  });

  it('a 200 with no items array is an error, not an empty list', async () => {
    const e = await rejection(harness(() => ({ body: {} })).api.list({}));
    assert.equal(e.status, 200);
  });
});

describe('draftView', () => {
  it('a multiple-choice card shows its options and marks exactly the key', () => {
    const v = draftView(draft(), 'ar');
    assert.deepEqual(v.options, [
      { id: 'a', text: isolateForeignRuns('2x'), correct: true },
      { id: 'b', text: isolateForeignRuns('x'), correct: false },
      { id: 'c', text: isolateForeignRuns('2'), correct: false },
    ]);
    assert.equal(v.keyText, isolateForeignRuns('2x'));
    assert.equal(v.stem, 'ما مشتقة الدالة؟');
    assert.equal(v.lessonTitle, 'المشتقة');
    assert.equal(draftView(draft(), 'en').lessonTitle, 'The derivative');
    assert.equal(v.marks, 2);
  });

  it('keys by type', () => {
    const tf = draftView(draft({ type: 'true_false', body: { statement: 's' }, expectedAnswer: { value: false } }), 'ar');
    assert.equal(tf.keyText, 'خطأ');
    assert.equal(tf.options, null);
    assert.equal(draftView(draft({ type: 'true_false', body: { statement: 's' }, expectedAnswer: { value: true } }), 'en').keyText, 'True');
    const fb = draftView(draft({ type: 'fill_blank', body: { template: 'a __ b __' }, expectedAnswer: { blanks: [{ accept: ['2', 'two'] }, { accept: ['3'] }] } }), 'en');
    assert.equal(fb.keyText, isolateForeignRuns('2, 3'));
    const sa = draftView(draft({ type: 'short_answer', body: { prompt: 'p' }, expectedAnswer: { modelAnswer: 'جواب' } }), 'ar');
    assert.equal(sa.keyText, 'جواب');
  });

  it('a malformed body gives an empty-safe view and never throws', () => {
    const bad = draft({ body: null as never, expectedAnswer: 'x' as never, verification: 5 as never, grounding: null, lessonLabel: null });
    const v = draftView(bad, 'ar');
    assert.equal(v.stem, '');
    assert.deepEqual(v.options, []);
    assert.equal(v.keyText, null);
    assert.equal(v.lessonTitle, 'kbl-math-10-1');
    assert.equal(v.verdictKey, 'qbAdminVerdictNone');
    assert.equal(v.groundingKey, null);
    assert.doesNotThrow(() => draftView({ ...bad, type: 'true_false' }, 'en'));
    assert.doesNotThrow(() => draftView({ ...bad, type: 'fill_blank' }, 'en'));
  });

  it('only a verified key basis is «checked», and then the verdict says the verifier did it', () => {
    const v = draftView(draft({ keyBasis: 'verified', verification: { key: { verified: true, code: 'verified' } } }), 'ar');
    assert.equal(v.basisLabelKey, 'qbBadgeChecked');
    assert.equal(v.verdictKey, 'qbAdminVerdictVerified');
    assert.equal(v.checkedByVerifier, true);
  });

  it('ai_unchecked and admin_approved_ai never wear the checked label or verdict, whatever their stored verdict says', () => {
    const claims = [
      null,
      { key: { verified: true, code: 'verified' } },
      { key: { code: 'contradicted' } },
      { key: { code: 'no_key' } },
    ];
    for (const keyBasis of ['ai_unchecked', 'admin_approved_ai', 'computed', 'teacher', 'book-key'] as const) {
      for (const verification of claims) {
        const v = draftView(draft({ keyBasis, verification }), 'ar');
        assert.notEqual(v.basisLabelKey, 'qbBadgeChecked', `${keyBasis}`);
        assert.notEqual(v.verdictKey, 'qbAdminVerdictVerified', `${keyBasis}`);
        assert.equal(v.checkedByVerifier, false);
      }
    }
    assert.equal(draftView(draft({ keyBasis: 'admin_approved_ai' }), 'ar').basisLabelKey, 'qbBadgeApproved');
    assert.equal(draftView(draft({ keyBasis: 'ai_unchecked' }), 'ar').basisLabelKey, 'qbBadgeUnchecked');
  });

  it('verdict codes map to their own lines', () => {
    const k = (code: string) => draftView(draft({ verification: { key: { code } } }), 'ar').verdictKey;
    assert.equal(k('no_key'), 'qbAdminVerdictNoKey');
    assert.equal(k('verifier_unreachable'), 'qbAdminVerdictUnreachable');
    assert.equal(k('undecided'), 'qbAdminVerdictUndecided');
    assert.equal(k('key_unlinked'), 'qbAdminVerdictUnlinked');
    assert.equal(k('contradicted'), 'qbAdminVerdictNone');
    assert.equal(k('edited'), 'qbAdminVerdictNone');
  });

  it('a chemistry row says there is no verifier; a maths row does not', () => {
    assert.equal(draftView(draft({ subject: 'chem', lessonId: 'kbl-chem-10-1' }), 'ar').chemistryNoVerifier, true);
    assert.equal(draftView(draft(), 'ar').chemistryNoVerifier, false);
  });

  it('grounding: weak is flagged, null has no line', () => {
    const w = draftView(draft({ grounding: { status: 'weak', support: 0.1 } }), 'ar');
    assert.equal(w.weakGrounding, true);
    assert.equal(w.groundingKey, 'qbAdminGroundingWeak');
    const s = draftView(draft({ grounding: { status: 'supported' } }), 'ar');
    assert.equal(s.weakGrounding, false);
    assert.equal(s.groundingKey, 'qbAdminGroundingSupported');
    assert.equal(draftView(draft({ grounding: { status: 'uncheckable' } }), 'ar').groundingKey, 'qbAdminGroundingUncheckable');
    assert.equal(draftView(draft({ grounding: null }), 'ar').groundingKey, null);
  });
});

describe('pageAfterEmptyReload', () => {
  it('leaves a non-empty page and the first page alone', () => {
    assert.equal(pageAfterEmptyReload(50, 3, 53), null);
    assert.equal(pageAfterEmptyReload(0, 0, 0), null);
  });
  it('steps back to the last non-empty page boundary', () => {
    assert.equal(pageAfterEmptyReload(100, 0, 100), 50); // 100 rows: pages at 0 and 50
    assert.equal(pageAfterEmptyReload(100, 0, 60), 50);
    assert.equal(pageAfterEmptyReload(150, 0, 60), 50); // never jumps forward, lands on the last page
    assert.equal(pageAfterEmptyReload(50, 0, 0), 0); // nothing left at all
    assert.equal(pageAfterEmptyReload(50, 0, 50), 0);
  });
});

describe('foreign runs in options and keys', () => {
  it('a Latin run inside Arabic is isolated in options and in the key, like the stem', () => {
    const d = draft({
      body: { stem: 'ما الناتج؟', options: [{ id: 'a', text: 'الناتج 2x+1 هنا' }, { id: 'b', text: 'لا شيء' }] },
      expectedAnswer: { optionIds: ['a'] },
    });
    const v = draftView(d, 'ar');
    assert.match(v.options![0]!.text, /\u2066[^\u2069]*2x\+1[^\u2069]*\u2069/);
    assert.equal(v.options![1]!.text, 'لا شيء');
    assert.match(v.keyText!, /\u2066/);
    const sa = draftView(draft({ type: 'short_answer', body: { prompt: 'p' }, expectedAnswer: { modelAnswer: 'الجواب x^2 تمامًا' } }), 'ar');
    assert.match(sa.keyText!, /\u2066/);
  });
});

describe('selection helpers', () => {
  it('toggleSelection adds and removes without mutating', () => {
    const base = new Set(['a']);
    const added = toggleSelection(base, 'b');
    assert.deepEqual([...added].sort(), ['a', 'b']);
    assert.deepEqual([...base], ['a']);
    assert.deepEqual([...toggleSelection(added, 'a')], ['b']);
    assert.deepEqual([...added].sort(), ['a', 'b']);
  });

  it('selectPage adds or clears only the page, without mutating', () => {
    const base = new Set(['x']);
    const all = selectPage(base, ['a', 'b'], true);
    assert.deepEqual([...all].sort(), ['a', 'b', 'x']);
    assert.deepEqual([...base], ['x']);
    const none = selectPage(all, ['a', 'b'], false);
    assert.deepEqual([...none], ['x']);
    assert.deepEqual([...all].sort(), ['a', 'b', 'x']);
  });
});

const report = (over: Partial<AdminReport> = {}): AdminReport => ({
  id: 'r1',
  status: 'open',
  createdAt: '2026-12-20T00:00:00Z',
  reason: 'المفتاح خاطئ',
  reporterName: 'سارة أحمد',
  openCount: 2,
  questionId: 'q1',
  lessonId: 'kbl-math-10-1',
  lessonLabel: { ar: 'المشتقة', en: 'The derivative', unitAr: 'الوحدة', unitEn: 'Unit' },
  type: 'multiple_choice',
  body: draft().body,
  expectedAnswer: { optionIds: ['a'] },
  keyBasis: 'ai_unchecked',
  verification: null,
  origin: 'ai_batch',
  questionStatus: 'approved',
  ...over,
});

describe('questionBankAdmin reports api', () => {
  it('listReports builds the query string and returns items, total and openCount', async () => {
    const { api, calls } = harness(() => ({ body: { items: [{ id: 'r1' }], total: 3, openCount: 2 } }));
    const out = await api.listReports({ status: 'open' });
    assert.equal(calls[0]!.path, '/moderation/question-bank/reports?status=open&limit=50&offset=0');
    assert.deepEqual([out.items.length, out.total, out.openCount], [1, 3, 2]);
    await api.listReports({ status: 'dismissed', limit: 10, offset: 20 });
    assert.equal(calls[1]!.path, '/moderation/question-bank/reports?status=dismissed&limit=10&offset=20');
  });
  it('listReports rejects a reply with no items', async () => {
    const { api } = harness(() => ({ body: {} }));
    await rejection(api.listReports({ status: 'open' }));
  });
  it('resolveReport POSTs {outcome} to the encoded id and returns retired and closed', async () => {
    const { api, calls } = harness(() => ({ body: { report: { id: 'r 1', status: 'approved' }, retired: true, closed: 3 } }));
    assert.deepEqual(await api.resolveReport('r 1', 'approved'), { retired: true, closed: 3 });
    assert.equal(calls[0]!.path, '/moderation/question-bank/reports/r%201/resolve');
    assert.equal(calls[0]!.init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(calls[0]!.init?.body)), { outcome: 'approved' });
  });
  it('resolveReport keeps the 409 already_resolved code', async () => {
    const { api } = harness(() => ({ status: 409, body: { error: 'x', code: 'already_resolved' } }));
    const e = await rejection(api.resolveReport('r1', 'dismissed'));
    assert.equal(e.status, 409);
    assert.equal(e.code, 'already_resolved');
  });
});

describe('reportView', () => {
  it('reuses the draft card\'s stem, options and key, and carries the report fields', () => {
    const v = reportView(report(), 'ar');
    const d = draftView(draft(), 'ar');
    assert.equal(v.stem, d.stem);
    assert.deepEqual(v.options, d.options);
    assert.equal(v.keyText, d.keyText);
    assert.equal(v.lessonTitle, 'المشتقة');
    assert.equal(v.reporterName, 'سارة أحمد');
    assert.equal(v.reason, 'المفتاح خاطئ');
    assert.equal(v.openCount, 2);
    assert.equal(v.retired, false);
  });
  it('an empty or blank reason is null, so the screen shows the no-reason text', () => {
    assert.equal(reportView(report({ reason: '' }), 'ar').reason, null);
    assert.equal(reportView(report({ reason: '  ' }), 'en').reason, null);
  });
  it('warns that a chemistry key is never machine-checked, from the lesson id prefix', () => {
    assert.equal(reportView(report({ lessonId: 'kbl-chem-10-1' }), 'ar').chemistryNoVerifier, true);
    assert.equal(reportView(report({ lessonId: 'kbl-math-10-1' }), 'ar').chemistryNoVerifier, false);
    assert.equal(reportView(report({ lessonId: 'other-1' }), 'ar').chemistryNoVerifier, false);
    assert.equal(reportView(report({ lessonId: 'kbl-chem-10-1', keyBasis: 'verified' }), 'ar').chemistryNoVerifier, false);
  });
  it('isolates a Latin run in the reporter name, and tolerates a null reason', () => {
    assert.equal(reportView(report({ reporterName: 'سارة Smith' }), 'ar').reporterName, isolateForeignRuns('سارة Smith'));
    assert.equal(reportView(report({ reason: null }), 'ar').reason, null);
  });
  it('marks a retired question', () => {
    assert.equal(reportView(report({ questionStatus: 'retired' }), 'en').retired, true);
  });
  it('only a verifier-checked key wears the checked label', () => {
    assert.equal(reportView(report(), 'ar').checkedByVerifier, false);
    assert.equal(reportView(report({ keyBasis: 'verified' }), 'ar').checkedByVerifier, true);
    assert.equal(reportView(report({ keyBasis: 'admin_approved_ai' }), 'ar').basisLabelKey, 'qbBadgeApproved');
  });
  it('falls back to the lesson id with no label, and never throws on a bad body', () => {
    assert.equal(reportView(report({ lessonLabel: null }), 'en').lessonTitle, 'kbl-math-10-1');
    const v = reportView(report({ body: null as unknown as Record<string, unknown>, expectedAnswer: null as unknown as Record<string, unknown> }), 'ar');
    assert.equal(v.stem, '');
  });
});

describe('questionBankAdmin source', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'questionBankAdmin.ts'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  it('is plain: no react-native, expo, apiClient, palette, hex', () => {
    for (const [name, re] of [
      ['react-native', /react-native/], ['expo', /['"]expo[-/'"]/], ['apiClient', /apiClient/], ['palette', /\bpalette\b/], ['hex', /#[0-9a-fA-F]{3,8}\b/],
    ] as const) assert.doesNotMatch(code, re, name);
  });
  it('never uses the words that claim a check beyond the verifier', () => {
    assert.doesNotMatch(src, /computed|تم التحقق/);
  });
  it('page size is 50', () => assert.equal(ADMIN_PAGE_SIZE, 50));
});
