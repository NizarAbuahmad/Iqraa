/**
 * Server errors are English sentences; this app is Arabic-first. Screens used
 * to print `e.message` straight onto an Arabic page. Every assertion below is
 * a code a user can actually trigger, and the last block is the rule that
 * matters most: nothing unknown ever falls through to the English body.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { apiErrorKey, apiErrorMessage } from '../apiErrorKey.ts';
import { SubmissionError } from '../homeworkSubmissionApi.ts';

const err = (code?: string, status?: number, message = 'English sentence from the server') =>
  Object.assign(new Error(message), { code, status });

describe('apiErrorKey', () => {
  it('maps the sign-in and sign-up refusals', () => {
    assert.equal(apiErrorKey(err('invalid_credentials', 401), 'fb'), 'errInvalidCredentials');
    assert.equal(apiErrorKey(err('email_taken', 409), 'fb'), 'errEmailTaken');
    assert.equal(apiErrorKey(err('password_policy', 400), 'fb'), 'errPasswordPolicy');
    assert.equal(apiErrorKey(err('passwords_mismatch', 400), 'fb'), 'passwordsDoNotMatch');
    assert.equal(apiErrorKey(err('invalid_code', 400), 'fb'), 'invalidVerificationCode');
    assert.equal(apiErrorKey(err('already_verified', 400), 'fb'), 'errAlreadyVerified');
    assert.equal(apiErrorKey(err('invalid_google_credential', 401), 'fb'), 'errGoogleFailed');
    assert.equal(apiErrorKey(err('role_required', 400), 'fb'), 'errGoogleRoleRequired');
    assert.equal(apiErrorKey(err('role_locked_teaching', 409), 'fb'), 'accountTypeLockedTeaching');
    assert.equal(apiErrorKey(err('role_locked_linked', 409), 'fb'), 'accountTypeLockedLinked');
    assert.equal(apiErrorKey(err('terms_required', 400), 'fb'), 'errTermsRequired');
  });

  it('says the code email could not be sent, rather than the generic resend failure', () => {
    // The server answers 503 email_unavailable when the mail provider refused the send.
    assert.equal(apiErrorKey(err('email_unavailable', 503), 'fb'), 'errEmailNotSent');
  });

  it('maps a homework due date outside the allowed window to its own message', () => {
    // Both ApiError and HomeworkError carry the server's `code`.
    assert.equal(apiErrorKey(err('due_date_out_of_range', 400), 'hwSaveFailed'), 'hwErrDueRange');
  });

  it('maps the messaging refusals', () => {
    assert.equal(apiErrorKey(err('not_connected', 403), 'fb'), 'errNotConnected');
    assert.equal(apiErrorKey(err('group_read_only', 403), 'fb'), 'messagingReadOnlyGroup');
    assert.equal(apiErrorKey(err('cannot_block_teacher', 403), 'fb'), 'errCannotBlockTeacher');
    assert.equal(apiErrorKey(err('file_too_large', 413), 'fb'), 'errFileTooLarge');
    assert.equal(apiErrorKey(err('messaging_storage_unavailable', 503), 'fb'), 'errMessagingUnavailable');
    assert.equal(apiErrorKey(err('not_found', 404), 'fb'), 'errNotFound');
  });

  it('reads a rate limit off the code or the status', () => {
    assert.equal(apiErrorKey(err('rate_limited', 429), 'fb'), 'errTooManyRequests');
    assert.equal(apiErrorKey(err(undefined, 429), 'fb'), 'errTooManyRequests');
  });

  it('says the service is busy when the server shed the request, instead of "login failed"', () => {
    assert.equal(apiErrorKey(err('hashing_busy', 503), 'fb'), 'errServerBusy');
    assert.equal(apiErrorKey(err('db_busy', 503), 'fb'), 'errServerBusy');
    // A bare 503 (an edge page, a cold API) says nothing about why, so it keeps the screen's own message.
    assert.equal(apiErrorKey(err(undefined, 503), 'fb'), 'fb');
  });

  it('says "offline" when the request never reached the server', () => {
    assert.equal(apiErrorKey(new TypeError('Failed to fetch'), 'fb'), 'errOffline');
    assert.equal(apiErrorKey(Object.assign(new Error('aborted'), { name: 'AbortError' }), 'fb'), 'errOffline');
  });

  it('falls back to the screen’s own key for anything else', () => {
    assert.equal(apiErrorKey(err('something_new', 400), 'messagingSendError'), 'messagingSendError');
    assert.equal(apiErrorKey(err(undefined, 500), 'messagingLoadError'), 'messagingLoadError');
    assert.equal(apiErrorKey(new Error('Registration failed'), 'errRegisterFailed'), 'errRegisterFailed');
    assert.equal(apiErrorKey(undefined, 'fb'), 'fb');
  });
});

describe('apiErrorMessage', () => {
  const t = (k: string) => `<${k}>`;

  it('translates, never prints the server body', () => {
    assert.equal(apiErrorMessage(err('email_taken', 409), 'errRegisterFailed', t), '<errEmailTaken>');
    assert.equal(apiErrorMessage(err('weird', 400), 'errRegisterFailed', t), '<errRegisterFailed>');
  });

  it('shows a suspension reason, which an administrator wrote for this user', () => {
    assert.equal(
      apiErrorMessage(err('account_suspended', 403, 'تم إيقاف الحساب بسبب مخالفة'), 'fb', t),
      'تم إيقاف الحساب بسبب مخالفة',
    );
  });

  it('but not the server default when no reason was written', () => {
    assert.equal(
      apiErrorMessage(err('account_suspended', 403, 'This account has been suspended.'), 'fb', t),
      '<errAccountSuspended>',
    );
  });
});

describe('homework project submission codes', () => {
  const sub = (code: string | undefined, status: number) => new SubmissionError('x', status, code);

  it('maps each refusal of the project routes to its own key', () => {
    assert.equal(apiErrorKey(sub('locked', 409), 'errGeneric'), 'errSubmissionLocked');
    assert.equal(apiErrorKey(sub('photo_limit', 409), 'errGeneric'), 'errPhotoLimit');
    assert.equal(apiErrorKey(sub('empty', 409), 'errGeneric'), 'errSubmissionEmpty');
    assert.equal(apiErrorKey(sub('storage_unavailable', 503), 'errGeneric'), 'errStorageUnavailable');
    assert.equal(apiErrorKey(sub('bad_image', 400), 'errGeneric'), 'errBadImage');
    assert.equal(apiErrorKey(sub('bad_data_url', 400), 'errGeneric'), 'errBadImage');
  });

  it('maps the tick route’s submission_required for any error class that carries it', () => {
    // familyHomework.ts answers this on PUT/DELETE .../done, which throws HomeworkError, not SubmissionError.
    assert.equal(apiErrorKey(sub('submission_required', 409), 'fb'), 'errSubmissionRequired');
    assert.equal(apiErrorKey(err('submission_required', 409), 'fb'), 'errSubmissionRequired');
  });

  it('maps the project switch being locked, off HomeworkError, without borrowing the student’s «locked»', () => {
    // PATCH /homework/:id answers 409 submission_locked once any student has a tick or a project.
    assert.equal(apiErrorKey(err('submission_locked', 409), 'fb'), 'errSubmissionSwitchLocked');
    assert.equal(apiErrorKey(sub('locked', 409), 'fb'), 'errSubmissionLocked');
    assert.equal(apiErrorKey(err('locked', 409), 'fb'), 'fb');
  });

  it('still maps the codes it shares with messaging, and a 429, as before', () => {
    assert.equal(apiErrorKey(sub('file_too_large', 413), 'fb'), 'errFileTooLarge');
    assert.equal(apiErrorKey(sub('unsupported_type', 400), 'fb'), 'errUnsupportedType');
    assert.equal(apiErrorKey(sub(undefined, 429), 'fb'), 'errTooManyRequests');
  });

  it('says «note», not «message», for a project note that is too long; messaging keeps its own copy', () => {
    assert.equal(apiErrorKey(sub('too_long', 400), 'fb'), 'errNoteTooLong');
    assert.equal(apiErrorKey(err('too_long', 400), 'fb'), 'errTooLong');
  });

  it('leaves `invalid` to the screen’s own key: no existing copy fits, and none is invented', () => {
    assert.equal(apiErrorKey(sub('invalid', 400), 'errGeneric'), 'errGeneric');
  });

  it('says a project handed in from another account is the teacher’s to sort out, for the project calls only', () => {
    assert.equal(apiErrorKey(sub('other_author', 409), 'errGeneric'), 'errSubmissionOtherAuthor');
  });

  it('keeps the generic words private to the project calls', () => {
    // Another feature’s `locked` / `empty` / `photo_limit` / `storage_unavailable` / `other_author` must not borrow this copy.
    for (const code of ['locked', 'empty', 'photo_limit', 'storage_unavailable', 'other_author']) {
      assert.equal(apiErrorKey(err(code, 409), 'fb'), 'fb', code);
    }
  });
});

describe('parent-approval codes', () => {
  it('maps each new server code to its own translation key', () => {
    const expected: Record<string, string> = {
      parent_email_required: 'errParentEmailRequired',
      parent_email_invalid: 'errParentEmailInvalid',
      parent_email_is_own: 'errParentEmailIsOwn',
      email_not_verified: 'errEmailNotVerifiedYet',
      guardian_rate_limited: 'errGuardianRateLimited',
      guardian_approval_required: 'errGuardianApprovalRequired',
    };
    for (const [code, key] of Object.entries(expected)) {
      assert.equal(apiErrorKey(err(code, 400), 'fallback'), key, code);
    }
  });
});
