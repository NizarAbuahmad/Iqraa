import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { scheme } from '@/constants/colors';
import { useLanguage } from '@/context/LanguageContext';
import { useViewportWidth } from '@/hooks/useViewportWidth';
import { router, Tabs, usePathname } from 'expo-router';
import type { BottomTabBarButtonProps } from '@react-navigation/bottom-tabs';
import { TourTabButton } from '@/components/tour/TourTabButton';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import { DESKTOP_BREAKPOINT } from '@/constants/layout';
import { WebSidebar } from '@/components/ui/WebSidebar';
import { Glyph } from '@/components/ui/Glyph';
import type { GlyphId } from '@/constants/glyphs';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { GlobalLessonBar } from '@/components/ui/GlobalLessonBar';
import { NotificationBell } from '@/components/ui/NotificationBell';
import { listThreads } from '@/services/messaging';
import { usePollingRefresh } from '@/hooks/usePollingRefresh';
import { badgeLabel, setUnreadMessages, useUnreadMessages } from '@/services/unreadMessages';
import { ensureNotificationChannels, syncAppBadge } from '@/services/pushTokens';
import { TranslationKey } from '@/services/i18n';
import {
  HomeLessonPick, ScheduledLesson, currentScheduledLesson, lessonShown, loadLessonPick, subscribeLessonPick,
  subscribeScheduledLesson,
} from '@/services/lessonContext';
import { todayISO } from '@/services/planEntries';
import { defaultLessonIdFor } from '@/services/lessonCopilot';
import { lessonPickerParams, resolveLessonPrepContext, scopePickerParams } from '@/services/lessonPrep';
import { showLessonBar, tabVisible, type TabName } from '@/services/tabVisibility';
import { ELEVATION, TYPE } from '@/constants/theme';
import { FLOATING_BAR, floatingBarBottom } from '@/services/floatingTabBar';

/**
 * Ionicons name per tab, for surfaces that need the name rather than the
 * rendered icon (the command palette). Kept next to `buildTabEntries` so a new
 * tab is one edit away from being addressable by ⌘K.
 */
function iconNameFor(name: string): string {
  switch (name) {
    case 'index': return 'sparkles-outline';
    case 'iqra': return 'chatbubble-ellipses-outline';
    case 'school': return 'school-outline';
    case 'my-classes': return 'people-outline';
    case 'curriculum': return 'library-outline';
    case 'ai-tools': return 'sparkles-outline';
    case 'notifications': return 'mail-outline';
    case 'profile': return 'person-circle-outline';
    default: return 'ellipse-outline';
  }
}

/** Hides a tab without unregistering its route, so a deep link to it still resolves. */
const HIDDEN = { tabBarButton: () => null, tabBarItemStyle: { display: 'none' as const } };

type TabIcon = (args: { color: string; focused: boolean }) => React.ReactNode;

/**
 * A tab is drawn with its Iqraa icon (`constants/glyphs.ts`) on every platform:
 * outline when idle, with the 18% tint once selected. iOS used to draw SF
 * Symbols here, and the other platforms Ionicons, so the bar looked different
 * on each; the same drawing everywhere is the point.
 */
const tabIcon = (name: GlyphId): TabIcon => ({ color, focused }) => (
  <Glyph name={name} size={24} color={color} tint={focused} />
);

/**
 * Single source of truth for tab metadata, consumed by both the native/mobile
 * `Tabs.Screen` list below and `WebSidebar` — so role-gating (isTeacher) can't
 * drift between the two nav renderings.
 */
export type TabEntry = {
  name: TabName;
  titleKey: TranslationKey;
  visible: boolean;
  icon: TabIcon;
  /** Unread count label for the tab badge / sidebar row. */
  badge?: string;
};

