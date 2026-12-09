/**
 * Landing route.
 *
 * A teacher lands on Create: the lesson that is loaded, the way into every
 * tool made on it, and (while the chat is on) one line to the assistant. On
 * desktop web that is the two-column `LessonWorkspace` below; on a phone it is `PhoneToday`
 * (components/today/PhoneToday.tsx), a one-column version over the same
 * `useTodayLesson` hook. Every other role keeps the old behaviour and forwards.
 *
 * Why Today exists at all: the chat was the landing, and a chat's empty state
 * can only ever ask "what do you want to say?" — while the question a teacher
 * actually arrives with is "what is still missing for third period?". Nothing
 * on the old screen answered it, even though the answer was already in the
 * workspace. The chat is still one tap away (Today's ask card, and on desktop
 * the sidebar), and still where the conversation happens; it is no longer the
 * thing you are made to look at before you can see the state of your own lesson.
 */
import React, { useCallback, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Redirect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useViewportWidth } from '@/hooks/useViewportWidth';
import { useTodayLesson } from '@/hooks/useTodayLesson';
import { DESKTOP_BREAKPOINT } from '@/constants/layout';
import { isStudentRole, isTeacherRole, useAuth } from '@/context/AuthContext';
import { IqraaMark } from '@/components/ui/IqraaMark';
import { useSurface } from '@/components/ui/Surface';
import { PressableScale } from '@/components/ui/PressableScale';
import { subjectChipColor } from '@/services/subjectTheme';
import { periodClassLabel } from '@/services/classSubjects';
import { className, classNameFor } from '@/services/materialClass';
import { PhoneToday } from '@/components/today/PhoneToday';
import { TodayHero } from '@/components/today/TodayHero';
import { SchoolWaitingCard } from '@/components/today/SchoolWaitingCard';
import { TourTarget, measureInWindow } from '@/components/tour/TourTarget';
import { ToolsGrid } from '@/components/tools/ToolsGrid';
import { SPACE, TYPE } from '@/constants/theme';
import { IQRA_CHAT_ENABLED } from '@/services/features';

const SIDE_PANEL_WIDTH = 356;

export default function Index() {
  const { user, isLoading } = useAuth();
  const viewportW = useViewportWidth();
  const isDesktop = Platform.OS === 'web' && viewportW >= DESKTOP_BREAKPOINT;

  // `user` is null for the whole of the session restore, and null is not a
  // teacher — so without this a teacher cold-booting was sent to Messages, and
  // nothing brought them back: the boot effect in _layout.tsx only re-routes
  // from an entry route or on a fresh sign-in, and /notifications is neither.
  // Rendering nothing here is invisible; the splash is still up until auth
  // resolves (see _layout.tsx).
  if (isLoading) return null;
  // Signed out, the boot effect in _layout.tsx is already replacing this whole
  // stack with /onboarding or /login. Redirecting here too switches the active
  // tab inside the outgoing screen in the same frame, and on Android Fabric
  // that crashes the app on launch ("addViewAt: ... View already has a
  // parent", react-native-screens#4677). One navigation, not two.
  if (!user) return null;
  if (isTeacherRole(user.role)) {
    return isDesktop ? <LessonWorkspace /> : <PhoneToday />;
  }
  // Ordered teacher → student → everyone else, so an unknown or absent role
  // still lands on Messages. Same fail-closed reasoning as the `isLoading`
  // guard above: guessing "student" for a null role would send a cold-booting
  // parent to a curriculum browser.
  return <Redirect href={isStudentRole(user.role) ? '/(tabs)/curriculum' : '/notifications'} />;
}

