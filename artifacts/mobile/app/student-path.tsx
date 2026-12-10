import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useStudentPath } from '@/hooks/useStudentPath';
import { SUBJECTS } from '@/services/curriculumData';
import { showsPathCard } from '@/services/studentPath';
import { confirm } from '@/services/confirm';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { BackButton } from '@/components/ui/BackButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { PathNodeRow } from '@/components/school/PathNodeRow';

/**
 * «مسارك» — a Grade 5–10 student's lessons for one subject and unit, each marked
 * done / next / waiting / locked / open (services/studentPath.ts). A Stack screen,
 * so it pays `insets.top` (the «المدرسة» tab that links here does not).
 */
export default function StudentPathScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const { user } = useAuth();
  // A parent or a Grade 1–4 student can reach this route by link: `ready` never comes
  // for them, so say there is nothing here rather than leave a header over blank.
  const eligible = showsPathCard(user);
  const [picked, setPicked] = useState<string | null>(null);
  const path = useStudentPath(picked);
  const align = isRTL ? 'right' : 'left';

  // The Arabic chip row is `row-reverse`, whose start is its RIGHT end, but a
  // horizontal scroller opens at scroll offset 0 — the left — so the selected
  // subject sat out of sight. Jump to the far end when the set of chips changes
  // (not on a tap, so choosing a chip never undoes a scroll). The timer is for
  // web, where the content-size event can fire before the scroller has a width.
  // Same fix as the Library's lesson chips (app/curriculum/resources.tsx).
  const subjectScroller = useRef<ScrollView>(null);
  const scrolledFor = useRef('');
  const subjectKey = path.subjectIds.join('|');
  const scrollSubjectsToStart = useCallback(() => {
    subjectScroller.current?.scrollToEnd({ animated: false });
  }, []);
  useEffect(() => {
    if (!isRTL || path.subjectIds.length < 2) return;
    scrolledFor.current = subjectKey;
    const id = setTimeout(scrollSubjectsToStart, 60);
    return () => clearTimeout(id);
  }, [isRTL, subjectKey, path.subjectIds.length, scrollSubjectsToStart]);

  // Only a `locked` lesson explains itself. The lesson whose quiz is handed in
  // (`awaiting`) is the gate's blocking lesson and stays readable, as on the unit
  // screen (lessonLock.ts: "a student has to be able to read it"). A locked lesson
  // says «بانتظار معلّمك» when that handed-in quiz is what holds it back.
  const open = (lessonId: string, state: string) => {
    if (state === 'locked') {
      const awaiting = path.awaitingBlocker;
      confirm({
        title: t(awaiting ? 'masteryAwaitingTitle' : 'masteryLockedTitle'),
        message: t(awaiting ? 'masteryAwaitingBody' : 'masteryLockedBody'),
        confirmLabel: t('masteryGoToExams'),
        cancelLabel: t('masteryClose'),
      }).then(go => {
        if (go) router.push('/my-exams' as never);
      });
      return;
    }
    router.push({ pathname: '/curriculum/lesson-detail', params: { lessonId, subjectColor: colors.primary } } as never);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top + SPACE.md, paddingBottom: SPACE.md, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center', paddingHorizontal: SPACE.lg, gap: SPACE.sm }}>
        <BackButton color={colors.foreground} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} />
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.headline, textAlign: align }}>{t('pathTitle')}</Text>
        {path.unitTitle ? (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align }}>{path.unitTitle}</Text>
        ) : null}
        {path.subjectIds.length > 1 ? (
          <ScrollView
            ref={subjectScroller}
            horizontal
            showsHorizontalScrollIndicator={false}
            onContentSizeChange={() => {
              if (isRTL && scrolledFor.current !== subjectKey) {
                scrolledFor.current = subjectKey;
                scrollSubjectsToStart();
              }
            }}
            contentContainerStyle={[{ gap: SPACE.sm, flexDirection: isRTL ? 'row-reverse' : 'row' }, isRTL && { minWidth: '100%' }]}
            accessibilityLabel={t('pathSubject')}
          >
            {path.subjectIds.map(id => {
              const on = id === path.subjectId;
              const subject = SUBJECTS.find(s => s.id === id);
              return (
                <PressableScale
                  key={id}
                  aria-pressed={on}
                  onPress={() => setPicked(id)}
                  style={{
                    minHeight: 44,
                    justifyContent: 'center',
                    paddingHorizontal: SPACE.lg,
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: on ? colors.primary : colors.border,
                    backgroundColor: on ? colors.primary : colors.card,
                  }}
                >
                  <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                    {subject ? (lang === 'ar' ? subject.nameAr : subject.name) : id}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        ) : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: SPACE.lg, paddingBottom: SPACE.hero, gap: SPACE.sm, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
      >
        {path.ready && path.counts.total === 0 && path.nodes.length > 0 ? (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align }}>{t('pathNoQuizzes')}</Text>
        ) : null}
        {!eligible || (path.ready && path.nodes.length === 0) ? (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align }}>{t('pathEmpty')}</Text>
        ) : null}
        {path.nodes.map((node, i) => (
          <PathNodeRow key={node.lessonId} node={node} index={i} compact={path.style === 'list'} onPress={() => open(node.lessonId, node.state)} />
        ))}
      </ScrollView>
    </View>
  );
}
