/**
 * The reports tab's pure decisions (kept out of the screen, which cannot be loaded under `node --test`): which
 * answer owns the list, where paging lands after a resolve, and what a resolve's result says.
 */
import { QuestionBankError } from './questionBankApi.ts';
import { pageAfterEmptyReload, type ReportStatus } from './questionBankAdmin.ts';

/** The tab opens on what needs an answer. */
export const REPORTS_INITIAL_STATUS: ReportStatus = 'open';
export const REPORT_STATUSES: readonly ReportStatus[] = ['open', 'approved', 'dismissed'];

export type AdminTab = 'drafts' | 'reports';

/** The admin push opens `?tab=reports`; any other value (or none, or a repeated param) opens the drafts tab. */
export function initialAdminTab(param: string | string[] | undefined): AdminTab {
  return param === 'reports' ? 'reports' : 'drafts';
}

/** A response whose request is no longer the latest one (a quick filter tap) must not touch the screen. */
export function isStaleReportsResponse(mine: number, latest: number): boolean {
  return mine !== latest;
}

/** The reports route answered 403: the same forbidden state the drafts tab has. */
export function isForbiddenReportsError(e: unknown): boolean {
  return e instanceof QuestionBankError && e.status === 403;
}

/** After a reload: the offset to step back to when the page emptied (its last item was resolved away), else null. */
export function reportsOffsetAfterReload(offset: number, itemCount: number, total: number): number | null {
  return pageAfterEmptyReload(offset, itemCount, total);
}

export interface ResolveNotice {
  key: 'qbAdminReportResolvedApproved' | 'qbAdminReportResolvedDismissed' | 'qbAdminReportAlreadyResolved' | 'qbAdminActionFailed';
  error: boolean;
  reload: boolean;
}

/**
 * What a resolve says. `error` is null on success. Someone else closing the report first (409 `already_resolved`)
 * is neutral, not a failure; any other failure removes nothing locally and says so. Every case reloads, because the
 * failure notice tells the admin the list was read again.
 */
export function resolveReportNotice(outcome: 'approved' | 'dismissed', error: unknown | null): ResolveNotice {
  if (error === null || error === undefined) {
    return {
      key: outcome === 'approved' ? 'qbAdminReportResolvedApproved' : 'qbAdminReportResolvedDismissed',
      error: false,
      reload: true,
    };
  }
  if (error instanceof QuestionBankError && error.status === 409 && error.code === 'already_resolved') {
    return { key: 'qbAdminReportAlreadyResolved', error: false, reload: true };
  }
  return { key: 'qbAdminActionFailed', error: true, reload: true };
}
