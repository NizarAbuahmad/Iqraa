// Pins the admin review screen. The logic is read between the `qb-admin:begin` / `end` markers so a pin cannot be
// met by an unrelated line elsewhere. How it LOOKS is checked in the browser, not here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
const screenSrc = read('app', 'admin', 'question-bank.tsx');
const dashSrc = read('app', 'admin', 'dashboard.tsx');
const noComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function logic(code: string): string {
  return [...code.matchAll(/qb-admin:begin logic([\s\S]*?)qb-admin:end logic/g)].map(m => m[1]).join('\n----\n');
}

function violations(code: string): string[] {
  const bad: string[] = [];
  const b = logic(code);
  const plain = noComments(code);
  const yes = (name: string, re: RegExp, within = b) => { if (!re.test(within)) bad.push(name); };
  const no = (name: string, re: RegExp, within = plain) => { if (re.test(within)) bad.push(name); };
  yes('one marked block', /begin logic[\s\S]*end logic/, code);
  yes('role guard', /const ADMIN_ROLES = \['system_admin'\];/);
  yes('role checked from the user', /const isAdmin = !!user && ADMIN_ROLES\.includes\(user\.role\);/);
  yes('no request before the guard', /useEffect\(\(\) => \{\s*if \(!isAdmin\) return;\s*setLoading\(true\);/);
  yes('guard is a dependency', /\}, \[isAdmin, load\]\);/);
  yes('list through the service', /questionBankAdminApi\.list\(\{ status, subject, lessonId, limit: ADMIN_PAGE_SIZE, offset \}\)/);
  yes('service imported', /import \{ questionBankAdminApi \} from '@\/services\/questionBankAdmin\.default';/, code);
  yes('403 answered as forbidden', /e instanceof QuestionBankError && e\.status === 403\) setForbidden\(true\)/);
  yes('forbidden screen for a non-admin', /if \(!s\.isAdmin \|\| s\.forbidden\) \{/, code);
  yes('latch checked and taken', /if \(latch\.current \|\| selected\.size === 0\) return;\s*latch\.current = true;/);
  yes('latch released in finally', /finally \{\s*latch\.current = false;\s*setBusy\(false\);\s*\}/);
  yes('confirm before the action', /const ok = await confirm\(\{[\s\S]*?\}\);\s*if \(!ok\) return;\s*try \{\s*if \(kind === 'approve'\) \{\s*const r = await questionBankAdminApi\.approve\(ids\)/);
  yes('retire behind the same confirm', /\} else \{\s*const r = await questionBankAdminApi\.retire\(ids\)/);
  yes('retire confirm is destructive', /destructive: kind === 'retire'/);
  yes('result counts reported', /t\('qbAdminApproved', r\.approved, r\.requested\)[\s\S]*t\('qbAdminRetired', r\.retired, r\.requested\)/);
  yes('a failed call still answers', /catch \{\s*setNotice\(\{ text: t\('qbAdminActionFailed'\), error: true \}\);/);
  yes('selection cleared, then list reloaded', /setSelected\(new Set\(\)\);\s*await load\(\);/);
  yes('filter change starts with nothing picked', /const reset = \(apply: \(\) => void\) => \{ apply\(\); setOffset\(0\); setSelected\(new Set\(\)\);/);
  yes('paging clears the pick', /const goToPage = \(next: number\) => \{ setOffset\(next\); setSelected\(new Set\(\)\);/);
  yes('stale answers dropped', /const mine = \+\+seq\.current;[\s\S]*?if \(mine !== seq\.current\) return;[\s\S]*?\} catch \(e\) \{\s*if \(mine !== seq\.current\) return;/);
  yes('an emptied last page steps back', /const back = pageAfterEmptyReload\(offset, page\.items\.length, page\.total\);\s*if \(back !== null\) \{ setOffset\(back\); return; \}/);
  yes('page size from the service', /limit: ADMIN_PAGE_SIZE/);
  yes('approve only on the drafts tab', /const canApprove = s\.status === 'draft';/, code);
  yes('approve button behind canApprove', /\{canApprove \? \(/, code);
  yes('select toggle is a checkbox', /accessibilityRole="checkbox"\s+aria-checked=\{on\}/, code);
  yes('select toggle is 44 points', /select: \{ minHeight: 44, minWidth: 44,/, code);
  yes('action buttons are 44 points', /action: \{ minHeight: 44, minWidth: 44,/, code);
  yes('chips are 44 points', /chip: \{ minHeight: 44, minWidth: 44,/, code);
  yes('pager buttons are 44 points', /pagerBtn: \{ minHeight: 44, minWidth: 44,/, code);
  yes('busy disables both actions', /disabled=\{s\.busy\}\s+accessibilityRole="button"\s+aria-disabled=\{s\.busy\}[\s\S]*disabled=\{s\.busy\}\s+accessibilityRole="button"\s+aria-disabled=\{s\.busy\}/, code);
  yes('card words come from draftView', /const v = draftView\(d, uiLang\);/, code);
  yes('basis label from the view', /t\(v\.basisLabelKey\)/, code);
  yes('verdict from the view', /t\(v\.verdictKey\)/, code);
  yes('chemistry note from the view', /v\.chemistryNoVerifier \? \(/, code);
  yes('weak grounding in the warning colour', /const weakInk = readableOn\(colors\.warning, colors\.card\);[\s\S]*v\.weakGrounding \? weakInk/, code);
  yes('colours from useColors', /const colors = useColors\(\);/, code);
  yes('sizes from TYPE', /fontSize: TYPE\./, code);
  yes('weak and checked decided by the view, not by a literal basis', /v\.checkedByVerifier\s+\? readableOn\(colors\.success/, code);
  no('the checked label spelled out', /qbBadgeChecked|تم التحقق/);
  no('the key basis read in the screen', /keyBasis|keyBasisBadge|key_basis/);
  no('palette', /\bpalette\b/);
  no('hex literal', /#[0-9a-fA-F]{3,8}\b/);
  no('rgba', /rgba?\(/);
  no('ACCENT', /\bACCENT\b/);
  no('KeyboardAvoidingView', /KeyboardAvoidingView|KeyboardSafeView/);
  no('raw font size', /fontSize: \d/);
  no('apiJson', /apiJson|apiFetch/);
  return bad;
}

test('the shipped screen breaks no admin pin', () => assert.deepEqual(violations(screenSrc), []));

test('each pin catches the edit it exists for (mutated copies)', () => {
  const cases: Array<[string, string | RegExp, string]> = [
    ['role guard', "['system_admin']", "['system_admin', 'school_admin']"],
    ['role checked from the user', '!!user && ADMIN_ROLES.includes(user.role)', 'true'],
    ['no request before the guard', 'if (!isAdmin) return;\n    setLoading(true);', 'setLoading(true);'],
    ['guard is a dependency', '[isAdmin, load]', '[load]'],
    ['list through the service', 'questionBankAdminApi.list({ status, subject, lessonId, limit: ADMIN_PAGE_SIZE, offset })', 'questionBankAdminApi.list({ status, subject, lessonId, limit: 200, offset })'],
    ['service imported', "from '@/services/questionBankAdmin.default';", "from '@/services/apiClient';"],
    ['403 answered as forbidden', 'e.status === 403) setForbidden(true)', 'e.status === 500) setForbidden(true)'],
    ['forbidden screen for a non-admin', 'if (!s.isAdmin || s.forbidden) {', 'if (s.forbidden) {'],
    ['latch checked and taken', 'latch.current = true;\n    setBusy(true);\n    const ids', 'setBusy(true);\n    const ids'],
    ['latch checked and taken', 'if (latch.current || selected.size === 0) return;', 'if (selected.size === 0) return;'],
    ['latch released in finally', 'finally {\n      latch.current = false;', 'finally {\n      '],
    ['confirm before the action', 'if (!ok) return;', ''],
    ['retire confirm is destructive', "destructive: kind === 'retire'", 'destructive: false'],
    ['retire behind the same confirm', 'const r = await questionBankAdminApi.retire(ids)', 'const r = await questionBankAdminApi.retire([])'],
    ['result counts reported', "t('qbAdminApproved', r.approved, r.requested)", "t('qbAdminApproved', r.requested, r.requested)"],
    ['a failed call still answers', "catch {\n        setNotice({ text: t('qbAdminActionFailed')", 'catch {\n        setNotice({ text: t(\'qbAdminLoadFailed\')'],
    ['selection cleared, then list reloaded', 'setSelected(new Set());\n      await load();', 'await load();'],
    ['stale answers dropped', 'if (mine !== seq.current) return; // a newer', '// a newer'],
    ['stale answers dropped', 'const mine = ++seq.current;', 'const mine = seq.current;'],
    ['an emptied last page steps back', 'if (back !== null) { setOffset(back); return; }', ''],
    ['an emptied last page steps back', 'pageAfterEmptyReload(offset, page.items.length, page.total)', 'null as number | null'],
    ['filter change starts with nothing picked', 'setOffset(0); setSelected(new Set());', 'setOffset(0);'],
    ['paging clears the pick', 'setOffset(next); setSelected(new Set());', 'setOffset(next);'],
    ['approve only on the drafts tab', "s.status === 'draft'", 'true'],
    ['approve button behind canApprove', '{canApprove ? (', '{true ? ('],
    ['select toggle is a checkbox', 'aria-checked={on}\n            accessibilityLabel', 'accessibilityLabel'],
    ['select toggle is 44 points', 'select: { minHeight: 44, minWidth: 44,', 'select: { minHeight: 32, minWidth: 32,'],
    ['action buttons are 44 points', 'action: { minHeight: 44, minWidth: 44,', 'action: { minHeight: 36, minWidth: 44,'],
    ['chips are 44 points', 'chip: { minHeight: 44, minWidth: 44,', 'chip: { minHeight: 30, minWidth: 44,'],
    ['pager buttons are 44 points', 'pagerBtn: { minHeight: 44, minWidth: 44,', 'pagerBtn: { minHeight: 44,'],
    ['busy disables both actions', 'disabled={s.busy}\n              accessibilityRole="button"\n              aria-disabled={s.busy}', 'accessibilityRole="button"'],
    ['card words come from draftView', 'const v = draftView(d, uiLang);', 'const v = { ...draftView(d, uiLang), basisLabelKey: \'qbBadgeChecked\' as const };'],
    ['basis label from the view', 't(v.basisLabelKey)', "t('qbBadgeUnchecked')"],
    ['verdict from the view', 't(v.verdictKey)', "t('qbAdminVerdictNone')"],
    ['chemistry note from the view', 'v.chemistryNoVerifier ? (', 'false ? ('],
    ['weak grounding in the warning colour', 'v.weakGrounding ? weakInk', 'v.weakGrounding ? colors.destructive'],
    ['colours from useColors', 'const colors = useColors();', 'const colors = { primary: \'red\' } as never;'],
    ['sizes from TYPE', /fontSize: TYPE\.\w+/g, 'fontSize: 22'],
    ['weak and checked decided by the view, not by a literal basis', 'v.checkedByVerifier\n      ?', "d.keyBasis === 'verified'\n      ?"],
    ['the checked label spelled out', 'const canApprove', "const lbl = 'qbBadgeChecked'; const canApprove"],
    ['the key basis read in the screen', 'const canApprove', "const kb = d.keyBasis; const canApprove"],
    ['palette', 'const canApprove', 'const p = palette; const canApprove'],
    ['hex literal', 'const canApprove', "const c = '#4F46E5'; const canApprove"],
    ['rgba', 'const canApprove', "const c = 'rgba(0,0,0,0.5)'; const canApprove"],
    ['ACCENT', 'const canApprove', "const c = ACCENT; const canApprove"],
    ['KeyboardAvoidingView', 'const canApprove', "const k = KeyboardAvoidingView; const canApprove"],
    ['raw font size', 'fontSize: TYPE.title', 'fontSize: 20'],
    ['apiJson', 'const canApprove', "const j = apiJson; const canApprove"],
  ];
  for (const [name, from, to] of cases) {
    const out = screenSrc.replace(from, to);
    assert.notEqual(out, screenSrc, `mutation target missing for "${name}": ${String(from)}`);
    const broken = violations(out);
    assert.ok(broken.includes(name), `pin "${name}" did not catch ${JSON.stringify(to)}; broke: ${broken.join(', ') || 'nothing'}`);
  }
});

test('the reports tab is wired through the pure helper and reads its card from reportView', () => {
  const code = noComments(screenSrc);
  const must = (name: string, re: RegExp) => assert.match(code, re, name);
  must('tab switch offers both tabs', /t\('qbAdminTabDrafts'\)[\s\S]*t\('qbAdminTabReports'\)/);
  must('reports start on the helper default', /useState<ReportStatus>\(REPORTS_INITIAL_STATUS\)/);
  must('reports load only while the tab shows', /useAdminReports\(s\.isAdmin && tab === 'reports'\)/);
  must('reports through the service', /questionBankAdminApi\.listReports\(\{ status, limit: ADMIN_PAGE_SIZE, offset \}\)/);
  must('stale answers dropped through the helper', /const mine = \+\+seq\.current;[\s\S]*?isStaleReportsResponse\(mine, seq\.current\)\) return;/);
  must('an emptied last page steps back', /reportsOffsetAfterReload\(offset, page\.items\.length, page\.total\);\s*if \(back !== null\)/);
  must('a second tap while resolving does nothing', /if \(resolving\.current\) return;[^\n]*\n\s*resolving\.current = true;/);
  must('resolving latch released in finally', /finally \{\s*resolving\.current = false;\s*setResolvingId\(null\);/);
  must('approve is confirmed, destructively, before the call', /outcome === 'approved'\) \{\s*const ok = await confirm\(\{[\s\S]*?destructive: true,\s*\}\);\s*if \(!ok\) return;[\s\S]*?resolveReport\(id, outcome\)/);
  must('the reload after a resolve uses the latest load', /const loadRef = useRef\(load\);\s*loadRef\.current = load;/);
  must('post-resolve reload goes through the ref', /await loadRef\.current\(\)/);
  must('status chips disabled while resolving', /`rs-\$\{st\}`, r\.resolvingId !== null\)/);
  must('pager disabled while resolving', /disabled=\{r\.offset === 0 \|\| r\.resolvingId !== null\}[\s\S]*disabled=\{reportsEnd >= r\.total \|\| r\.resolvingId !== null\}/);
  must('the notice comes from the helper', /resolveReportNotice\(outcome, failure\)/);
  must('403 is the forbidden state', /if \(r\.forbidden\) return forbiddenView;/);
  must('card words come from reportView', /const v = reportView\(rep, uiLang\);/);
  must('chemistry warning shown', /noVerifier \? \(/);
  must('both actions disabled while one is in flight', /disabled=\{inFlight\}[\s\S]*disabled=\{inFlight\}/);
  must('open reports only get actions', /\{v\.open \? \(/);
  must('no-reason fallback', /v\.reason \?\? t\('qbAdminReportNoReason'\)/);
  assert.doesNotMatch(code, /تم التحقق/);
});

test('the dashboard links the screen, next to the content reports', () => {
  assert.match(dashSrc, /\['\/admin\/artifact-reports', 'document-text-outline', 'بلاغات المحتوى', 'Content reports'\],\s*\['\/admin\/question-bank', 'checkmark-done-outline', 'مراجعة بنك الأسئلة', 'Question bank review'\],/);
});

test('«ما الجديد» announces the teacher bank only, never the admin review screen', () => {
  const src = read('services', 'whatsNew.ts');
  assert.doesNotMatch(src, /\/admin\/question-bank|بنك الأسئلة — المراجعة/);
  assert.match(src, /id: 'question-bank',[\s\S]*?roles: \['teacher'\],[\s\S]*?route: '\/ai-tools\/question-bank',\s*toolId: 'question-bank',/);
});