function buildTabEntries(isTeacher: boolean, isDesktop: boolean, unread: number): TabEntry[] {
  return [
    {
      /*
        Create — the teacher's landing on both sizes: the lesson, what is still
        missing from it, and the tools to make it (the two-column workspace on
        desktop, PhoneToday on a phone; see index.tsx). It was «اليوم» until
        2026-12-08, when Today and Tools merged. A parent or student never sees
        it; index.tsx forwards them.
      */
      name: 'index',
      titleKey: 'tabCreate',
      visible: tabVisible('index', { isTeacher, isDesktop }),
      icon: tabIcon('tools'),
    },
    {
      // Desktop sidebar only. On a phone the route stays registered (hidden), so
      // every push to /iqra still lands, and Today's ask card is the way in.
      name: 'iqra',
      titleKey: 'tabIqra',
      visible: tabVisible('iqra', { isTeacher, isDesktop }),
      icon: tabIcon('ask'),
    },
    {
      // The class list inside the bar. The URL is /my-classes — see my-classes.tsx.
      name: 'my-classes',
      titleKey: 'tabClasses',
      visible: tabVisible('my-classes', { isTeacher, isDesktop }),
      icon: tabIcon('classes'),
    },
    {
      // Parents and students only: the weekly timetable (homework joins it
      // later). A teacher has the timetable under the profile tab already.
      name: 'school',
      titleKey: 'tabSchool',
      visible: tabVisible('school', { isTeacher, isDesktop }),
      icon: tabIcon('classes'),
    },
    {
      // Route file kept as "curriculum"; it has shown the library since
      // 2026-09-26, with the curriculum browser one tap inside it.
      name: 'curriculum',
      titleKey: 'resourcesTitle',
      visible: tabVisible('curriculum', { isTeacher, isDesktop }),
      icon: tabIcon('library'),
    },
    {
      // Hidden: the grid is on Create. Registered so /ai-tools (and a class's «أنشئ مادة جديدة») still lands.
      name: 'ai-tools',
      titleKey: 'tabTools',
      visible: tabVisible('ai-tools', { isTeacher, isDesktop }),
      icon: tabIcon('tools'),
    },
    {
      // Route file is still "notifications" — was "Notifications", repurposed
      // for person-to-person messaging once that shipped.
      name: 'notifications',
      titleKey: 'tabAlerts',
      visible: tabVisible('notifications', { isTeacher, isDesktop }),
      badge: badgeLabel(unread),
      icon: tabIcon('messages'),
    },
    {
      name: 'profile',
      titleKey: 'tabProfile',
      visible: tabVisible('profile', { isTeacher, isDesktop }),
      icon: tabIcon('profile'),
    },
  ];
}

