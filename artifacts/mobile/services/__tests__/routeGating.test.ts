/**
 * What this guards: the boot redirect used to replace *every* signed-in cold
 * boot with the tabs, so on web — where a reload is a cold boot — no deep link
 * survived. Opening /admin/dashboard landed you on the home screen.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  GUARDIAN_WAITING_ROUTE,
  guardianGate,
  guardianRedirect,
  gradeSetupSkipKey,
  isEntryRoute,
  isNonTeacherRoute,
  isPublicRoute,
  needsGradeSetup,
  needsGuardianApproval,
  needsRosterClaim,
  needsTeacherSetup,
  signedOutBootRedirect,
} from '../routeGating.ts';

// Found on production 2026-12-17: refreshing /register (or opening it from a
// link) while signed out landed on /login, and the half-filled form was gone.
describe('signedOutBootRedirect', () => {
  it('leaves a visitor on the sign-up, reset, code and verify screens', () => {
    for (const p of ['/register', '/forgot-password', '/login-code', '/verify-email']) {
      assert.equal(signedOutBootRedirect(p, true), null, `${p} (intro seen)`);
      assert.equal(signedOutBootRedirect(p, false), null, `${p} (new device)`);
    }
  });

  it('still sends a new device to the intro and a returning one to login', () => {
    for (const p of [null, undefined, '/', '/login', '/onboarding']) {
      assert.equal(signedOutBootRedirect(p, false), '/onboarding', String(p));
      assert.equal(signedOutBootRedirect(p, true), '/(auth)/login', String(p));
    }
  });

  it('sends a signed-out visitor on any app screen to login', () => {
    for (const p of ['/admin/dashboard', '/(tabs)', '/registered', '/register-thing']) {
      assert.equal(signedOutBootRedirect(p, true), '/(auth)/login', p);
    }
  });
});

describe('isEntryRoute', () => {
  it('treats the auth and onboarding routes as entries', () => {
    for (const p of ['/login', '/register', '/onboarding']) {
      assert.equal(isEntryRoute(p), true, p);
    }
  });

  it('treats sign-in with an account code as an entry — once it works the person is signed in', () => {
    // A parent or student who signed up from a teacher's code has no email or
    // password; this is their sign-in screen. Left out of the list, a reload
    // after signing in would strand them on it instead of handing them over.
    assert.equal(isEntryRoute('/login-code'), true);
  });

  it('treats the app root and an unresolved path as entries', () => {
    assert.equal(isEntryRoute('/'), true);
    assert.equal(isEntryRoute(null), true);
    assert.equal(isEntryRoute(undefined), true);
    assert.equal(isEntryRoute(''), true);
  });

  it('leaves real destinations alone — these were being thrown away', () => {
    for (const p of [
      '/admin/dashboard',
      '/workspace',
      '/workspace/view',
      '/ai-tools/slides',
      '/ai-tools/classroom/presentation',
      '/evaluations/abc123/results',
      // A pin, not a fix: nothing in routeGating.ts names /evaluations, so this
      // cannot fail today; it fails if someone adds a blanket rule that would
      // bounce a reload of the mark book to the tabs.
      '/evaluations/abc123/marks',
      '/curriculum/lesson-detail',
    ]) {
      assert.equal(isEntryRoute(p), false, p);
    }
  });

  it('keeps the tabs themselves navigable on reload', () => {
    // Reloading on /profile should stay on /profile, not bounce to the index.
    for (const p of ['/profile', '/iqra', '/ai-tools', '/curriculum', '/notifications']) {
      assert.equal(isEntryRoute(p), false, p);
    }
  });

  it('does not match a route that merely starts with an entry name', () => {
    // '/registered-classes' is not '/register'.
    assert.equal(isEntryRoute('/registered-classes'), false);
    assert.equal(isEntryRoute('/logins'), false);
  });
});

describe('isPublicRoute', () => {
  it('lets a student reach an exam link without an account', () => {
    for (const p of ['/take', '/take/9VBMQD', '/take/9VBMQD/answer']) {
      assert.equal(isPublicRoute(p), true, p);
    }
  });

  it('lets a store reviewer open the policy documents cold', () => {
    // Both listings require a privacy-policy URL that resolves without a
    // session. Bouncing to login there is a submission blocker, and it would
    // look exactly like a working app to anyone already signed in.
    for (const p of ['/legal', '/legal/privacy', '/legal/terms']) {
      assert.equal(isPublicRoute(p), true, p);
    }
  });

  it('lets a signed-out visitor suggest a feature from the login screen', () => {
    // «اقترح ميزة» is linked from login and register; bouncing a visitor with
    // no account back to login would make the link a loop.
    assert.equal(isPublicRoute('/suggest-feature'), true);
    assert.equal(isPublicRoute('/suggest-features'), false);
  });

  it('keeps every teacher route private', () => {
    for (const p of ['/', '/classes', '/evaluations', '/admin/dashboard', '/workspace']) {
      assert.equal(isPublicRoute(p), false, p);
    }
  });

  it('opens the English corner to anyone, and nothing else under /curriculum', () => {
    for (const p of ['/curriculum/english', '/curriculum/english/kbl-g1-eng-s1-nccd-u0_l1']) {
      assert.equal(isPublicRoute(p), true, p);
    }
    // A prefix match, not a substring one: the lesson browser stays private.
    for (const p of ['/curriculum', '/curriculum/lesson-detail', '/curriculum/englishx', '/curriculum/unit']) {
      assert.equal(isPublicRoute(p), false, p);
    }
  });

  it('lets anyone open the free games hub with no account', () => {
    for (const p of ['/play', '/play/flags', '/play/capitals', '/play/memory', '/play/colors', '/play/multiply', '/play/divide', '/play/add', '/play/subtract', '/play/antonyms', '/play/plurals', '/play/numberType', '/play/fractions', '/play/matter', '/play/governorates', '/play/spelling']) {
      assert.equal(isPublicRoute(p), true, p);
    }
  });

  it('lets a student join a live game with no account, and keeps the host screen private', () => {
    for (const p of ['/live', '/live/XK3M9P']) {
      assert.equal(isPublicRoute(p), true, p);
    }
    assert.equal(isPublicRoute('/ai-tools/classroom/live-host'), false);
    // '/livex' is not '/live'.
    assert.equal(isPublicRoute('/livex'), false);
    assert.equal(isPublicRoute('/lively/ABC'), false);
  });

  it('does not open a route that merely starts with the same letters', () => {
    // '/takeover' is not '/take'. A prefix check without the boundary would
    // make any future route beginning "take" public.
    assert.equal(isPublicRoute('/takeover'), false);
    assert.equal(isPublicRoute('/taken'), false);
  });

  it('treats no path as private, unlike isEntryRoute', () => {
    // isEntryRoute answers true here because there is no destination to keep.
    // This one must fail closed: unknown is not public.
    assert.equal(isPublicRoute(null), false);
    assert.equal(isPublicRoute(undefined), false);
    assert.equal(isPublicRoute(''), false);
  });
});

describe('isNonTeacherRoute', () => {
  it('lets a parent or student reach the screens built for them', () => {
    for (const p of [
      '/notifications',
      '/messaging',
      '/messaging/abc-123',
      '/curriculum',
      '/curriculum/lesson-detail',
      // The library. Reachable only because this allowlist matches by prefix —
      // pinned here so converting it to exact matching fails loudly instead of
      // quietly ejecting a student to /notifications.
      '/curriculum/resources',
      // The Science Lab shelf and its present mode (a shareable URL). Same
      // prefix rule as the library above.
      '/curriculum/lab',
      '/curriculum/lab/lab-periodic-table',
      // The Math Corner hub and a tool (a shareable URL). Same prefix rule.
      '/curriculum/math',
      '/curriculum/math/calculator',
      // The Quran Corner: home, a surah, and its memorise page. Same prefix rule.
      '/curriculum/quran',
      '/curriculum/quran/112',
      '/curriculum/quran/112/memorize',
      '/settings',
      '/faq',
      '/delete-account',
      '/my-exams',
      '/exam-review/e1',
      '/student-path',
      '/school',
      '/school/anything',
      // A homework's project hand-in, opened from a row of «المدرسة».
      '/homework-project/h1',
      '/profile',
      '/join-class',
      '/claim-required',
      // Adding an email to a code-only account: only a parent or student can be one.
      '/add-email',
    ]) {
      assert.equal(isNonTeacherRoute(p), true, p);
    }
  });

  it('lets a parent reach the account screens the profile tab links to', () => {
    // The profile screen offers Settings, FAQ and Delete account to every role,
    // and the bounce in app/_layout.tsx runs on every path change — so a parent
    // tapping «الإعدادات» was sent straight back to Messages, and could never
    // reach account deletion at all.
    for (const p of ['/settings', '/faq', '/suggest-feature', '/delete-account']) {
      assert.equal(isNonTeacherRoute(p), true, p);
    }
  });

  it('keeps every teacher screen out — this is the deep-link hole it closes', () => {
    // Each of these rendered for a parent who typed the URL, then answered 403
    // on every call it made.
    for (const p of [
      '/iqra',
      '/ai-tools',
      '/ai-tools/worksheet',
      '/ai-tools/classroom/presentation',
      '/classes',
      '/classes/abc-123',
      '/evaluations',
      '/workspace',
      '/admin/dashboard',
    ]) {
      assert.equal(isNonTeacherRoute(p), false, p);
    }
  });

  it('lets a parent or student into the material viewer, and nowhere else under /workspace', () => {
    // «المدرسة» opens a saved material attached to a homework there (?hw=&material=).
    assert.equal(isNonTeacherRoute('/workspace/view'), true);
    for (const p of ['/workspace', '/workspace/edit', '/workspace/viewer', '/workspace/views']) {
      assert.equal(isNonTeacherRoute(p), false, p);
    }
  });

  it('excludes the claim screen even though it sits under /messaging', () => {
    // It mints a student's claim code and reads the roster — teacher-only,
    // despite the prefix that would otherwise let it through.
    assert.equal(isNonTeacherRoute('/messaging/claim'), false);
    assert.equal(isNonTeacherRoute('/messaging/claim/abc-123'), false);
    assert.equal(isNonTeacherRoute('/messaging/new-group'), false);
  });

  it('does not match a route that merely starts with the same letters', () => {
    // '/profiles' is not '/profile', and '/curriculum-admin' is not
    // '/curriculum'. Without the boundary check either would open up.
    assert.equal(isNonTeacherRoute('/profiles'), false);
    assert.equal(isNonTeacherRoute('/curriculum-admin'), false);
    assert.equal(isNonTeacherRoute('/notificationsettings'), false);
    assert.equal(isNonTeacherRoute('/schools'), false);
  });

  it("keeps a teacher's own school screens off the students' «المدرسة» prefix", () => {
    // «إدارة المدرسة» once lived at /school/settings, under the student/parent tab's
    // prefix, so it counted as a non-teacher route.
    assert.equal(isNonTeacherRoute('/school-settings'), false);
    assert.equal(isNonTeacherRoute('/my-school'), false);
    assert.equal(isNonTeacherRoute('/manage-school'), false);
  });

  it('fails closed on no path', () => {
    // Unknown is not somewhere a parent may be — same rule as isPublicRoute.
    assert.equal(isNonTeacherRoute(null), false);
    assert.equal(isNonTeacherRoute(undefined), false);
    assert.equal(isNonTeacherRoute(''), false);
  });
});

describe('needsRosterClaim', () => {
  it('never gates a teacher, regardless of hasRosterLink', () => {
    assert.equal(needsRosterClaim({ role: 'teacher', hasRosterLink: false }), false);
    assert.equal(needsRosterClaim({ role: 'teacher' }), false);
  });

  it('gates a parent with zero roster links', () => {
    assert.equal(needsRosterClaim({ role: 'parent', hasRosterLink: false }), true);
  });

  it('does not gate a student with zero roster links — an email student uses the app without a class', () => {
    // Since 2026-10-23 a student may sign up with an email and no teacher's
    // code. The code is only for joining a class (/join-class), and every
    // /student/* route answers empty for an account with no link.
    assert.equal(needsRosterClaim({ role: 'student', hasRosterLink: false }), false);
  });

  it('clears once a roster link exists', () => {
    assert.equal(needsRosterClaim({ role: 'parent', hasRosterLink: true }), false);
    assert.equal(needsRosterClaim({ role: 'student', hasRosterLink: true }), false);
  });

  it('fails open on an unanswered/undefined flag — not yet known is not a reason to block', () => {
    assert.equal(needsRosterClaim({ role: 'parent', hasRosterLink: undefined }), false);
    assert.equal(needsRosterClaim({ role: 'parent' }), false);
  });

  it('fails open on no user', () => {
    assert.equal(needsRosterClaim(null), false);
    assert.equal(needsRosterClaim(undefined), false);
  });
});

describe('needsTeacherSetup', () => {
  it('gates a teacher with neither grades nor subjects picked', () => {
    assert.equal(needsTeacherSetup({ role: 'teacher' }), true);
    assert.equal(needsTeacherSetup({ role: 'teacher', gradeIds: [], subjectIds: [] }), true);
  });

  it('clears once both are picked', () => {
    assert.equal(needsTeacherSetup({ role: 'teacher', gradeIds: ['grade-9'], subjectIds: ['mathematics'] }), false);
  });

  it('also clears on a partial pick — only "neither" is the un-set-up signal', () => {
    // The setup screen itself won't let Continue fire with just one of the
    // two, but this predicate only guards re-entry into the mandatory gate —
    // see needsTeacherSetup's own comment for why that's an acceptable
    // fail-open, same trade-off needsRosterClaim makes.
    assert.equal(needsTeacherSetup({ role: 'teacher', gradeIds: ['grade-9'], subjectIds: [] }), false);
    assert.equal(needsTeacherSetup({ role: 'teacher', gradeIds: [], subjectIds: ['mathematics'] }), false);
  });

  it('never gates a non-teacher role, even with nothing picked', () => {
    // school_admin/system_admin are TEACHER_ROLES for access purposes, but
    // neither teaches a specific grade, so there is nothing to pick.
    for (const role of ['parent', 'student', 'school_admin', 'system_admin']) {
      assert.equal(needsTeacherSetup({ role }), false, role);
    }
  });

  it('fails open on no user', () => {
    assert.equal(needsTeacherSetup(null), false);
    assert.equal(needsTeacherSetup(undefined), false);
  });
});

describe('the whiteboard route', () => {
  // The board is reached from the presentation, so it must follow the same
  // teacher-only default as every other /ai-tools screen. This pins existing
  // behaviour (it passes without any gating change); it fails if someone adds
  // the route to a non-teacher or public allowlist.
  it('is neither a public nor a non-teacher route', () => {
    assert.equal(isPublicRoute('/ai-tools/whiteboard'), false);
    assert.equal(isNonTeacherRoute('/ai-tools/whiteboard'), false);
  });
});

describe('needsGradeSetup', () => {
  it('gates a parent or student who has not picked a class', () => {
    for (const role of ['parent', 'student']) {
      assert.equal(needsGradeSetup({ role, hasRosterLink: true }), true, role);
      assert.equal(needsGradeSetup({ role, hasRosterLink: true, gradeIds: [] }), true, role);
    }
  });

  it('clears once a class is picked', () => {
    assert.equal(needsGradeSetup({ role: 'student', hasRosterLink: true, gradeIds: ['grade-10'] }), false);
    assert.equal(needsGradeSetup({ role: 'parent', hasRosterLink: true, gradeIds: ['grade-4', 'grade-9'] }), false);
  });

  it('waits behind the claim gate for a parent — an unlinked parent claims first', () => {
    assert.equal(needsGradeSetup({ role: 'parent', hasRosterLink: false, gradeIds: [] }), false);
  });

  it('does not wait for a student with no link — there is no claim gate in front of them', () => {
    // Otherwise a student who signed up with an email would keep the whole
    // grades 1-10 catalog, because /student/grades is empty without a class.
    assert.equal(needsGradeSetup({ role: 'student', hasRosterLink: false }), true);
    assert.equal(needsGradeSetup({ role: 'student', hasRosterLink: false, gradeIds: ['grade-10'] }), false);
  });

  it('never gates a teacher or admin', () => {
    for (const role of ['teacher', 'school_admin', 'system_admin']) {
      assert.equal(needsGradeSetup({ role, hasRosterLink: true }), false, role);
    }
  });

  it('fails open on no user', () => {
    assert.equal(needsGradeSetup(null), false);
    assert.equal(needsGradeSetup(undefined), false);
  });
});

describe('the class picker route', () => {
  it('is reachable by a parent or student, and is not a teacher route', () => {
    assert.equal(isNonTeacherRoute('/setup-grade'), true);
  });
});

describe('the mark book route', () => {
  it('is a teacher route: a non-teacher is bounced from it', () => {
    // Pinned with the other /evaluations screens; the server refuses a non-teacher anyway.
    assert.equal(isNonTeacherRoute('/evaluations/abc123/marks'), false);
  });
});

describe('skipping the class picker', () => {
  const unset = { role: 'student', hasRosterLink: true, gradeIds: [] };

  it('stops gating once the account has skipped', () => {
    assert.equal(needsGradeSetup(unset, true), false);
    assert.equal(needsGradeSetup({ ...unset, role: 'parent' }, true), false);
  });

  it('still gates an account that has not skipped', () => {
    assert.equal(needsGradeSetup(unset, false), true);
    assert.equal(needsGradeSetup(unset), true);
  });

  it('does not gate while the skip flag is still loading', () => {
    // null = not read from storage yet. Redirecting now would bounce an
    // account that already skipped back to the picker on every cold boot.
    assert.equal(needsGradeSetup(unset, null), false);
  });

  it('keeps one flag per account, so a second account on the device is asked', () => {
    assert.notEqual(gradeSetupSkipKey('user-a'), gradeSetupSkipKey('user-b'));
    assert.equal(gradeSetupSkipKey('user-a'), gradeSetupSkipKey('user-a'));
  });
});

describe('the student lesson explanation screen', () => {
  it('is reachable by a student, because /curriculum is on the non-teacher allowlist', () => {
    assert.equal(isNonTeacherRoute('/curriculum/lesson-explanation'), true);
  });
});

describe('/guardian is a public route', () => {
  it('is public, and a route that merely starts with the same letters is not', () => {
    assert.equal(isPublicRoute('/guardian'), true);
    assert.equal(isPublicRoute('/guardian/anything'), true);
    assert.equal(isPublicRoute('/guardian-waiting'), false);
    assert.equal(isPublicRoute('/guardians'), false);
  });
});

describe('/manager-guide is a public route', () => {
  it('is public, and a route that merely starts with the same letters is not', () => {
    assert.equal(isPublicRoute('/manager-guide'), true);
    assert.equal(isPublicRoute('/manager-guide/'), true);
    assert.equal(isPublicRoute('/manager-guidebook'), false);
    assert.equal(isPublicRoute('/manage-school'), false);
  });
});

describe('/guardian-waiting is a non-teacher route', () => {
  it('lets a held student stay on the waiting screen', () => {
    assert.equal(isNonTeacherRoute('/guardian-waiting'), true);
  });
});

describe('needsGuardianApproval', () => {
  it('holds a student whose status is needed, waiting or declined, and no one else', () => {
    for (const s of ['needed', 'waiting', 'declined']) {
      assert.equal(needsGuardianApproval({ role: 'student', guardianStatus: s as any }), true, s);
    }
    for (const s of ['not_required', 'approved', undefined]) {
      assert.equal(needsGuardianApproval({ role: 'student', guardianStatus: s as any }), false, String(s));
    }
    for (const role of ['teacher', 'parent', 'school_admin', 'system_admin']) {
      assert.equal(needsGuardianApproval({ role, guardianStatus: 'needed' }), false, role);
    }
    assert.equal(needsGuardianApproval(null), false);
  });
});

describe('guardianRedirect', () => {
  const held = { role: 'student', guardianStatus: 'waiting' as const };
  it('sends a held student anywhere outside the three open screens to the waiting screen', () => {
    assert.equal(guardianRedirect(held, '/(tabs)'), GUARDIAN_WAITING_ROUTE);
    assert.equal(guardianRedirect(held, '/notifications'), GUARDIAN_WAITING_ROUTE);
    assert.equal(guardianRedirect(held, '/setup-grade'), GUARDIAN_WAITING_ROUTE);
    assert.equal(guardianRedirect(held, '/'), GUARDIAN_WAITING_ROUTE);
  });
  it('leaves the waiting screen, joining a class with a teacher code, and deleting the account alone', () => {
    for (const p of [GUARDIAN_WAITING_ROUTE, '/join-class', '/delete-account']) {
      assert.equal(guardianRedirect(held, p), null, p);
    }
  });
  it('treats a sub-path of an open screen as open', () => {
    assert.equal(guardianRedirect(held, '/join-class/x'), null);
    assert.equal(guardianRedirect(held, '/delete-account/'), null);
    assert.equal(guardianRedirect(held, '/guardian-waiting/x'), null);
  });
  it('does not treat a lookalike path as open', () => {
    assert.equal(guardianRedirect(held, '/join-classes'), GUARDIAN_WAITING_ROUTE);
    assert.equal(guardianRedirect(held, '/delete-account-now'), GUARDIAN_WAITING_ROUTE);
  });
  it('moves a student who is no longer held off the waiting screen', () => {
    assert.equal(guardianRedirect({ role: 'student', guardianStatus: 'approved' }, GUARDIAN_WAITING_ROUTE), '/(tabs)');
    assert.equal(guardianRedirect({ role: 'student', guardianStatus: 'not_required' }, GUARDIAN_WAITING_ROUTE), '/(tabs)');
    assert.equal(guardianRedirect({ role: 'teacher' }, GUARDIAN_WAITING_ROUTE), '/(tabs)');
  });
  it('does nothing for anyone not held, elsewhere', () => {
    assert.equal(guardianRedirect({ role: 'student', guardianStatus: 'approved' }, '/notifications'), null);
    assert.equal(guardianRedirect({ role: 'teacher' }, '/(tabs)'), null);
    assert.equal(guardianRedirect(null, '/(tabs)'), null);
  });
});

describe('guardianGate', () => {
  const held = { role: 'student', guardianStatus: 'waiting' as const };
  const OPEN = [GUARDIAN_WAITING_ROUTE, '/join-class', '/delete-account'];
  it('stops a held student on an open screen without redirecting', () => {
    for (const p of OPEN) assert.deepEqual(guardianGate(held, p), { redirect: null, stop: true }, p);
  });
  it('redirects a held student elsewhere to the waiting screen and stops', () => {
    for (const p of ['/(tabs)', '/setup-grade']) {
      assert.deepEqual(guardianGate(held, p), { redirect: GUARDIAN_WAITING_ROUTE, stop: true }, p);
    }
  });
  it('moves a signed-in user who is not held off the waiting screen, and does nothing for nobody', () => {
    assert.deepEqual(guardianGate({ role: 'student', guardianStatus: 'approved' }, GUARDIAN_WAITING_ROUTE), { redirect: '/(tabs)', stop: true });
    assert.deepEqual(guardianGate({ role: 'teacher' }, GUARDIAN_WAITING_ROUTE), { redirect: '/(tabs)', stop: true });
    assert.deepEqual(guardianGate(null, GUARDIAN_WAITING_ROUTE), { redirect: null, stop: false });
  });
  it('leaves a user who is not held alone elsewhere, so the later gates run', () => {
    assert.deepEqual(guardianGate({ role: 'student', guardianStatus: 'approved' }, '/notifications'), { redirect: null, stop: false });
    assert.deepEqual(guardianGate({ role: 'teacher' }, '/(tabs)'), { redirect: null, stop: false });
    assert.deepEqual(guardianGate(null, '/(tabs)'), { redirect: null, stop: false });
  });
  it('a held student with no grades settles on an open screen instead of looping through grade setup', () => {
    const user = { role: 'student', guardianStatus: 'needed' as const, gradeIds: [] as string[], hasRosterLink: false };
    for (const start of ['/(tabs)', GUARDIAN_WAITING_ROUTE, '/join-class', '/delete-account', '/setup-grade']) {
      let path = start;
      let settled = false;
      // The layout's order: the guardian gate first; the grade-setup gate only when it did not stop.
      for (let step = 0; step < 3; step++) {
        const g = guardianGate(user, path);
        let next = path;
        if (g.redirect) next = g.redirect;
        else if (!g.stop && needsGradeSetup(user, false)) next = '/setup-grade';
        if (next === path) { settled = true; break; }
        path = next;
      }
      assert.ok(settled, `${start} did not settle`);
      assert.ok(OPEN.includes(path), `${start} ended on ${path}`);
    }
  });
});
