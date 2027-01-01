import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/services/queryClient';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AppSplash } from '@/components/ui/AppSplash';
import { ConfirmHost } from '@/components/ui/ConfirmDialog';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { TourHost, useTourActive } from '@/components/tour/TourHost';
import { WhatsNewHost } from '@/components/whatsNew/WhatsNewHost';
/**
 * Arabic type. Inter has no Arabic glyphs, so every Arabic string — which is
 * nearly the whole product — was being drawn by whatever fallback each device
 * happened to pick, at that fallback's own weight. Bold headings were not
 * reliably bold, and three users on three platforms saw three typefaces.
 *
 * IBM Plex Sans Arabic (since 2026-12-08, the Iqrra design handoff) carries every
 * weight: 400 for body copy, 500–700 for headings, titles, buttons and labels. It
 * covers Latin and digits too, so English terms and numerals stay in one family
 * rather than switching mid-sentence. Before it, Almarai carried body copy and
 * Readex Pro the heavier weights; their names survive as the registered keys.
 */
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider, isTeacherRole, useAuth } from '@/context/AuthContext';
import { LanguageProvider } from '@/context/LanguageContext';
import { hasSeenAppIntro } from '@/services/appIntro';
import { analyticsPath, shouldTrackScreen } from '@/services/screenTracking';
import { CLAIM_REQUIRED_ROUTE, guardianGate, isEntryRoute, isNonTeacherRoute, isPublicRoute, GRADE_SETUP_ROUTE, needsGradeSetup, needsRosterClaim, needsTeacherSetup, signedOutBootRedirect, TEACHER_SETUP_ROUTE } from '@/services/routeGating';
import { identifyUser, initAnalytics, resetAnalyticsIdentity, trackEvent, trackScreen } from '@/services/analytics';
import { contentsquareTrackPageview, initContentsquare } from '@/services/contentsquare';
import { subscribeToGenerations } from '@/services/ai/aiProvenance';
import { clearCrashContext, initCrashReporting, setCrashContext } from '@/services/crashReporting';
import { noteInteraction, useUsageHeartbeat } from '@/hooks/useUsageHeartbeat';
import { usePendingDestination } from '@/hooks/usePendingDestination';

SplashScreen.preventAutoHideAsync();
// Module scope, not an effect: the library's error handlers should exist before the first render.
// Android and iOS only; the web build gets a no-op (services/crashReporting.ts).
initCrashReporting();

