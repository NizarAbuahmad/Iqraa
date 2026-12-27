/**
 * Which translation a user sees for an error the API answered.
 *
 * The server's `error` strings are English, and this app is Arabic-first.
 * Screens used to print `e.message` as it came — «Invalid email or password»
 * on the Arabic sign-in page, «You are not connected to this person» in the
 * Arabic inbox. Branch on `code` (and on a 429, or a request that never
 * reached the server), fall back to the screen's own key, and never show the
 * body. `takeErrorKey` and `claimErrorKey` do the same for their own screens.
 *
 * Imports nothing, so it runs under the bare `node --test` runner. Keys are
 * plain strings here; the call sites pass them to `t()`, whose type checks
 * that each one exists in both languages.
 */
const BY_CODE = {
  // Sign-in and sign-up.
  missing_fields: 'errMissingFields',
  invalid_email: 'errInvalidEmail',
  invalid_credentials: 'errInvalidCredentials',
  email_taken: 'errEmailTaken',
  password_policy: 'errPasswordPolicy',
  passwords_mismatch: 'passwordsDoNotMatch',
  invalid_code: 'invalidVerificationCode',
  email_unavailable: 'errEmailNotSent',
  already_verified: 'errAlreadyVerified',
  same_email: 'errSameEmail',
  invalid_google_credential: 'errGoogleFailed',
  student_accounts_disabled: 'errStudentAccountsDisabled',
  // Google sign-in for an address with no account yet, sent with no role.
  role_required: 'errGoogleRoleRequired',
  terms_required: 'errTermsRequired',
  age_confirmation_required: 'errAgeConfirmRequired',
  // Parent approval for email students.
  parent_email_required: 'errParentEmailRequired',
  parent_email_invalid: 'errParentEmailInvalid',
  parent_email_is_own: 'errParentEmailIsOwn',
  email_not_verified: 'errEmailNotVerifiedYet',
  guardian_rate_limited: 'errGuardianRateLimited',
  guardian_approval_required: 'errGuardianApprovalRequired',
  role_locked_teaching: 'accountTypeLockedTeaching',
  role_locked_linked: 'accountTypeLockedLinked',
  password_incorrect: 'errPasswordIncorrect',
  email_mismatch: 'errEmailMismatch',
  account_suspended: 'errAccountSuspended',
  // Code-only accounts (no email): signing in with the personal login code,
  // adding an email afterwards, and proving identity to delete.
  invalid_login_code: 'errInvalidLoginCode',
  login_code_incorrect: 'errLoginCodeIncorrect',
  email_already_set: 'errEmailAlreadySet',
  // Messaging.
  not_connected: 'errNotConnected',
  blocked: 'errBlocked',
  same_side: 'errSameSide',
  group_read_only: 'messagingReadOnlyGroup',
  cannot_block_teacher: 'errCannotBlockTeacher',
  teacher_only: 'errTeacherOnly',
  owner_only: 'errGroupOwnerOnly',
  cannot_remove_owner: 'errCannotRemoveOwner',
  group_too_large: 'errGroupTooLarge',
  too_long: 'errTooLong',
  file_too_large: 'errFileTooLarge',
  unsupported_type: 'errUnsupportedType',
  messaging_storage_unavailable: 'errMessagingUnavailable',
  not_found: 'errNotFound',
  // Homework: a due date outside the last 30 days / next year (POST and PATCH /homework).
  due_date_out_of_range: 'hwErrDueRange',
  // A homework that is handed in as a project: ticking it done (PUT/DELETE /student/homework/:id/done) is refused.
  // Raised by HomeworkError, not SubmissionError, so it is global.
  submission_required: 'errSubmissionRequired',
  // PUT/DELETE /parent/homework/:id/done: the child has a student account in that class, so they tick their own.
  student_tracks: 'errStudentTracksOwn',
  // PATCH /homework/:id: the project switch cannot change once any student has a tick or project work. Raised by
  // HomeworkError, so global; not the student's scoped `locked` («the due day has passed»).
  submission_locked: 'errSubmissionSwitchLocked',
  // A photo that is not a usable image or data URL. Global on purpose: the project's photo upload sends both, and
  // so do chat attachments (messaging.ts), the avatar (auth.ts), lesson media, and the exam and mark-sheet scans
  // (attempts.ts, scanRequest.ts). The copy («تعذّرت قراءة هذه الصورة») fits all of them.
  bad_image: 'errBadImage',
  bad_data_url: 'errBadImage',
  // Anywhere.
  rate_limited: 'errTooManyRequests',
  // The API shed the request: its hashing queue or database pool was full
  // (api-server lib/passwordHash.ts, lib/dbBusy.ts). Retry-After says 2-3 s.
  hashing_busy: 'errServerBusy',
  db_busy: 'errServerBusy',
} as const;