function ClassicTabLayout() {
  const colors = useColors();
  const isWeb = Platform.OS === 'web';
  const insets = useSafeAreaInsets();
  const { t, lang, isRTL } = useLanguage();
  const isDark = scheme === 'dark';
  const { user } = useAuth();
  const viewportW = useViewportWidth();
  const isDesktop = isWeb && viewportW >= DESKTOP_BREAKPOINT;

  /*
   * A parent or student gets الرسائل, المنهج and حسابي — and not the two tabs
   * that only a teacher can actually use. iQra and AI Tools call generation
   * routes the server refuses for these roles (see middlewares/auth.ts), so
   * showing them offers a door that only ever opens onto a 403. The curriculum
   * tab stays: it reads bundled data, and getBooksForSubjectGrade already
   * narrows a non-teacher to student-facing books.
   */
  const isTeacher = isTeacherRole(user?.role);
  const pathname = usePathname();

  // Mirrors the same storage the iQra tab's change-lesson sheet writes to —
  // kept in sync via subscribeLessonPick rather than reloaded per-tab, since
  // this bar is a sibling of the tab navigator, not a screen inside it.
  const [lessonPick, setLessonPick] = useState<HomeLessonPick | null>(null);
  useEffect(() => {
    if (!isTeacher) return;
    loadLessonPick().then(setLessonPick);
    return subscribeLessonPick(setLessonPick);
  // `user?.id` too: a second teacher signing in on the same device kept the
  // first one's lesson, because the role — the only dependency — never changed.
  }, [isTeacher, user?.id]);

  // The lesson the timetable puts on Today, as Today (or the chat) worked it out. Without it this bar,
  // the sidebar card and ⌘K named the saved pick beside a Today card that followed the timetable.
  const [scheduledLesson, setScheduledLesson] = useState<ScheduledLesson | null>(currentScheduledLesson());
  useEffect(() => {
    if (!isTeacher) return;
    setScheduledLesson(currentScheduledLesson());
    return subscribeScheduledLesson(setScheduledLesson);
  }, [isTeacher, user?.id]);
  const lessonOnCard = lessonShown(lessonPick, scheduledLesson, todayISO());

  /*
    The lesson ⌘K acts on: the lesson the home card shows (a pick made today,
    else the timetable's, else an older pick), or the one the chat and the
    workspace both fall back to when there is none. Resolved here rather than
    in the palette so all the surfaces name the same lesson.
  */
  const fallbackLesson = resolveLessonPrepContext(defaultLessonIdFor(user?.teachingAssignments), lang as 'ar' | 'en');
  const activeLesson = lessonOnCard?.topic?.trim()
    ? {
        topic: lessonOnCard.topic.trim(),
        lessonId: lessonOnCard.lessonId ?? null,
        gradeId: lessonOnCard.gradeId,
        subjectId: lessonOnCard.subjectId,
      }
    : fallbackLesson
      ? {
          topic: fallbackLesson.topic,
          lessonId: fallbackLesson.lessonId,
          gradeId: fallbackLesson.gradeId,
          subjectId: fallbackLesson.subjectId,
        }
      : null;

  const unread = useUnreadMessages();
  const loadUnread = useCallback(async () => {
    if (!user) return setUnreadMessages(0);
    try {
      setUnreadMessages((await listThreads()).reduce((sum, th) => sum + th.unreadCount, 0));
    } catch {
      // Keep the last count; the inbox screen surfaces load errors itself.
    }
  }, [user]);
  useEffect(() => {
    void loadUnread();
  }, [loadUnread]);
  usePollingRefresh(loadUnread);
  // The app icon shows the same number as the bell, so reading a thread here
  // clears it there too (a chat push sets it while the app is closed).
  useEffect(() => {
    if (user) syncAppBadge(unread);
  }, [user, unread]);
  // Android channels, named in the app's language — see services/pushPolicy.ts.
  const isSystemAdmin = user?.role === 'system_admin';
  useEffect(() => {
    if (user) void ensureNotificationChannels(lang, isSystemAdmin, isTeacher);
  }, [user, lang, isSystemAdmin, isTeacher]);

  const tabEntries = buildTabEntries(isTeacher, isDesktop, unread);

  const tabs = (
    <Tabs
      screenOptions={{
        headerShown: false,
        // The Tabs navigator now sits above the keyboard (root Stack's
        // KeyboardSafeView), so an absolutely-positioned bar would ride up and
        // eat the space the keyboard just left. Chat's composer drops its
        // tab-bar padding to match (useKeyboardVisible in iqra.tsx).
        tabBarHideOnKeyboard: true,
        // Phone: a dark pill floating over the page (`services/floatingTabBar.ts`); the selected
        // tab is a filled pill in the page colour (`TourTabButton` rounds it). Desktop hides the
        // bar for the sidebar, so its colours are never seen there.
        tabBarActiveTintColor: FLOATING_BAR.activeInk,
        tabBarInactiveTintColor: FLOATING_BAR.idle,
        tabBarActiveBackgroundColor: FLOATING_BAR.active,
        tabBarLabelPosition: 'below-icon',
        tabBarItemStyle: { justifyContent: 'center' },
        tabBarStyle: {
          position: 'absolute',
          // `start`/`end` as well as left/right: the navigator's own style uses start/end, and which of the
          // two wins in RTL is not worth finding out.
          start: FLOATING_BAR.side,
          end: FLOATING_BAR.side,
          left: FLOATING_BAR.side,
          right: FLOATING_BAR.side,
          bottom: floatingBarBottom(insets.bottom),
          height: FLOATING_BAR.height,
          borderRadius: FLOATING_BAR.radius,
          backgroundColor: FLOATING_BAR.fill,
          // The document is pinned LTR (LanguageContext), so Arabic mirrors per component: the first tab
          // (Create) sits at the right edge, as in the preview.
          direction: isRTL ? 'rtl' as const : 'ltr' as const,
          borderTopWidth: 0,
          elevation: 0,
          paddingBottom: 0,
          paddingHorizontal: 8,
          // A shadow shows on the light page only (the dark page swallows it); see `useSurface`.
          ...(isDark ? {} : { boxShadow: ELEVATION.raised }),
          // Desktop web gets a sidebar instead (rendered alongside, below) —
          // style-only toggle so Tabs.Navigator stays mounted and keeps nav state.
          ...(isDesktop ? { display: 'none' as const } : {}),
        },
        tabBarBackground: () => null,
        tabBarLabelStyle: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption },
      }}
    >
      {/*
        ── Landing ──────────────────────────────────────────
        "index" is the route Expo Router lands on. For a teacher, on any size,
        it is Create («أنشئ»): the workspace on desktop, PhoneToday on a phone.
        For a parent or student it forwards (see index.tsx) and stays out of the
        bar — which is why it is an ordinary entry in `tabEntries`, with
        `visible` doing the deciding, rather than a hard-coded hidden screen.
      */}
      {tabEntries.map((entry) => (
        <Tabs.Screen
          key={entry.name}
          name={entry.name}
          options={
            entry.visible
              ? {
                  title: t(entry.titleKey),
                  tabBarIcon: ({ color, focused }) => entry.icon({ color, focused }),
                  tabBarBadge: entry.badge,
                  // A phone's tab registers itself as `tab-<name>` for the first-run
                  // tour. Desktop hides this bar (display:none); the sidebar rows
                  // register the same destinations as `nav-<name>` instead.
                  ...(isDesktop
                    ? {}
                    : { tabBarButton: (props: BottomTabBarButtonProps) => <TourTabButton tabName={entry.name} {...props} /> }),
                }
              // Still titled: the web document title (and the header, where there is one) falls back
              // to the raw route name («ai-tools», «notifications») for a screen with no `title`.
              : { ...HIDDEN, title: t(entry.titleKey) }
          }
        />
      ))}
    </Tabs>
  );

  // The fallback-aware lesson, not the raw pick: with no pick saved yet the bar
  // said «اختر الدرس الحالي» while the chat card beside it showed the default
  // lesson it seeds — the same teacher told two different things.
  const shownPick: HomeLessonPick | null = activeLesson ? { ...activeLesson, unitOrder: null } : null;
  const lessonProps = {
    pick: shownPick,
    lang: lang as 'ar' | 'en',
    isRTL,
    colors,
    t,
    onPress: () => router.push({ pathname: '/iqra', params: { openLessonPicker: String(Date.now()), returnTo: pathname } }),
  };
  // Not shown to a parent/student: they have no lesson context to switch, and
  // the two tabs it would drive them toward (iQra, AI Tools) are hidden for
  // them anyway. Not shown on iQra itself either — CurrentLessonCard already
  // does this job there, full-width and with the Start Class action; a second
  // copy stacked above it would just be the same line twice. Nor on Today, which
  // carries the lesson itself.
  const bar = showLessonBar(pathname, { isTeacher, isDesktop }) ? (
    <GlobalLessonBar
      layout="bar"
      pick={shownPick}
      lang={lang as 'ar' | 'en'}
      isRTL={isRTL}
      colors={colors}
      topInset={isDesktop ? 0 : insets.top}
      t={t}
      onPress={() => router.push({ pathname: '/iqra', params: { openLessonPicker: String(Date.now()), returnTo: pathname } })}
    />
  ) : null;

  if (!isDesktop) {
    // Not on iQra or Today — CurrentLessonCard and Today's lesson panel already
    // do this job there, full-width and with the Start Class action; a second
    // copy stacked above either would just be the same line twice.
    // Teachers get the bell beside the lesson bar (on Create it sits in the
    // band instead); parents and students have no bar, so they get a slim
    // header carrying just the bell.
    const bell = <NotificationBell />;
    const bar = isTeacher ? (
      showLessonBar(pathname, { isTeacher, isDesktop }) ? (
        <GlobalLessonBar layout="bar" topInset={insets.top} trailing={bell} {...lessonProps} />
      ) : null
    ) : (
      <View
        style={{
          paddingTop: insets.top,
          paddingHorizontal: 12,
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.background,
        }}
      >
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 18 }}>{t('appName')}</Text>
        {bell}
      </View>
    );
    return (
      <View style={{ flex: 1 }}>
        {bar}
        <View style={{ flex: 1 }}>{tabs}</View>
      </View>
    );
  }

  // In the sidebar the card stays on iQra too: a nav rail whose top block
  // vanishes on one tab reads as a bug, and it is beside the thread there,
  // not stacked over CurrentLessonCard.
  return (
    <View style={{ flex: 1, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
      <WebSidebar
        entries={tabEntries}
        lessonCard={isTeacher ? <GlobalLessonBar layout="card" {...lessonProps} /> : null}
      />
      <View style={{ flex: 1 }}>
        {bar}
        <View style={{ flex: 1 }}>{tabs}</View>
      </View>
      <CommandPalette
        enabled={isDesktop}
        /*
          The same lesson the chat card and the workspace show when a teacher
          has never opened the picker — otherwise ⌘K is the one surface that
          claims there is no lesson while the two screens beside it name one.
        */
        lessonTopic={activeLesson?.topic ?? null}
        lessonParams={
          activeLesson
            ? {
                topic: activeLesson.topic,
                ...(activeLesson.lessonId ? { lessonId: activeLesson.lessonId } : {}),
                ...(lessonPickerParams(activeLesson.lessonId, lang as 'ar' | 'en') ??
                  scopePickerParams(activeLesson.gradeId, activeLesson.subjectId) ??
                  {}),
              }
            : undefined
        }
        nav={tabEntries
          .filter(e => e.visible)
          .map(e => ({ name: e.name, label: t(e.titleKey), icon: iconNameFor(e.name) }))}
      />
    </View>
  );
}

export default function TabLayout() {
  // Classic Tabs only — NativeTabs lacks BottomTabBarHeight context and crashes
  // iqra.tsx (useBottomTabBarHeight) in Expo Go.
  return <ClassicTabLayout />;
}