function RootLayoutNav() {
  const { user, isLoading, gradeSetupSkipped } = useAuth();
  const pathname = usePathname();
  // Minutes per app area for the admin insights page — area names only, never the path.
  useUsageHeartbeat(!!user, pathname);
  // "Try it for real" from www.iqrra.com/academy: open the tool once setup is done.
  usePendingDestination();
  // Only navigate on auth transitions (boot / login / logout) — never bounce
  // away from Workspace, Profile, or AI tools on every user truthy render.
  const wasLoading = useRef(true);
  const wasSignedIn = useRef<boolean | null>(null);

  useEffect(() => {
    if (isLoading) return;

    const signedIn = !!user;
    const finishedBoot = wasLoading.current;
    const authChanged =
      wasSignedIn.current !== null && wasSignedIn.current !== signedIn;
    // Internal CQV / developer tools — never bounce away from /dev/*
    const onInternalDev = pathname?.startsWith('/dev') ?? false;

    if (onInternalDev) {
      wasLoading.current = false;
      wasSignedIn.current = signedIn;
      return;
    }

    // A student sitting an exam is not a teacher and has no account to be
    // signed out of. Their link must survive both branches below — the
    // signed-out one would send them to a login screen they can never pass,
    // and the signed-in one would yank a teacher testing the link to the tabs.
    if (isPublicRoute(pathname)) {
      wasLoading.current = false;
      wasSignedIn.current = signedIn;
      return;
    }

    // A student the server is holding for a parent's approval goes to the waiting screen from anywhere else,
    // and a student who is no longer held is moved off it. Before the other gates, which would send a held
    // student to screens the server refuses (grade setup saves through a route that is not open to them).
    // A held student is consumed here on the open screens too (waiting, join-class, delete-account): they are
    // not redirected, but the later gates must not run for them either, or an email student with no grades
    // is sent to /setup-grade and back by this gate, forever (see `guardianGate`).
    const g = signedIn && user ? guardianGate(user, pathname) : { redirect: null, stop: false };
    if (g.redirect) router.replace(g.redirect as any);
    if (g.stop) {
      wasLoading.current = false;
      wasSignedIn.current = signedIn;
      return;
    }

    // A parent/student with zero roster links has nothing to do in the app
    // yet — every data-serving endpoint scopes by rosterLinks.userId, so an
    // unlinked account would see empty everywhere. Checked before the
    // non-teacher bounce below (and before entry routes get their usual
    // free pass) so it applies right after signup, on every login, and on
    // every app boot/refresh — not just once. `/claim-required` itself is in
    // NON_TEACHER_ROUTES, so once there this check no-ops and the next block
    // leaves them alone.
    if (signedIn && user && needsRosterClaim(user) && pathname !== CLAIM_REQUIRED_ROUTE) {
      router.replace(CLAIM_REQUIRED_ROUTE as any);
      wasLoading.current = false;
      wasSignedIn.current = signedIn;
      return;
    }

    // A brand-new teacher has picked nothing to teach yet — same mandatory
    // shape as the roster-claim gate above, for the same reason: the
    // curriculum browser needs something to default to (see needsTeacherSetup).
    if (signedIn && user && needsTeacherSetup(user) && pathname !== TEACHER_SETUP_ROUTE) {
      router.replace(TEACHER_SETUP_ROUTE as any);
      wasLoading.current = false;
      wasSignedIn.current = signedIn;
      return;
    }

    // A parent or student who has not said which class they are in — the same
    // mandatory shape, after the claim gate (see needsGradeSetup).
    if (signedIn && user && needsGradeSetup(user, gradeSetupSkipped) && pathname !== GRADE_SETUP_ROUTE) {
      router.replace(GRADE_SETUP_ROUTE as any);
      wasLoading.current = false;
      wasSignedIn.current = signedIn;
      return;
    }

    // A parent or student who arrives at a teacher screen without the tab bar
    // — a bookmark, a typed URL, browser history — is sent to Messages rather
    // than shown a screen whose every call the server will refuse. The tabs
    // already hide these (app/(tabs)/_layout.tsx); this is the other door.
    // Entry routes are left alone so the sign-in redirect below still runs.
    if (signedIn && user && !isTeacherRole(user.role) && !isEntryRoute(pathname) && !isNonTeacherRoute(pathname)) {
      router.replace('/notifications');
      wasLoading.current = false;
      wasSignedIn.current = signedIn;
      return;
    }

    if (finishedBoot || authChanged) {
      if (signedIn) {
        // Ties every subsequent event to this teacher — no-op if analytics
        // is unconfigured, same as everything else in services/analytics.ts.
        if (user) {
          identifyUser(user.id, { role: user.role });
          // Role only — never the id, email or name (services/crashReportingCore.ts).
          setCrashContext({ role: user.role });
        }
        // Only bounce to the tabs from an entry route, or on a fresh sign-in.
        // This used to fire on every cold boot, which meant no link into the
        // app survived arriving at it: on web every reload IS a cold boot, so
        // opening /admin/dashboard, refreshing a worksheet, or sharing an
        // evaluation link all landed the recipient on the home tab instead.
        if (authChanged || isEntryRoute(pathname)) router.replace('/(tabs)');
      } else if (finishedBoot) {
        // Cold boot, signed out: a brand-new install sees the product intro
        // once; a device that just signed out goes straight back to login.
        if (authChanged) {
          resetAnalyticsIdentity();
          clearCrashContext();
        }
        // Someone who opened sign-up, a reset or a code screen stays on it
        // (see signedOutBootRedirect).
        hasSeenAppIntro().then(seen => {
          const target = signedOutBootRedirect(pathname, seen);
          // '/onboarding' isn't in the generated typed-routes union until the
          // dev server regenerates it — same reason other routes in this app
          // are cast, e.g. '/ai-tools/classroom/presentation' throughout.
          if (target) router.replace(target as any);
        });
      } else {
        if (authChanged) {
          resetAnalyticsIdentity();
          clearCrashContext();
        }
        router.replace('/(auth)/login');
      }
    }

    wasLoading.current = false;
    wasSignedIn.current = signedIn;
  }, [user, isLoading, pathname, gradeSetupSkipped]);

  // One screen-view event per route change — covers every screen in the app
  // (not just AI tools) without instrumenting each one individually.
  // Mind the parent's page (/guardian#token): expo-router also keeps the URL fragment in the route params
  // (`params['#']`), so on web nothing may log or send global params / navigation state without excluding
  // `/guardian` first, as shouldTrackScreen does here.
  useEffect(() => {
    if (pathname && shouldTrackScreen(pathname)) {
      trackScreen(analyticsPath(pathname));
      // The web tag never sees a page load after the first (web only; no-op elsewhere).
      contentsquareTrackPageview(pathname);
    }
  }, [pathname]);

  /**
   * Hold the logo until the app knows where it is going.
   *
   * This used to fire as soon as the fonts loaded, which is well before
   * `/auth/me` answers — so reopening the app after Android had killed it
   * revealed a bare header and tab bar with an empty screen between them, and
   * only then the real destination. The wait is now `AppSplash`'s job: it hands
   * the native splash off to itself the moment it paints (`onLayout` below),
   * and holds the screen — animated, and saying it is loading — until
   * `isLoading` clears. This effect stays as the backstop for the case where
   * auth resolves before the overlay ever paints, which would otherwise leave
   * the native splash up forever. Both calls are idempotent.
   *
   * It cannot stick: `isLoading` flips in AuthContext's `finally`, and every
   * await inside that block now goes through `fetchWithTimeout`.
   */
  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync().catch(() => {});
  }, [isLoading]);

  // While the first-run tour is up the app behind it is hidden from screen
  // readers — the tour card is the only thing that should be read. `aria-hidden`
  // is the one spelling all three platforms act on: React Native maps it to
  // Android's `importantForAccessibility` and iOS's `accessibilityElementsHidden`,
  // and react-native-web puts it on the DOM, where it ignores those two props.
  const tourActive = useTourActive();

  return (
    <>
    <View style={{ flex: 1 }} aria-hidden={tourActive ? true : undefined}>
    <Stack
      screenOptions={{ headerShown: false, animation: 'fade' }}
      // Every screen's content sits above the keyboard — see KeyboardSafeView
      // for why nothing does that on its own. Headers are all custom (inside
      // the screen), so this wrapper starts at the top of the window and its
      // frame is exact. A screen must NOT add its own KeyboardAvoidingView.
      screenLayout={({ children }) => <KeyboardSafeView>{children}</KeyboardSafeView>}
    >
      <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="curriculum/subjects" options={{ headerShown: false }} />
      <Stack.Screen name="curriculum/lessons" options={{ headerShown: false }} />
      <Stack.Screen name="curriculum/unit" options={{ headerShown: false }} />
      <Stack.Screen name="curriculum/lesson-detail" options={{ headerShown: false }} />
      <Stack.Screen name="curriculum/lesson-explanation" options={{ headerShown: false }} />
      <Stack.Screen name="curriculum/lesson-summary" options={{ headerShown: false }} />
      <Stack.Screen name="curriculum/summaries" options={{ headerShown: false }} />
      <Stack.Screen name="curriculum/english" options={{ headerShown: false }} />
      <Stack.Screen name="ai-tools/lesson-plan" options={{ headerShown: false }} />
      <Stack.Screen name="ai-tools/worksheet" options={{ headerShown: false }} />
      <Stack.Screen name="ai-tools/quiz" options={{ headerShown: false }} />
      <Stack.Screen name="ai-tools/activity" options={{ headerShown: false }} />
      <Stack.Screen name="ai-tools/teaching-methods" options={{ headerShown: false }} />
      <Stack.Screen name="ai-tools/vocab-sheet" options={{ headerShown: false }} />
      <Stack.Screen name="ai-tools/lesson-flow" options={{ headerShown: false }} />
      <Stack.Screen name="admin/dashboard" options={{ headerShown: false }} />
      <Stack.Screen name="admin/users" options={{ headerShown: false }} />
      <Stack.Screen name="admin/schools" options={{ headerShown: false }} />
      <Stack.Screen name="admin/signups" options={{ headerShown: false }} />
      <Stack.Screen name="admin/ai-costs" options={{ headerShown: false }} />
      <Stack.Screen name="classes/index" options={{ headerShown: false }} />
      <Stack.Screen name="classes/[id]/index" options={{ headerShown: false }} />
      <Stack.Screen name="evaluations/index" options={{ headerShown: false }} />
      <Stack.Screen name="evaluations/new" options={{ headerShown: false }} />
      <Stack.Screen name="evaluations/[id]/index" options={{ headerShown: false }} />
      <Stack.Screen name="evaluations/[id]/answers/index" options={{ headerShown: false }} />
      <Stack.Screen name="evaluations/[id]/answers/[studentId]" options={{ headerShown: false }} />
      <Stack.Screen name="evaluations/[id]/results" options={{ headerShown: false }} />
      <Stack.Screen name="evaluations/[id]/plan" options={{ headerShown: false }} />
      <Stack.Screen name="dev" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ headerShown: false }} />
      <Stack.Screen name="faq" options={{ headerShown: false }} />
      <Stack.Screen name="suggest-feature" options={{ headerShown: false }} />
      <Stack.Screen name="whats-new" options={{ headerShown: false }} />
      <Stack.Screen name="join-class" options={{ headerShown: false }} />
      <Stack.Screen name="add-email" options={{ headerShown: false }} />
      <Stack.Screen name="claim-required" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="guardian-waiting" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="setup-subjects" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="setup-grade" options={{ headerShown: false }} />
    </Stack>
    </View>
    <AppSplash visible={isLoading} onLayout={() => SplashScreen.hideAsync().catch(() => {})} />
    <TourHost />
    <WhatsNewHost />
    <ConfirmHost />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    // IBM Plex Sans Arabic (Iqrra design handoff). The four keys are the LEGACY family
    // names ~2,650 `fontFamily` literals already use (Almarai body, Readex Pro for every
    // heavier weight); they now name the Plex weights. Renaming them is a mechanical
    // diff for no visible gain — `fontFamilies.test.ts` guards that each literal is loaded.
    Almarai_400Regular: IBMPlexSansArabic_400Regular,
    ReadexPro_500Medium: IBMPlexSansArabic_500Medium,
    ReadexPro_600SemiBold: IBMPlexSansArabic_600SemiBold,
    ReadexPro_700Bold: IBMPlexSansArabic_700Bold,
    // Vector icons must be explicitly loaded — Ionicons font powers all
    // non-iOS tab bar icons and in-app icons on Android / web.
    ...Ionicons.font,
  });

  useEffect(() => {
    initAnalytics();
    initContentsquare();
    // Every generator already reports through aiProvenance, so one subscription
    // covers all of them — live and mock, every tool — instead of a trackEvent
    // call per screen that the next generator would forget to add.
    //
    // `source`/`reason` is the part worth having: it separates "the model
    // answered" from "a live call failed and mock content stood in", which are
    // indistinguishable on screen and would otherwise both count as usage.
    return subscribeToGenerations(({ kind, source, reason }) => {
      trackEvent('ai_generation', { kind, source, reason });
    });
  }, []);

  // The splash is hidden in RootLayoutNav, once auth has resolved — not here.
  // Returning null while the fonts load is invisible because the splash is
  // still up; it is only the *reason* AuthProvider cannot mount any earlier.
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <LanguageProvider>
            <AuthProvider>
              {/* A touch anywhere bubbles here: it is what tells the usage heartbeat the person is present. */}
              <GestureHandlerRootView style={{ flex: 1 }} onTouchStart={noteInteraction}>
                <KeyboardProvider>
                  <RootLayoutNav />
                </KeyboardProvider>
              </GestureHandlerRootView>
            </AuthProvider>
          </LanguageProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