/**
 * Codes that are ordinary words, so they are read only off the error class that owns them: another feature's
 * `locked` or `empty` must not borrow this copy. Keyed by `err.name`, which `SubmissionError` sets
 * (`homeworkSubmissionApi.ts`; this file imports nothing, so it cannot test `instanceof`).
 */
const BY_CODE_SCOPED = {
  SubmissionError: {
    locked: 'errSubmissionLocked',
    empty: 'errSubmissionEmpty',
    photo_limit: 'errPhotoLimit',
    storage_unavailable: 'errStorageUnavailable',
    // Any project write: the record's project was handed in from another account (the teacher re-linked it).
    other_author: 'errSubmissionOtherAuthor',
    // PUT .../submission: the project's note. Messaging's `too_long` keeps «الرسالة طويلة جدًا».
    too_long: 'errNoteTooLong',
  },
} as const;

type ScopedKey = {
  [S in keyof typeof BY_CODE_SCOPED]: (typeof BY_CODE_SCOPED)[S][keyof (typeof BY_CODE_SCOPED)[S]];
}[keyof typeof BY_CODE_SCOPED];

export type ApiErrorKey = (typeof BY_CODE)[keyof typeof BY_CODE] | ScopedKey | 'errOffline';

/** The request never got an answer: offline, DNS, or a client-side timeout. */
function neverReachedServer(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'AbortError' || err.name === 'TimeoutError') return true;
  return err instanceof TypeError && typeof (err as { status?: unknown }).status !== 'number';
}

export function apiErrorKey<K extends string>(err: unknown, fallback: K): ApiErrorKey | K {
  if (!err || typeof err !== 'object') return fallback;
  const { code, status, name } = err as { code?: unknown; status?: unknown; name?: unknown };
  if (typeof code === 'string' && typeof name === 'string' && Object.hasOwn(BY_CODE_SCOPED, name)) {
    const scoped: Record<string, string> = BY_CODE_SCOPED[name as keyof typeof BY_CODE_SCOPED];
    if (Object.hasOwn(scoped, code)) return scoped[code] as ScopedKey;
  }
  if (typeof code === 'string' && code in BY_CODE) return BY_CODE[code as keyof typeof BY_CODE];
  if (status === 429) return 'errTooManyRequests';
  if (neverReachedServer(err)) return 'errOffline';
  return fallback;
}

/** The server's default when an administrator wrote no reason. */
const DEFAULT_SUSPENSION = 'This account has been suspended.';

/**
 * The sentence to show. One exception to "never the body": a suspension
 * carries the reason an administrator typed for this user, which is the most
 * useful thing on the screen — unless it is the server's English default.
 */
export function apiErrorMessage<K extends string>(
  err: unknown,
  fallback: K,
  // `NoInfer`: K comes from the fallback alone. Inferred from `t` as well,
  // TypeScript widened it to the whole key union and then rejected the
  // fallback. With it, passing the app's `t` checks that every key this
  // module can return exists in the translations.
  t: (key: ApiErrorKey | NoInfer<K>) => string,
): string {
  if (err && typeof err === 'object' && (err as { code?: unknown }).code === 'account_suspended') {
    const reason = (err as { message?: unknown }).message;
    if (typeof reason === 'string' && reason.trim() && reason !== DEFAULT_SUSPENSION) return reason;
  }
  return t(apiErrorKey(err, fallback));
}
