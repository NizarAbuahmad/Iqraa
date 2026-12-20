// The reports tab's pure decisions: which answer owns the screen, where paging lands after a resolve, and what a
// resolve's result says. The screen only wires these to state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QuestionBankError } from '../questionBankApi.ts';
import { ADMIN_PAGE_SIZE } from '../questionBankAdmin.ts';
import {
  REPORTS_INITIAL_STATUS, REPORT_STATUSES, initialAdminTab, isForbiddenReportsError, isStaleReportsResponse, reportsOffsetAfterReload, resolveReportNotice,
} from '../questionBankAdminReports.ts';

test('the tab opens on open reports, and offers the three statuses', () => {
  assert.equal(REPORTS_INITIAL_STATUS, 'open');
  assert.deepEqual([...REPORT_STATUSES], ['open', 'approved', 'dismissed']);
});

test('a response older than the latest request is ignored', () => {
  assert.equal(isStaleReportsResponse(1, 2), true);
  assert.equal(isStaleReportsResponse(2, 2), false);
});

test('an emptied later page steps back one page; a page with rows or the first page stays', () => {
  const total = ADMIN_PAGE_SIZE; // one full page left after the last item of page two went
  assert.equal(reportsOffsetAfterReload(ADMIN_PAGE_SIZE, 0, total), 0);
  assert.equal(reportsOffsetAfterReload(ADMIN_PAGE_SIZE * 2, 0, ADMIN_PAGE_SIZE * 2), ADMIN_PAGE_SIZE);
  assert.equal(reportsOffsetAfterReload(ADMIN_PAGE_SIZE, 3, total + 3), null);
  assert.equal(reportsOffsetAfterReload(0, 0, 0), null);
});

test('only a 403 is the forbidden state', () => {
  assert.equal(isForbiddenReportsError(new QuestionBankError('no', 403)), true);
  assert.equal(isForbiddenReportsError(new QuestionBankError('no', 500)), false);
  assert.equal(isForbiddenReportsError(new Error('no')), false);
});

test('a successful resolve says which way it went and reloads', () => {
  assert.deepEqual(resolveReportNotice('approved', null), { key: 'qbAdminReportResolvedApproved', error: false, reload: true });
  assert.deepEqual(resolveReportNotice('dismissed', null), { key: 'qbAdminReportResolvedDismissed', error: false, reload: true });
});

test('a 409 already_resolved is a neutral notice, not an error, and reloads', () => {
  const e = new QuestionBankError('conflict', 409, 'already_resolved');
  assert.deepEqual(resolveReportNotice('approved', e), { key: 'qbAdminReportAlreadyResolved', error: false, reload: true });
});

// The existing failure notice says the list was reloaded, so a failure reloads too; nothing is removed locally, so the
// item stays unless the server really no longer has it.
test('any other failure keeps the item and shows the failure notice', () => {
  for (const e of [
    new QuestionBankError('boom', 500),
    new QuestionBankError('conflict', 409, 'something_else'),
    new QuestionBankError('gone', 404),
    new Error('offline'),
  ]) {
    assert.deepEqual(resolveReportNotice('dismissed', e), { key: 'qbAdminActionFailed', error: true, reload: true });
  }
});

test('the screen opens on the reports tab only for ?tab=reports', () => {
  assert.equal(initialAdminTab('reports'), 'reports');
  for (const other of [undefined, '', 'drafts', 'Reports', 'x', ['reports', 'drafts']]) {
    assert.equal(initialAdminTab(other), 'drafts');
  }
});