function LessonWorkspace() {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const today = useTodayLesson('workspace');
  const {
    topic, setup, nudgeDismissed, classes,
    toolParams, startClassError, startClassNote,
  } = today;

  const [ask, setAsk] = useState('');
  const sendAsk = () => {
    today.ask(ask);
    setAsk('');
  };

  // The first-run tour rings the tools grid, which can be below the fold in a
  // short window. Before it measures the grid, it scrolls it into view — the same
  // pattern as PhoneToday. The band is outside this scroll view, so no inset is
  // subtracted. The zero-height anchor and the target scroll together, so
  // measuring both gives the target's place in the content whatever the current
  // scroll offset is. Every target inside this column reveals, so Back from the
  // grid scrolls up again instead of ringing a grid clipped above the top. The
  // band's `today-lesson` is outside the scroll view and needs none.
  const scrollRef = useRef<ScrollView>(null);
  const contentTopRef = useRef<View>(null);
  const revealInScroll = useCallback(async (node: View | null) => {
    const [anchor, target] = await Promise.all([measureInWindow(contentTopRef.current), measureInWindow(node)]);
    if (!anchor || !target) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, target.y - anchor.y - SPACE.lg), animated: false });
    // Let the scroll commit before the tour measures.
    await new Promise<void>(resolve => setTimeout(resolve, 60));
  }, []);

  const rowDir = isRTL ? 'row-reverse' as const : 'row' as const;
  const align = isRTL ? 'right' as const : 'left' as const;
  const surface = useSurface();
  const showNudge = !!setup && !nudgeDismissed && classes.length > 0;
  const showNotes = showNudge || !!startClassError;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/*
        ─── Hero ──────────────────────────────────────────────────
        Today's lesson as one deep-teal block (bold direction, 2026-12-09): the
        lesson, and the one action that starts it. The card below keeps only
        what is still missing.
      */}
      <TodayHero today={today} topInset={0} wide />

      <View style={[s.body, { flexDirection: rowDir }]}>
        {/* ─── Main column ───────────────────────────────────────── */}
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={s.mainCol} showsVerticalScrollIndicator={false}>
          {/* Absolute, so the column's `gap` does not open a 16px space above the first card. */}
          <View ref={contentTopRef} collapsable={false} style={{ position: 'absolute', top: 0, left: 0, width: 0, height: 0 }} />
          {/* «مدرستي»: what waits for a school's manager; nothing for anyone else. */}
          <SchoolWaitingCard />
          {/* What the lesson still needs from the teacher: the timetable nudge and a failed Start class. Nothing, no card. */}
          {showNotes ? (
          <View style={[s.card, surface]}>
            {/*
              One next thing to set up so this card can follow the timetable —
              production had bell times but not a single class in a period.
              Not shown to a teacher with no classes yet (the «شُعَبي» section
              below already asks for those), and closable for good.
            */}
            {showNudge && setup ? (
              <View style={[s.nudge, { backgroundColor: colors.secondary, flexDirection: rowDir }]}>
                <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                <Text style={[s.nudgeText, { color: colors.foreground, textAlign: align }]}>
                  {setup.step === 'timetable'
                    ? t('homeSetupTimetable')
                    : t(setup.step === 'schedule' ? 'homeSetupSchedule' : 'homeSetupPlan', periodClassLabel(classNameFor(classes, setup.classGroupId, lang as 'ar' | 'en'), setup.subjectId, lang) ?? '')}
                </Text>
                <Pressable
                  onPress={() =>
                    setup.step === 'timetable'
                      ? router.push('/schedule' as never)
                      : router.push({
                          pathname: '/teaching-plans',
                          params: { classId: setup.classGroupId, ...(setup.subjectId ? { subjectId: setup.subjectId } : {}) },
                        } as never)
                  }
                  style={({ pressed }) => [s.nudgeBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
                  accessibilityRole="button"
                >
                  <Text style={[s.nudgeBtnText, { color: colors.primaryForeground }]}>
                    {t(setup.step === 'timetable' ? 'homeSetupTimetableCta' : setup.step === 'schedule' ? 'homeSetupScheduleCta' : 'homeSetupPlanCta')}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={today.dismissNudge}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('homeSetupDismiss')}
                  style={s.nudgeClose}
                >
                  <Ionicons name="close" size={16} color={colors.mutedForeground} />
                </Pressable>
              </View>
            ) : null}

            {startClassError ? (
              <View style={[s.errorRow, { backgroundColor: startClassNote ? colors.muted : colors.destructive + '14', flexDirection: rowDir }]}>
                <Ionicons
                  name={startClassNote ? 'information-circle' : 'alert-circle'}
                  size={14}
                  color={startClassNote ? colors.mutedForeground : colors.destructive}
                />
                <Text style={[s.errorText, { color: startClassNote ? colors.mutedForeground : colors.destructive, textAlign: align }]}>{startClassError}</Text>
              </View>
            ) : null}
          </View>
          ) : null}

          {/* Tools: the whole catalog, on this lesson */}
          <Text accessibilityRole="header" style={[s.createTitle, { color: colors.foreground, textAlign: align }]}>{t('tabCreate')}</Text>
          <TourTarget id="create-tools" reveal={revealInScroll}>
            <ToolsGrid source="create" lessonParams={toolParams} includeHomework />
          </TourTarget>

          {/* Classes */}
          <Text style={[s.sectionTitle, { color: colors.foreground, textAlign: align }]}>{t('homeMyClasses')}</Text>
          <View style={[{ flexDirection: rowDir, gap: 10, flexWrap: 'wrap' }]}>
            {classes.length === 0 ? (
              <Text style={[s.empty, { color: colors.mutedForeground }]}>{t('homeNoClasses')}</Text>
            ) : (
              classes.slice(0, 6).map(group => {
                // Each class in its subject's colour, so they tell apart at a glance.
                const tone = subjectChipColor(group.subjectId, colors.card);
                return (
                  <PressableScale
                    key={group.id}
                    onPress={() => router.push({ pathname: '/classes/[id]', params: { id: group.id } })}
                    style={[s.classChip, { backgroundColor: colors.card, borderColor: tone + '66', flexDirection: rowDir }]}
                  >
                    <View style={[s.classDot, { backgroundColor: tone }]} />
                    <Text style={[s.classChipText, { color: tone }]}>
                      {className(group, lang as 'ar' | 'en')}
                    </Text>
                  </PressableScale>
                );
              })
            )}
          </View>
        </ScrollView>

        {/* ─── Assistant panel ───────────────────────────────────── */}
        {/* Hidden while the chat is off (`IQRA_CHAT_ENABLED`): every control in it leads there. */}
        {IQRA_CHAT_ENABLED ? (
        <View style={[s.side, surface]}>
          <View style={[{ flexDirection: rowDir, alignItems: 'center', gap: 9 }]}>
            <IqraaMark size={28} tone="soft" />
            <View style={{ flex: 1 }}>
              <Text style={[s.sideTitle, { color: colors.foreground, textAlign: align }]}>{t('homeAssistant')}</Text>
              <Text numberOfLines={1} style={[s.sideHint, { color: colors.mutedForeground, textAlign: align }]}>
                {topic ? t('homeAssistantTiedToLesson') : t('homeNoLesson')}
              </Text>
            </View>
          </View>

          {/*
            The panel hands off rather than holding its own thread: one
            conversation per teacher, and it lives on the chat tab. Typing here
            opens it with what was typed already sent, so the handoff costs the
            teacher nothing — and there is no second transcript to reconcile.
          */}
          <View style={{ gap: 8, marginTop: 14 }}>
            {today.suggestions.map(sug => (
              <Pressable
                key={sug}
                onPress={() => router.push({ pathname: '/iqra', params: { initialMessage: sug, askId: String(Date.now()) } })}
                style={({ pressed }) => [
                  s.sugg,
                  { borderColor: colors.border, backgroundColor: colors.background, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={[s.suggText, { color: colors.foreground, textAlign: align }]}>{sug}</Text>
              </Pressable>
            ))}
          </View>

          <View style={{ flex: 1 }} />

          <View style={[s.composer, { borderColor: colors.border, backgroundColor: colors.background, flexDirection: rowDir }]}>
            <TextInput
              value={ask}
              onChangeText={setAsk}
              onSubmitEditing={sendAsk}
              placeholder={t('homeAskPlaceholder')}
              placeholderTextColor={colors.mutedForeground}
              style={[s.composerInput, { color: colors.foreground, textAlign: align }]}
              accessibilityLabel={t('homeAskPlaceholder')}
            />
            <Pressable
              onPress={sendAsk}
              disabled={!ask.trim()}
              style={[s.send, { backgroundColor: ask.trim() ? colors.primary : colors.muted }]}
              accessibilityRole="button"
            >
              <Ionicons
                name={isRTL ? 'arrow-back' : 'arrow-forward'}
                size={16}
                color={ask.trim() ? colors.primaryForeground : colors.mutedForeground}
              />
            </Pressable>
          </View>
          <Pressable onPress={() => router.push('/iqra')} style={{ paddingTop: 10 }}>
            <Text style={[s.openChat, { color: colors.primary, textAlign: align }]}>{t('homeOpenChat')} {align === 'right' ? '←' : '→'}</Text>
          </Pressable>
        </View>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  body: { flex: 1, gap: 20, padding: 22 },
  mainCol: { gap: 16, paddingBottom: 40 },
  card: { padding: 22, gap: 14 },


  errorRow: { alignItems: 'center', gap: 7, borderRadius: 10, padding: 9 },
  nudge: { alignItems: 'center', gap: 10, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },
  nudgeText: { flex: 1, fontSize: TYPE.body, lineHeight: 23, fontFamily: 'Almarai_400Regular' },
  nudgeBtn: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  nudgeBtnText: { fontSize: TYPE.caption, fontFamily: 'ReadexPro_600SemiBold' },
  nudgeClose: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontSize: TYPE.caption, lineHeight: 21, fontFamily: 'Almarai_400Regular', flex: 1 },

  // «أنشئ» over the tools: the oversized screen heading of the bold direction.
  createTitle: { fontSize: 32, lineHeight: 40, fontFamily: 'ReadexPro_700Bold', marginTop: 6 },
  sectionTitle: { fontSize: TYPE.body, fontFamily: 'ReadexPro_600SemiBold', marginTop: 6 },
  classChip: { alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9 },
  classDot: { width: 8, height: 8, borderRadius: 4 },
  classChipText: { fontSize: TYPE.caption, fontFamily: 'ReadexPro_600SemiBold' },
  empty: { fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular' },

  side: {
    width: SIDE_PANEL_WIDTH,
    flexBasis: SIDE_PANEL_WIDTH,
    flexGrow: 0,
    flexShrink: 0,
    padding: 16,
  },
  sideTitle: { fontSize: TYPE.body, fontFamily: 'ReadexPro_600SemiBold' },
  sideHint: { fontSize: TYPE.caption, lineHeight: 20, fontFamily: 'Almarai_400Regular', marginTop: 1 },
  sugg: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  suggText: { fontSize: TYPE.body, fontFamily: 'Almarai_400Regular', lineHeight: 23 },
  composer: { alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  composerInput: { flex: 1, fontSize: TYPE.body, fontFamily: 'Almarai_400Regular', outlineStyle: 'none' as never },
  send: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  openChat: { fontSize: TYPE.caption, fontFamily: 'ReadexPro_600SemiBold' },
});
